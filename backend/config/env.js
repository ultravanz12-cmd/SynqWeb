const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const ROOT_DIR = path.resolve(__dirname, "..", "..");
const rootEnvPath = path.join(ROOT_DIR, ".env");
const backendEnvPath = path.join(ROOT_DIR, "backend", ".env");

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath });
}

const nodeEnv = process.env.NODE_ENV || "development";
const port = Number.parseInt(process.env.PORT || "3001", 10);

if (Number.isNaN(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT environment variable: "${process.env.PORT}"`);
}

module.exports = Object.freeze({
  rootDir: ROOT_DIR,
  nodeEnv,
  isProduction: nodeEnv === "production",
  port,
  host: process.env.HOST || "0.0.0.0",
  corsOrigin: process.env.CORS_ORIGIN || "*",
  sessionSecret: process.env.SESSION_SECRET || "change-me-in-production",
  logLevel: process.env.LOG_LEVEL || (nodeEnv === "production" ? "info" : "debug"),
});

