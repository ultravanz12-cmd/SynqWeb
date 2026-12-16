"use strict";

/**
 * Signed login tokens and role checks for the ticket and Dev Team APIs.
 *
 * A token is "<payload>.<signature>": the payload is base64url JSON
 * { sub, role, exp } and the signature is an HMAC-SHA256 of it with
 * config.tokenSecret. Nothing is kept in memory, so any app instance behind a
 * load balancer can verify any token.
 *
 * Each request also re-reads the account, so a disabled account or a changed
 * role stops working at once instead of when the token expires.
 */

const crypto = require("crypto");
const config = require("../config/env");
const { readStore, sanitizeUser, isAdminUser } = require("../database/userStore");

const TOKEN_TTL_MS = config.tokenTtlHours * 60 * 60 * 1000;

function sign(payloadPart) {
  return crypto.createHmac("sha256", config.tokenSecret).update(payloadPart).digest("base64url");
}

function issueToken(user, sessionId = null) {
  const payload = { sub: user.id, role: user.role, exp: Date.now() + TOKEN_TTL_MS };
  if (sessionId) payload.sid = sessionId;
  const payloadPart = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${payloadPart}.${sign(payloadPart)}`;
}

function verifyToken(token) {
  if (typeof token !== "string") return null;
  const [payloadPart, signature, extra] = token.split(".");
  if (!payloadPart || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(payloadPart));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;

  try {
    const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
    if (!payload || typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function readBearer(req) {
  const header = req.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : "";
}

function unauthorized(res) {
  return res.status(401).json({ error: "Your session has expired. Please sign in again." });
}

/**
 * requireAuth()                  any signed-in account
 * requireAuth("leadtech")        only these roles
 * Sets req.user (public fields only) for the controller.
 */
function requireAuth(...roles) {
  const allowed = new Set(roles);
  return function authGuard(req, res, next) {
    const payload = verifyToken(readBearer(req));
    if (!payload) return unauthorized(res);

    readStore()
      .then((store) => {
        const user = store.users.find((u) => u.id === payload.sub);
        if (!user || user.status !== "active" || user.role !== payload.role) {
          return unauthorized(res);
        }
        if (allowed.size > 0 && !allowed.has(user.role)) {
          return res.status(403).json({ error: "Your account type cannot do this." });
        }
        const safe = sanitizeUser(user);
        // App Settings access: the Admin, or a Lead Tech the Admin granted it to
        const canManageSettings =
          isAdminUser(user) || (user.role === "leadtech" && safe.allowedModules.includes("settings"));
        req.user = { ...safe, isAdmin: canManageSettings };
        req.sessionId = typeof payload.sid === "string" ? payload.sid : null;
        return next();
      })
      .catch(next);
  };
}

/**
 * Populates req.user and req.sessionId when a valid Bearer token is present,
 * without blocking requests that don't carry one. Useful for audit attribution.
 */
function attachOptionalAuth(req, _res, next) {
  const token = readBearer(req);
  if (!token) return next();
  const payload = verifyToken(token);
  if (!payload) return next();

  readStore()
    .then((store) => {
      const user = store.users.find((u) => u.id === payload.sub);
      if (user && user.status === "active" && user.role === payload.role) {
        const safe = sanitizeUser(user);
        const canManageSettings =
          isAdminUser(user) || (user.role === "leadtech" && safe.allowedModules.includes("settings"));
        req.user = { ...safe, isAdmin: canManageSettings };
        req.sessionId = typeof payload.sid === "string" ? payload.sid : null;
      }
      return next();
    })
    .catch(() => next());
}

// Use after requireAuth(): narrows a route to some roles without re-reading the account.
function allowRoles(...roles) {
  const allowed = new Set(roles);
  return function roleGuard(req, res, next) {
    if (req.user && allowed.has(req.user.role)) return next();
    return res.status(403).json({ error: "Your account type cannot do this." });
  };
}

// Use after requireAuth("leadtech"): only accounts with App Settings access.
function requireAdmin(req, res, next) {
  if (req.user && req.user.isAdmin) return next();
  return res.status(403).json({ error: "Only an Admin (App Settings access) can do this." });
}

module.exports = { issueToken, verifyToken, requireAuth, attachOptionalAuth, allowRoles, requireAdmin };
