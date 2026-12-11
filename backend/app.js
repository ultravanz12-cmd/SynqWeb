const express = require("express");
const cors = require("cors");
const path = require("path");
const loginRoutes = require("./routes/login_routes");

const app = express();
const ROOT_DIR = path.join(__dirname, "..");

app.use(cors());
app.use(express.json());

// Login page is the entry point of the app
app.get(["/", "/index.html", "/login.html"], (req, res) => {
  res.sendFile(path.join(ROOT_DIR, "login.html"));
});

app.get("/login.js", (req, res) => {
  res.sendFile(path.join(ROOT_DIR, "login.js"));
});

// Only expose front-end folders (never the backend source or .env)
app.use("/css", express.static(path.join(ROOT_DIR, "css")));
app.use("/assets", express.static(path.join(ROOT_DIR, "assets")));
app.use("/leadteach", express.static(path.join(ROOT_DIR, "leadteach")));
app.use("/dev", express.static(path.join(ROOT_DIR, "dev")));
app.use("/frontend", express.static(path.join(ROOT_DIR, "frontend")));
app.use("/login_routes", loginRoutes);

module.exports = app;
