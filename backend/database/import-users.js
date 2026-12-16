"use strict";

// Run once: copies users and settings from users-store.json into PostgreSQL.
const fs = require("fs/promises");
const path = require("path");
const pool = require("./db");
const { writeStore } = require("./userStore");

const KNOWN = [
  "id", "username", "email", "passwordHash", "displayName", "role", "roleLabel",
  "specialty", "status", "isMain", "allowedModules", "createdAt", "updatedAt",
];

async function main() {
  const done = await pool.query("SELECT 1 FROM app_settings WHERE setting_key = 'usersImported'");
  if (done.rowCount) {
    console.log("Already imported. Nothing changed.");
    return;
  }

  const file = path.join(__dirname, "data", "users-store.json");
  const store = JSON.parse(await fs.readFile(file, "utf8"));

  const extra = new Set(store.users.flatMap(Object.keys).filter((k) => !KNOWN.includes(k)));
  if (extra.size) {
    console.log("Stopped. These user fields have no column:", [...extra].join(", "));
    process.exitCode = 1;
    return;
  }

  await writeStore(store);
  await pool.query("INSERT INTO app_settings (setting_key, setting_value) VALUES ('usersImported', 'true')");
  console.log(`Imported ${store.users.length} users.`);
}

main()
  .catch((err) => {
    console.error("Import failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
