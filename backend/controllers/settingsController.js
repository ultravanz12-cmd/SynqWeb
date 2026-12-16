"use strict";

const crypto = require("crypto");
const { asyncHandler, formatTimestamp, isValidEmail, validatePasswordStrength } = require("../global");
const {
  ROLES,
  ROLE_LABELS,
  ROLE_MODULE_SETS,
  getDefaultModulesForUser,
  hashPassword,
  readStore,
  sanitizeUser,
  writeStore,
} = require("../database/userStore");
const { readWorkspaceStore, writeWorkspaceStore } = require("../database/workspaceStore");
const { logAuditFromReq } = require("../database/auditStore");

// Module checkboxes only apply to the Lead Tech portal. Developer and End User
// portals have fixed modules, so anything else sent for them falls back to the
// role's defaults.
function normalizeAllowedModules(rawModules, fallbackUser) {
  const roleModules = ROLE_MODULE_SETS[fallbackUser && fallbackUser.role] || ROLE_MODULE_SETS.leadtech;
  if (!Array.isArray(rawModules) || rawModules.length === 0) {
    return getDefaultModulesForUser(fallbackUser);
  }
  const filtered = rawModules
    .map((m) => String(m || "").trim())
    .filter((m) => roleModules.has(m));
  return filtered.length > 0 ? Array.from(new Set(filtered)) : getDefaultModulesForUser(fallbackUser);
}

const VALID_ROLES = new Set(ROLES);
const VALID_STATUSES = new Set(["active", "disabled"]);
const ROLE_ERROR = "Role must be 'leadtech', 'dev' or 'enduser'.";

const listUsers = asyncHandler(async (req, res) => {
  const store = await readStore();
  const search = String(req.query.search || "").trim().toLowerCase();
  const roleFilter = String(req.query.role || "").trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(req.query.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || "50", 10) || 50));

  const filtered = store.users.filter((user) => {
    if (roleFilter && roleFilter !== "all" && user.role !== roleFilter) {
      return false;
    }
    if (!search) return true;
    return (
      user.username.toLowerCase().includes(search) ||
      user.email.toLowerCase().includes(search) ||
      user.displayName.toLowerCase().includes(search) ||
      (user.specialty || "").toLowerCase().includes(search)
    );
  });

  const total = filtered.length;
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit).map(sanitizeUser);

  res.status(200).json({
    users: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const createUser = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const username = String(body.username || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const displayName = String(body.displayName || "").trim();
  const role = String(body.role || "dev").trim().toLowerCase();
  const roleLabel = String(body.roleLabel || ROLE_LABELS[role] || "Developer").trim();
  const specialty = role === "enduser" ? "" : String(body.specialty || "Fullstack").trim();
  const status = VALID_STATUSES.has(String(body.status || "active").toLowerCase())
    ? String(body.status || "active").toLowerCase()
    : "active";
  const password = String(body.password || "");

  if (!username || !email || !displayName) {
    return res.status(400).json({ error: "Username, email, and display name are required." });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  if (!VALID_ROLES.has(role)) {
    return res.status(400).json({ error: ROLE_ERROR });
  }

  const store = await readStore();
  const pwdError = validatePasswordStrength(password, Boolean(store.settings.requireStrongPasswords));
  if (pwdError) {
    return res.status(400).json({ error: pwdError });
  }

  const duplicate = store.users.find(
    (u) =>
      u.username.toLowerCase() === username.toLowerCase() ||
      u.email.toLowerCase() === email
  );
  if (duplicate) {
    return res.status(409).json({ error: "A user with that username or email already exists." });
  }

  const now = formatTimestamp();
  const baseUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    username,
    email,
    displayName,
    role,
    roleLabel,
    specialty,
    status,
    isMain: false,
  };
  const newUser = {
    ...baseUser,
    allowedModules: normalizeAllowedModules(body.allowedModules, baseUser),
    passwordHash: await hashPassword(password),
    createdAt: now,
    updatedAt: now,
  };

  store.users.unshift(newUser);
  await writeStore(store);

  await logAuditFromReq(req, {
    category: "account",
    action: "account.created",
    severity: "info",
    targetType: "user",
    targetId: newUser.id,
    targetLabel: `${newUser.displayName} (${newUser.email})`,
    details: `Created ${newUser.roleLabel} account "${newUser.username}" (${newUser.email}).`,
    metadata: { userId: newUser.id, role: newUser.role, status: newUser.status },
  });

  // Automatically add new developer accounts to the Dev Team
  if (role === "dev") {
    try {
      const workspace = await readWorkspaceStore();
      const alreadyOnTeam = workspace.teamProfiles.some((p) => p.userId === newUser.id);
      if (!alreadyOnTeam) {
        const capacity = body.capacity !== undefined ? Number.parseInt(body.capacity, 10) : 5;
        workspace.teamProfiles.push({
          userId: newUser.id,
          capacity: Number.isNaN(capacity) || capacity < 1 ? 5 : capacity,
          availability: "available",
          availabilityNote: "",
          addedBy: req.user ? req.user.displayName : "",
          joinedAt: now,
          updatedAt: now,
        });
        await writeWorkspaceStore(workspace);

        await logAuditFromReq(req, {
          category: "team",
          action: "team.developer_created",
          severity: "info",
          targetType: "user",
          targetId: newUser.id,
          targetLabel: `${newUser.displayName} (${newUser.email})`,
          details: `Added new developer "${newUser.username}" to the Dev Team (capacity ${workspace.teamProfiles[workspace.teamProfiles.length - 1].capacity}).`,
          metadata: { userId: newUser.id, role: newUser.role },
        });
      }
    } catch (err) {
      console.error("[Settings] Failed to add new dev to team:", err.message);
      // Do not fail user creation if team membership could not be added
    }
  }

  res.status(201).json({ user: sanitizeUser(newUser) });
});

const updateUser = asyncHandler(async (req, res) => {
  const userId = String(req.params.id || "").trim();
  const body = req.body || {};
  const store = await readStore();
  const idx = store.users.findIndex((u) => u.id === userId);

  if (idx === -1) {
    return res.status(404).json({ error: "User account not found." });
  }

  const existing = store.users[idx];
  const nextUsername = body.username !== undefined ? String(body.username).trim() : existing.username;
  const nextEmail = body.email !== undefined ? String(body.email).trim().toLowerCase() : existing.email;
  const nextDisplayName = body.displayName !== undefined ? String(body.displayName).trim() : existing.displayName;
  const nextRole = body.role !== undefined ? String(body.role).trim().toLowerCase() : existing.role;
  const nextRoleLabel = body.roleLabel !== undefined ? String(body.roleLabel).trim() : existing.roleLabel;
  const nextSpecialty = body.specialty !== undefined ? String(body.specialty).trim() : existing.specialty;
  const nextStatus = body.status !== undefined ? String(body.status).trim().toLowerCase() : existing.status;

  if (!nextUsername || !nextEmail || !nextDisplayName) {
    return res.status(400).json({ error: "Username, email, and display name cannot be empty." });
  }
  if (!isValidEmail(nextEmail)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  if (!VALID_ROLES.has(nextRole)) {
    return res.status(400).json({ error: ROLE_ERROR });
  }
  if (existing.isMain && nextRole !== "leadtech") {
    return res.status(400).json({ error: "The primary admin account must stay a Lead Tech." });
  }
  if (!VALID_STATUSES.has(nextStatus)) {
    return res.status(400).json({ error: "Status must be 'active' or 'disabled'." });
  }
  if (existing.isMain && nextStatus === "disabled") {
    return res.status(400).json({ error: "The primary admin account cannot be disabled." });
  }

  const duplicate = store.users.find(
    (u) =>
      u.id !== userId &&
      (u.username.toLowerCase() === nextUsername.toLowerCase() ||
        u.email.toLowerCase() === nextEmail)
  );
  if (duplicate) {
    return res.status(409).json({ error: "Another account already uses that username or email." });
  }

  let nextPasswordHash = existing.passwordHash;
  if (body.password) {
    const pwdError = validatePasswordStrength(String(body.password), Boolean(store.settings.requireStrongPasswords));
    if (pwdError) {
      return res.status(400).json({ error: pwdError });
    }
    nextPasswordHash = await hashPassword(String(body.password));
  }

  const updated = {
    ...existing,
    username: nextUsername,
    email: nextEmail,
    displayName: nextDisplayName,
    role: nextRole,
    roleLabel: nextRoleLabel || ROLE_LABELS[nextRole] || "Developer",
    specialty: nextRole === "enduser" ? "" : nextSpecialty || "Fullstack",
    status: nextStatus,
    allowedModules: normalizeAllowedModules(
      body.allowedModules !== undefined ? body.allowedModules : existing.allowedModules,
      { ...existing, role: nextRole, roleLabel: nextRoleLabel }
    ),
    passwordHash: nextPasswordHash,
    updatedAt: formatTimestamp(),
  };

  store.users[idx] = updated;
  await writeStore(store);

  const disabledNow = existing.status !== "disabled" && updated.status === "disabled";
  await logAuditFromReq(req, {
    category: "account",
    action: disabledNow ? "account.disabled" : "account.updated",
    severity: disabledNow ? "warning" : "info",
    targetType: "user",
    targetId: updated.id,
    targetLabel: `${updated.displayName} (${updated.email})`,
    details: disabledNow
      ? `Disabled account "${updated.username}" (${updated.email}).`
      : `Updated account "${updated.username}" (role=${updated.role}, status=${updated.status}${body.password ? ", password changed" : ""}).`,
    metadata: { userId: updated.id, role: updated.role, status: updated.status, passwordChanged: Boolean(body.password) },
  });

  res.status(200).json({ user: sanitizeUser(updated) });
});

const deleteUser = asyncHandler(async (req, res) => {
  const userId = String(req.params.id || "").trim();
  const store = await readStore();
  const idx = store.users.findIndex((u) => u.id === userId);

  if (idx === -1) {
    return res.status(404).json({ error: "User account not found." });
  }
  if (store.users[idx].isMain) {
    return res.status(400).json({ error: "The primary admin account cannot be removed." });
  }
  if (store.users[idx].role === "dev") {
    const workspace = await readWorkspaceStore();
    const active = workspace.tickets.filter(
      (t) => t.assigneeId === userId && (t.status === "assigned" || t.status === "in_progress")
    ).length;
    if (active > 0) {
      return res.status(409).json({
        error: `This developer still has ${active} active ticket${active === 1 ? "" : "s"}. Reassign them in Tickets first.`,
      });
    }
  }

  const [removed] = store.users.splice(idx, 1);
  await writeStore(store);

  await logAuditFromReq(req, {
    category: "account",
    action: "account.deleted",
    severity: "critical",
    targetType: "user",
    targetId: removed.id,
    targetLabel: `${removed.displayName} (${removed.email})`,
    details: `Permanently deleted user account "${removed.username}" (${removed.email}, role=${removed.role}).`,
    metadata: { deletedId: removed.id, username: removed.username, role: removed.role },
  });

  res.status(200).json({ deletedId: removed.id });
});

const getAppSettings = asyncHandler(async (_req, res) => {
  const store = await readStore();
  res.status(200).json({ settings: store.settings });
});

const updateAppSettings = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const store = await readStore();
  const current = store.settings;

  const appName = body.appName !== undefined ? String(body.appName).trim() : current.appName;
  const defaultSlaHours =
    body.defaultSlaHours !== undefined
      ? Number.parseInt(body.defaultSlaHours, 10)
      : current.defaultSlaHours;
  const sessionTimeoutMinutes =
    body.sessionTimeoutMinutes !== undefined
      ? Number.parseInt(body.sessionTimeoutMinutes, 10)
      : current.sessionTimeoutMinutes;

  if (!appName) {
    return res.status(400).json({ error: "Application name is required." });
  }
  if (Number.isNaN(defaultSlaHours) || defaultSlaHours < 1 || defaultSlaHours > 168) {
    return res.status(400).json({ error: "Default SLA hours must be between 1 and 168." });
  }
  if (Number.isNaN(sessionTimeoutMinutes) || sessionTimeoutMinutes < 5 || sessionTimeoutMinutes > 1440) {
    return res.status(400).json({ error: "Session timeout must be between 5 and 1440 minutes." });
  }

  store.settings = {
    appName,
    defaultSlaHours,
    sessionTimeoutMinutes,
    requireStrongPasswords:
      body.requireStrongPasswords !== undefined
        ? Boolean(body.requireStrongPasswords)
        : current.requireStrongPasswords,
    allowSelfRegistration:
      body.allowSelfRegistration !== undefined
        ? Boolean(body.allowSelfRegistration)
        : current.allowSelfRegistration,
    maintenanceMode:
      body.maintenanceMode !== undefined
        ? Boolean(body.maintenanceMode)
        : current.maintenanceMode,
    updatedAt: formatTimestamp(),
  };

  await writeStore(store);

  await logAuditFromReq(req, {
    category: "settings",
    action: "settings.updated",
    severity: store.settings.maintenanceMode !== current.maintenanceMode ? "warning" : "info",
    targetType: "settings",
    targetId: "app_settings",
    targetLabel: store.settings.appName,
    details: `Updated application settings (SLA=${defaultSlaHours}h, timeout=${sessionTimeoutMinutes}m, strongPasswords=${store.settings.requireStrongPasswords}, maintenance=${store.settings.maintenanceMode}).`,
    metadata: {
      defaultSlaHours,
      sessionTimeoutMinutes,
      requireStrongPasswords: store.settings.requireStrongPasswords,
      allowSelfRegistration: store.settings.allowSelfRegistration,
      maintenanceMode: store.settings.maintenanceMode,
    },
  });

  res.status(200).json({ settings: store.settings });
});

module.exports = {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getAppSettings,
  updateAppSettings,
};

