const http = require("http");
const config = require("./config/env");
const app = require("./app");

const server = http.createServer(app);

server.listen(config.port, config.host, () => {
  const displayHost = config.host === "0.0.0.0" || config.host === "::" ? "localhost" : config.host;
  console.log(
    `[SynqWeb] Listening on http://${displayHost}:${config.port} (bound ${config.host}, ${config.nodeEnv})`
  );
});

function shutdown(signal) {
  console.log(`[SynqWeb] Received ${signal}. Shutting down gracefully...`);
  server.close((err) => {
    if (err) {
      console.error("[SynqWeb] Error during shutdown:", err);
      process.exit(1);
    }
    console.log("[SynqWeb] Server closed cleanly.");
    process.exit(0);
  });

  setTimeout(() => {
    console.error("[SynqWeb] Forced shutdown after timeout.");
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
