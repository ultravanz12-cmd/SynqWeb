const config = require("../config/env");
const { checkDatabaseHealth } = require("../database/connection");

async function getHealth(_req, res, next) {
  try {
    const db = await checkDatabaseHealth();
    res.status(200).json({
      status: "ok",
      environment: config.nodeEnv,
      uptime: Math.round(process.uptime()),
      database: db,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

function getReady(_req, res) {
  res.status(200).json({ status: "ready" });
}

module.exports = { getHealth, getReady };

