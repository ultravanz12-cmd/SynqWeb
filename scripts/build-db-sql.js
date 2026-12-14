"use strict";

/**
 * Builds backend/database/synqweb.sql: one file teammates can run in their own
 * PostgreSQL to create every table and load the demo data.
 *
 * Source of truth stays where the SOP puts it:
 *   - tables:    backend/database/migrations/builder_db/*.sql (in name order)
 *   - seed data: backend/database/seeders/seed.sql
 *
 * Usage:
 *   npm run db:build          regenerate the file after changing a migration or the seed
 *   npm run db:build -- --check   exit 1 if the committed file is out of date
 */

const fs = require("fs/promises");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const MIGRATIONS_DIR = path.join(ROOT_DIR, "backend", "database", "migrations", "builder_db");
const SEED_FILE = path.join(ROOT_DIR, "backend", "database", "seeders", "seed.sql");
const OUTPUT_FILE = path.join(ROOT_DIR, "backend", "database", "synqweb.sql");

const HEADER = `-- ==============================================================================
-- SynqWeb Ticketing System — Full PostgreSQL setup (tables + demo data)
--
-- GENERATED FILE. Do not edit by hand. Change the migrations in
-- backend/database/migrations/builder_db/ or backend/database/seeders/seed.sql,
-- then run: npm run db:build
--
-- How to run it (create an empty database first, e.g. "synqweb"):
--
--   psql:     psql -U postgres -d synqweb -f backend/database/synqweb.sql
--             (Windows: "C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe" ...)
--   pgAdmin:  right-click the synqweb database > Query Tool > open this file > Execute
--
-- Safe to run again: tables use IF NOT EXISTS and seed rows use ON CONFLICT DO
-- NOTHING, so existing data is kept. Everything runs in one transaction; if a
-- statement fails, nothing is changed.
-- ==============================================================================

SET client_encoding = 'UTF8';
SET client_min_messages = warning;

BEGIN;
`;

const FOOTER = `
COMMIT;
`;

function section(title, sql) {
  return `\n-- ------------------------------------------------------------------------------\n-- ${title}\n-- ------------------------------------------------------------------------------\n\n${sql.trim()}\n`;
}

async function readMigrations() {
  const names = (await fs.readdir(MIGRATIONS_DIR))
    .filter((name) => name.toLowerCase().endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b, "en"));
  if (names.length === 0) {
    throw new Error(`No .sql migrations found in ${MIGRATIONS_DIR}`);
  }
  return Promise.all(
    names.map(async (name) => ({
      name,
      sql: await fs.readFile(path.join(MIGRATIONS_DIR, name), "utf8"),
    }))
  );
}

async function buildSql() {
  const migrations = await readMigrations();
  const seed = await fs.readFile(SEED_FILE, "utf8");
  const parts = migrations.map((m) => section(`Migration: builder_db/${m.name}`, m.sql));
  parts.push(section("Seed: seeders/seed.sql", seed));
  // Normalise to LF so the output is identical on Windows and Linux.
  return (HEADER + parts.join("") + FOOTER).replace(/\r\n/g, "\n");
}

async function main() {
  const sql = await buildSql();
  const relativeOutput = path.relative(ROOT_DIR, OUTPUT_FILE);

  if (process.argv.includes("--check")) {
    const current = await fs.readFile(OUTPUT_FILE, "utf8").catch(() => "");
    if (current.replace(/\r\n/g, "\n") !== sql) {
      console.error(`[DB Build] ${relativeOutput} is out of date. Run: npm run db:build`);
      process.exit(1);
    }
    console.log(`[DB Build] ${relativeOutput} is up to date.`);
    return;
  }

  await fs.writeFile(OUTPUT_FILE, sql, "utf8");
  console.log(`[DB Build] Wrote ${relativeOutput}`);
}

main().catch((err) => {
  console.error("[DB Build] Failed:", err.message);
  process.exit(1);
});
