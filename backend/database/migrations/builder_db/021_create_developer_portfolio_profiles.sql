-- ==============================================================================
-- 021: Persist each developer's portfolio-specific personal information
--
-- This data is separate from ticket records and the developer's sign-in profile.
-- user_id is also the primary key, so it is indexed by the primary-key index.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS developer_portfolio_profiles (
    user_id              VARCHAR(64) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    full_name            VARCHAR(100) NOT NULL,
    professional_title   VARCHAR(100) NOT NULL,
    profile_picture      TEXT NOT NULL,
    email                VARCHAR(254) NOT NULL,
    contact_number       VARCHAR(40) NOT NULL,
    location             VARCHAR(100) NOT NULL,
    bio                  VARCHAR(500) NOT NULL,
    technical_skills     TEXT[] NOT NULL,
    created_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
