"use strict";

const fs = require("fs/promises");
const path = require("path");
const { formatTimestamp, safeJsonParse } = require("../global");

const STORE_DIR = path.join(__dirname, "data");
const STORE_PATH = path.join(STORE_DIR, "workspace-store.json");

function buildInitialWorkspaceStore() {
  const now = formatTimestamp();
  return {
    projects: [
      {
        id: "prj-synq-01",
        projectCode: "PRJ-101",
        name: "Checkout Auth & SSO Hardening",
        clientName: "FinPay Core",
        leadName: "Alex Rivera",
        status: "active",
        priority: "critical",
        progressPct: 72,
        dueDate: "2026-12-22",
        description: "Resolve checkout token refresh race conditions and enforce strict CSRF/session rotation.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "prj-synq-02",
        projectCode: "PRJ-102",
        name: "Mobile Responsive Portal Redesign",
        clientName: "SynqWeb Internal",
        leadName: "Maya Lin",
        status: "in_review",
        priority: "high",
        progressPct: 90,
        dueDate: "2026-12-18",
        description: "Upgrade dashboard tables, drawers, and WCAG AA contrast across mobile viewports.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "prj-synq-03",
        projectCode: "PRJ-103",
        name: "PostgreSQL Indexing & Query Batching",
        clientName: "DataOps Suite",
        leadName: "Sarah Chen",
        status: "completed",
        priority: "medium",
        progressPct: 100,
        dueDate: "2026-12-10",
        description: "Eliminated N+1 queries and added composite indexes on builder_db ticket tables.",
        createdAt: now,
        updatedAt: now,
      },
    ],
    portfolio: [
      {
        id: "prt-synq-01",
        projectId: "prj-synq-03",
        title: "Zero-Downtime DB Pool & N+1 Elimination",
        category: "Backend",
        ownerName: "Sarah Chen",
        ticketRef: "TCK-1021",
        impactSummary: "Reduced P95 ticket list latency from 420ms to 38ms across 50k records.",
        status: "featured",
        publishedAt: now,
        createdAt: now,
      },
      {
        id: "prt-synq-02",
        projectId: "prj-synq-02",
        title: "Accessible Triage & SLA Dashboard UI",
        category: "Frontend",
        ownerName: "Maya Lin",
        ticketRef: "TCK-1018",
        impactSummary: "Full keyboard navigation, Ctrl+K search, and WCAG 2.1 AA compliance.",
        status: "verified",
        publishedAt: now,
        createdAt: now,
      },
      {
        id: "prt-synq-03",
        projectId: "prj-synq-01",
        title: "Scrypt Credential Hashing & Stateless Health Probes",
        category: "Security",
        ownerName: "Alex Rivera",
        ticketRef: "TCK-1012",
        impactSummary: "Non-blocking async scrypt auth with graceful SIGTERM load-balancer drain.",
        status: "verified",
        publishedAt: now,
        createdAt: now,
      },
    ],
  };
}

// Ticket codes start at TCK-1001.
const FIRST_TICKET_NUMBER = 1000;

// Stores written before the Dev Team and ticket modules existed have no such
// collections; add them empty so older files keep working without a manual
// migration.
function withTeamCollections(store) {
  if (!Array.isArray(store.teamProfiles)) store.teamProfiles = [];
  if (!Array.isArray(store.specialtyRequests)) store.specialtyRequests = [];
  if (!Array.isArray(store.tickets)) store.tickets = [];
  if (!Number.isInteger(store.ticketSeq)) store.ticketSeq = FIRST_TICKET_NUMBER;
  return store;
}

async function readWorkspaceStore() {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf8");
    const parsed = safeJsonParse(raw, null);
    if (parsed && Array.isArray(parsed.projects) && Array.isArray(parsed.portfolio)) {
      return withTeamCollections(parsed);
    }
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }

  const initial = withTeamCollections(buildInitialWorkspaceStore());
  await writeWorkspaceStore(initial);
  return initial;
}

async function writeWorkspaceStore(store) {
  await fs.mkdir(STORE_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tempPath, STORE_PATH);
}

module.exports = {
  readWorkspaceStore,
  writeWorkspaceStore,
};

