const express = require("express");
const { getAuthStatus, loginUser } = require("../controllers/authController");

const router = express.Router();

router.get("/index", getAuthStatus);
router.get("/status", getAuthStatus);
router.post("/login", loginUser);

module.exports = router;

