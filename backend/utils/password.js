const bcrypt = require("bcryptjs");
const config = require("../config/auth");

/**
 * Hash a plaintext password with bcrypt.
 * @param {string} plainPassword
 * @returns {Promise<string>}
 */
function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, config.password.saltRounds);
}

/**
 * Compare a plaintext password against a bcrypt hash.
 * Always returns a boolean, never throws on malformed hashes.
 * @param {string} plainPassword
 * @param {string} passwordHash
 * @returns {Promise<boolean>}
 */
async function verifyPassword(plainPassword, passwordHash) {
  if (!plainPassword || !passwordHash) return false;
  try {
    return await bcrypt.compare(plainPassword, passwordHash);
  } catch {
    return false;
  }
}

module.exports = { hashPassword, verifyPassword };
