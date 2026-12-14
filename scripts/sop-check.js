"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT_DIR = path.resolve(__dirname, "..");
const errors = [];

function fail(msg) {
  errors.push(msg);
}

function walkFiles(dir, extFilter) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      results.push(...walkFiles(fullPath, extFilter));
    } else if (!extFilter || entry.name.endsWith(extFilter)) {
      results.push(fullPath);
    }
  }
  return results;
}

function rel(p) {
  return path.relative(ROOT_DIR, p).replace(/\\/g, "/");
}

// 1. Canonical structure & SOP files
const requiredPaths = [
  "AGENTS.md",
  ".env.example",
  ".agents/skills/system-sop/SKILL.md",
  ".agents/skills/frontend-standards/SKILL.md",
  ".agents/skills/backend-architecture/SKILL.md",
  "backend/config/env.js",
  "backend/controllers",
  "backend/database/connection.js",
  "backend/database/migrations/builder_db",
  "backend/database/seeders/index.js",
  "backend/global/index.js",
  "backend/middleware/security.js",
  "backend/middleware/requestLogger.js",
  "backend/middleware/errorHandler.js",
  "backend/routes/index.js",
  "backend/app.js",
  "backend/server.js",
  "Dockerfile",
  "docker-compose.yml",
];

for (const p of requiredPaths) {
  if (!fs.existsSync(path.join(ROOT_DIR, p))) {
    fail(`[Structure SOP] Missing required path: ${p}`);
  }
}

// 2. Ensure .env secrets are not tracked by git
try {
  const trackedEnv = execFileSync("git", ["ls-files", ".env", "backend/.env"], {
    cwd: ROOT_DIR,
    encoding: "utf8",
  }).trim();
  if (trackedEnv) {
    fail(`[Security SOP] Sensitive .env file is tracked in git: ${trackedEnv}`);
  }
} catch {
  // Ignore if git is unavailable in isolated build environments
}

// 3. JavaScript syntax check (backend + public)
const jsFiles = [
  ...walkFiles(path.join(ROOT_DIR, "backend"), ".js"),
  ...walkFiles(path.join(ROOT_DIR, "public"), ".js"),
];

for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (err) {
    fail(`[Syntax] ${rel(file)}: ${err.stderr?.toString() || err.message}`);
  }
}

// 4. Backend SOP: no SQL CREATE TABLE outside database/migrations/builder_db
const backendJs = walkFiles(path.join(ROOT_DIR, "backend"), ".js");
for (const file of backendJs) {
  const normalized = rel(file);
  const content = fs.readFileSync(file, "utf8");

  if (!normalized.startsWith("backend/database/migrations/builder_db/") && /CREATE\s+TABLE/i.test(content)) {
    fail(`[Database SOP] CREATE TABLE found outside backend/database/migrations/builder_db/: ${normalized}`);
  }

  if (normalized.startsWith("backend/routes/") && /\b(fetch\s*\(|axios\b)/i.test(content)) {
    fail(`[Controller SOP] External API call found in route (${normalized}); move to backend/controllers/.`);
  }
}

// 5. Backend security checks in app.js
const appJsPath = path.join(ROOT_DIR, "backend/app.js");
if (fs.existsSync(appJsPath)) {
  const appContent = fs.readFileSync(appJsPath, "utf8");
  if (!appContent.includes('app.disable("x-powered-by")')) {
    fail("[Security SOP] backend/app.js must disable x-powered-by.");
  }
  if (!appContent.includes("securityHeaders")) {
    fail("[Security SOP] backend/app.js must apply securityHeaders middleware.");
  }
}

// 6. Frontend SOP (AGENTS.md): HTML5 & Vanilla JS checks
const htmlFiles = walkFiles(path.join(ROOT_DIR, "public"), ".html");
for (const file of htmlFiles) {
  const normalized = rel(file);
  const content = fs.readFileSync(file, "utf8");

  if (!/<meta\s+charset=["']?UTF-8["']?/i.test(content)) {
    fail(`[Frontend HTML SOP] Missing <meta charset="UTF-8"> in ${normalized}`);
  }
  if (!/<meta\s+name=["']viewport["']/i.test(content)) {
    fail(`[Frontend HTML SOP] Missing viewport meta tag in ${normalized}`);
  }
  if (!/<title>.*<\/title>/is.test(content)) {
    fail(`[Frontend HTML SOP] Missing <title> in ${normalized}`);
  }
  if (/\s(onclick|onsubmit|onchange|oninput|style)=["']/i.test(content)) {
    fail(`[Frontend HTML SOP] Inline event handler or style="" found in ${normalized}`);
  }
}

const publicJs = walkFiles(path.join(ROOT_DIR, "public"), ".js");
for (const file of publicJs) {
  const normalized = rel(file);
  const content = fs.readFileSync(file, "utf8");

  if (!/['"]use strict['"];/.test(content)) {
    fail(`[Frontend JS SOP] Missing 'use strict'; in ${normalized}`);
  }
}

if (errors.length > 0) {
  console.error(`\nSOP Check FAILED (${errors.length} issue${errors.length === 1 ? "" : "s"}):\n`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `[SOP Check] PASSED (${jsFiles.length} JS files, ${htmlFiles.length} HTML files, structure & security verified).`
);

