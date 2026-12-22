"use strict";

const express = require("express");
const { requireAuth } = require("../middleware/auth");
const {
  getMyPortfolioProfile,
  saveMyPortfolioProfile,
} = require("../controllers/developerPortfolioController");

const router = express.Router();

router.get("/profile", requireAuth("dev"), getMyPortfolioProfile);
router.put("/profile", requireAuth("dev"), saveMyPortfolioProfile);

module.exports = router;
