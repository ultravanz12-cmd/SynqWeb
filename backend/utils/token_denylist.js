const { Op } = require("sequelize");

const { RevokedToken } = require("../models");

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
  await RevokedToken.destroy({
    where: { expiresAt: { [Op.lte]: new Date() } },
  });
}

/**
 * Revoke a token. No-op when the claim set has no jti.
 * @param {string|undefined} jti
 * @param {number} expiresAt epoch milliseconds
 */
async function revokeToken(jti, expiresAt) {
  if (!jti || !expiresAt || expiresAt <= Date.now()) return;

  await pruneExpiredTokens();

  try {
    // Equivalent to INSERT ... ON CONFLICT (jti) DO NOTHING.
    await RevokedToken.findOrCreate({
      where: { jti },
      defaults: { expiresAt: new Date(expiresAt) },
    });
  } catch (error) {
    // Concurrent revocation of the same token is harmless.
    if (error.name !== "SequelizeUniqueConstraintError") throw error;
  }
}

/** @param {string|undefined} jti */
async function isTokenRevoked(jti) {
  if (!jti) return false;

  const match = await RevokedToken.findOne({
    where: {
      jti,
      expiresAt: { [Op.gt]: new Date() },
    },
    attributes: ["jti"],
  });

  return Boolean(match);
}

module.exports = { revokeToken, isTokenRevoked };
