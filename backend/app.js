const express = require("express");
const cors = require("cors");
const path = require("path");
const loginRoutes = require("./routes/login_routes");

const app = express();

// Everything the browser may load lives in frontend/. Only that folder is
// served, so backend/, .env, package.json and node_modules stay private.
const PUBLIC_DIR = path.join(__dirname, "..", "frontend");

// Friendly URLs (no ".html") redirect to the real page, so relative links
// inside each page (../css, dashboard.js, ...) keep resolving correctly.
const PAGE_REDIRECTS = {
  "/index": "/",
  "/login": "/",
  "/dashboard": "/leadtech/dashboard.html",
  "/leadtech": "/leadtech/dashboard.html",
  "/dev": "/dev/dev-dashboard.html",
};

app.use(cors());
app.use(express.json());

// Browsers request /favicon.ico on every page; the app has no favicon yet,
// so answer "No Content" instead of logging a 404 in the console.
app.get("/favicon.ico", (req, res) => {
  res.status(204).end();
});

Object.entries(PAGE_REDIRECTS).forEach(([from, to]) => {
  app.get([from, `${from}/`], (req, res) => {
    res.redirect(to);
  });
});

// The Lead Tech folder used to be named "leadteach". Accounts saved in
// localStorage before the rename still point there, so forward them.
app.get(["/leadteach", "/leadteach/{*rest}"], (req, res) => {
  const rest = req.params.rest ? req.params.rest.join("/") : "";
  res.redirect(301, rest ? `/leadtech/${rest}` : "/leadtech/dashboard.html");
});

app.use(express.static(PUBLIC_DIR));

app.use("/login_routes", loginRoutes);

// Anything still unmatched gets a clear 404 instead of Express's bare
// "Cannot GET" text.
app.use((req, res) => {
  res
    .status(404)
    .set("X-Content-Type-Options", "nosniff")
    .type("text/plain")
    .send(`Page not found: ${req.path}`);
});

module.exports = app;
