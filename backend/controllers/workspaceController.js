"use strict";

const crypto = require("crypto");
const { asyncHandler, formatTimestamp } = require("../global");
const { readWorkspaceStore, writeWorkspaceStore } = require("../database/workspaceStore");
const { logAuditFromReq } = require("../database/auditStore");
const { isSubEndUser, canAddSubEndUsers } = require("../database/userStore");

const VALID_PROJECT_STATUSES = new Set(["active", "in_review", "completed", "on_hold"]);
const VALID_PRIORITIES = new Set(["critical", "high", "medium", "low"]);
const VALID_PORTFOLIO_STATUSES = new Set(["verified", "featured", "archived"]);

function normalizeProjectUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch (_err) {
    return null;
  }
}

const SAFE_LOGO_DATA_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_LOGO_DATA_LEN = 700_000;

function normalizeProjectLogo(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (value.length > MAX_LOGO_DATA_LEN) return null;
  if (SAFE_LOGO_DATA_RE.test(value)) return value;
  if (value.startsWith("/assets/")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch (_err) {
    // Fall through to null
  }
  return null;
}

const listProjects = asyncHandler(async (req, res) => {
  const store = await readWorkspaceStore();
  const status = String(req.query.status || "").trim().toLowerCase();
  const search = String(req.query.search || "").trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(req.query.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || "50", 10) || 50));

  const filtered = store.projects.filter((project) => {
    if (status && status !== "all" && project.status !== status) return false;
    if (!search) return true;
    return (
      project.projectCode.toLowerCase().includes(search) ||
      project.name.toLowerCase().includes(search) ||
      project.clientName.toLowerCase().includes(search) ||
      project.leadName.toLowerCase().includes(search)
    );
  });

  const start = (page - 1) * limit;
  // Every client named so far, offered again when the next project is created
  const clients = [...new Set(store.projects.map((project) => project.clientName).filter(Boolean))];
  res.status(200).json({
    projects: filtered.slice(start, start + limit),
    clients,
    pagination: {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    },
  });
});

// GET /api/workspace/projects/catalog  (any signed-in account)
// The systems people can report problems with: the same projects the report
// form offers (everything not completed), with only what a reporter needs to
// recognise and open them. Client, lead, priority and progress stay staff-only.
// A Sub End User sees only the one project it was added to test.
const listProjectCatalog = asyncHandler(async (req, res) => {
  const store = await readWorkspaceStore();
  const onlyProjectId = isSubEndUser(req.user) ? req.user.testerProjectId : null;
  const projects = store.projects
    .filter((project) => project.status !== "completed")
    .filter((project) => !onlyProjectId || project.id === onlyProjectId)
    .map((project) => ({
      id: project.id,
      projectCode: project.projectCode,
      name: project.name,
      description: project.description || "",
      status: project.status,
      // Re-checked on the way out: these go straight into href and src attributes
      projectUrl: normalizeProjectUrl(project.projectUrl) || "",
      logoUrl: normalizeProjectLogo(project.logoUrl) || "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  res.status(200).json({ projects, canAddSubEndUsers: canAddSubEndUsers(req.user) });
});

const createProject = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || "").trim();
  const clientName = String(body.clientName || "").trim().slice(0, 120);
  // The account that creates a project leads it
  const leadName = String((req.user && req.user.displayName) || body.leadName || "").trim();
  const status = VALID_PROJECT_STATUSES.has(String(body.status || "active").toLowerCase())
    ? String(body.status || "active").toLowerCase()
    : "active";
  const priority = VALID_PRIORITIES.has(String(body.priority || "medium").toLowerCase())
    ? String(body.priority || "medium").toLowerCase()
    : "medium";
  const progressPct = Math.min(100, Math.max(0, Number.parseInt(body.progressPct || "0", 10) || 0));
  const dueDate = String(body.dueDate || "").trim();
  const projectUrl = normalizeProjectUrl(body.projectUrl);
  const logoUrl = normalizeProjectLogo(body.logoUrl);
  const description = String(body.description || "").trim();

  if (!name || !clientName || !leadName) {
    return res.status(400).json({ error: "Project name, client, and lead are required." });
  }
  // A new project has no link yet: the URL is added from its details once it
  // exists (PATCH). One sent anyway must still be a valid http(s) address.
  if (projectUrl === null) {
    return res.status(400).json({ error: "Project URL must use http:// or https://." });
  }
  if (logoUrl === null) {
    return res.status(400).json({ error: "Project logo must be a PNG, JPEG, or WebP image (max 500 KB)." });
  }

  const store = await readWorkspaceStore();
  const maxNumber = store.projects.reduce((max, p) => {
    const m = /(\d+)$/.exec(String(p.project_code || p.projectCode || ''));
    return m ? Math.max(max, Number(m[1])) : max;
  }, 100);

  const nextNumber = maxNumber + 1;
  const projectCode = String(body.projectCode || `PRJ-${nextNumber}`).trim().toUpperCase();
  if (store.projects.some((p) => p.projectCode.toUpperCase() === projectCode)) {
    return res.status(409).json({ error: "A project with that code already exists." });
  }

  const now = formatTimestamp();
  const project = {
    id: `prj-${crypto.randomUUID().slice(0, 8)}`,
    projectCode,
    name,
    clientName,
    leadName,
    status,
    priority,
    progressPct,
    dueDate,
    projectUrl,
    logoUrl,
    description,
    createdAt: now,
    updatedAt: now,
  };

  store.projects.unshift(project);
  await writeWorkspaceStore(store);

  await logAuditFromReq(req, {
    category: "project",
    action: "project.created",
    severity: "info",
    targetType: "project",
    targetId: project.projectCode,
    targetLabel: `${project.projectCode}: ${project.name}`,
    details: `Created project ${project.projectCode} ("${project.name}") for client ${project.clientName}.`,
    metadata: { projectId: project.id, code: project.projectCode, status: project.status, priority: project.priority },
  });

  res.status(201).json({ project });
});

const updateProject = asyncHandler(async (req, res) => {
  const id = String(req.params.id || "").trim();
  const body = req.body || {};
  const store = await readWorkspaceStore();
  const idx = store.projects.findIndex((p) => p.id === id);

  if (idx === -1) {
    return res.status(404).json({ error: "Project not found." });
  }

  const existing = store.projects[idx];
  const nextStatus = body.status && VALID_PROJECT_STATUSES.has(String(body.status).toLowerCase())
    ? String(body.status).toLowerCase()
    : existing.status;
  const nextProgress = body.progressPct !== undefined
    ? Math.min(100, Math.max(0, Number.parseInt(body.progressPct, 10) || 0))
    : (nextStatus === "completed" ? 100 : existing.progressPct);
  let nextUrl = existing.projectUrl || "";
  if (body.projectUrl !== undefined) {
    const parsedUrl = normalizeProjectUrl(body.projectUrl);
    if (parsedUrl === null) {
      return res.status(400).json({ error: "Project URL must start with http:// or https://." });
    }
    if (!parsedUrl) {
      return res.status(400).json({ error: "A project URL is required." });
    }
    nextUrl = parsedUrl;
  }

  let nextLogo = existing.logoUrl || "";
  if (body.logoUrl !== undefined) {
    const parsedLogo = normalizeProjectLogo(body.logoUrl);
    if (parsedLogo === null) {
      return res.status(400).json({ error: "Project logo must be a PNG, JPEG, or WebP image (max 500 KB)." });
    }
    nextLogo = parsedLogo;
  }

  store.projects[idx] = {
    ...existing,
    status: nextStatus,
    progressPct: nextProgress,
    projectUrl: nextUrl,
    logoUrl: nextLogo,
    updatedAt: formatTimestamp(),
  };

  await writeWorkspaceStore(store);

  await logAuditFromReq(req, {
    category: "project",
    action: "project.updated",
    severity: "info",
    targetType: "project",
    targetId: existing.projectCode,
    targetLabel: `${existing.projectCode}: ${existing.name}`,
    details: `Updated project ${existing.projectCode} (status=${nextStatus}, progress=${nextProgress}%).`,
    metadata: { projectId: existing.id, status: nextStatus, progressPct: nextProgress },
  });

  res.status(200).json({ project: store.projects[idx] });
});

const deleteProject = asyncHandler(async (req, res) => {
  const id = String(req.params.id || "").trim();
  const store = await readWorkspaceStore();
  const idx = store.projects.findIndex((p) => p.id === id);

  if (idx === -1) {
    return res.status(404).json({ error: "Project not found." });
  }

  const [removed] = store.projects.splice(idx, 1);
  await writeWorkspaceStore(store);

  await logAuditFromReq(req, {
    category: "project",
    action: "project.deleted",
    severity: "warning",
    targetType: "project",
    targetId: removed.projectCode || removed.id,
    targetLabel: `${removed.projectCode || removed.id}: ${removed.name}`,
    details: `Deleted project ${removed.projectCode || removed.id} ("${removed.name}").`,
    metadata: { deletedId: removed.id },
  });

  res.status(200).json({ deletedId: removed.id });
});

const listPortfolio = asyncHandler(async (req, res) => {
  const store = await readWorkspaceStore();
  const category = String(req.query.category || "").trim().toLowerCase();
  const search = String(req.query.search || "").trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(req.query.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || "50", 10) || 50));

  const filtered = store.portfolio.filter((item) => {
    if (category && category !== "all" && item.category.toLowerCase() !== category) return false;
    if (!search) return true;
    return (
      item.title.toLowerCase().includes(search) ||
      item.ownerName.toLowerCase().includes(search) ||
      item.ticketRef.toLowerCase().includes(search) ||
      item.impactSummary.toLowerCase().includes(search)
    );
  });

  const start = (page - 1) * limit;
  res.status(200).json({
    portfolio: filtered.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    },
  });
});

const createPortfolioItem = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const title = String(body.title || "").trim();
  const category = String(body.category || "Fullstack").trim();
  const ownerName = String(body.ownerName || "").trim();
  const ticketRef = String(body.ticketRef || "").trim().toUpperCase();
  const impactSummary = String(body.impactSummary || "").trim();
  const status = VALID_PORTFOLIO_STATUSES.has(String(body.status || "verified").toLowerCase())
    ? String(body.status || "verified").toLowerCase()
    : "verified";

  if (!title || !ownerName || !impactSummary) {
    return res.status(400).json({ error: "Title, owner, and impact summary are required." });
  }

  const store = await readWorkspaceStore();
  const now = formatTimestamp();
  const item = {
    id: `prt-${crypto.randomUUID().slice(0, 8)}`,
    projectId: body.projectId ? String(body.projectId).trim() : null,
    title,
    category,
    ownerName,
    ticketRef,
    impactSummary,
    status,
    publishedAt: now,
    createdAt: now,
  };

  store.portfolio.unshift(item);
  await writeWorkspaceStore(store);

  await logAuditFromReq(req, {
    category: "portfolio",
    action: "portfolio.created",
    severity: "info",
    targetType: "portfolio",
    targetId: item.id,
    targetLabel: item.title,
    details: `Published portfolio deliverable "${item.title}" (${item.category}, owner: ${item.ownerName}).`,
    metadata: { portfolioId: item.id, category: item.category, ticketRef: item.ticketRef },
  });

  res.status(201).json({ item });
});

const deletePortfolioItem = asyncHandler(async (req, res) => {
  const id = String(req.params.id || "").trim();
  const store = await readWorkspaceStore();
  const idx = store.portfolio.findIndex((item) => item.id === id);

  if (idx === -1) {
    return res.status(404).json({ error: "Portfolio item not found." });
  }

  const [removed] = store.portfolio.splice(idx, 1);
  await writeWorkspaceStore(store);

  await logAuditFromReq(req, {
    category: "portfolio",
    action: "portfolio.deleted",
    severity: "warning",
    targetType: "portfolio",
    targetId: removed.id,
    targetLabel: removed.title,
    details: `Removed portfolio item "${removed.title}".`,
    metadata: { deletedId: removed.id },
  });

  res.status(200).json({ deletedId: removed.id });
});

module.exports = {
  listProjects,
  listProjectCatalog,
  createProject,
  updateProject,
  deleteProject,
  listPortfolio,
  createPortfolioItem,
  deletePortfolioItem,
};

