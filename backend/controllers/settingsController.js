"use strict";

const crypto = require("crypto");
const { asyncHandler, formatTimestamp, isValidEmail, validatePasswordStrength } = require("../global");
const {
  ROLES,
  ROLE_LABELS,
  ROLE_MODULE_SETS,
  ROLE_DEFAULT_MODULES,
  hashPassword,
  readStore,
  sanitizeUser,
  writeStore,
  managedRolesFor,
  creatableRolesFor,
  visibleRolesFor,
  canManageAccount,
} = require("../database/userStore");
const { readWorkspaceStore, writeWorkspaceStore } = require("../database/workspaceStore");
const { logAuditFromReq } = require("../database/auditStore");

/**
 * User accounts (App Settings > Accounts, and End User Accounts in the
 * Developer portal).
 *
 *   Super Admin (leadtech)  sees every account; creates and manages Admin,
 *                           Developer and End User accounts (the main Super
 *                           Admin also manages the other Super Admins)
 *   Admin                   sees, creates and manages Developer and End User
 *                           accounts
 *   Developer               sees and creates End User accounts only; editing,
 *                           disabling and removing them stays with the staff
 *                           (the routes keep PATCH and DELETE staff-only)
 *
 * Nobody changes their own role, status or modules here; they can still update
 * their own name, username, email and password.
 */

const VALID_ROLES = new Set(ROLES);
const VALID_STATUSES = new Set(["active", "disabled"]);

// Module checkboxes apply to Admin accounts only. An empty list means "the
// role's modules", so accounts follow later changes to the defaults.
function normalizeAllowedModules(rawModules, role) {
  if (role !== "admin" || !Array.isArray(rawModules)) return [];
  const allowed = ROLE_MODULE_SETS.admin;
  const picked = new Set(rawModules.map((m) => String(m || "").trim()).filter((m) => allowed.has(m)));
  const ordered = ROLE_DEFAULT_MODULES.admin.filter((m) => picked.has(m));
  return ordered.length === ROLE_DEFAULT_MODULES.admin.length ? [] : ordered;
}

// Only developers keep a specialty
function specialtyFor(role, value) {
  return role === "dev" ? String(value || "").trim() || "Fullstack" : "";
}

function roleList(roles) {
  return roles.map((r) => ROLE_LABELS[r]).join(" and ");
}

function forbidden(res, message) {
  return res.status(403).json({ error: message });
}

function toListItem(actor, user) {
  return { ...sanitizeUser(user), canManage: canManageAccount(actor, user), isSelf: actor.id === user.id };
}

const listUsers = asyncHandler(async (req, res) => {
  const actor = req.user;
  const visible = new Set(visibleRolesFor(actor));
  const store = await readStore();
  const search = String(req.query.search || "").trim().toLowerCase();
  const roleFilter = String(req.query.role || "").trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(req.query.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || "50", 10) || 50));

  const filtered = store.users.filter((user) => {
    if (!visible.has(user.role)) return false;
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
  const items = filtered.slice(start, start + limit).map((user) => toListItem(actor, user));

  res.status(200).json({
    users: items,
    visibleRoles: [...visible],
    managedRoles: managedRolesFor(actor),
    creatableRoles: creatableRolesFor(actor),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const createUser = asyncHandler(async (req, res) => {
  const actor = req.user;
  const creatable = creatableRolesFor(actor);
  const body = req.body || {};
  const username = String(body.username || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const displayName = String(body.displayName || "").trim();
  const role = String(body.role || creatable[0] || "").trim().toLowerCase();
  const roleLabel = String(body.roleLabel || ROLE_LABELS[role] || "").trim();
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
    return res.status(400).json({ error: `Role must be one of: ${ROLES.join(", ")}.` });
  }
  if (!creatable.includes(role)) {
    return forbidden(res, `As ${ROLE_LABELS[actor.role]} you can create ${roleList(creatable)} accounts only.`);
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
  const newUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    username,
    email,
    displayName,
    role,
    roleLabel: roleLabel || ROLE_LABELS[role],
    specialty: specialtyFor(role, body.specialty),
    status,
    isMain: false,
    allowedModules: normalizeAllowedModules(body.allowedModules, role),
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

  res.status(201).json({ user: toListItem(actor, newUser) });
});

const updateUser = asyncHandler(async (req, res) => {
  const actor = req.user;
  const userId = String(req.params.id || "").trim();
  const body = req.body || {};
  const store = await readStore();
  const idx = store.users.findIndex((u) => u.id === userId);

  if (idx === -1 || !visibleRolesFor(actor).includes(store.users[idx].role)) {
    return res.status(404).json({ error: "User account not found." });
  }

  const existing = store.users[idx];
  const isSelf = existing.id === actor.id;
  if (!isSelf && !canManageAccount(actor, existing)) {
    return forbidden(res, `As ${ROLE_LABELS[actor.role]} you can change ${roleList(managedRolesFor(actor))} accounts only.`);
  }

  const nextUsername = body.username !== undefined ? String(body.username).trim() : existing.username;
  const nextEmail = body.email !== undefined ? String(body.email).trim().toLowerCase() : existing.email;
  const nextDisplayName = body.displayName !== undefined ? String(body.displayName).trim() : existing.displayName;
  const nextRole = body.role !== undefined ? String(body.role).trim().toLowerCase() : existing.role;
  const nextRoleLabel = body.roleLabel !== undefined ? String(body.roleLabel).trim() : existing.roleLabel;
  const nextStatus = body.status !== undefined ? String(body.status).trim().toLowerCase() : existing.status;

  if (!nextUsername || !nextEmail || !nextDisplayName) {
    return res.status(400).json({ error: "Username, email, and display name cannot be empty." });
  }
  if (!isValidEmail(nextEmail)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  if (!VALID_ROLES.has(nextRole)) {
    return res.status(400).json({ error: `Role must be one of: ${ROLES.join(", ")}.` });
  }
  if (!VALID_STATUSES.has(nextStatus)) {
    return res.status(400).json({ error: "Status must be 'active' or 'disabled'." });
  }
  if (isSelf && (nextRole !== existing.role || nextStatus !== existing.status)) {
    return forbidden(res, "You cannot change your own role or status.");
  }
  if (!isSelf && !managedRolesFor(actor).includes(nextRole)) {
    return forbidden(res, `You can only give accounts these roles: ${roleList(managedRolesFor(actor))}.`);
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

  const roleChanged = nextRole !== existing.role;
  const updated = {
    ...existing,
    username: nextUsername,
    email: nextEmail,
    displayName: nextDisplayName,
    role: nextRole,
    roleLabel: (roleChanged && body.roleLabel === undefined ? "" : nextRoleLabel) || ROLE_LABELS[nextRole],
    specialty: specialtyFor(nextRole, body.specialty !== undefined ? body.specialty : existing.specialty),
    status: nextStatus,
    allowedModules: isSelf
      ? existing.allowedModules
      : normalizeAllowedModules(body.allowedModules !== undefined ? body.allowedModules : existing.allowedModules, nextRole),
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

  res.status(200).json({ user: toListItem(actor, updated) });
});

const deleteUser = asyncHandler(async (req, res) => {
  const actor = req.user;
  const userId = String(req.params.id || "").trim();
  const store = await readStore();
  const idx = store.users.findIndex((u) => u.id === userId);

  if (idx === -1 || !visibleRolesFor(actor).includes(store.users[idx].role)) {
    return res.status(404).json({ error: "User account not found." });
  }
  if (store.users[idx].isMain) {
    return res.status(400).json({ error: "The main Super Admin account cannot be removed." });
  }
  if (!canManageAccount(actor, store.users[idx])) {
    return forbidden(res, `As ${ROLE_LABELS[actor.role]} you can remove ${roleList(managedRolesFor(actor))} accounts only.`);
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

