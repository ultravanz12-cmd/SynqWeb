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
const { requireAuth, requireAdmin } = require("../middleware/auth");
const {
  getTeam,
  createDeveloper,
  addMember,
  updateMember,
  removeMember,
  createSpecialtyRequest,
  cancelSpecialtyRequest,
  listSpecialtyRequests,
  reviewSpecialtyRequest,
} = require("../controllers/teamController");

const router = express.Router();

router.get("/projects", listProjects);
router.post("/projects", createProject);
router.patch("/projects/:id", updateProject);
router.delete("/projects/:id", deleteProject);

router.get("/portfolio", listPortfolio);
router.post("/portfolio", createPortfolioItem);
router.delete("/portfolio/:id", deletePortfolioItem);

// Dev Team: Lead Tech only. Reviewing specialty requests needs App Settings access.
const leadOnly = requireAuth("leadtech");

router.get("/team", leadOnly, getTeam);
router.post("/team/developers", leadOnly, createDeveloper);
router.post("/team/members", leadOnly, addMember);
router.patch("/team/members/:id", leadOnly, updateMember);
router.delete("/team/members/:id", leadOnly, removeMember);
router.post("/team/members/:id/specialty-requests", leadOnly, createSpecialtyRequest);
router.get("/team/specialty-requests", leadOnly, requireAdmin, listSpecialtyRequests);
router.patch("/team/specialty-requests/:id", leadOnly, requireAdmin, reviewSpecialtyRequest);
router.delete("/team/specialty-requests/:id", leadOnly, cancelSpecialtyRequest);

module.exports = router;

