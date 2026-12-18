const express = require("express");
const { ALL_ROLES, attachOptionalAuth, requireAuth } = require("../middleware/auth");
const { getAuthStatus, loginUser, logoutUser, updateProfile } = require("../controllers/authController");
const { loginIpLimiter } = require("../middleware/rateLimit");
const router = express.Router();

router.get("/index", getAuthStatus);
router.get("/status", getAuthStatus);
router.post("/login", loginIpLimiter, loginUser);
router.post("/logout", attachOptionalAuth, logoutUser);
router.patch("/profile", requireAuth(...ALL_ROLES), updateProfile);

module.exports = router;

