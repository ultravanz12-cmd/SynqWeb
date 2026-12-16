"use strict";

const config = require("../config/env");
const pool = require("./db");

const dbConfig = Object.freeze({
  client: config.db.client,
  host: config.db.host,
  port: config.db.port,
  database: config.db.database,
  user: config.db.user,
  environment: config.nodeEnv,
});

async function checkDatabaseHealth() {
  const configured = Boolean(config.db.host || config.db.connectionString);
  if (!configured) {
    return {
      configured: false,
      client: dbConfig.client,
      status: "standby",
    };
  }

  try {
    await pool.query("SELECT 1");
    return {
      configured: true,
      client: dbConfig.client,
      status: "connected",
    };
  } catch (err) {
    return {
      configured: true,
      client: dbConfig.client,
      status: "error",
      error: config.isProduction ? "Database unavailable" : err.message,
    };
  }
}

async function closeDatabasePool() {
  await pool.end();
}

module.exports = {
  dbConfig,
  checkDatabaseHealth,
  closeDatabasePool,
};
