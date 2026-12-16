const express = require("express");
const { attachOptionalAuth } = require("../middleware/auth");
const { getAuthStatus, loginUser, logoutUser } = require("../controllers/authController");

const router = express.Router();

router.get("/index", getAuthStatus);
router.get("/status", getAuthStatus);
router.post("/login", loginUser);
router.post("/logout", attachOptionalAuth, logoutUser);

module.exports = router;

