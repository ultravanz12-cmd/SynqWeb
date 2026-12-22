-- ==============================================================================
-- 019: One-time profile setup
--
-- When a developer finished setting up their profile. While it is NULL the Dev
-- Portal shows the setup screen instead of the workspace; once set it is never
-- cleared, so the screen does not come back.
-- ==============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS profile_completed_at TIMESTAMP;

-- Developers who already wrote a description have done the setup
UPDATE users
   SET profile_completed_at = CURRENT_TIMESTAMP
 WHERE role = 'dev' AND bio <> '' AND profile_completed_at IS NULL;
