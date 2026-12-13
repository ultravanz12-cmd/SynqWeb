const { getAccessToken, verifyAccessToken } = require("../utils/jwt");
const { isTokenRevoked } = require("../utils/token_denylist");

function jwtErrorMessage(error) {
  if (error?.name === "TokenExpiredError") return "Access token expired";
  if (error?.message === "Token has been revoked") return error.message;
  return "Invalid access token";
}

function claimsToUser(payload) {
  return {
    id: payload.sub,
    username: payload.username,
    role: payload.role,
  };
}

/**
 * Authenticate a request using, in order:
 *
 * 1. `Authorization: Bearer <jwt>` header
 * 2. JWT cookie (httpOnly)
 * 3. Server-side session (browser fallback when the cookie token expired)
 *
 * A bad *header* token is always rejected: the caller explicitly presented a
 * credential and must not silently fall back to a different identity.
 * A bad *cookie* token falls back to the session so an expired access token
 * does not log the user out while their session is still valid.
 *
 * @param {{ required?: boolean }} [options]
 */
function authenticate(options = {}) {
  const { required = true } = options;

  return async (req, res, next) => {
    const { token, source } = getAccessToken(req);
    let payload = null;
    let jwtError = null;

    if (token) {
      try {
        payload = verifyAccessToken(token);
      } catch (error) {
        jwtError = error;
      }
    }

    if (payload) {
      let revoked;
      try {
        revoked = await isTokenRevoked(payload.jti);
      } catch (error) {
        // Fail closed: if the revocation store is unreachable we cannot know
        // whether this token was logged out, so reject rather than allow.
        return next(error);
      }

      if (!revoked) {
        req.user = claimsToUser(payload);
        req.auth = { strategy: "jwt", source };
        return next();
      }

      jwtError = new Error("Token has been revoked");
    }

    const hasSession = Boolean(req.session?.user);

    // Explicit bearer token failed -> 401, no session fallback.
    if (source === "header" || !hasSession) {
      if (!required) return next();
      return res.status(401).json({
        message: jwtError
          ? jwtErrorMessage(jwtError)
          : "Authentication required",
      });
    }

    // Cookie token missing/invalid but the session is alive.
    req.user = req.session.user;
    req.auth = { strategy: "session", source: "session" };
    return next();
  };
}

/** Shorthand for protected routes. */
const requireAuth = authenticate({ required: true });

/** Attaches a user when available, but never rejects the request. */
const optionalAuth = authenticate({ required: false });

/**
 * Role guard. Must run after `authenticate`.
 * @param {...string} roles
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }
    if (roles.length > 0 && !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Insufficient permissions" });
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireAuth,
  optionalAuth,
  authorize,
};
