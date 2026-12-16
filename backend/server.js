const http = require("http");
const config = require("./config/env");
const app = require("./app");
const { closeDatabasePool } = require("./database/connection");

const server = http.createServer(app);

server.listen(config.port, config.host, () => {
  const displayHost = config.host === "0.0.0.0" || config.host === "::" ? "localhost" : config.host;
  console.log(
    `[SynqWeb] Listening on http://${displayHost}:${config.port} (bound ${config.host}, ${config.nodeEnv})`
  );
});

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
