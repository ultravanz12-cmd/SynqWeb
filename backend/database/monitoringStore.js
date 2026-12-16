"use strict";

/**
 * System Monitor data (migration 011): system errors and the counts the Super
 * Admin's overview shows. Each function is one query (or a fixed set run in
 * parallel), never a query per row.
 */

const crypto = require("crypto");
const pool = require("./db");

const LIMITS = Object.freeze({
  message: 500,
  detail: 4000,
  method: 12,
  path: 255,
  role: 32,
  portal: 48,
  ip: 64,
  userAgent: 300,
});

const ERROR_STATUSES = Object.freeze(["open", "resolved", "all"]);
const ERROR_SOURCES = Object.freeze(["server", "client"]);

function clip(value, max) {
  return String(value === undefined || value === null ? "" : value).slice(0, max);
}

// Numbers in paths (ids, codes) vary between repeats of the same bug
function normalizePath(path) {
  return clip(path, LIMITS.path).split("?")[0].replace(/\d+/g, "#");
}

function fingerprintOf(entry) {
  const key = [entry.source, entry.message, entry.method, normalizePath(entry.path), entry.statusCode || ""].join("|");
  return crypto.createHash("sha256").update(key).digest("hex");
}

/**
 * Records one error. A repeat of an error that is still open adds to its
 * occurrences and refreshes last_seen_at instead of adding a row.
 */
async function recordError(entry) {
  const row = {
    source: ERROR_SOURCES.includes(entry.source) ? entry.source : "server",
    message: clip(entry.message, LIMITS.message).trim() || "Unknown error",
    detail: clip(entry.detail, LIMITS.detail),
    method: clip(entry.method, LIMITS.method).toUpperCase(),
    path: clip(entry.path, LIMITS.path).split("?")[0],
    statusCode: Number.isInteger(entry.statusCode) ? entry.statusCode : null,
  };
  const fingerprint = fingerprintOf(row);

  await pool.query(
    `INSERT INTO system_errors (fingerprint, source, message, detail, http_method, path, status_code,
                                user_id, user_role, portal, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (fingerprint) WHERE resolved_at IS NULL DO UPDATE SET
       occurrences  = system_errors.occurrences + 1,
       last_seen_at = CURRENT_TIMESTAMP,
       detail       = EXCLUDED.detail,
       user_id      = COALESCE(EXCLUDED.user_id, system_errors.user_id),
       user_role    = EXCLUDED.user_role,
       portal       = EXCLUDED.portal,
       ip_address   = EXCLUDED.ip_address,
       user_agent   = EXCLUDED.user_agent`,
    [
      fingerprint,
      row.source,
      row.message,
      row.detail,
      row.method,
      row.path,
      row.statusCode,
      entry.userId || null,
      clip(entry.userRole, LIMITS.role),
      clip(entry.portal, LIMITS.portal),
      clip(entry.ipAddress, LIMITS.ip),
      clip(entry.userAgent, LIMITS.userAgent),
    ]
  );
}

const toIso = (value) => (value instanceof Date ? value.toISOString() : value || null);

function toErrorItem(row) {
  return {
    id: String(row.id),
    source: row.source,
    message: row.message,
    detail: row.detail,
    method: row.http_method,
    path: row.path,
    statusCode: row.status_code,
    occurrences: row.occurrences,
    userRole: row.user_role,
    userName: row.user_name || "",
    portal: row.portal,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    resolvedAt: toIso(row.resolved_at),
    resolvedByName: row.resolved_by_name || "",
    firstSeenAt: toIso(row.created_at),
    lastSeenAt: toIso(row.last_seen_at),
  };
}

/** Paginated error list, newest activity first. */
async function listErrors({ status = "open", source = "", query = "", page = 1, limit = 25 }) {
  const where = [];
  const params = [];
  if (status === "open") where.push("e.resolved_at IS NULL");
  else if (status === "resolved") where.push("e.resolved_at IS NOT NULL");
  if (ERROR_SOURCES.includes(source)) {
    params.push(source);
    where.push(`e.source = $${params.length}`);
  }
  if (query) {
    params.push(`%${query.replace(/[\\%_]/g, "\\$&")}%`);
    where.push(`(e.message ILIKE $${params.length} OR e.path ILIKE $${params.length})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const countParams = params.slice();
  params.push(limit, (page - 1) * limit);
  const [list, total] = await Promise.all([
    pool.query(
      `SELECT e.id, e.source, e.message, e.detail, e.http_method, e.path, e.status_code, e.occurrences,
              e.user_role, e.portal, e.ip_address, e.user_agent, e.resolved_at, e.created_at, e.last_seen_at,
              u.display_name AS user_name, r.display_name AS resolved_by_name
         FROM system_errors e
         LEFT JOIN users u ON u.id = e.user_id
         LEFT JOIN users r ON r.id = e.resolved_by
         ${whereSql}
        ORDER BY e.last_seen_at DESC, e.id DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    ),
    pool.query(`SELECT COUNT(*)::INTEGER AS total FROM system_errors e ${whereSql}`, countParams),
  ]);

  return { items: list.rows.map(toErrorItem), total: total.rows[0].total };
}

/**
 * Marks an error resolved (or open again). Reopening is refused when the same
 * error has already come back as a new open row.
 * @returns {Promise<{item?: object, conflict?: boolean}>} empty object when not found
 */
async function setErrorResolved(id, resolved, userId) {
  try {
    const { rows } = await pool.query(
      `UPDATE system_errors
          SET resolved_at = ${resolved ? "CURRENT_TIMESTAMP" : "NULL"},
              resolved_by = $2
        WHERE id = $1
        RETURNING id`,
      [id, resolved ? userId : null]
    );
    if (!rows.length) return {};
  } catch (err) {
    if (err.code === "23505") return { conflict: true };
    throw err;
  }
  const { items } = await listErrorsById(id);
  return { item: items[0] };
}

async function listErrorsById(id) {
  const { rows } = await pool.query(
    `SELECT e.id, e.source, e.message, e.detail, e.http_method, e.path, e.status_code, e.occurrences,
            e.user_role, e.portal, e.ip_address, e.user_agent, e.resolved_at, e.created_at, e.last_seen_at,
            u.display_name AS user_name, r.display_name AS resolved_by_name
       FROM system_errors e
       LEFT JOIN users u ON u.id = e.user_id
       LEFT JOIN users r ON r.id = e.resolved_by
      WHERE e.id = $1`,
    [id]
  );
  return { items: rows.map(toErrorItem) };
}

/** Counts for the System Monitor cards. Runs a fixed set of aggregate queries in parallel. */
async function getMonitorCounts() {
  const [errors, accounts, sessions, tickets, audit] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) FILTER (WHERE resolved_at IS NULL)::INTEGER AS open,
              COUNT(*) FILTER (WHERE resolved_at IS NULL AND source = 'server')::INTEGER AS open_server,
              COUNT(*) FILTER (WHERE resolved_at IS NULL AND source = 'client')::INTEGER AS open_client,
              COALESCE(SUM(occurrences) FILTER (WHERE resolved_at IS NULL), 0)::INTEGER AS open_occurrences,
              COUNT(*) FILTER (WHERE last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours')::INTEGER AS seen_24h,
              MAX(last_seen_at) AS last_error_at
         FROM system_errors
        WHERE resolved_at IS NULL OR last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'`
    ),
    pool.query("SELECT role, status, COUNT(*)::INTEGER AS total FROM users GROUP BY role, status"),
    pool.query(
      `SELECT COUNT(*)::INTEGER AS active
         FROM user_sessions
        WHERE status = 'active' AND last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '30 minutes'`
    ),
    pool.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'open')::INTEGER AS open,
              COUNT(*) FILTER (WHERE status IN ('assigned', 'in_progress'))::INTEGER AS active,
              COUNT(*) FILTER (WHERE status NOT IN ('resolved', 'closed') AND due_at < CURRENT_TIMESTAMP)::INTEGER AS overdue,
              COUNT(*) FILTER (WHERE status NOT IN ('resolved', 'closed') AND priority = 'critical')::INTEGER AS critical
         FROM tickets
        WHERE COALESCE(archived, FALSE) = FALSE`
    ),
    pool.query(
      `SELECT COUNT(*) FILTER (WHERE severity = 'critical')::INTEGER AS critical,
              COUNT(*) FILTER (WHERE severity = 'warning')::INTEGER AS warning
         FROM audit_logs
        WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'`
    ),
  ]);

  const accountsByRole = {};
  for (const row of accounts.rows) {
    const entry = accountsByRole[row.role] || (accountsByRole[row.role] = { active: 0, disabled: 0 });
    entry[row.status] = row.total;
  }

  const e = errors.rows[0];
  return {
    errors: {
      open: e.open,
      openServer: e.open_server,
      openClient: e.open_client,
      openOccurrences: e.open_occurrences,
      seenLast24h: e.seen_24h,
      lastErrorAt: toIso(e.last_error_at),
    },
    accounts: accountsByRole,
    activeSessions: sessions.rows[0].active,
    tickets: tickets.rows[0],
    audit24h: audit.rows[0],
  };
}

/** Round trip time of a trivial query, in milliseconds. */
async function measureDatabaseLatency() {
  const started = process.hrtime.bigint();
  await pool.query("SELECT 1");
  return Math.round(Number(process.hrtime.bigint() - started) / 1e5) / 10;
}

module.exports = {
  ERROR_SOURCES,
  ERROR_STATUSES,
  recordError,
  listErrors,
  setErrorResolved,
  getMonitorCounts,
  measureDatabaseLatency,
};
