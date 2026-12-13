const express = require("express");
const router = express.Router();

const { login, register, logout, me } = require("../controllers/auth_controller");
const { requireAuth } = require("../middleware/auth_middleware");
const { loginRateLimit } = require("../middleware/login_rate_limit");

/**
 * Auth API.
 *
 * Mounted at both /api/auth (canonical) and /login_routes (legacy alias kept
 * so the existing frontend links keep working).
 *
 * POST /login     { username, password } -> session + JWT
 * POST /register  { username, password, displayName? }
 * POST /logout    -> revoke JWT + destroy session
 * GET  /me        -> current user (JWT or session required)
 */

router.get("/index", (req, res) => {
  res.json({ status: "ok", route: "auth" });
});

router.post("/login", loginRateLimit, login);
router.post("/logout", logout);
router.get("/me", requireAuth, me);

module.exports = router;
