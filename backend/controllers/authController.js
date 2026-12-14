"use strict";

const { asyncHandler, formatTimestamp } = require("../global");
const { ROLE_HOME, readStore, sanitizeUser, verifyPassword } = require("../database/userStore");
const { issueToken } = require("../middleware/auth");

function getAuthStatus(_req, res) {
  res.status(200).json({ status: "ok", message: "Auth route is working" });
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

  if (!user) {
    return res.status(401).json({ error: "Invalid username or password." });
  }
  if (user.status === "disabled") {
    return res.status(403).json({ error: "This account has been disabled. Contact your Lead Tech admin." });
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: "Invalid username or password." });
  }

  res.status(200).json({
    user: sanitizeUser(user),
    token: issueToken(user),
    redirectUrl: ROLE_HOME[user.role] || ROLE_HOME.leadtech,
    signedInAt: formatTimestamp(),
  });
});

module.exports = { getAuthStatus, loginUser };

