/**
 * Create a user account directly in PostgreSQL.
 *
 * Usage:
 *   node backend/scripts/create_user.js <username> <password> [role] [display name...]
 *
 * Roles: admin | agent | user (default: user)
 */

const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const { closeDatabase } = require("../config/database");
const users = require("../models/user_model");

const MIN_PASSWORD_LENGTH = 8;

async function main() {
  const [username, password, role = "user", ...nameParts] =
    process.argv.slice(2);

  if (!username || !password) {
    console.error(
      "Usage: node backend/scripts/create_user.js <username> <password> [role] [display name...]"
    );
    process.exitCode = 1;
    return;
  }

  if (!users.ROLES.has(role)) {
    console.error(`Invalid role "${role}". Use one of: admin, agent, user`);
    process.exitCode = 1;
    return;
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
    );
    process.exitCode = 1;
    return;
  }

  await users.init();

  const user = await users.createUser({
    username,
    password,
    role,
    displayName: nameParts.join(" "),
  });

  console.log(
    `Created ${user.role} account "${user.username}" (${user.id})`
  );
}

(async () => {
  try {
    await main();
  } catch (error) {
    console.error("Failed to create user:", error.message);
    process.exitCode = 1;
  } finally {
    await closeDatabase();
  }
})();
