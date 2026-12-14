/**
 * Run node-pg-migrate migrations using the same DB_* settings as the app.
 *
 * Usage:
 *   npm run db:migrate            # apply all pending migrations
 *   npm run db:migrate -- down    # roll back the last migration
 *   npm run db:migrate -- down 3  # roll back the last 3 migrations
 */

const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

function connectionConfig() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  return {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "synqweb",
    ...(process.env.DB_SSL === "true"
      ? { ssl: { rejectUnauthorized: false } }
      : {}),
  };
}

async function main() {
  const { runner } = await import("node-pg-migrate");

  const direction = process.argv[2] === "down" ? "down" : "up";
  const countArg = Number(process.argv[3]);
  const count = Number.isFinite(countArg) && countArg > 0 ? countArg : undefined;

  const migrations = await runner({
    databaseUrl: connectionConfig(),
    dir: path.join(__dirname, "..", "db", "migrations"),
    direction,
    count,
    migrationsTable: "pgmigrations",
    verbose: true,
  });

  if (migrations.length === 0) {
    console.log("No migrations to run.");
  } else {
    console.log(
      `Ran ${migrations.length} migration(s) ${direction}: ${migrations
        .map((migration) => migration.name)
        .join(", ")}`
    );
  }
}

main().catch((error) => {
  console.error("Migration failed:", error);
  process.exitCode = 1;
});
