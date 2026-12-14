"use strict";

const express = require("express");
const {
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  listPortfolio,
  createPortfolioItem,
  deletePortfolioItem,
} = require("../controllers/workspaceController");

const router = express.Router();

router.get("/projects", listProjects);
router.post("/projects", createProject);
router.patch("/projects/:id", updateProject);
router.delete("/projects/:id", deleteProject);

router.get("/portfolio", listPortfolio);
router.post("/portfolio", createPortfolioItem);
router.delete("/portfolio/:id", deletePortfolioItem);

module.exports = router;

