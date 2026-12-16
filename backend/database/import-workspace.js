"use strict";

// Run once, after import-users.js: copies workspace-store.json into PostgreSQL.
const fs = require("fs/promises");
const path = require("path");
const pool = require("./db");
const { writeWorkspaceStore, TABLES } = require("./workspaceStore");

async function ensureSchemaReady() {
  const { rows } = await pool.query(
    "SELECT to_regclass('public.workspace_meta') AS meta_tbl"
  );
  if (!rows[0] || !rows[0].meta_tbl) {
    throw new Error(
      "Database schema is missing workspace_meta. Run migration 006_add_workspace_meta_and_sort_order.sql (or backend/database/synqweb.sql) first."
    );
  }
}

async function main() {
  const users = await pool.query("SELECT 1 FROM app_settings WHERE setting_key = 'usersImported'");
  if (!users.rowCount) throw new Error("Run import-users.js first.");

  await ensureSchemaReady();
  const done = await pool.query("SELECT 1 FROM workspace_meta");
  if (done.rowCount) {
    console.log("Already imported. Nothing changed.");
    return;
  }

  const file = path.join(__dirname, "data", "workspace-store.json");
  const store = JSON.parse(await fs.readFile(file, "utf8"));

  // Stop if the file has a field that would be lost
  const unknown = [];
  for (const [name, { fields }] of Object.entries(TABLES)) {
    store[name] = store[name] || [];
    const known = [...fields.map((f) => f[0]), ...(name === "tickets" ? ["history"] : [])];
    for (const key of new Set(store[name].flatMap(Object.keys))) {
      if (!known.includes(key)) unknown.push(`${name}.${key}`);
    }
  }
  if (unknown.length) throw new Error("No column for: " + unknown.join(", "));
  if (!Number.isInteger(store.ticketSeq)) store.ticketSeq = 1000;

  // Report links that point to something that no longer exists
  const userIds = new Set((await pool.query("SELECT id FROM users")).rows.map((r) => r.id));
  const projectIds = new Set(store.projects.map((p) => p.id));
  for (const [name, { fields }] of Object.entries(TABLES)) {
    for (const item of store[name]) {
      for (const [key, , type] of fields) {
        const ids = type === "user" ? userIds : type === "project" ? projectIds : null;
        if (ids && item[key] && !ids.has(item[key])) {
          console.log(`Note: ${name} ${item.code || item.id}: ${key} "${item[key]}" not found, left empty.`);
        }
      }
    }
  }

  await writeWorkspaceStore(store);
  console.log(
    `Imported ${store.tickets.length} tickets, ${store.projects.length} projects, ` +
      `${store.portfolio.length} portfolio items, ${store.teamProfiles.length} team profiles.`
  );
}

main()
  .catch((err) => {
    console.error("Import failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
