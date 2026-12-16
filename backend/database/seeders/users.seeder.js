"use strict";

const { dbConfig } = require("../connection");
const pool = require("../db");
const { hashPassword } = require("../userStore");

const DEFAULT_USERS = Object.freeze([
  {
    username: "admin@gmail.com",
    email: "admin@gmail.com",
    password: "password",
    displayName: "Main Super Admin",
    role: "leadtech",
    roleLabel: "Super Admin",
    isMain: true,
  },
  {
    username: "leadtech",
    displayName: "Lead Engineer",
    role: "leadtech",
    roleLabel: "Super Admin",
  },
  {
    username: "admin",
    displayName: "System Admin",
    role: "admin",
    roleLabel: "Admin",
  },
  {
    username: "dev",
    displayName: "Alex Rivera",
    role: "dev",
    roleLabel: "Backend Dev",
  },
  {
    username: "enduser",
    displayName: "Jamie Santos",
    role: "enduser",
    roleLabel: "End User",
  },
]);

async function seedUsers() {
  const mainAdmin = DEFAULT_USERS[0];
  const passwordHash = await hashPassword(mainAdmin.password);
  const result = await pool.query(
    `INSERT INTO users (id, username, email, password_hash, display_name, role, role_label,
                        specialty, status, is_main)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'Platform', 'active', TRUE)
     ON CONFLICT (id) DO UPDATE SET
       username = EXCLUDED.username,
       email = EXCLUDED.email,
       password_hash = EXCLUDED.password_hash,
       display_name = EXCLUDED.display_name,
       role = EXCLUDED.role,
       role_label = EXCLUDED.role_label,
       specialty = EXCLUDED.specialty,
       status = EXCLUDED.status,
       is_main = EXCLUDED.is_main,
       updated_at = CURRENT_TIMESTAMP
     RETURNING id`,
    [
      "usr-admin-main",
      mainAdmin.username,
      mainAdmin.email,
      passwordHash,
      mainAdmin.displayName,
      mainAdmin.role,
      mainAdmin.roleLabel,
    ]
  );

  return {
    table: "users",
    client: dbConfig.client,
    count: result.rowCount,
    records: [{ username: mainAdmin.username, email: mainAdmin.email, role: mainAdmin.role }],
  };
}

module.exports = { DEFAULT_USERS, seedUsers };

