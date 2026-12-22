"use strict";

const crypto = require("crypto");
const { pick } = require("../global");
const pool = require("./db");

const DEFAULT_APP_SETTINGS = Object.freeze({
  appName: "SynqWeb",
  defaultSlaHours: 4,
  sessionTimeoutMinutes: 60,
  requireStrongPasswords: false,
  allowSelfRegistration: false,
  maintenanceMode: false,
  updatedAt: "2026-01-01T00:00:00.000Z",
});

/**
 * The four account types:
 *   leadtech  Super Admin (Lead Tech). Has every staff portal module: everything
 *             an Admin does, plus monitoring SynqWeb itself (system errors,
 *             health, audit logs, system settings). Manages Admin, Developer
 *             and End User accounts and approves developer specialty changes.
 *   admin     Admin. Creates Developer and End User accounts, creates and runs
 *             the system projects, assigns reported tickets to developers.
 *   dev       Developer. Fixes the tickets an Admin assigned to them, and can
 *             create End User accounts (create only, no edit or removal).
 *   enduser   End User. Reports bugs and errors in the systems they use.
 */
const ROLES = Object.freeze(["leadtech", "admin", "dev", "enduser"]);

const ROLE_LABELS = Object.freeze({
  leadtech: "Super Admin",
  admin: "Admin",
  dev: "Developer",
  enduser: "End User",
});

// Modules of the staff portal (synqweb/dashboard.html), shared by Super Admin and Admin
const ALL_MODULES = Object.freeze([
  "dashboard",
  "portfolio",
  "projects",
  "tickets",
  "dev-team",
  "sla-analytics",
  "audit-logs",
  "settings",
]);

// The first module is where the portal opens. The Super Admin has every staff
// portal module, so they see all of the Admin's screens as well as their own.
const ROLE_DEFAULT_MODULES = Object.freeze({
  leadtech: [
    "dashboard",
    "tickets",
    "projects",
    "dev-team",
    "portfolio",
    "sla-analytics",
    "audit-logs",
    "settings",
  ],
  admin: ["dashboard", "tickets", "projects", "dev-team", "portfolio", "sla-analytics", "settings"],
  dev: [
    "dashboard",
    "my-queue",
    "all-assigned",
    "resolved-history",
    "enduser-accounts",
    "portfolio",
    "profile-availability",
  ],
  enduser: ["report-issue", "my-reports"],
});

// Modules each role can ever have; anything else saved on an account is ignored.
const ROLE_MODULE_SETS = Object.freeze(
  Object.fromEntries(ROLES.map((role) => [role, new Set(ROLE_DEFAULT_MODULES[role])]))
);

// Where each role lands after signing in (relative to the public folder).
const ROLE_HOME = Object.freeze({
  leadtech: "synqweb/dashboard.html",
  admin: "synqweb/dashboard.html",
  dev: "dev/dev-dashboard.html",
  enduser: "enduser/portal.html",
});

// Account types each role creates, edits, disables and removes. The main Super
// Admin also manages the other Super Admin accounts.
const MANAGED_ROLES = Object.freeze({
  leadtech: Object.freeze(["admin", "dev", "enduser"]),
  admin: Object.freeze(["dev", "enduser"]),
});

// Account types a role can create without managing them afterwards. A
// Developer signs up End Users; changing or removing them stays with the
// Admin and the Super Admin.
const CREATE_ONLY_ROLES = Object.freeze({
  dev: Object.freeze(["enduser"]),
});

// Account types each role can see in the account list.
const VISIBLE_ROLES = Object.freeze({
  leadtech: ROLES,
  admin: MANAGED_ROLES.admin,
  dev: CREATE_ONLY_ROLES.dev,
});

function isSuperAdmin(user) {
  return Boolean(user && user.role === "leadtech");
}

function managedRolesFor(user) {
  if (!user) return [];
  if (user.role === "leadtech" && user.isMain) return ["leadtech", ...MANAGED_ROLES.leadtech];
  return [...(MANAGED_ROLES[user.role] || [])];
}

/** Account types `user` may create: the ones they manage plus any create-only ones. */
function creatableRolesFor(user) {
  if (!user) return [];
  const roles = managedRolesFor(user);
  for (const role of CREATE_ONLY_ROLES[user.role] || []) {
    if (!roles.includes(role)) roles.push(role);
  }
  return roles;
}

function visibleRolesFor(user) {
  return user ? [...(VISIBLE_ROLES[user.role] || [])] : [];
}

/** Can `actor` edit, disable or remove `target`? Nobody manages their own account here. */
function canManageAccount(actor, target) {
  if (!actor || !target || actor.id === target.id || target.isMain) return false;
  return managedRolesFor(actor).includes(target.role);
}

function getDefaultModulesForUser(user) {
  return [...(ROLE_DEFAULT_MODULES[user && user.role] || [])];
}

/**
 * Saved modules the account's role allows, in the role's order; the role's
 * defaults when none. Only Admin accounts can be narrowed (Allowed Modules), so
 * every other role always gets its full list, even if an older list is saved.
 */
function effectiveModules(user) {
  const allowed = ROLE_MODULE_SETS[user && user.role];
  if (!allowed) return [];
  if (user.role !== "admin") return getDefaultModulesForUser(user);
  const saved = new Set(Array.isArray(user.allowedModules) ? user.allowedModules : []);
  const kept = ROLE_DEFAULT_MODULES[user.role].filter((m) => saved.has(m) && allowed.has(m));
  return kept.length ? kept : getDefaultModulesForUser(user);
}

const PUBLIC_USER_FIELDS = [
  "id",
  "username",
  "email",
  "displayName",
  "avatarUrl",
  "bio",
  "role",
  "roleLabel",
  "specialty",
  "status",
  "isMain",
  "allowedModules",
  "parentUserId",
  "testerProjectId",
  "profileCompletedAt",
  "createdAt",
  "updatedAt",
];

/**
 * Sub End User: an End User account added to test one project. It sees and
 * reports on that project only, and can add more testers to that project.
 */
function isSubEndUser(user) {
  return Boolean(user && user.role === "enduser" && user.testerProjectId);
}

/** Every End User adds testers: a main one to any open project, a Sub End User to its own project. */
function canAddSubEndUsers(user) {
  return Boolean(user && user.role === "enduser");
}

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(String(password), salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

function verifyPassword(password, storedHash) {
  return new Promise((resolve, reject) => {
    if (typeof storedHash !== "string" || !storedHash.includes(":")) {
      return resolve(false);
    }
    const [salt, keyHex] = storedHash.split(":");
    if (!salt || !keyHex) return resolve(false);
    crypto.scrypt(String(password), salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      const expectedBuffer = Buffer.from(keyHex, "hex");
      if (expectedBuffer.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(expectedBuffer, derivedKey));
    });
  });
}

function sanitizeUser(user) {
  const safe = pick(user, PUBLIC_USER_FIELDS);
  safe.allowedModules = effectiveModules(user);
  return safe;
}

const toDate = (value) => {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

const toIso = (date) => (date ? date.toISOString() : null);

function rowToUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    passwordHash: row.password_hash,
    displayName: row.display_name,
    avatarUrl: row.avatar_url || "",
    bio: row.bio || "",
    role: row.role,
    roleLabel: row.role_label,
    specialty: row.specialty,
    status: row.status,
    isMain: row.is_main,
    allowedModules: row.allowed_modules,
    parentUserId: row.parent_user_id || null,
    testerProjectId: row.tester_project_id || null,
    profileCompletedAt: toIso(row.profile_completed_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

// Settings are saved as text, so turn them back into numbers and true/false
function parseSetting(key, text) {
  const type = typeof DEFAULT_APP_SETTINGS[key];
  if (type === "number") return Number(text);
  if (type === "boolean") return text === "true";
  return text;
}

async function readStore() {
  const [users, settings] = await Promise.all([
    pool.query("SELECT * FROM users ORDER BY created_at, id"),
    pool.query("SELECT * FROM app_settings WHERE setting_key <> 'usersImported'"),
  ]);

  const appSettings = { ...DEFAULT_APP_SETTINGS };
  let updatedAt = null;
  for (const row of settings.rows) {
    appSettings[row.setting_key] = parseSetting(row.setting_key, row.setting_value);
    if (!updatedAt || row.updated_at > updatedAt) updatedAt = row.updated_at;
  }
  if (updatedAt) appSettings.updatedAt = toIso(updatedAt);

  return { users: users.rows.map(rowToUser), settings: appSettings };
}

async function writeStore(store) {
  // An empty list would delete every account
  if (!store || !Array.isArray(store.users) || store.users.length === 0 || !store.settings) {
    throw new Error("Refusing to save a store without users and settings.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE users IN EXCLUSIVE MODE");

    const keptIds = new Set(store.users.map((u) => u.id));
    await client.query("DELETE FROM users WHERE id <> ALL($1::text[])", [[...keptIds]]);

    // Parents are written before the accounts they added (oldest first), so a
    // new Sub End User's parent row always exists when it is inserted.
    const ordered = [...store.users].sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt));
    for (const u of ordered) {
      await client.query(
        `INSERT INTO users (id, username, email, password_hash, display_name, avatar_url, bio, role, role_label,
                            specialty, status, is_main, allowed_modules, parent_user_id, tester_project_id,
                            profile_completed_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
         ON CONFLICT (id) DO UPDATE SET
           username = EXCLUDED.username, email = EXCLUDED.email,
           password_hash = EXCLUDED.password_hash, display_name = EXCLUDED.display_name,
           avatar_url = EXCLUDED.avatar_url, bio = EXCLUDED.bio,
           role = EXCLUDED.role, role_label = EXCLUDED.role_label,
           specialty = EXCLUDED.specialty, status = EXCLUDED.status,
           is_main = EXCLUDED.is_main, allowed_modules = EXCLUDED.allowed_modules,
           parent_user_id = EXCLUDED.parent_user_id, tester_project_id = EXCLUDED.tester_project_id,
           profile_completed_at = EXCLUDED.profile_completed_at,
           updated_at = EXCLUDED.updated_at`,
        [
          u.id,
          u.username,
          u.email,
          u.passwordHash,
          u.displayName || u.username,
          u.avatarUrl || "",
          u.bio || "",
          u.role,
          u.roleLabel || ROLE_LABELS[u.role],
          u.specialty || "",
          u.status || "active",
          Boolean(u.isMain),
          Array.isArray(u.allowedModules) ? u.allowedModules : [],
          // A removed parent leaves the account in place, just unlinked
          u.parentUserId && keptIds.has(u.parentUserId) ? u.parentUserId : null,
          u.testerProjectId || null,
          u.profileCompletedAt ? toDate(u.profileCompletedAt) : null,
          toDate(u.createdAt),
          toDate(u.updatedAt),
        ]
      );
    }

    const { updatedAt, ...settings } = store.settings;
    for (const [key, value] of Object.entries(settings)) {
      await client.query(
        `INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ($1, $2, $3)
         ON CONFLICT (setting_key) DO UPDATE SET
           setting_value = EXCLUDED.setting_value, updated_at = EXCLUDED.updated_at`,
        [key, String(value), toDate(updatedAt)]
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  ALL_MODULES,
  DEFAULT_APP_SETTINGS,
  ROLES,
  ROLE_HOME,
  ROLE_LABELS,
  ROLE_MODULE_SETS,
  ROLE_DEFAULT_MODULES,
  getDefaultModulesForUser,
  effectiveModules,
  isSuperAdmin,
  managedRolesFor,
  creatableRolesFor,
  visibleRolesFor,
  canManageAccount,
  isSubEndUser,
  canAddSubEndUsers,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  readStore,
  writeStore,
};

