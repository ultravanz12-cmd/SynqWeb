const fs = require("fs");

const files = [
  "backend/database/userStore.js",
  "backend/controllers/settingsController.js",
  "backend/routes/settings.routes.js",
  "backend/routes/workspace.routes.js",
  "public/synqweb/dashboard.html",
  "public/synqweb/dashboard.js"
];

let allClean = true;
for (const f of files) {
  const c = fs.readFileSync(f, "utf8");
  const lines = c.split("\n");
  let hasRealConflict = false;
  lines.forEach((l, i) => {
    if (/^(<<<<<<< |=======$|>>>>>>> )/.test(l.trim())) {
      console.log("  " + f + " Line " + (i + 1) + ": " + l.trim());
      hasRealConflict = true;
      allClean = false;
    }
  });
  if (!hasRealConflict) {
    console.log("OK: " + f + " - clean");
  }
}

console.log("\n" + (allClean ? "ALL FILES CLEAN" : "STILL HAVE CONFLICTS"));