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

const ROLE_DEFAULT_MODULES = Object.freeze({
  admin: [...ALL_MODULES],
  leadtech: [
    "dashboard",
    "portfolio",
    "projects",
    "tickets",
    "dev-team",
    "sla-analytics",
    "audit-logs",
  ],
  dev: [
    "dashboard",
    "my-queue",
    "all-assigned",
    "resolved-history",
    "portfolio",
    "profile-availability",
  ],
  enduser: ["report-issue", "my-reports"],
});

/**
 * The three account types:
 *   leadtech  creates developer accounts and assigns reported issues
 *             (the main admin is a leadtech with isMain and owns App Settings)
 *   dev       works on the issues a Lead Tech assigned to them
 *   enduser   reports bugs and issues and follows them until they are fixed
 */
const ROLES = Object.freeze(["leadtech", "dev", "enduser"]);

const ROLE_LABELS = Object.freeze({
  leadtech: "Lead Tech",
  dev: "Developer",
  enduser: "End User",
});

// Modules each portal can show; anything else saved on an account is ignored.
const ROLE_MODULE_SETS = Object.freeze({
  leadtech: new Set(ALL_MODULES),
  dev: new Set(ROLE_DEFAULT_MODULES.dev),
  enduser: new Set(ROLE_DEFAULT_MODULES.enduser),
});

// Where each role lands after signing in (relative to the public folder).
const ROLE_HOME = Object.freeze({
  leadtech: "synqweb/dashboard.html",
  dev: "dev/dev-dashboard.html",
  enduser: "enduser/portal.html",
});

function isAdminUser(user) {
  return Boolean(
    user &&
      user.role === "leadtech" &&
      (user.isMain || String(user.roleLabel || "").toLowerCase() === "admin")
  );
}

function getDefaultModulesForUser(user) {
  if (user && user.isMain) return [...ROLE_DEFAULT_MODULES.admin];
  if (user && user.role === "dev") return [...ROLE_DEFAULT_MODULES.dev];
  if (user && user.role === "enduser") return [...ROLE_DEFAULT_MODULES.enduser];
  if (user && String(user.roleLabel || "").toLowerCase() === "admin") {
    return [...ROLE_DEFAULT_MODULES.admin];
  }
  return [...ROLE_DEFAULT_MODULES.leadtech];
}

const PUBLIC_USER_FIELDS = [
  "id",
  "username",
  "email",
  "displayName",
  "avatarUrl",
  "role",
  "roleLabel",
  "specialty",
  "status",
  "isMain",
  "allowedModules",
  "createdAt",
  "updatedAt",
];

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
  if (!Array.isArray(safe.allowedModules) || safe.allowedModules.length === 0) {
    safe.allowedModules = getDefaultModulesForUser(user);
  }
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
    role: row.role,
    roleLabel: row.role_label,
    specialty: row.specialty,
    status: row.status,
    isMain: row.is_main,
    allowedModules: row.allowed_modules,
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

    await client.query("DELETE FROM users WHERE id <> ALL($1::text[])", [store.users.map((u) => u.id)]);

    for (const u of store.users) {
      await client.query(
        `INSERT INTO users (id, username, email, password_hash, display_name, avatar_url, role, role_label,
                            specialty, status, is_main, allowed_modules, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (id) DO UPDATE SET
           username = EXCLUDED.username, email = EXCLUDED.email,
           password_hash = EXCLUDED.password_hash, display_name = EXCLUDED.display_name,
           avatar_url = EXCLUDED.avatar_url,
           role = EXCLUDED.role, role_label = EXCLUDED.role_label,
           specialty = EXCLUDED.specialty, status = EXCLUDED.status,
           is_main = EXCLUDED.is_main, allowed_modules = EXCLUDED.allowed_modules,
           updated_at = EXCLUDED.updated_at`,
        [
          u.id,
          u.username,
          u.email,
          u.passwordHash,
          u.displayName || u.username,
          u.avatarUrl || "",
          u.role,
          u.roleLabel || ROLE_LABELS[u.role],
          u.specialty || "",
          u.status || "active",
          Boolean(u.isMain),
          Array.isArray(u.allowedModules) ? u.allowedModules : [],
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
  getDefaultModulesForUser,
  isAdminUser,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  readStore,
  writeStore,
};

