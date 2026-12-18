"use strict";

/**
 * System Monitor (Super Admin / Lead Tech).
 *
 *   GET   /api/monitoring/overview       health of this app instance and the
 *                                        database, plus error, account, session,
 *                                        ticket and audit counts
 *   GET   /api/monitoring/errors         system errors, newest activity first
 *   PATCH /api/monitoring/errors/:id     { resolved: true | false }
 *   POST  /api/monitoring/client-errors  a portal reports a browser error
 *
 * Server errors are recorded by middleware/errorHandler.js (HTTP 5xx) and by
 * server.js (unhandled promise rejections).
 */

const os = require("os");
const config = require("../config/env");
const { asyncHandler, formatTimestamp, getClientIp, getUserAgent, detectPortal } = require("../global");
const { checkDatabaseHealth } = require("../database/connection");
const {
  ERROR_SOURCES,
  ERROR_STATUSES,
  recordError,
  listErrors: queryErrors,
  setErrorResolved,
  getMonitorCounts,
  measureDatabaseLatency,
} = require("../database/monitoringStore");
const { logAuditFromReq } = require("../database/auditStore");

const STARTED_AT = formatTimestamp();
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 25;
const MB = 1024 * 1024;

function text(value, max) {
  return String(value === undefined || value === null ? "" : value).trim().slice(0, max);
}

function processHealth() {
  const memory = process.memoryUsage();
  return {
    instance: os.hostname(),
    environment: config.nodeEnv,
    nodeVersion: process.version,
    startedAt: STARTED_AT,
    uptimeSeconds: Math.round(process.uptime()),
    memoryRssMb: Math.round(memory.rss / MB),
    heapUsedMb: Math.round(memory.heapUsed / MB),
    heapTotalMb: Math.round(memory.heapTotal / MB),
    loadAverage: os.loadavg().map((n) => Math.round(n * 100) / 100),
  };
}

// GET /api/monitoring/overview
const getOverview = asyncHandler(async (_req, res) => {
  const database = await checkDatabaseHealth();
  const connected = database.status === "connected";
  const [latencyMs, counts] = connected
    ? await Promise.all([measureDatabaseLatency(), getMonitorCounts()])
    : [null, null];

  res.status(200).json({
    checkedAt: formatTimestamp(),
    app: processHealth(),
    database: { ...database, latencyMs },
    ...(counts || {}),
  });
});

// GET /api/monitoring/errors?status=open|resolved|all&source=server|client&q=&page=&limit=
const listErrors = asyncHandler(async (req, res) => {
  const status = text(req.query.status || "open", 16).toLowerCase();
  if (!ERROR_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${ERROR_STATUSES.join(", ")}.` });
  }
  const source = text(req.query.source, 16).toLowerCase();
  if (source && !ERROR_SOURCES.includes(source)) {
    return res.status(400).json({ error: "Source must be server or client." });
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(req.query.limit, 10) || DEFAULT_PAGE_SIZE));

  const { items, total } = await queryErrors({ status, source, query: text(req.query.q, 100), page, limit });
  res.status(200).json({
    errors: items,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

// PATCH /api/monitoring/errors/:id  { resolved: true | false }
const updateError = asyncHandler(async (req, res) => {
  const id = text(req.params.id, 20);
  if (!/^\d+$/.test(id)) {
    return res.status(404).json({ error: "Error record not found." });
  }
  const body = req.body || {};
  if (typeof body.resolved !== "boolean") {
    return res.status(400).json({ error: "Send resolved: true or false." });
  }

  const result = await setErrorResolved(id, body.resolved, req.user.id);
  if (result.conflict) {
    return res.status(409).json({
      error: "This error has happened again and is already open as a newer entry. Work on that one instead.",
    });
  }
  if (!result.item) {
    return res.status(404).json({ error: "Error record not found." });
  }

  await logAuditFromReq(req, {
    category: "system",
    action: body.resolved ? "system.error_resolved" : "system.error_reopened",
    severity: "info",
    targetType: "system_error",
    targetId: result.item.id,
    targetLabel: result.item.message.slice(0, 200),
    details: `${body.resolved ? "Marked as resolved" : "Reopened"} system error #${result.item.id}: ${result.item.message}`,
    metadata: { errorId: result.item.id, source: result.item.source },
  });

  res.status(200).json({ error: result.item });
});

// POST /api/monitoring/client-errors  { message, detail?, page?, kind? }
const reportClientError = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const message = text(body.message, 500);
  if (!message) {
    return res.status(400).json({ error: "message is required." });
  }

  await recordError({
    source: "client",
    message,
    detail: text(body.detail, 4000),
    method: text(body.kind, 12) || "SCRIPT",
    path: text(body.page, 255),
    userId: req.user.id,
    userRole: req.user.role,
    portal: detectPortal(req, req.user.role),
    ipAddress: getClientIp(req),
    userAgent: getUserAgent(req),
  });

  res.status(202).json({ status: "recorded" });
});

module.exports = { getOverview, listErrors, updateError, reportClientError };
