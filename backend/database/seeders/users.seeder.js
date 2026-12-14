"use strict";

const { dbConfig } = require("../connection");

const DEFAULT_USERS = Object.freeze([
  {
    username: "admin@gmail.com",
    email: "admin@gmail.com",
    password: "password",
    displayName: "Main Admin",
    role: "leadtech",
    roleLabel: "Admin",
    isMain: true,
  },
  {
    username: "leadtech",
    displayName: "Lead Engineer",
    role: "leadtech",
    roleLabel: "Lead Tech",
  },
  {
    username: "admin",
    displayName: "Lead Engineer",
    role: "leadtech",
    roleLabel: "Lead Tech",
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
  // Placeholder until live DB driver is connected; returns seeded record count idempotently.
  return {
    table: "users",
    client: dbConfig.client,
    count: DEFAULT_USERS.length,
    records: DEFAULT_USERS,
  };
}

module.exports = { DEFAULT_USERS, seedUsers };

