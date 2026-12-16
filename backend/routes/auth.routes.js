const express = require("express");
const { attachOptionalAuth, requireAuth } = require("../middleware/auth");
const { getAuthStatus, loginUser, logoutUser, updateProfile } = require("../controllers/authController");

const router = express.Router();

router.get("/index", getAuthStatus);
router.get("/status", getAuthStatus);
router.post("/login", loginUser);
router.post("/logout", attachOptionalAuth, logoutUser);
router.patch("/profile", requireAuth("leadtech", "dev", "enduser"), updateProfile);

module.exports = router;

