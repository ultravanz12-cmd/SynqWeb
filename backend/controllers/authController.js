"use strict";

const crypto = require("crypto");
const { asyncHandler, formatTimestamp, getClientIp, getUserAgent, validateAvatarUrl } = require("../global");
const { ROLE_HOME, readStore, writeStore, sanitizeUser, verifyPassword, hashPassword } = require("../database/userStore");
const { createSession, endSession, logAuditFromReq } = require("../database/auditStore");
const { getDeveloperProfile } = require("../database/developerPortfolioStore");
const { issueToken } = require("../middleware/auth");

const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 15 * 60 * 1000;
const IS_DEV = process.env.NODE_ENV !== "production";
const loginAttempts = new Map(); // Map<username, { attempts, lockoutUntil }>

function getAuthStatus(_req, res) {
  res.status(200).json({ status: "ok", message: "Auth route is working" });
}

function sendLocked(res, lockoutUntil) {
  const retryAfter = Math.max(1, Math.ceil((lockoutUntil - Date.now()) / 1000));
  res.set("Retry-After", String(retryAfter));
  return res.status(429).json({
    error: `Account locked. Please try again in ${Math.ceil(retryAfter / 60)} minute(s).`,
    retryAfter,
  });
}

// The account as the portals keep it for the session. A Developer's photo and
// whether their profile setup is done come from developer_portfolio_profiles.
async function toSessionUser(user) {
  const account = sanitizeUser(user);
  if (user.role !== "dev") return account;
  const setup = await getDeveloperProfile(user.id);
  return {
    ...account,
    avatarUrl: setup ? setup.avatarUrl : "",
    profileCompletedAt: setup ? setup.completedAt : null,
  };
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

  // In development, skip attempt tracking and lockout entirely
  let record = IS_DEV ? { attempts: 0, lockoutUntil: 0 } : loginAttempts.get(key);
  if (!record || (record.lockoutUntil && record.lockoutUntil <= now)) {
    record = { attempts: 0, lockoutUntil: 0 };
  }

  if (!IS_DEV && record.lockoutUntil > now) {
    await logAuditFromReq(req, {
      actor: user || null,
      actorName: user ? user.displayName : identifier,
      actorEmail: user ? user.email : identifier.includes("@") ? identifier : "",
      actorRole: user ? user.role : "anonymous",
      category: "auth",
      action: "auth.login_locked",
      severity: "critical",
      targetType: "account",
      targetId: user ? user.id : identifier,
      targetLabel: user ? user.username : identifier,
      details: `Blocked login attempt while account "${key}" is temporarily locked.`,
      portal: "login",
      touchSession: false,
    });
    return sendLocked(res, record.lockoutUntil);
  }

  // Count the attempt BEFORE the slow password check
  if (!IS_DEV) {
    record.attempts += 1;
    if (record.attempts >= MAX_ATTEMPTS) {
      record.lockoutUntil = now + LOCKOUT_MS;
    }
    loginAttempts.set(key, record);
  }

  if (user && user.status === "disabled") {
    await logAuditFromReq(req, {
      actor: user,
      category: "auth",
      action: "auth.login_disabled",
      severity: "warning",
      targetType: "account",
      targetId: user.id,
      targetLabel: user.username,
      details: `Disabled account "${user.username}" attempted to sign in.`,
      portal: "login",
      touchSession: false,
    });
    return res.status(403).json({ error: "This account has been disabled. Contact your administrator." });
  }

  const valid = user && (await verifyPassword(password, user.passwordHash));
  if (!valid) {
    const lockedNow = Boolean(record.lockoutUntil);
    await logAuditFromReq(req, {
      actor: user || null,
      actorName: user ? user.displayName : identifier,
      actorEmail: user ? user.email : identifier.includes("@") ? identifier : "",
      actorRole: user ? user.role : "anonymous",
      category: "auth",
      action: lockedNow ? "auth.login_locked" : "auth.login_failed",
      severity: lockedNow ? "critical" : "warning",
      targetType: "account",
      targetId: user ? user.id : identifier,
      targetLabel: user ? user.username : identifier,
      details: lockedNow
        ? `Account "${key}" locked for 15 minutes after ${MAX_ATTEMPTS} failed sign-in attempts.`
        : `Failed sign-in attempt (${record.attempts}/${MAX_ATTEMPTS}) for "${identifier}".`,
      metadata: { attempts: record.attempts, maxAttempts: MAX_ATTEMPTS },
      portal: "login",
      touchSession: false,
    });

    if (lockedNow) {
      return sendLocked(res, record.lockoutUntil);
    }
    return res.status(401).json({ error: "Invalid username or password." });
  }

  loginAttempts.delete(key);

  const sessionId = `ses-${crypto.randomUUID().slice(0, 12)}`;
  const ipAddress = getClientIp(req);
  const userAgent = getUserAgent(req);
  const portal = user.role || "leadtech";

  try {
    await createSession({
      id: sessionId,
      userId: user.id,
      username: user.username,
      displayName: user.displayName || user.username,
      role: user.role,
      ipAddress,
      userAgent,
      portal,
    });
  } catch (err) {
    console.error("[Auth] Failed to record user session:", err.message);
  }

  await logAuditFromReq(req, {
    actor: user,
    sessionId,
    category: "auth",
    action: "auth.login",
    severity: "info",
    targetType: "session",
    targetId: sessionId,
    targetLabel: `${user.username} (${user.roleLabel || user.role})`,
    details: `${user.displayName} signed in to the ${user.roleLabel || user.role} portal from ${ipAddress}.`,
    metadata: { sessionId, role: user.role, roleLabel: user.roleLabel || user.role },
    portal,
    touchSession: false,
  });

  res.status(200).json({
    user: await toSessionUser(user),
    sessionId,
    token: issueToken(user, sessionId),
    redirectUrl: ROLE_HOME[user.role] || ROLE_HOME.leadtech,
    signedInAt: formatTimestamp(),
  });
});

const logoutUser = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const sessionId = req.sessionId || (typeof body.sessionId === "string" ? body.sessionId.trim().slice(0, 64) : "");
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 80) : "manual";

  let closedSession = null;
  if (sessionId) {
    try {
      closedSession = await endSession(sessionId, "logged_out");
    } catch (err) {
      console.error("[Auth] Failed to close session:", err.message);
    }
  }

  const actor = req.user || (closedSession
    ? {
        id: closedSession.userId || null,
        username: closedSession.username,
        displayName: closedSession.displayName,
        email: "",
        role: closedSession.role,
      }
    : null);

  if (actor || sessionId) {
    const duration = closedSession ? `${closedSession.durationSeconds}s` : "unknown duration";
    await logAuditFromReq(req, {
      actor,
      sessionId: sessionId || null,
      category: "auth",
      action: "auth.logout",
      severity: "info",
      targetType: "session",
      targetId: sessionId || "session",
      targetLabel: actor ? `${actor.username} (${actor.role})` : sessionId,
      details: `${actor ? actor.displayName : "User"} signed out (${reason}; session lasted ${duration}).`,
      metadata: {
        sessionId: sessionId || "",
        reason,
        durationSeconds: closedSession ? closedSession.durationSeconds : null,
      },
      portal: actor ? actor.role : "api",
      touchSession: false,
    });
  }

  res.status(200).json({ status: "signed_out", sessionId: sessionId || null });
});

// PATCH /api/auth/profile  (any signed-in user updates their own display name / avatar / password)
const updateProfile = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const displayName = String(body.displayName || "").trim();
  const currentPassword = String(body.currentPassword || "");
  const newPassword = String(body.newPassword || "");
  const hasAvatar = Object.prototype.hasOwnProperty.call(body, "avatarUrl");
  const avatarUrl = hasAvatar ? String(body.avatarUrl || "").trim() : null;

  const fieldErrors = {};
  if (!displayName) fieldErrors.displayName = "Display name is required.";
  else if (displayName.length > 80) fieldErrors.displayName = "Keep display name to 80 characters or fewer.";

  const avatarError = validateAvatarUrl(avatarUrl);
  if (avatarError) fieldErrors.avatarUrl = avatarError;
  else if (avatarUrl && req.user.role === "dev") {
    fieldErrors.avatarUrl = "Change your photo in the Dev Portal, under Profile & Availability.";
  }

  if (newPassword) {
    if (!currentPassword) fieldErrors.currentPassword = "Enter your current password to change it.";
    if (newPassword.length < 6) fieldErrors.newPassword = "New password must be at least 6 characters.";
  }

  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }

  const store = await readStore();
  const user = store.users.find((u) => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ error: "Account not found." });
  }

  if (newPassword) {
    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      return res.status(400).json({
        error: "Current password is incorrect.",
        fieldErrors: { currentPassword: "Current password is incorrect." },
      });
    }
    user.passwordHash = await hashPassword(newPassword);
  }

  user.displayName = displayName;
  if (hasAvatar) user.avatarUrl = avatarUrl;
  user.updatedAt = formatTimestamp();
  await writeStore(store);

  await logAuditFromReq(req, {
    actor: user,
    category: "auth",
    action: "auth.profile_updated",
    severity: "info",
    targetType: "account",
    targetId: user.id,
    targetLabel: `${user.username} (${user.role})`,
    details: `${user.displayName} updated their profile${newPassword ? " and password" : ""}.`,
  });

  res.status(200).json({ user: sanitizeUser(user) });
});

module.exports = { getAuthStatus, loginUser, logoutUser, updateProfile };
