"use strict";

const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const { formatTimestamp, pick, safeJsonParse } = require("../global");

const STORE_DIR = path.join(__dirname, "data");
const STORE_PATH = path.join(STORE_DIR, "users-store.json");

const DEFAULT_APP_SETTINGS = Object.freeze({
  appName: "SynqWeb",
  defaultSlaHours: 4,
  sessionTimeoutMinutes: 60,
  requireStrongPasswords: false,
  allowSelfRegistration: false,
  maintenanceMode: false,
  updatedAt: "2026-01-01T00:00:00.000Z",
});

const SEED_PASSWORDS = Object.freeze({
  "admin@gmail.com": "password",
  leadtech: "lead123",
  admin: "admin123",
  dev: "dev123",
  enduser: "user123",
});

const ALL_MODULES = Object.freeze([
  "dashboard",
  "portfolio",
  "projects",
  "tickets",
  "triage-queue",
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
    "triage-queue",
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

async function buildInitialStore() {
  const now = formatTimestamp();
  const seedUsers = [
    {
      id: "usr-admin-main",
      username: "admin@gmail.com",
      email: "admin@gmail.com",
      displayName: "Main Admin",
      role: "leadtech",
      roleLabel: "Admin",
      specialty: "Platform",
      status: "active",
      isMain: true,
    },
    {
      id: "usr-leadtech",
      username: "leadtech",
      email: "leadtech@synqweb.local",
      displayName: "Lead Engineer",
      role: "leadtech",
      roleLabel: "Lead Tech",
      specialty: "Operations",
      status: "active",
      isMain: false,
    },
    {
      id: "usr-admin",
      username: "admin",
      email: "admin@synqweb.local",
      displayName: "Lead Engineer",
      role: "leadtech",
      roleLabel: "Lead Tech",
      specialty: "Operations",
      status: "active",
      isMain: false,
    },
    {
      id: "usr-dev-alex",
      username: "dev",
      email: "alex.rivera@synqweb.local",
      displayName: "Alex Rivera",
      role: "dev",
      roleLabel: "Backend Dev",
      specialty: "Backend",
      status: "active",
      isMain: false,
    },
    {
      id: "usr-enduser-demo",
      username: "enduser",
      email: "enduser@synqweb.local",
      displayName: "Jamie Santos",
      role: "enduser",
      roleLabel: "End User",
      specialty: "",
      status: "active",
      isMain: false,
    },
  ];

  const users = await Promise.all(
    seedUsers.map(async (u) => ({
      ...u,
      passwordHash: await hashPassword(SEED_PASSWORDS[u.username] || "changeme123"),
      createdAt: now,
      updatedAt: now,
    }))
  );

  return {
    users,
    settings: { ...DEFAULT_APP_SETTINGS, updatedAt: now },
  };
}

async function readStore() {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf8");
    const parsed = safeJsonParse(raw, null);
    if (parsed && Array.isArray(parsed.users) && parsed.settings) {
      return parsed;
    }
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }

  const initial = await buildInitialStore();
  await writeStore(initial);
  return initial;
}

async function writeStore(store) {
  await fs.mkdir(STORE_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tempPath, STORE_PATH);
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

