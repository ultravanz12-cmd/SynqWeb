"use strict";

/**
 * What a developer fills in on the Dev Portal's one-time profile setup: photo and
 * description (table developer_profiles, migration 020).
 *
 * A row exists only once the setup is done, so a missing profile (null) means the
 * portal must still show the setup screen. Name, username and email belong to the
 * account (userStore); capacity and availability to the team (workspaceStore).
 */

const pool = require("./db");

const COLUMNS = "avatar_url, bio, completed_at";

function rowToProfile(row) {
  return {
    avatarUrl: row.avatar_url,
    bio: row.bio,
    completedAt: row.completed_at.toISOString(),
  };
}

/** @returns {Promise<object|null>} the profile, or null when the setup is not done */
async function getDeveloperProfile(userId) {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM developer_profiles WHERE user_id = $1`, [userId]);
  return rows[0] ? rowToProfile(rows[0]) : null;
}

/** Saves the profile. The first save finishes the setup; completed_at never changes after that. */
async function saveDeveloperProfile(userId, { avatarUrl, bio }) {
  const now = new Date();
  const { rows } = await pool.query(
    `INSERT INTO developer_profiles (user_id, avatar_url, bio, completed_at, updated_at)
     VALUES ($1, $2, $3, $4, $4)
     ON CONFLICT (user_id) DO UPDATE SET
       avatar_url = EXCLUDED.avatar_url, bio = EXCLUDED.bio, updated_at = EXCLUDED.updated_at
     RETURNING ${COLUMNS}`,
    [userId, avatarUrl, bio, now]
  );
  return rowToProfile(rows[0]);
}

module.exports = { getDeveloperProfile, saveDeveloperProfile };
