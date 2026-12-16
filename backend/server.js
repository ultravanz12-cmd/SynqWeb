const http = require("http");
const config = require("./config/env");
const app = require("./app");
const { closeDatabasePool } = require("./database/connection");
const { runMigrations } = require("./database/migrate");
const { recordError } = require("./database/monitoringStore");

const server = http.createServer(app);

/**
 * Brings the database schema up to date before taking requests. If the
 * database cannot be reached, the server still starts so /health can report
 * it; pages that need the database fail until it is fixed and the server is
 * restarted (or `npm run db:migrate` is run).
 */
async function prepareDatabase() {
  try {
    const applied = await runMigrations();
    console.log(
      applied.length
        ? `[DB] Applied ${applied.length} migration(s): ${applied.join(", ")}`
        : "[DB] Schema is up to date."
    );
  } catch (err) {
    console.error(`[DB] Could not apply database migrations: ${err.message}`);
    console.error("[DB] Starting anyway. Database features will fail until this is fixed.");
  }
}

function listen() {
  server.listen(config.port, config.host, () => {
    const displayHost = config.host === "0.0.0.0" || config.host === "::" ? "localhost" : config.host;
    console.log(
      `[SynqWeb] Listening on http://${displayHost}:${config.port} (bound ${config.host}, ${config.nodeEnv})`
    );
  });
}

prepareDatabase().then(listen);

function shutdown(signal) {
  console.log(`[SynqWeb] Received ${signal}. Shutting down gracefully...`);
  server.close(async (err) => {
    if (err) {
      console.error("[SynqWeb] Error during shutdown:", err);
      process.exit(1);
    }
    try {
      await closeDatabasePool();
      console.log("[SynqWeb] Server and DB pool closed cleanly.");
      process.exit(0);
    } catch (poolErr) {
      console.error("[SynqWeb] Error closing DB pool:", poolErr);
      process.exit(1);
    }
  });

  setTimeout(() => {
    console.error("[SynqWeb] Forced shutdown after timeout.");
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// A promise rejected with no handler is a bug: log it and show it in the
// Super Admin's System Monitor, then keep serving.
process.on("unhandledRejection", (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  console.error("[SynqWeb] Unhandled promise rejection:", err);
  recordError({ source: "server", message: `Unhandled rejection: ${err.message}`, detail: err.stack || "" })
    .catch((recordErr) => console.error("[Monitor] Could not record the rejection:", recordErr.message));
});
