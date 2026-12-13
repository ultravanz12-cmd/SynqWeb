/**
 * Central auth configuration.
 *
 * Values are read lazily from process.env so that this module can be required
 * before dotenv has run (e.g. from tests) without capturing empty strings.
 */

const toNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const isProduction = () => process.env.NODE_ENV === "production";

const SESSION_SECRET_FALLBACK = "synqweb-dev-session-secret-change-me";
const JWT_SECRET_FALLBACK = "synqweb-dev-jwt-secret-change-me";

function sessionSecret() {
  return process.env.SESSION_SECRET || SESSION_SECRET_FALLBACK;
}

function jwtSecret() {
  return process.env.JWT_SECRET || JWT_SECRET_FALLBACK;
}

/**
 * Warn (loudly) when the app is started in production with development
 * secrets. Falling back to a known secret would let anyone forge tokens.
 */
function assertProductionSecrets() {
  if (!isProduction()) return;

  if (!process.env.SESSION_SECRET || !process.env.JWT_SECRET) {
    throw new Error(
      "SESSION_SECRET and JWT_SECRET must be set when NODE_ENV=production"
    );
  }
}

module.exports = {
  isProduction,
  assertProductionSecrets,

  session: {
    name: process.env.SESSION_COOKIE_NAME || "synq.sid",
    get secret() {
      return sessionSecret();
    },
    /** Session lifetime in milliseconds (default: 1 day). */
    get maxAge() {
      return toNumber(process.env.SESSION_MAX_AGE_MS, 24 * 60 * 60 * 1000);
    },
    /** How often an unchanged session is written back to the store (ms). */
    get rollingMaxAge() {
      return toNumber(process.env.SESSION_ROLLING_MS, 15 * 60 * 1000);
    },
  },

  jwt: {
    get secret() {
      return jwtSecret();
    },
    /** Access-token lifetime, e.g. "15m", "1h", "7d". */
    get expiresIn() {
      return process.env.JWT_EXPIRES_IN || "1h";
    },
    get issuer() {
      return process.env.JWT_ISSUER || "synqweb";
    },
    get audience() {
      return process.env.JWT_AUDIENCE || "synqweb:api";
    },
    /** Name of the httpOnly cookie that carries the access token. */
    get cookieName() {
      return process.env.JWT_COOKIE_NAME || "synq.access_token";
    },
  },

  password: {
    /** bcrypt cost factor. 12 is a good balance for interactive logins. */
    get saltRounds() {
      return toNumber(process.env.BCRYPT_SALT_ROUNDS, 12);
    },
  },

  loginRateLimit: {
    get windowMs() {
      return toNumber(process.env.LOGIN_RATE_WINDOW_MS, 15 * 60 * 1000);
    },
    get maxAttempts() {
      return toNumber(process.env.LOGIN_RATE_MAX_ATTEMPTS, 5);
    },
  },
};
