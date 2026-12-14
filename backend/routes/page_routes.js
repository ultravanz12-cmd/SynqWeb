const express = require("express");
const router = express.Router();

const {
  authPage,
  leadPortal,
  devPortal,
  loginRedirectPage,
  dashboardRedirectPage,
} = require("../config/portal_views");

/**
 * Server-rendered pages.
 *
 * The original .html URLs are preserved so bookmarks, redirects, and the
 * browser controllers' relative asset paths keep working unchanged.
 */

router.get(["/", "/index.html"], (req, res) => {
  res.render("index", authPage);
});

router.get("/login.html", (req, res) => {
  res.render("login", loginRedirectPage);
});

router.get("/dashboard.html", (req, res) => {
  res.render("dashboard", dashboardRedirectPage);
});

router.get("/leadteach/dashboard.html", (req, res) => {
  res.render("leadteach/dashboard", leadPortal);
});

router.get("/dev/dev-dashboard.html", (req, res) => {
  res.render("dev/dev-dashboard", devPortal);
});

module.exports = router;
