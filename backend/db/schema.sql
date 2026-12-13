-- Users table for the SynqWeb auth backend.
-- Run automatically by models/user_model.js#init() on server start, or
-- manually with: psql -d synqweb -f backend/db/schema.sql

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY,
  username      VARCHAR(32) NOT NULL,
  display_name  VARCHAR(80) NOT NULL,
  role          VARCHAR(16) NOT NULL DEFAULT 'user'
                CHECK (role IN ('admin', 'agent', 'user')),
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Usernames are stored lower-cased by the model; enforce uniqueness anyway.
CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique_idx
  ON users (username);

-- Sessions (connect-pg-simple). Table is also created by the store itself;
-- keeping it here keeps the full schema in one place.
CREATE TABLE IF NOT EXISTS user_sessions (
  sid    VARCHAR NOT NULL COLLATE "default",
  sess   JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL,
  CONSTRAINT user_sessions_pkey PRIMARY KEY (sid)
);

CREATE INDEX IF NOT EXISTS user_sessions_expire_idx
  ON user_sessions (expire);

-- Revoked JWT ids (logout). Rows are deleted after the token expiry passes.
CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti        TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS revoked_tokens_expires_at_idx
  ON revoked_tokens (expires_at);
