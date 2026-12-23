-- ==============================================================================
-- 020: Developer profile and portfolio information in one table
--
-- developer_profiles holds both:
--   - One-time Dev Portal setup & Profile & Availability: profile_picture, bio,
--     setup_completed_at (NULL means the setup screen must show; once set it is
--     never cleared).
--   - Portfolio form: full_name, professional_title, profile_picture, email,
--     contact_number, location, bio, technical_skills (default to empty until
--     the Portfolio form is saved).
--
-- Name, username and email for sign-in stay in users. Work settings (capacity,
-- availability) stay in team_profiles.
--
-- Replaces the users columns from 018 and 019; their data is moved first.
-- user_id is both the primary key and the foreign key, so it is already indexed.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS developer_profiles (
    user_id            VARCHAR(64)  PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    full_name          VARCHAR(100) NOT NULL DEFAULT '',
    professional_title VARCHAR(100) NOT NULL DEFAULT '',
    profile_picture    TEXT         NOT NULL DEFAULT '',
    email              VARCHAR(254) NOT NULL DEFAULT '',
    contact_number     VARCHAR(40)  NOT NULL DEFAULT '',
    location           VARCHAR(100) NOT NULL DEFAULT '',
    bio                VARCHAR(500) NOT NULL DEFAULT '',
    technical_skills   TEXT[]       NOT NULL DEFAULT '{}',
    setup_completed_at TIMESTAMP,
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO developer_profiles (user_id, profile_picture, bio, setup_completed_at, created_at, updated_at)
SELECT id, avatar_url, bio, profile_completed_at, profile_completed_at, updated_at
  FROM users
 WHERE role = 'dev' AND profile_completed_at IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

-- A developer's photo now lives in developer_profiles only
UPDATE users
   SET avatar_url = ''
 WHERE avatar_url <> '' AND id IN (SELECT user_id FROM developer_profiles);

ALTER TABLE users DROP COLUMN IF EXISTS profile_completed_at;
ALTER TABLE users DROP COLUMN IF EXISTS bio;
