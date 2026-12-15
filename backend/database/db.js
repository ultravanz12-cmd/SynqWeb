"use strict";

const { Pool } = require("pg");
const config = require("../config/env");

const poolConfig = config.db.connectionString
  ? {
      connectionString: config.db.connectionString,
      max: config.db.max,
      idleTimeoutMillis: config.db.idleTimeoutMillis,
      connectionTimeoutMillis: config.db.connectionTimeoutMillis,
    }
  : {
      host: config.db.host,
      port: config.db.port,
      database: config.db.database,
      user: config.db.user,
      password: config.db.password,
      max: config.db.max,
      idleTimeoutMillis: config.db.idleTimeoutMillis,
      connectionTimeoutMillis: config.db.connectionTimeoutMillis,
    };

const pool = new Pool(poolConfig);

pool.on("error", (err) => console.error("[DB] Connection error:", err.message));

module.exports = pool;
