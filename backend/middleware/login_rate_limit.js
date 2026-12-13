const config = require("../config/auth");

/**
 * Lightweight in-memory brute-force protection for the login endpoint.
 * Keyed by client IP + attempted username so one user retrying does not lock
 * out everybody behind the same NAT.
 *
 * For a multi-instance deployment use a shared store (Redis) instead.
 */

/** @type {Map<string, { count: number, resetAt: number }>} */
const attempts = new Map();

function clientKey(req) {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const username = String(req.body?.username ?? "").trim().toLowerCase();
  return `${ip}:${username}`;
}

function prune(now) {
  for (const [key, entry] of attempts) {
    if (entry.resetAt <= now) attempts.delete(key);
  }
}

function loginRateLimit(req, res, next) {
  const now = Date.now();
  if (attempts.size > 10_000) prune(now);

  const key = clientKey(req);
  const entry = attempts.get(key);

  if (entry && entry.resetAt > now) {
    if (entry.count >= config.loginRateLimit.maxAttempts) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({
        message: "Too many login attempts. Please try again later.",
        retryAfter,
      });
    }
    entry.count += 1;
  } else {
    attempts.set(key, {
      count: 1,
      resetAt: now + config.loginRateLimit.windowMs,
    });
  }

  req.loginRateLimitKey = key;
  return next();
}

/** Called by the controller after a successful login. */
function resetLoginAttempts(req) {
  if (req.loginRateLimitKey) attempts.delete(req.loginRateLimitKey);
}

module.exports = { loginRateLimit, resetLoginAttempts };
