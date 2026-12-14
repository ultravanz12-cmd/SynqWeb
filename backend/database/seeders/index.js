"use strict";

const { seedUsers } = require("./users.seeder");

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
      process.exit(0);
    })
    .catch((err) => {
      console.error("[Seeder] Failed:", err);
      process.exit(1);
    });
}

module.exports = { runSeeders };

