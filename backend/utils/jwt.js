const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const config = require("../config/auth");

const BEARER_PREFIX = "Bearer ";

/**
 * Build the JWT claims for a user. Keep this payload small: it travels on
 * every request. Role is included so guards can authorize without a DB hit.
 */
function buildClaims(user) {
  return {
    sub: String(user.id),
    username: user.username,
    role: user.role,
  };
}

/**
 * Sign a short-lived access token.
 * @param {{ id: string|number, username: string, role: string }} user
 * @returns {{ token: string, jti: string, expiresAt: number }}
 */
function signAccessToken(user) {
  const jti = crypto.randomUUID();
  const token = jwt.sign(buildClaims(user), config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    jwtid: jti,
  });

  const decoded = jwt.decode(token);
  return {
    token,
    jti,
    // decoded.exp is in seconds; convert to milliseconds for store math.
    expiresAt: decoded.exp * 1000,
  };
}

/**
 * Verify signature, expiry, issuer and audience.
 * Throws jsonwebtoken errors (TokenExpiredError, JsonWebTokenError, ...).
 * @param {string} token
 * @returns {import("jsonwebtoken").JwtPayload}
 */
function verifyAccessToken(token) {
  return jwt.verify(token, config.jwt.secret, {
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
  });
}

/**
 * Read a token without verifying it (used only for logout/revocation).
 * @param {string} token
 * @returns {import("jsonwebtoken").JwtPayload | null}
 */
function decodeAccessToken(token) {
  const decoded = jwt.decode(token);
  return decoded && typeof decoded === "object" ? decoded : null;
}

/**
 * Pull the access token from the request.
 * The Authorization header takes precedence over the cookie so API clients
 * can act as a different identity than the browser session if needed.
 * @param {import("express").Request} req
 * @returns {{ token: string|null, source: "header"|"cookie"|null }}
 */
function getAccessToken(req) {
  const header = req.headers.authorization;
  if (typeof header === "string" && header.startsWith(BEARER_PREFIX)) {
    const token = header.slice(BEARER_PREFIX.length).trim();
    if (token) return { token, source: "header" };
  }

  const cookieToken = req.cookies?.[config.jwt.cookieName];
  if (typeof cookieToken === "string" && cookieToken) {
    return { token: cookieToken, source: "cookie" };
  }

  return { token: null, source: null };
}

/** Cookie options shared by set and clear. */
function authCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction(),
    path: "/",
  };
}

/**
 * Set the access token as an httpOnly cookie so browser clients never expose
 * it to JavaScript. The same token is also returned in the login response
 * body for non-browser clients.
 * @param {import("express").Response} res
 * @param {string} token
 * @param {number} expiresAt
 */
function setAuthCookie(res, token, expiresAt) {
  res.cookie(config.jwt.cookieName, token, {
    ...authCookieOptions(),
    maxAge: Math.max(0, expiresAt - Date.now()),
  });
}

/** @param {import("express").Response} res */
function clearAuthCookie(res) {
  res.clearCookie(config.jwt.cookieName, authCookieOptions());
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  decodeAccessToken,
  getAccessToken,
  setAuthCookie,
  clearAuthCookie,
};
