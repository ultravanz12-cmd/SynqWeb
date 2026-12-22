-- ==============================================================================
-- 022: One table for a developer's own profile
--
-- The one-time setup screen of the Dev Portal (photo and description, migration
-- 020) and the Portfolio form (migration 021) described the same person in two
-- tables. Both now live in developer_portfolio_profiles:
--
--   profile_picture, bio   shared: the setup screen, Profile & Availability and
--                          the Portfolio form all read and save the same values
--   setup_completed_at     when the one-time setup was finished. NULL means the
--                          setup screen must show; once set it is never cleared
--   other columns          Portfolio form only; empty until it is saved
--
-- A row can now exist before the Portfolio form is saved, so its columns default
-- to empty values. The rows of developer_profiles are moved in, then it is dropped.
-- Safe to run again: synqweb.sql re-runs 020, which recreates an empty
-- developer_profiles, and this file moves nothing and drops it again.
-- ==============================================================================

ALTER TABLE developer_portfolio_profiles
    ALTER COLUMN full_name          SET DEFAULT '',
    ALTER COLUMN professional_title SET DEFAULT '',
    ALTER COLUMN profile_picture    SET DEFAULT '',
    ALTER COLUMN email              SET DEFAULT '',
    ALTER COLUMN contact_number     SET DEFAULT '',
    ALTER COLUMN location           SET DEFAULT '',
    ALTER COLUMN bio                SET DEFAULT '',
    ALTER COLUMN technical_skills   SET DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS setup_completed_at TIMESTAMP;

-- A Portfolio form saved after the setup holds the newer photo and description:
-- keep those and only fill in what is empty.
INSERT INTO developer_portfolio_profiles (user_id, profile_picture, bio, setup_completed_at, created_at, updated_at)
SELECT user_id, avatar_url, bio, completed_at, completed_at, updated_at
  FROM developer_profiles
ON CONFLICT (user_id) DO UPDATE SET
    profile_picture    = CASE WHEN developer_portfolio_profiles.profile_picture = ''
                              THEN EXCLUDED.profile_picture
                              ELSE developer_portfolio_profiles.profile_picture END,
    bio                = CASE WHEN developer_portfolio_profiles.bio = ''
                              THEN EXCLUDED.bio
                              ELSE developer_portfolio_profiles.bio END,
    setup_completed_at = COALESCE(developer_portfolio_profiles.setup_completed_at, EXCLUDED.setup_completed_at);

DROP TABLE IF EXISTS developer_profiles;
