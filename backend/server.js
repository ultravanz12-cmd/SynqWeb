require("dotenv").config({ path: "./backend/.env", quiet: true });

const app = require("./app");
const config = require("./config/auth");
const { checkConnection } = require("./config/database");
const users = require("./models/user_model");

const PORT = process.env.PORT || 3000;

async function start() {
  // Fail fast if production is missing real secrets.
  config.assertProductionSecrets();

  // Verify the database, create the schema if needed and seed the admin
  // account before accepting requests.
  const db = await checkConnection();
  console.log(`PostgreSQL database connected (${db.database})`);

  await users.init();

  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

start().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
