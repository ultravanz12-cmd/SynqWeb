const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");

const { pool } = require("../config/database");
const { hashPassword } = require("../utils/password");

/**
 * PostgreSQL user repository.
 *
 * The rest of the app only depends on the async functions exported below, so
 * the storage layer can be swapped again without touching controllers.
 */

const ROLES = new Set(["admin", "agent", "user"]);

const SCHEMA_PATH = path.join(__dirname, "..", "db", "schema.sql");

let initPromise = null;

function normalizeUsername(value) {
  return String(value ?? "").trim().toLowerCase();
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value ?? "")
  );
}

/** Map a snake_case row to the camelCase shape used by the app. */
function mapRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    passwordHash: row.password_hash,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at,
  };
}

/** Strip secrets before a user record leaves the backend. */
function toPublicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
  };
}

async function migrate() {
  const schema = await fs.readFile(SCHEMA_PATH, "utf8");
  await pool.query(schema);
}

async function seedAdmin() {
  const username = normalizeUsername(
    process.env.SEED_ADMIN_USERNAME || "admin"
  );
  const password = process.env.SEED_ADMIN_PASSWORD || "admin123";

  const passwordHash = await hashPassword(password);

  await pool.query(
    `INSERT INTO users (id, username, display_name, role, password_hash)
     VALUES ($1, $2, $3, 'admin', $4)
     ON CONFLICT (username) DO NOTHING`,
    [crypto.randomUUID(), username, "Administrator", passwordHash]
  );
}

/** Create the schema and seed the admin. Await before listening. */
function init() {
  if (!initPromise) {
    initPromise = migrate()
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

  const { rows } = await pool.query(
    `SELECT id, username, display_name, role, password_hash, created_at
     FROM users
     WHERE username = $1
     LIMIT 1`,
    [normalized]
  );

  return mapRow(rows[0]);
}

/** Returns the full record (including passwordHash) or null. */
async function findById(id) {
  if (!isUuid(id)) return null;

  const { rows } = await pool.query(
    `SELECT id, username, display_name, role, password_hash, created_at
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [id]
  );

  return mapRow(rows[0]);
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
    const { rows } = await pool.query(
      `INSERT INTO users (id, username, display_name, role, password_hash)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, username, display_name, role, password_hash, created_at`,
      [
        crypto.randomUUID(),
        normalized,
        String(displayName ?? "").trim() || normalized,
        safeRole,
        hash,
      ]
    );

    return mapRow(rows[0]);
  } catch (error) {
    // 23505 = unique_violation
    if (error.code === "23505") {
      const conflict = new Error("Username is already taken");
      conflict.status = 409;
      throw conflict;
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
