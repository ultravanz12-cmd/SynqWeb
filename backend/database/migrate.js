"use strict";

/**
 * Applies the SQL files in migrations/builder_db/ to the database.
 *
 * Files run in name order (the same order scripts/build-db-sql.js uses for
 * synqweb.sql) and each is recorded in schema_migrations, so it runs once. All
 * pending files run in one transaction: if any statement fails, nothing changes.
 *
 * Every migration is written to be safe to run again (IF NOT EXISTS, DROP ...
 * IF EXISTS), so a database created earlier from synqweb.sql, which has tables
 * but no record of them, is brought up to date without losing data.
 *
 * A PostgreSQL advisory lock lets only one app instance migrate at a time; the
 * others wait, then find nothing left to do.
 *
 * Runs on server start (backend/server.js) and on demand: npm run db:migrate
 */

const fs = require("fs/promises");
const path = require("path");
const pool = require("./db");

const MIGRATIONS_DIR = path.join(__dirname, "migrations", "builder_db");
// Creates schema_migrations; runs before anything else asks what has been applied.
const BOOTSTRAP_FILE = "000_create_schema_migrations.sql";
const LOCK_KEY = 727002;

// The database may still be starting (e.g. alongside the app in Docker).
const CONNECT_ATTEMPTS = 4;
const RETRY_BASE_MS = 500;
const RETRYABLE_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "EAI_AGAIN", "57P03"]);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A refused connection to "localhost" (tried on IPv6 and IPv4) arrives as an
// AggregateError whose own message is empty; the reasons are in err.errors.
function describeConnectError(err) {
  if (err.message) return err.message;
  const reasons = Array.isArray(err.errors) ? err.errors.map((e) => e.message).filter(Boolean) : [];
  return reasons.length ? reasons.join("; ") : err.code || "unknown connection error";
}

async function connectWithRetry() {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await pool.connect();
    } catch (err) {
      if (attempt >= CONNECT_ATTEMPTS || !RETRYABLE_CODES.has(err.code)) {
        throw new Error(`Cannot connect to the database: ${describeConnectError(err)}`, { cause: err });
      }
      await wait(RETRY_BASE_MS * 2 ** (attempt - 1));
    }
  }
}

async function listMigrationFiles() {
  const names = await fs.readdir(MIGRATIONS_DIR);
  return names
    .filter((name) => name.toLowerCase().endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b, "en"));
}

function readMigration(name) {
  return fs.readFile(path.join(MIGRATIONS_DIR, name), "utf8");
}

/**
 * Joins the files into one script and remembers where each starts, so an error
 * position reported by PostgreSQL can be traced back to its file.
 */
function combine(files, sources) {
  const starts = [];
  let sql = "";
  files.forEach((name, i) => {
    starts.push({ name, at: sql.length });
    sql += `${sources[i].trim()}\n;\n`;
  });
  return { sql, starts };
}

function fileAtPosition(starts, position) {
  const index = Number.parseInt(position, 10) - 1;
  if (!Number.isInteger(index) || index < 0) return "";
  const match = starts.filter((s) => s.at <= index).pop();
  return match ? match.name : "";
}

/**
 * @returns {Promise<string[]>} the files applied by this call (empty when the
 *   schema was already up to date)
 */
async function runMigrations() {
  const files = await listMigrationFiles();
  if (!files.includes(BOOTSTRAP_FILE)) {
    throw new Error(`Missing ${BOOTSTRAP_FILE} in ${MIGRATIONS_DIR}`);
  }

  const client = await connectWithRetry();
  let locked = false;
  try {
    await client.query("SELECT pg_advisory_lock($1)", [LOCK_KEY]);
    locked = true;

    await client.query(await readMigration(BOOTSTRAP_FILE));
    const { rows } = await client.query("SELECT filename FROM schema_migrations");
    const applied = new Set(rows.map((row) => row.filename));
    const pending = files.filter((name) => !applied.has(name));
    if (pending.length === 0) return [];

    const sources = await Promise.all(pending.map(readMigration));
    const { sql, starts } = combine(pending, sources);

    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (filename) SELECT UNNEST($1::TEXT[]) ON CONFLICT (filename) DO NOTHING",
        [pending]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      const file = fileAtPosition(starts, err.position);
      if (file) err.message = `${file}: ${err.message}`;
      throw err;
    }

    return pending;
  } finally {
    if (locked) {
      await client.query("SELECT pg_advisory_unlock($1)", [LOCK_KEY]).catch(() => {});
    }
    client.release();
  }
}

if (require.main === module) {
  runMigrations()
    .then((applied) => {
      console.log(
        applied.length
          ? `[DB] Applied ${applied.length} migration(s): ${applied.join(", ")}`
          : "[DB] Schema is up to date. Nothing to apply."
      );
    })
    .catch((err) => {
      console.error("[DB] Migration failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { runMigrations };
