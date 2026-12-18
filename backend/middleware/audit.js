"use strict";

/**
 * Automatic audit logging middleware.
 *
 * Logs every API request after the response completes, capturing who did what,
 * when, from where, and with what result. Runs before route handlers so that
 * res.on("finish") fires after req.user has been populated by auth middleware.
 *
 * Never throws into the response flow — a transient DB glitch cannot break
 * user operations.
 */

const { recordAuditEvent } = require("../database/auditStore");
const { getClientIp, getUserAgent, detectPortal } = require("../global");

// Paths to skip automatic audit logging (health checks, auth status polling,
// static assets, and the audit endpoints themselves to avoid recursion).
const SKIP_PATHS = new Set([
  "/health",
  "/ready",
  "/api/health",
  "/api/ready",
  "/api/auth/index",
  "/api/auth/status",
  "/login_routes/index",
  "/login_routes/status",
  "/favicon.ico",
]);

const AUDIT_LOG_PREFIX = "/api/audit";

// Only API calls are logged; pages and static files are not.
const API_PREFIXES = ["/api/", "/login_routes/"];

function isSkippablePath(path) {
  if (!API_PREFIXES.some((prefix) => path.startsWith(prefix))) return true;
  if (SKIP_PATHS.has(path)) return true;
  if (path.startsWith(AUDIT_LOG_PREFIX)) return true;
  // Skip static assets
  return /\.(css|js|png|jpg|jpeg|ico|svg|woff2?|ttf|eot)$/i.test(path);
}

async function autoAudit(req, res, next) {
  // Read the full path now: Express shortens req.path inside mounted routers,
  // so by "finish" it would read "/users" instead of "/api/settings/users".
  const path = String(req.originalUrl || req.url || "").split("?")[0];
  if (isSkippablePath(path)) return next();

  const start = Date.now();

  res.on("finish", async () => {
    try {
      const user = req.user || null;
      const sessionId = req.sessionId || null;
      const portal = detectPortal(req, user ? user.role : "");

      const action = `${req.method} ${path}`;
      const details = `${req.method} ${req.originalUrl} → ${res.statusCode}`;

      await recordAuditEvent({
        sessionId,
        actorId: user ? user.id : null,
        actorName: user ? user.displayName || user.username : "Anonymous",
        actorEmail: user ? user.email || "" : "",
        actorRole: user ? user.role || "anonymous" : "anonymous",
        category: "system",
        action,
        severity: res.statusCode >= 400 ? "warning" : "info",
        targetType: "api",
        targetId: "",
        targetLabel: req.originalUrl,
        details,
        metadata: {
          statusCode: res.statusCode,
          durationMs: Date.now() - start,
        },
        ipAddress: getClientIp(req),
        userAgent: getUserAgent(req),
        portal,
        httpMethod: req.method,
        path: req.originalUrl,
      });
    } catch (err) {
      // Never break the response because of audit logging
      console.error("[AutoAudit] Failed to persist event:", err.message);
    }
  });

  next();
}

module.exports = { autoAudit };