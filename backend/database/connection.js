const config = require("../config/env");

/**
 * Database configuration and connection placeholder.
 * Ready to wire to PostgreSQL, MySQL, or SQLite when persistence is enabled.
 */
const dbConfig = Object.freeze({
  client: process.env.DB_CLIENT || "postgres",
  host: process.env.DB_HOST || "localhost",
  port: Number.parseInt(process.env.DB_PORT || "5432", 10),
  database: process.env.DB_NAME || "synqweb",
  user: process.env.DB_USER || "postgres",
  environment: config.nodeEnv,
});

async function checkDatabaseHealth() {
  return {
    configured: Boolean(process.env.DB_HOST || process.env.DATABASE_URL),
    client: dbConfig.client,
    status: "standby",
  };
}

module.exports = {
  dbConfig,
  checkDatabaseHealth,
};

