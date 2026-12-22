-- ==============================================================================
-- 020: Developer profile setup in its own table
--
-- developer_profiles holds what a developer fills in on the one-time setup screen
-- of the Dev Portal: photo, description, and when they finished. A row exists only
-- once the setup is done, so "no row" means the setup screen must show.
--
-- Name, username and email stay in users: every account signs in with them. Work
-- settings (capacity, availability) stay in team_profiles.
--
-- Replaces the users columns from 018 and 019; their data is moved first.
-- ==============================================================================

-- user_id is both the primary key and the foreign key, so it is already indexed
CREATE TABLE IF NOT EXISTS developer_profiles (
    user_id       VARCHAR(64)  PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    avatar_url    TEXT         NOT NULL DEFAULT '',
    bio           VARCHAR(500) NOT NULL DEFAULT '',
    completed_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO developer_profiles (user_id, avatar_url, bio, completed_at, updated_at)
SELECT id, avatar_url, bio, profile_completed_at, updated_at
  FROM users
 WHERE role = 'dev' AND profile_completed_at IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

-- A developer's photo now lives in developer_profiles only
UPDATE users
   SET avatar_url = ''
 WHERE avatar_url <> '' AND id IN (SELECT user_id FROM developer_profiles);

ALTER TABLE users DROP COLUMN IF EXISTS profile_completed_at;
ALTER TABLE users DROP COLUMN IF EXISTS bio;
