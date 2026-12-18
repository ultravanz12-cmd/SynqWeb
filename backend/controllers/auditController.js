"use strict";

/**
 * Audit Logs & Session Tracking Controller.
 *
 * Endpoints:
 *   POST /api/audit/events    — Ingests single or batched UI interaction events
 *                               (page views, module switches, clicks, filters, searches)
 *   GET  /api/audit/logs      — Paginated, filtered audit feed + KPI summary + facets
 *   GET  /api/audit/sessions  — Account login/logout sessions with IP & duration
 *   GET  /api/audit/export    — Downloads filtered audit logs as CSV
 */

const { asyncHandler, getClientIp, getUserAgent, detectPortal } = require("../global");
const {
  ALLOWED_CATEGORIES,
  ALLOWED_SEVERITIES,
  recordAuditBatch,
  touchSession,
  logAuditFromReq,
  queryAuditLogs,
  exportAuditLogs,
  listSessions,
} = require("../database/auditStore");

const MAX_BATCH_SIZE = 30;
const CLIENT_CATEGORIES = new Set(["navigation", "ui", "session", "ticket", "team", "project", "portfolio", "settings"]);

function text(val, max = 200) {
  if (val === undefined || val === null) return "";
  return String(val).trim().slice(0, max);
}

function safeCsvCell(value) {
  let str = String(value === undefined || value === null ? "" : value);
  // Prevent CSV formula injection in spreadsheet apps
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function parseFilters(query) {
  const q = query || {};
  const rangeDays = Number.parseFloat(q.rangeDays || q.range || "0");
  return {
    rangeDays: Number.isFinite(rangeDays) && rangeDays > 0 ? Math.min(rangeDays, 3650) : 0,
    category: ALLOWED_CATEGORIES.has(text(q.category, 32).toLowerCase()) ? text(q.category, 32).toLowerCase() : "all",
    action: text(q.action, 64) || "all",
    actor: text(q.actor, 120) || "all",
    role: text(q.role, 32).toLowerCase() || "all",
    severity: ALLOWED_SEVERITIES.has(text(q.severity, 16).toLowerCase()) ? text(q.severity, 16).toLowerCase() : "all",
    ip: text(q.ip, 64) || "all",
    target: text(q.target, 120) || "all",
    sessionId: text(q.sessionId, 64),
    search: text(q.search || q.q, 160),
    page: q.page,
    limit: q.limit,
  };
}

// POST /api/audit/events  (any signed-in role: leadtech, dev, enduser)
const ingestClientEvents = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const rawList = Array.isArray(body.events) ? body.events : [body];

  if (rawList.length === 0) {
    return res.status(400).json({ error: "At least one audit event is required." });
  }
  if (rawList.length > MAX_BATCH_SIZE) {
    return res.status(400).json({ error: `A batch may contain at most ${MAX_BATCH_SIZE} events.` });
  }

  const ipAddress = getClientIp(req);
  const userAgent = getUserAgent(req);
  const defaultPortal = detectPortal(req, req.user.role);
  const now = Date.now();
  const entries = [];

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const action = text(item.action, 64);
    if (!action) continue;

    const rawCategory = text(item.category, 32).toLowerCase();
    const category = CLIENT_CATEGORIES.has(rawCategory) ? rawCategory : "ui";
    const rawSeverity = text(item.severity, 16).toLowerCase();
    const severity = rawSeverity === "warning" ? "warning" : "info";
    const portal = ["leadtech", "admin", "dev", "enduser", "login"].includes(text(item.portal, 32).toLowerCase())
      ? text(item.portal, 32).toLowerCase()
      : defaultPortal;

    // Allow client timestamp within +/- 5 minutes to preserve click order in a batch
    let createdAt = new Date(now);
    if (item.at) {
      const parsed = new Date(item.at);
      if (!Number.isNaN(parsed.getTime()) && Math.abs(now - parsed.getTime()) <= 5 * 60 * 1000) {
        createdAt = parsed;
      }
    }

    entries.push({
      sessionId: req.sessionId || null,
      actorId: req.user.id,
      actorName: req.user.displayName || req.user.username,
      actorEmail: req.user.email || "",
      actorRole: req.user.role,
      category,
      action,
      severity,
      targetType: text(item.targetType, 48),
      targetId: text(item.targetId, 120),
      targetLabel: text(item.targetLabel, 200),
      details: text(item.details, 600),
      metadata: item.metadata && typeof item.metadata === "object" ? item.metadata : {},
      ipAddress,
      userAgent,
      portal,
      httpMethod: "UI",
      path: text(item.path, 255),
      createdAt,
    });
  }

  if (entries.length === 0) {
    return res.status(400).json({ error: "No valid audit events provided." });
  }

  const inserted = await recordAuditBatch(entries);
  if (req.sessionId) {
    touchSession(req.sessionId, defaultPortal).catch(() => {});
  }

  res.status(202).json({ recorded: inserted });
});

// GET /api/audit/logs  (Lead Tech)
const getAuditLogs = asyncHandler(async (req, res) => {
  const filters = parseFilters(req.query);
  const result = await queryAuditLogs(filters);
  res.status(200).json(result);
});

// GET /api/audit/sessions  (Lead Tech)
const getAuditSessions = asyncHandler(async (req, res) => {
  const q = req.query || {};
  const status = text(q.status, 24).toLowerCase() || "all";
  const result = await listSessions({
    status: ["all", "active", "logged_out", "expired"].includes(status) ? status : "all",
    search: text(q.search || q.q, 160),
    page: q.page,
    limit: q.limit,
  });
  res.status(200).json(result);
});

// GET /api/audit/export  (Lead Tech)
const exportAuditLogsCsv = asyncHandler(async (req, res) => {
  const filters = parseFilters(req.query);
  const rows = await exportAuditLogs(filters);

  await logAuditFromReq(req, {
    category: "ui",
    action: "audit.exported",
    severity: "info",
    targetType: "audit_logs",
    targetId: "csv-export",
    targetLabel: `Audit Logs CSV (${rows.length} rows)`,
    details: `Exported ${rows.length} audit log event(s) to CSV.`,
    metadata: { rowCount: rows.length, category: filters.category, rangeDays: filters.rangeDays },
  });

  const headers = [
    "ID",
    "Timestamp",
    "Session ID",
    "Actor",
    "Email",
    "Role",
    "Category",
    "Action",
    "Severity",
    "Target Type",
    "Target",
    "Details",
    "IP Address",
    "Portal",
    "Method",
    "Path",
  ];

  const lines = [
    headers.join(","),
    ...rows.map((e) =>
      [
        e.id,
        safeCsvCell(e.createdAt),
        safeCsvCell(e.sessionId),
        safeCsvCell(e.actorName),
        safeCsvCell(e.actorEmail),
        safeCsvCell(e.actorRole),
        safeCsvCell(e.category),
        safeCsvCell(e.action),
        safeCsvCell(e.severity),
        safeCsvCell(e.targetType),
        safeCsvCell(e.targetLabel || e.targetId),
        safeCsvCell(e.details),
        safeCsvCell(e.ipAddress),
        safeCsvCell(e.portal),
        safeCsvCell(e.httpMethod),
        safeCsvCell(e.path),
      ].join(",")
    ),
  ];

  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="synqweb-audit-logs-${stamp}.csv"`);
  res.status(200).send(lines.join("\n"));
});

module.exports = {
  ingestClientEvents,
  getAuditLogs,
  getAuditSessions,
  exportAuditLogsCsv,
};
