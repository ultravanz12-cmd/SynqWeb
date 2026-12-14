/**
 * Load development seed data into the ticketing tables.
 *
 * Usage:
 *   npm run db:seed             # only runs when app_users is empty
 *   npm run db:seed -- --force  # truncates ticketing tables and reseeds
 *
 * It never touches the auth tables (users, user_sessions, revoked_tokens).
 */

const fs = require("fs/promises");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const { pool, closeDatabase } = require("../config/database");

const SEED_PATH = path.join(__dirname, "..", "db", "seed.sql");

const TRUNCATE_SQL = `
  TRUNCATE TABLE
    ticket_status_history,
    ticket_comments,
    ticket_assignments,
    tickets,
    projects,
    app_users
  RESTART IDENTITY CASCADE
`;

async function main() {
  const force = process.argv.includes("--force");

  const { rows } = await pool.query(
    "SELECT to_regclass('public.app_users') AS table_name"
  );

  if (!rows[0].table_name) {
    throw new Error(
      "The ticketing tables do not exist. Run `npm run db:migrate` first."
    );
  }

  const countResult = await pool.query(
    "SELECT COUNT(*)::int AS count FROM app_users"
  );
  const existing = countResult.rows[0].count;

  if (existing > 0 && !force) {
    console.error(
      `app_users already contains ${existing} row(s). ` +
        "Pass `-- --force` to truncate the ticketing tables and reseed."
    );
    process.exitCode = 1;
    return;
  }

  if (existing > 0 && force) {
    console.log("Truncating existing ticketing data...");
    await pool.query(TRUNCATE_SQL);
  }

  const sql = await fs.readFile(SEED_PATH, "utf8");
  await pool.query(sql);

  const counts = await pool.query(`
    SELECT 'app_users' AS table_name, COUNT(*)::int AS rows FROM app_users
    UNION ALL SELECT 'projects', COUNT(*)::int FROM projects
    UNION ALL SELECT 'tickets', COUNT(*)::int FROM tickets
    UNION ALL SELECT 'ticket_assignments', COUNT(*)::int FROM ticket_assignments
    UNION ALL SELECT 'ticket_comments', COUNT(*)::int FROM ticket_comments
    UNION ALL SELECT 'ticket_status_history', COUNT(*)::int FROM ticket_status_history
  `);

  console.log("Seed complete:");
  console.table(counts.rows);
  console.log("All seeded accounts use password: Password123!");
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
