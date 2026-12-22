"use strict";

/**
 * A developer's own profile, one row per developer (developer_portfolio_profiles,
 * migrations 021 and 022). Two parts of the Dev Portal save it:
 *
 *   One-time setup and Profile & Availability   photo and description
 *     (getDeveloperProfile / saveDeveloperProfile). The first save finishes
 *     the setup: setup_completed_at is set and never cleared.
 *   Portfolio form                               every portfolio field, the
 *     same photo and description included
 *     (getDeveloperPortfolioProfile / saveDeveloperPortfolioProfile).
 *
 * Name, username and email for sign-in belong to the account (userStore);
 * capacity and availability to the team (workspaceStore).
 */

const pool = require("./db");

const SETUP_COLUMNS = "profile_picture, bio, setup_completed_at";

function rowToSetup(row) {
  return {
    avatarUrl: row.profile_picture,
    bio: row.bio,
    completedAt: row.setup_completed_at ? row.setup_completed_at.toISOString() : null,
  };
}

/**
 * @returns {Promise<object|null>} photo, description and completedAt, or null when
 *   the developer has no row yet. completedAt is null until the setup is finished.
 */
async function getDeveloperProfile(userId) {
  const { rows } = await pool.query(
    `SELECT ${SETUP_COLUMNS} FROM developer_portfolio_profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0] ? rowToSetup(rows[0]) : null;
}

/** Saves the photo and description and marks the setup as finished (only the first time). */
async function saveDeveloperProfile(userId, { avatarUrl, bio }) {
  const { rows } = await pool.query(
    `INSERT INTO developer_portfolio_profiles (user_id, profile_picture, bio, setup_completed_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     ON CONFLICT (user_id) DO UPDATE SET
       profile_picture = EXCLUDED.profile_picture,
       bio = EXCLUDED.bio,
       setup_completed_at = COALESCE(developer_portfolio_profiles.setup_completed_at, EXCLUDED.setup_completed_at),
       updated_at = CURRENT_TIMESTAMP
     RETURNING ${SETUP_COLUMNS}`,
    [userId, avatarUrl, bio]
  );
  return rowToSetup(rows[0]);
}

const COLUMNS = `
  user_id,
  full_name,
  professional_title,
  profile_picture,
  email,
  contact_number,
  location,
  bio,
  technical_skills,
  created_at,
  updated_at
`;

function rowToProfile(row) {
  return {
    userId: row.user_id,
    fullName: row.full_name,
    professionalTitle: row.professional_title,
    profilePicture: row.profile_picture,
    email: row.email,
    contactNumber: row.contact_number,
    location: row.location,
    bio: row.bio,
    technicalSkills: row.technical_skills,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function getDeveloperPortfolioProfile(userId) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM developer_portfolio_profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0] ? rowToProfile(rows[0]) : null;
}

async function saveDeveloperPortfolioProfile(userId, profile) {
  const { rows } = await pool.query(
    `INSERT INTO developer_portfolio_profiles (
       user_id, full_name, professional_title, profile_picture, email,
       contact_number, location, bio, technical_skills
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (user_id) DO UPDATE SET
       full_name = EXCLUDED.full_name,
       professional_title = EXCLUDED.professional_title,
       profile_picture = EXCLUDED.profile_picture,
       email = EXCLUDED.email,
       contact_number = EXCLUDED.contact_number,
       location = EXCLUDED.location,
       bio = EXCLUDED.bio,
       technical_skills = EXCLUDED.technical_skills,
       updated_at = CURRENT_TIMESTAMP
     RETURNING ${COLUMNS}`,
    [
      userId,
      profile.fullName,
      profile.professionalTitle,
      profile.profilePicture,
      profile.email,
      profile.contactNumber,
      profile.location,
      profile.bio,
      profile.technicalSkills,
    ]
  );
  return rowToProfile(rows[0]);
}

module.exports = {
  getDeveloperProfile,
  saveDeveloperProfile,
  getDeveloperPortfolioProfile,
  saveDeveloperPortfolioProfile,
};
