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

// Signs the login token that the ticket and Dev Team APIs check. Accepts the
// older JWT variable name so existing .env files keep working. The placeholder
// values from .env.example are public, so they are treated as unset.
const PLACEHOLDER_SECRETS = new Set(["replace-with-a-strong-random-secret", "change-me-in-production"]);
const tokenSecret = [process.env.SESSION_SECRET, process.env.JWT]
  .map((value) => (value || "").trim())
  .find((value) => value && !PLACEHOLDER_SECRETS.has(value)) || "";
if (!tokenSecret && nodeEnv === "production") {
  throw new Error("SESSION_SECRET must be set in production to sign login tokens.");
}

const dbPort = Number.parseInt(process.env.PGPORT || process.env.DB_PORT || "5432", 10);
if (Number.isNaN(dbPort) || dbPort < 1 || dbPort > 65535) {
  throw new Error(`Invalid DB_PORT environment variable: "${process.env.PGPORT || process.env.DB_PORT}"`);
}

module.exports = Object.freeze({
  rootDir: ROOT_DIR,
  nodeEnv,
  isProduction: nodeEnv === "production",
  port,
  host: process.env.HOST || "0.0.0.0",
  corsOrigin: process.env.CORS_ORIGIN || "*",
  sessionSecret: process.env.SESSION_SECRET || "change-me-in-production",
  tokenSecret: tokenSecret || "synqweb-development-only-token-secret",
  tokenTtlHours: 12,
  logLevel: process.env.LOG_LEVEL || (nodeEnv === "production" ? "info" : "debug"),
  db: Object.freeze({
    client: process.env.DB_CLIENT || "postgres",
    connectionString: process.env.DATABASE_URL || "",
    host: process.env.PGHOST || process.env.DB_HOST || "localhost",
    port: dbPort,
    database: process.env.PGDATABASE || process.env.DB_NAME || "synqweb",
    user: process.env.PGUSER || process.env.DB_USER || "postgres",
    password: process.env.PGPASSWORD ?? process.env.DB_PASSWORD ?? "",
    max: Number.parseInt(process.env.DB_POOL_MAX || "20", 10) || 20,
    idleTimeoutMillis: Number.parseInt(process.env.DB_IDLE_TIMEOUT_MS || "30000", 10) || 30000,
    connectionTimeoutMillis: Number.parseInt(process.env.DB_CONNECT_TIMEOUT_MS || "5000", 10) || 5000,
  }),
});

