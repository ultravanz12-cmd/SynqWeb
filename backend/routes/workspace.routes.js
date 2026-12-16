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
const { requireAuth, attachOptionalAuth, requireAdmin } = require("../middleware/auth");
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

router.get("/projects", attachOptionalAuth, listProjects);
router.post("/projects", attachOptionalAuth, createProject);
router.patch("/projects/:id", attachOptionalAuth, updateProject);
router.delete("/projects/:id", attachOptionalAuth, deleteProject);

router.get("/portfolio", attachOptionalAuth, listPortfolio);
router.post("/portfolio", attachOptionalAuth, createPortfolioItem);
router.delete("/portfolio/:id", attachOptionalAuth, deletePortfolioItem);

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

