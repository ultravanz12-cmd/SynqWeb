const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const path = require("path");

const config = require("./config/auth");
const sessionMiddleware = require("./config/session");
const loginRoutes = require("./routes/login_routes");
const pageRoutes = require("./routes/page_routes");
const { notFound, errorHandler } = require("./middleware/error_handler");

const app = express();
const frontendDir = path.join(__dirname, "..", "frontend");
const viewsDir = path.join(__dirname, "..", "views");

app.disable("x-powered-by");

// EJS templates live outside frontend/ so express.static() can never expose
// raw template source. Pages keep their original URLs via routes/page_routes.
app.set("views", viewsDir);
app.set("view engine", "ejs");

// Behind a reverse proxy (nginx, Render, Fly, ...) the real client IP comes
// from X-Forwarded-For. Only trust it in production; in development it would
// let callers spoof req.ip and dodge the login rate limiter.
if (config.isProduction()) {
  app.set("trust proxy", 1);
}

// Credentials are cookies, so the origin must be explicit. Set CLIENT_ORIGIN
// to a comma-separated allowlist in production; reflect any origin in dev.
const allowedOrigins = (process.env.CLIENT_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true,
  })
);

app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));
app.use(cookieParser());
app.use(sessionMiddleware);

// Static UI assets (CSS, client JS, images, fonts) are served from the site
// root, so page-relative URLs like css/style.css work unchanged.
app.use(express.static(frontendDir));

// Server-rendered pages: gets, portals and the legacy redirect shims.
app.use(pageRoutes);

// Backwards-compatible alias for asset links that still use /frontend/... .
app.use("/frontend", express.static(frontendDir));

// The pages themselves used to be static files under /frontend. Send those old
// HTML URLs to the template routes instead of returning a 404.
app.use("/frontend", (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (req.path !== "/" && !req.path.endsWith(".html")) return next();
  return res.redirect(301, req.originalUrl.slice("/frontend".length) || "/");
});

// Canonical auth API plus the original mount for backwards compatibility.
app.use("/api/auth", loginRoutes);
app.use("/login_routes", loginRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
