const users = require("../models/user_model");
const { verifyPassword } = require("../utils/password");
const {
  signAccessToken,
  setAuthCookie,
  clearAuthCookie,
  getAccessToken,
  decodeAccessToken,
} = require("../utils/jwt");
const { revokeToken } = require("../utils/token_denylist");
const { resetLoginAttempts } = require("../middleware/login_rate_limit");
const { session: sessionConfig } = require("../config/auth");

const MIN_PASSWORD_LENGTH = 8;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,32}$/;

/**
 * bcrypt hash of a throwaway value. Compared against when the username does
 * not exist so response timing does not reveal valid usernames.
 */
const DUMMY_HASH =
  "$2b$12$F2SY72S36f0sAMSTUXj7dOBhSApN9qDoy6pdsSqGu3zXaUjrQAnrS";

function readString(value) {
  return typeof value === "string" ? value.trim() : "";
}

/** The identity we are willing to expose to the client / store in session. */
function toSessionUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
  };
}

/** Regenerate the session id on login to prevent session fixation. */
async function startSession(req, user) {
  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });

  req.session.user = toSessionUser(user);
  req.session.authenticatedAt = new Date().toISOString();

  await new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
}

/**
 * POST /login
 * Accepts JSON or form-encoded `{ username, password }`.
 * On success: creates a session and returns a JWT (also set as httpOnly cookie).
 */
async function login(req, res, next) {
  try {
    const username = readString(req.body?.username);
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";

    if (!username || !password) {
      return res
        .status(400)
        .json({ message: "Username and password are required" });
    }

    const user = await users.findByUsername(username);
    const passwordMatches = await verifyPassword(
      password,
      user ? user.passwordHash : DUMMY_HASH
    );

    if (!user || !passwordMatches) {
      return res
        .status(401)
        .json({ message: "Invalid username or password" });
    }

    resetLoginAttempts(req);
    await startSession(req, user);

    const { token, expiresAt } = signAccessToken(user);
    setAuthCookie(res, token, expiresAt);

    return res.json({
      message: "Login successful",
      user: users.toPublicUser(user),
      tokenType: "Bearer",
      accessToken: token,
      expiresIn: Math.max(0, Math.round((expiresAt - Date.now()) / 1000)),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /register
 * Public self-service registration; always creates a regular "user" account.
 * Elevated roles are assigned by an administrator, never by request body.
 */

async function register(req, res, next) {
  try {
    const username = readString(req.body?.username);
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";
    const displayName = readString(req.body?.displayName);

    if (!USERNAME_PATTERN.test(username)) {
      return res.status(400).json({
        message:
          "Username must be 3-32 characters and contain only letters, numbers, dots, dashes or underscores",
      });
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      });
    }

    const user = await users.createUser({
      username,
      password,
      displayName,
      role: "user",
    });

    return res.status(201).json({
      message: "Account created",
      user: users.toPublicUser(user),
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
}

/**
 * POST /logout
 * Revokes the presented JWT, destroys the session and clears both cookies.
 */
async function logout(req, res, next) {
  try {
    const { token } = getAccessToken(req);

    if (token) {
      const payload = decodeAccessToken(token);
      if (payload?.jti && payload.exp) {
        try {
          await revokeToken(payload.jti, payload.exp * 1000);
        } catch (error) {
          // Still clear the local session/cookies below; the token will be
          // rejected once it expires even if revocation failed.
          console.error("[logout] failed to revoke token:", error);
        }
      }
    }

    clearAuthCookie(res);
    res.clearCookie(sessionConfig.name, { path: "/" });

    if (req.session) {
      await new Promise((resolve) => {
        req.session.destroy((error) => {
          // A failed destroy still cleared the client cookies; log and move on.
          if (error) console.error("[session] destroy failed:", error);
          resolve();
        });
      });
    }

    return res.json({ message: "Logged out successfully" });
  } catch (error) {
    return next(error);
  }
}

/** GET /me - current identity and which strategy authenticated it. */
async function me(req, res, next) {
  try {
    const record = await users.findById(req.user.id);
    return res.json({
      user: users.toPublicUser(record) || req.user,
      authenticatedVia: req.auth?.strategy || "unknown",
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { login, logout, me };
