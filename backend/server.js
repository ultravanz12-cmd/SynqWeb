require("dotenv").config({ path: "./backend/.env", quiet: true });

const app = require("./app");
const config = require("./config/auth");
const { checkConnection, closeDatabase } = require("./config/database");
const users = require("./models/user_model");

const PORT = process.env.PORT || 3000;

async function start() {
  // Fail fast if production is missing real secrets.
  config.assertProductionSecrets();

  // Verify the database and seed the admin account before accepting requests.
  // Schema changes are applied with migrations, never on boot.
  const db = await checkConnection();
  console.log(`PostgreSQL database connected (${db.database})`);

  await users.init();

  const server = app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });

  let shuttingDown = false;

  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down`);

    const forceExit = setTimeout(() => {
      console.error("Shutdown timed out; forcing exit");
      process.exit(1);
    }, 10_000);
    forceExit.unref();

    server.close(async () => {
      await closeDatabase();
      clearTimeout(forceExit);
      process.exit(0);
    });
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  return server;
}

start().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
