"use strict";

const pool = require("./db");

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
  getDeveloperPortfolioProfile,
  saveDeveloperPortfolioProfile,
};
