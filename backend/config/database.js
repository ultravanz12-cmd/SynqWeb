const path = require("path");
const { Pool } = require("pg");
const { Sequelize, QueryTypes } = require("sequelize");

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

const poolMax = Number(process.env.DB_POOL_MAX) || 10;

/**
 * Raw node-postgres pool.
 *
 * Only connect-pg-simple uses it (the session store needs a real `pg` pool).
 * Every application query goes through the Sequelize instance below.
 */
const pool = new Pool({
  ...connection,
  max: poolMax,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

const sharedOptions = {
  dialect: "postgres",
  logging:
    process.env.DB_LOGGING === "true" ? (message) => console.log(message) : false,
  // Column names are snake_case in the database; attribute names stay
  // camelCase in JavaScript (e.g. `ticketNumber` -> `ticket_number`).
  define: {
    underscored: true,
    freezeTableName: true,
  },
  pool: {
    max: poolMax,
    min: 0,
    acquire: Number(process.env.DB_ACQUIRE_TIMEOUT_MS) || 30_000,
    idle: 10_000,
  },
  dialectOptions: useSsl
    ? { ssl: { require: true, rejectUnauthorized: false } }
    : undefined,
};

// Single Sequelize instance for the whole process. Models import this object
// rather than creating their own connections.
const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, sharedOptions)
  : new Sequelize(
      connection.database,
      connection.user,
      connection.password,
      {
        ...sharedOptions,
        host: connection.host,
        port: connection.port,
      }
    );

/** Fail fast at startup with a readable message instead of on first request. */
async function checkConnection() {
  await sequelize.authenticate();
  const rows = await sequelize.query(
    "SELECT current_database() AS database, version() AS version",
    { type: QueryTypes.SELECT }
  );
  return rows[0];
}

/** Close both pools so the process can exit cleanly. */
async function closeDatabase() {
  const results = await Promise.allSettled([sequelize.close(), pool.end()]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Failed to close a database pool:", result.reason);
    }
  }
}

module.exports = { sequelize, pool, checkConnection, closeDatabase };
