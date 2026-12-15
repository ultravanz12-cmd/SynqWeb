"use strict";

const express = require("express");
const { attachOptionalAuth } = require("../middleware/auth");
const {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getAppSettings,
  updateAppSettings,
} = require("../controllers/settingsController");

const router = express.Router();
router.use(attachOptionalAuth);

router.get("/users", listUsers);
router.post("/users", createUser);
router.patch("/users/:id", updateUser);
router.delete("/users/:id", deleteUser);

router.get("/app", getAppSettings);
router.put("/app", updateAppSettings);

module.exports = router;

