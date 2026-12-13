const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const path = require("path");

const config = require("./config/auth");
const sessionMiddleware = require("./config/session");
const loginRoutes = require("./routes/login_routes");
const { notFound, errorHandler } = require("./middleware/error_handler");

const app = express();

app.disable("x-powered-by");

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

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "index.html"));
});

app.use("/frontend", express.static(path.join(__dirname, "..", "frontend")));

// Canonical auth API plus the original mount for backwards compatibility.
app.use("/api/auth", loginRoutes);
app.use("/login_routes", loginRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
