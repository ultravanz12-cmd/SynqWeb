"use strict";

/**
 * PostgreSQL persistence layer for user sessions and system-wide audit logs.
 *
 * Uses parameterized queries, explicit column projections, batched multi-row
 * INSERTs (zero N+1 loops), and bounded pagination to comply with Backend SOP.
 */

const pool = require("./db");
const { getClientIp, getUserAgent, detectPortal } = require("../global");

const ALLOWED_CATEGORIES = new Set([
  "auth",
  "session",
  "navigation",
  "ui",
  "ticket",
  "team",
  "project",
  "portfolio",
  "account",
  "settings",
  "system",
]);

const ALLOWED_SEVERITIES = new Set(["info", "warning", "critical"]);
const SENSITIVE_KEY_PATTERN = /(password|passwd|secret|token|authorization|cookie|hash)/i;

const ACTION_LABELS = Object.freeze({
  "auth.login": "Signed In",
  "auth.logout": "Signed Out",
  "auth.login_failed": "Failed Login",
  "auth.login_disabled": "Disabled Login Blocked",
  "auth.login_locked": "Account Locked",
  "view.page": "Page Viewed",
  "view.module": "Module Viewed",
  "ui.click": "Clicked Control",
  "ui.filter": "Changed Filter",
  "ui.search": "Searched",
  "ui.submit": "Submitted Form",
  "audit.exported": "Exported Audit CSV",
  "ticket.created": "Ticket Reported",
  "ticket.viewed": "Ticket Viewed",
  "ticket.assigned": "Ticket Assigned",
  "ticket.reassigned": "Ticket Reassigned",
  "ticket.priority_changed": "Priority Changed",
  "ticket.started": "Work Started",
  "ticket.resolved": "Ticket Resolved",
  "ticket.confirmed": "Fix Confirmed",
  "ticket.reopened": "Ticket Reopened",
  "ticket.closed": "Ticket Closed",
  "team.developer_created": "Dev Account Created",
  "team.member_added": "Added to Dev Team",
  "team.member_updated": "Dev Profile Updated",
  "team.member_removed": "Removed from Team",
  "team.specialty_requested": "Specialty Requested",
  "team.specialty_cancelled": "Specialty Cancelled",
  "team.specialty_approved": "Specialty Approved",
  "team.specialty_rejected": "Specialty Rejected",
  "account.created": "Account Created",
  "account.updated": "Account Updated",
  "account.disabled": "Account Disabled",
  "account.deleted": "Account Deleted",
  "settings.updated": "Settings Updated",
  "project.created": "Project Created",
  "project.updated": "Project Updated",
  "project.deleted": "Project Deleted",
  "portfolio.created": "Portfolio Added",
  "portfolio.deleted": "Portfolio Deleted",
});

function matchingActionsForSearch(term) {
  const lower = String(term || "").trim().toLowerCase();
  if (!lower) return [];
  const matches = [];
  for (const [code, label] of Object.entries(ACTION_LABELS)) {
    if (label.toLowerCase().includes(lower) || code.toLowerCase().includes(lower)) {
      matches.push(code);
    }
  }
  return matches;
}

function clip(value, maxLen) {
  if (value === undefined || value === null) return "";
  return String(value).trim().slice(0, maxLen);
}

function sanitizeMetadata(meta) {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return {};
  const clean = {};
  let count = 0;
  for (const [key, val] of Object.entries(meta)) {
    if (count >= 24) break;
    const safeKey = clip(key, 64);
    if (!safeKey || SENSITIVE_KEY_PATTERN.test(safeKey)) continue;
    if (val === null || val === undefined) continue;
    if (typeof val === "boolean" || typeof val === "number") {
      clean[safeKey] = val;
    } else if (typeof val === "string") {
      clean[safeKey] = val.slice(0, 400);
    } else if (Array.isArray(val)) {
      clean[safeKey] = val.slice(0, 12).map((item) => clip(item, 120));
    } else if (typeof val === "object") {
      clean[safeKey] = clip(JSON.stringify(val), 400);
    }
    count += 1;
  }
  return clean;
}

function normalizeEntry(entry) {
  const category = ALLOWED_CATEGORIES.has(entry.category) ? entry.category : "system";
  const severity = ALLOWED_SEVERITIES.has(entry.severity) ? entry.severity : "info";
  return {
    sessionId: clip(entry.sessionId, 64) || null,
    actorId: clip(entry.actorId, 64) || null,
    actorName: clip(entry.actorName, 150) || "System",
    actorEmail: clip(entry.actorEmail, 190),
    actorRole: clip(entry.actorRole, 32) || "system",
    category,
    action: clip(entry.action, 64) || "system.event",
    severity,
    targetType: clip(entry.targetType, 48),
    targetId: clip(entry.targetId, 120),
    targetLabel: clip(entry.targetLabel, 200),
    details: clip(entry.details, 1000),
    metadata: sanitizeMetadata(entry.metadata),
    ipAddress: clip(entry.ipAddress, 64),
    userAgent: clip(entry.userAgent, 300),
    portal: clip(entry.portal, 48),
    httpMethod: clip(entry.httpMethod, 12).toUpperCase(),
    path: clip(entry.path, 255),
    createdAt: entry.createdAt ? new Date(entry.createdAt) : new Date(),
  };
}

function mapAuditRow(row) {
  return {
    id: Number(row.id),
    sessionId: row.session_id || "",
    actorId: row.actor_id || "",
    actorName: row.actor_name,
    actorEmail: row.actor_email || "",
    actorRole: row.actor_role,
    category: row.category,
    action: row.action,
    severity: row.severity,
    targetType: row.target_type || "",
    targetId: row.target_id || "",
    targetLabel: row.target_label || "",
    details: row.details || "",
    metadata: row.metadata || {},
    ipAddress: row.ip_address || "",
    userAgent: row.user_agent || "",
    portal: row.portal || "",
    httpMethod: row.http_method || "",
    path: row.path || "",
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

function mapSessionRow(row) {
  const loginMs = row.login_at ? new Date(row.login_at).getTime() : 0;
  const endMs = row.logout_at
    ? new Date(row.logout_at).getTime()
    : row.last_seen_at
      ? new Date(row.last_seen_at).getTime()
      : Date.now();
  const durationSeconds = loginMs && endMs >= loginMs ? Math.round((endMs - loginMs) / 1000) : 0;

  return {
    id: row.id,
    userId: row.user_id || "",
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    ipAddress: row.ip_address || "",
    userAgent: row.user_agent || "",
    portal: row.portal || "",
    status: row.status,
    loginAt: row.login_at instanceof Date ? row.login_at.toISOString() : row.login_at,
    lastSeenAt: row.last_seen_at instanceof Date ? row.last_seen_at.toISOString() : row.last_seen_at,
    logoutAt: row.logout_at instanceof Date ? row.logout_at.toISOString() : row.logout_at,
    durationSeconds,
    eventCount: Number(row.event_count || 0),
  };
}

async function createSession({ id, userId, username, displayName, role, ipAddress, userAgent, portal }) {
  await pool.query(
    `INSERT INTO user_sessions (id, user_id, username, display_name, role, ip_address, user_agent, portal, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')`,
    [
      clip(id, 64),
      clip(userId, 64) || null,
      clip(username, 120),
      clip(displayName, 150),
      clip(role, 32),
      clip(ipAddress, 64),
      clip(userAgent, 300),
      clip(portal, 48) || "login",
    ]
  );
}

async function touchSession(sessionId, portal) {
  if (!sessionId) return;
  if (portal) {
    await pool.query(
      `UPDATE user_sessions
       SET last_seen_at = CURRENT_TIMESTAMP,
           portal = CASE WHEN portal = 'login' OR portal = '' THEN $2 ELSE portal END
       WHERE id = $1 AND status = 'active'`,
      [clip(sessionId, 64), clip(portal, 48)]
    );
    return;
  }
  await pool.query(
    `UPDATE user_sessions
     SET last_seen_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND status = 'active'`,
    [clip(sessionId, 64)]
  );
}

async function endSession(sessionId, status = "logged_out") {
  if (!sessionId) return null;
  const safeStatus = status === "expired" ? "expired" : "logged_out";
  const { rows } = await pool.query(
    `UPDATE user_sessions
     SET status = $2,
         logout_at = COALESCE(logout_at, CURRENT_TIMESTAMP),
         last_seen_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id, user_id, username, display_name, role, ip_address, user_agent, portal, status,
               login_at, last_seen_at, logout_at`,
    [clip(sessionId, 64), safeStatus]
  );
  return rows[0] ? mapSessionRow(rows[0]) : null;
}

/**
 * Inserts one or many audit log entries in a single parameterized INSERT query.
 * Eliminates N+1 inserts for client activity batches.
 */
async function recordAuditBatch(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return 0;

  const normalized = entries.map(normalizeEntry);
  const columnsPerRow = 19;
  const values = [];
  const placeholders = [];

  for (let i = 0; i < normalized.length; i += 1) {
    const e = normalized[i];
    const base = i * columnsPerRow;
    const group = [];
    for (let j = 1; j <= columnsPerRow; j += 1) {
      group.push(`$${base + j}`);
    }
    // A sign-in token can outlive its session row (e.g. one issued before
    // user_sessions existed) or its account. Store NULL for a missing link
    // instead of losing the whole batch to a foreign key error.
    group[0] = `(SELECT id FROM user_sessions WHERE id = ${group[0]})`;
    group[1] = `(SELECT id FROM users WHERE id = ${group[1]})`;
    placeholders.push(`(${group.join(", ")})`);
    values.push(
      e.sessionId,
      e.actorId,
      e.actorName,
      e.actorEmail,
      e.actorRole,
      e.category,
      e.action,
      e.severity,
      e.targetType,
      e.targetId,
      e.targetLabel,
      e.details,
      JSON.stringify(e.metadata),
      e.ipAddress,
      e.userAgent,
      e.portal,
      e.httpMethod,
      e.path,
      Number.isNaN(e.createdAt.getTime()) ? new Date() : e.createdAt
    );
  }

  const sql = `
    INSERT INTO audit_logs (
      session_id, actor_id, actor_name, actor_email, actor_role,
      category, action, severity, target_type, target_id, target_label,
      details, metadata, ip_address, user_agent, portal, http_method, path, created_at
    )
    VALUES ${placeholders.join(", ")}
  `;

  const result = await pool.query(sql, values);
  return result.rowCount || 0;
}

async function recordAuditEvent(entry) {
  return recordAuditBatch([entry]);
}

/**
 * Safe request-bound audit logger for Express controllers.
 * Never throws into the calling route so a transient DB glitch cannot break user operations.
 */
async function logAuditFromReq(req, detailsObj) {
  try {
    const user = detailsObj.actor || req.user || null;
    const sessionId = detailsObj.sessionId !== undefined ? detailsObj.sessionId : req.sessionId || null;
    const portal = detailsObj.portal || detectPortal(req, user ? user.role : "");

    await recordAuditEvent({
      sessionId,
      actorId: user ? user.id : null,
      actorName: detailsObj.actorName || (user ? user.displayName || user.username : "Anonymous"),
      actorEmail: detailsObj.actorEmail || (user ? user.email || "" : ""),
      actorRole: detailsObj.actorRole || (user ? user.role || "unknown" : "anonymous"),
      category: detailsObj.category || "system",
      action: detailsObj.action || "system.event",
      severity: detailsObj.severity || "info",
      targetType: detailsObj.targetType || "",
      targetId: detailsObj.targetId || "",
      targetLabel: detailsObj.targetLabel || "",
      details: detailsObj.details || "",
      metadata: detailsObj.metadata || {},
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
      portal,
      httpMethod: req ? req.method : "",
      path: req ? req.originalUrl || req.path || "" : "",
    });

    if (sessionId && detailsObj.touchSession !== false) {
      await touchSession(sessionId, portal);
    }
  } catch (err) {
    console.error("[Audit] Failed to persist event:", err.message);
  }
}

function buildAuditWhere(filters) {
  const conditions = [];
  const params = [];

  if (filters.rangeDays && Number(filters.rangeDays) > 0) {
    params.push(Number(filters.rangeDays));
    conditions.push(`created_at >= CURRENT_TIMESTAMP - ($${params.length}::numeric * INTERVAL '1 day')`);
  }
  if (filters.category && filters.category !== "all") {
    params.push(filters.category);
    conditions.push(`category = $${params.length}`);
  }
  if (filters.action && filters.action !== "all") {
    params.push(filters.action);
    conditions.push(`action = $${params.length}`);
  }
  if (filters.actor && filters.actor !== "all") {
    params.push(filters.actor);
    conditions.push(`(actor_id = $${params.length} OR LOWER(actor_name) = LOWER($${params.length}))`);
  }
  if (filters.role && filters.role !== "all") {
    params.push(filters.role);
    conditions.push(`actor_role = $${params.length}`);
  }
  if (filters.severity && filters.severity !== "all") {
    params.push(filters.severity);
    conditions.push(`severity = $${params.length}`);
  }
  if (filters.ip && filters.ip !== "all") {
    params.push(filters.ip);
    conditions.push(`ip_address = $${params.length}`);
  }
  if (filters.sessionId) {
    params.push(filters.sessionId);
    conditions.push(`session_id = $${params.length}`);
  }
  if (filters.target && filters.target !== "all") {
    params.push(filters.target);
    conditions.push(`(target_type = $${params.length} OR target_id = $${params.length} OR target_label = $${params.length})`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    const p = `$${params.length}`;
    const clauses = [
      `actor_name ILIKE ${p}`,
      `actor_email ILIKE ${p}`,
      `actor_role ILIKE ${p}`,
      `category ILIKE ${p}`,
      `action ILIKE ${p}`,
      `severity ILIKE ${p}`,
      `target_type ILIKE ${p}`,
      `target_id ILIKE ${p}`,
      `target_label ILIKE ${p}`,
      `details ILIKE ${p}`,
      `ip_address ILIKE ${p}`,
      `portal ILIKE ${p}`,
      `path ILIKE ${p}`,
      `COALESCE(session_id, '') ILIKE ${p}`,
    ];
    const matchedActions = matchingActionsForSearch(filters.search);
    if (matchedActions.length > 0) {
      params.push(matchedActions);
      clauses.push(`action = ANY($${params.length}::text[])`);
    }
    conditions.push(`(${clauses.join(" OR ")})`);
  }

  return {
    whereSql: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
    params,
  };
}

async function queryAuditLogs(filters = {}) {
  const page = Math.max(1, Number.parseInt(filters.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(filters.limit || "25", 10) || 25));
  const offset = (page - 1) * limit;

  const { whereSql, params } = buildAuditWhere(filters);
  const listParams = [...params, limit, offset];

  const [rowsRes, countRes, summaryRes, sessionSummaryRes, actorsRes, actionsRes, ipsRes] = await Promise.all([
    pool.query(
      `SELECT id, session_id, actor_id, actor_name, actor_email, actor_role,
              category, action, severity, target_type, target_id, target_label,
              details, metadata, ip_address, user_agent, portal, http_method, path, created_at
       FROM audit_logs
       ${whereSql}
       ORDER BY created_at DESC, id DESC
       LIMIT $${params.length + 1}
       OFFSET $${params.length + 2}`,
      listParams
    ),
    pool.query(`SELECT COUNT(*)::INTEGER AS total FROM audit_logs ${whereSql}`, params),
    pool.query(
      `SELECT
         COUNT(*)::INTEGER AS total_events,
         COUNT(*) FILTER (WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours')::INTEGER AS events_24h,
         COUNT(*) FILTER (WHERE category = 'auth')::INTEGER AS auth_events,
         COUNT(*) FILTER (WHERE category IN ('ui', 'navigation'))::INTEGER AS ui_events,
         COUNT(*) FILTER (WHERE severity IN ('warning', 'critical'))::INTEGER AS security_alerts,
         COUNT(*) FILTER (WHERE severity = 'critical' OR action IN ('auth.login_failed', 'auth.login_locked'))::INTEGER AS critical_events,
         COUNT(DISTINCT NULLIF(ip_address, ''))::INTEGER AS unique_ips,
         COUNT(*) FILTER (WHERE actor_role = 'leadtech')::INTEGER AS lead_actions,
         COUNT(*) FILTER (WHERE actor_role = 'admin')::INTEGER AS admin_actions,
         COUNT(*) FILTER (WHERE actor_role = 'dev')::INTEGER AS dev_actions,
         COUNT(*) FILTER (WHERE actor_role = 'enduser')::INTEGER AS enduser_actions
       FROM audit_logs`
    ),
    pool.query(
      `SELECT
         COUNT(*)::INTEGER AS total_sessions,
         COUNT(*) FILTER (WHERE status = 'active' AND last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '12 hours')::INTEGER AS active_sessions,
         COUNT(*) FILTER (WHERE login_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours')::INTEGER AS logins_24h
       FROM user_sessions`
    ),
    pool.query(
      `SELECT DISTINCT COALESCE(NULLIF(actor_id, ''), actor_name) AS key, actor_name, actor_role
       FROM audit_logs
       WHERE actor_name <> ''
       ORDER BY actor_name ASC
       LIMIT 100`
    ),
    pool.query(
      `SELECT DISTINCT action, category
       FROM audit_logs
       ORDER BY action ASC
       LIMIT 100`
    ),
    pool.query(
      `SELECT DISTINCT ip_address
       FROM audit_logs
       WHERE ip_address <> ''
       ORDER BY ip_address ASC
       LIMIT 100`
    ),
  ]);

  const total = countRes.rows[0]?.total || 0;
  const s = summaryRes.rows[0] || {};
  const ss = sessionSummaryRes.rows[0] || {};

  return {
    events: rowsRes.rows.map(mapAuditRow),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary: {
      totalEvents: s.total_events || 0,
      events24h: s.events_24h || 0,
      authEvents: s.auth_events || 0,
      uiEvents: s.ui_events || 0,
      securityAlerts: s.security_alerts || 0,
      criticalEvents: s.critical_events || 0,
      uniqueIps: s.unique_ips || 0,
      leadActions: s.lead_actions || 0,
      adminActions: s.admin_actions || 0,
      devActions: s.dev_actions || 0,
      enduserActions: s.enduser_actions || 0,
      totalSessions: ss.total_sessions || 0,
      activeSessions: ss.active_sessions || 0,
      logins24h: ss.logins_24h || 0,
    },
    facets: {
      actors: actorsRes.rows.map((r) => ({ id: r.key, name: r.actor_name, role: r.actor_role })),
      actions: actionsRes.rows.map((r) => ({ action: r.action, category: r.category })),
      ips: ipsRes.rows.map((r) => r.ip_address),
    },
  };
}

async function exportAuditLogs(filters = {}) {
  const { whereSql, params } = buildAuditWhere(filters);
  const { rows } = await pool.query(
    `SELECT id, session_id, actor_name, actor_email, actor_role,
            category, action, severity, target_type, target_id, target_label,
            details, ip_address, portal, http_method, path, created_at
     FROM audit_logs
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT 2000`,
    params
  );
  return rows.map(mapAuditRow);
}

async function listSessions(filters = {}) {
  const page = Math.max(1, Number.parseInt(filters.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(filters.limit || "25", 10) || 25));
  const offset = (page - 1) * limit;

  const conditions = [];
  const params = [];

  if (filters.status && filters.status !== "all") {
    params.push(filters.status);
    conditions.push(`s.status = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(s.username ILIKE ${p} OR s.display_name ILIKE ${p} OR s.role ILIKE ${p} OR s.ip_address ILIKE ${p} OR s.id ILIKE ${p})`
    );
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const listParams = [...params, limit, offset];

  const [rowsRes, countRes] = await Promise.all([
    pool.query(
      `SELECT s.id, s.user_id, s.username, s.display_name, s.role, s.ip_address,
              s.user_agent, s.portal, s.status, s.login_at, s.last_seen_at, s.logout_at,
              COUNT(a.id)::INTEGER AS event_count
       FROM user_sessions s
       LEFT JOIN audit_logs a ON a.session_id = s.id
       ${whereSql}
       GROUP BY s.id
       ORDER BY s.login_at DESC
       LIMIT $${params.length + 1}
       OFFSET $${params.length + 2}`,
      listParams
    ),
    pool.query(`SELECT COUNT(*)::INTEGER AS total FROM user_sessions s ${whereSql}`, params),
  ]);

  const total = countRes.rows[0]?.total || 0;
  return {
    sessions: rowsRes.rows.map(mapSessionRow),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

module.exports = {
  ALLOWED_CATEGORIES,
  ALLOWED_SEVERITIES,
  createSession,
  touchSession,
  endSession,
  recordAuditEvent,
  recordAuditBatch,
  logAuditFromReq,
  queryAuditLogs,
  exportAuditLogs,
  listSessions,
};
