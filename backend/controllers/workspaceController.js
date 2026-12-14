"use strict";

const crypto = require("crypto");
const { asyncHandler, formatTimestamp } = require("../global");
const { readWorkspaceStore, writeWorkspaceStore } = require("../database/workspaceStore");

const VALID_PROJECT_STATUSES = new Set(["active", "in_review", "completed", "on_hold"]);
const VALID_PRIORITIES = new Set(["critical", "high", "medium", "low"]);
const VALID_PORTFOLIO_STATUSES = new Set(["verified", "featured", "archived"]);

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
  res.status(200).json({
    projects: filtered.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    },
  });
});

const createProject = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || "").trim();
  const clientName = String(body.clientName || "").trim();
  const leadName = String(body.leadName || "").trim();
  const status = VALID_PROJECT_STATUSES.has(String(body.status || "active").toLowerCase())
    ? String(body.status || "active").toLowerCase()
    : "active";
  const priority = VALID_PRIORITIES.has(String(body.priority || "medium").toLowerCase())
    ? String(body.priority || "medium").toLowerCase()
    : "medium";
  const progressPct = Math.min(100, Math.max(0, Number.parseInt(body.progressPct || "0", 10) || 0));
  const dueDate = String(body.dueDate || "").trim();
  const description = String(body.description || "").trim();

  if (!name || !clientName || !leadName) {
    return res.status(400).json({ error: "Project name, client, and lead are required." });
  }

  const store = await readWorkspaceStore();
  const nextNumber = store.projects.length + 101;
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
    description,
    createdAt: now,
    updatedAt: now,
  };

  store.projects.unshift(project);
  await writeWorkspaceStore(store);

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

  store.projects[idx] = {
    ...existing,
    status: nextStatus,
    progressPct: nextProgress,
    updatedAt: formatTimestamp(),
  };

  await writeWorkspaceStore(store);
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
  res.status(200).json({ deletedId: removed.id });
});

module.exports = {
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  listPortfolio,
  createPortfolioItem,
  deletePortfolioItem,
};

