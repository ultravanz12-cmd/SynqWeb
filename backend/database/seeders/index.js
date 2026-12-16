"use strict";

const { seedUsers } = require("./users.seeder");
const { closeDatabasePool } = require("../connection");

async function runSeeders() {
  const seeders = [seedUsers];
  const results = [];

  for (const run of seeders) {
    const res = await run();
    results.push(res);
    console.log(`[Seeder] ${res.table}: ${res.count} record(s) ready (${res.client})`);
  }

  return results;
}

if (require.main === module) {
  runSeeders()
    .then(() => {
      console.log("[Seeder] All seeders completed.");
    })
    .catch((err) => {
      console.error("[Seeder] Failed:", err);
      process.exitCode = 1;
    })
    .finally(() => closeDatabasePool().catch((err) => {
      console.error("[Seeder] Failed to close database pool:", err.message);
      process.exitCode = 1;
    }))
    .finally(() => {
      if (process.exitCode !== undefined) process.exit(process.exitCode);
    });
}

module.exports = { runSeeders };

