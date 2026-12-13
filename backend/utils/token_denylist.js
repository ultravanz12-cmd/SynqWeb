const { pool } = require("../config/database");

/**
 * PostgreSQL-backed JWT revocation list.
 *
 * Logout records the token id (jti) until the token would have expired anyway.
 * Because the list lives in the database it survives restarts and is shared by
 * every app instance, unlike the previous in-memory Map.
 */

/**
 * Delete tokens that have already expired. Called on each revocation, which is
 * infrequent enough to keep the table bounded.
 */
async function pruneExpiredTokens() {
  await pool.query("DELETE FROM revoked_tokens WHERE expires_at <= NOW()");
}

/**
 * Revoke a token. No-op when the claim set has no jti.
 * @param {string|undefined} jti
 * @param {number} expiresAt epoch milliseconds
 */
async function revokeToken(jti, expiresAt) {
  if (!jti || !expiresAt || expiresAt <= Date.now()) return;

  await pruneExpiredTokens();
  await pool.query(
    `INSERT INTO revoked_tokens (jti, expires_at)
     VALUES ($1, $2)
     ON CONFLICT (jti) DO NOTHING`,
    [jti, new Date(expiresAt)]
  );
}

/** @param {string|undefined} jti */
async function isTokenRevoked(jti) {
  if (!jti) return false;

  const { rows } = await pool.query(
    `SELECT 1
     FROM revoked_tokens
     WHERE jti = $1 AND expires_at > NOW()
     LIMIT 1`,
    [jti]
  );

  return rows.length > 0;
}

module.exports = { revokeToken, isTokenRevoked };
