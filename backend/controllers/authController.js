"use strict";

const { asyncHandler, formatTimestamp } = require("../global");
const { ROLE_HOME, readStore, sanitizeUser, verifyPassword } = require("../database/userStore");
const { issueToken } = require("../middleware/auth");

const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 15 * 60 * 1000;
const loginAttempts = new Map(); // Map<username, { attempts, lockoutUntil }>

function getAuthStatus(_req, res) {
  res.status(200).json({ status: "ok", message: "Auth route is working" });
}

function sendLocked(res, lockoutUntil) {
  const retryAfter = Math.ceil((lockoutUntil - Date.now()) / 1000);
  res.set("Retry-After", String(retryAfter));
  return res.status(429).json({
    error: `Account locked. Please try again in ${Math.ceil(retryAfter / 60)} minute(s).`,
    retryAfter,
  });
}

const loginUser = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const identifier = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!identifier || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  const store = await readStore();
  const user = store.users.find(
    (u) => u.username.toLowerCase() === identifier || u.email.toLowerCase() === identifier
  );

  // Same counter whether they type the username or the email
  const key = user ? user.username.toLowerCase() : identifier;
  const now = Date.now();

  let record = loginAttempts.get(key);
  if (!record || (record.lockoutUntil && record.lockoutUntil <= now)) {
    record = { attempts: 0, lockoutUntil: 0 };
  }

  if (record.lockoutUntil > now) {
    const minutes = Math.ceil((record.lockoutUntil - now) / 60000);
    return res.status(429).json({ error: `Account locked. Please try again in ${minutes} minutes.` });
  }

  // Count the attempt BEFORE the slow password check
  record.attempts += 1;
  if (record.attempts >= MAX_ATTEMPTS) {
    record.lockoutUntil = now + LOCKOUT_MS;
  }
  loginAttempts.set(key, record);

  if (user && user.status === "disabled") {
    return res.status(403).json({ error: "This account has been disabled. Contact your Lead Tech admin." });
  }

  const valid = user && (await verifyPassword(password, user.passwordHash));
  if (!valid) {
    if (record.lockoutUntil) {
      return res.status(429).json({ error: "Account locked. Please try again in 15 minutes." });
    }
    return res.status(401).json({ error: "Invalid username or password." });
  }

  loginAttempts.delete(key);

  res.status(200).json({
    user: sanitizeUser(user),
    token: issueToken(user),
    redirectUrl: ROLE_HOME[user.role] || ROLE_HOME.leadtech,
    signedInAt: formatTimestamp(),
  });
});

module.exports = { getAuthStatus, loginUser };