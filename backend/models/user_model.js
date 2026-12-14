const { AuthUser, sequelize } = require("./index");
const { hashPassword } = require("../utils/password");

/**
 * PostgreSQL user repository backed by Sequelize.
 *
 * The rest of the app only depends on the async functions exported below, so
 * controllers never build queries themselves. The previous raw-SQL version of
 * this module has been replaced; the public API is unchanged.
 */

const ROLES = new Set(["admin", "agent", "user"]);

let initPromise = null;

function normalizeUsername(value) {
  return String(value ?? "").trim().toLowerCase();
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value ?? "")
  );
}

/** Strip secrets before a user record leaves the backend. */
function toPublicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    createdAt:
      user.createdAt instanceof Date
        ? user.createdAt.toISOString()
        : user.createdAt,
  };
}

/**
 * The auth tables are created once with backend/db/schema.sql, not on every
 * boot. Fail with an actionable message if a deployment skipped that step.
 */
async function verifySchema() {
  const tables = await sequelize.getQueryInterface().showAllTables();
  const names = tables.map((table) =>
    typeof table === "string" ? table : table.tableName
  );

  if (!names.includes("users")) {
    const error = new Error(
      'Authentication schema is missing the "users" table. Apply ' +
        "backend/db/schema.sql (psql -d synqweb -f backend/db/schema.sql) " +
        "before starting the server."
    );
    error.code = "AUTH_SCHEMA_MISSING";
    throw error;
  }
}

async function seedAdmin() {
  const username = normalizeUsername(
    process.env.SEED_ADMIN_USERNAME || "admin"
  );
  const password = process.env.SEED_ADMIN_PASSWORD || "admin123";

  const existing = await AuthUser.findOne({
    where: { username },
    attributes: ["id"],
  });
  if (existing) return;

  const passwordHash = await hashPassword(password);

  try {
    await AuthUser.create({
      username,
      displayName: "Administrator",
      role: "admin",
      passwordHash,
    });
  } catch (error) {
    // Another process may have seeded the same account concurrently.
    if (error.name !== "SequelizeUniqueConstraintError") throw error;
  }
}

/** Verify the schema and seed the admin. Await before listening. */
function init() {
  if (!initPromise) {
    initPromise = verifySchema()
      .then(seedAdmin)
      .catch((error) => {
        initPromise = null;
        throw error;
      });
  }
  return initPromise;
}

/** Returns the full record (including passwordHash) or null. */
async function findByUsername(username) {
  const normalized = normalizeUsername(username);
  if (!normalized) return null;

  return AuthUser.findOne({ where: { username: normalized } });
}

/** Returns the full record (including passwordHash) or null. */
async function findById(id) {
  if (!isUuid(id)) return null;

  return AuthUser.findByPk(id);
}

/**
 * Create a new user. Usernames are unique (case-insensitive).
 * @param {{ username: string, password: string, displayName?: string, role?: string }} input
 */
async function createUser({ username, password, displayName, role = "user" }) {
  const normalized = normalizeUsername(username);

  if (!normalized) {
    const error = new Error("Username is required");
    error.status = 400;
    throw error;
  }

  const safeRole = ROLES.has(role) ? role : "user";
  const hash = await hashPassword(password);

  try {
    return await AuthUser.create({
      username: normalized,
      displayName: String(displayName ?? "").trim() || normalized,
      role: safeRole,
      passwordHash: hash,
    });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      const conflict = new Error("Username is already taken");
      conflict.status = 409;
      throw conflict;
    }

    if (error.name === "SequelizeValidationError") {
      const invalid = new Error(
        error.errors?.[0]?.message || "Invalid user data"
      );
      invalid.status = 400;
      throw invalid;
    }

    throw error;
  }
}

module.exports = {
  ROLES,
  init,
  findByUsername,
  findById,
  createUser,
  toPublicUser,
};
