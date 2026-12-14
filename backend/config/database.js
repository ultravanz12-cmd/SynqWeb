const path = require("path");
const { Pool } = require("pg");

// Load backend/.env regardless of the process working directory so scripts
// (server, migrations, tests) all connect with the same settings.
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const useSsl = process.env.DB_SSL === "true";

const connection = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || "postgres",
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || "synqweb",
    };

const pool = new Pool({
  ...connection,
  max: Number(process.env.DB_POOL_MAX) || 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

/** Fail fast at startup with a readable message instead of on first request. */
async function checkConnection() {
  const { rows } = await pool.query(
    "SELECT current_database() AS database, version() AS version"
  );
  return rows[0];
}

module.exports = { pool, checkConnection };
