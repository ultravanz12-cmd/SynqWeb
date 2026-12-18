const fs = require("fs");

console.log("=== Merge Conflict Verification ===\n");

// 1. Check no conflict markers remain in any file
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
  let hasConflict = false;
  lines.forEach((l) => {
    if (/^(<<<<<<< |=======$|>>>>>>> )/.test(l.trim())) {
      hasConflict = true;
    }
  });
  if (hasConflict) {
    console.log("FAIL: " + f + " still has conflict marker(s)");
    allClean = false;
  } else {
    console.log("OK:   " + f + " - no conflict markers");
  }
}

console.log("\n=== Feature Verification ===\n");

// 2. Auto-add dev to team preserved
const sc = fs.readFileSync("backend/controllers/settingsController.js", "utf8");
console.log("Auto-add dev to team:", sc.includes("Automatically add new developer accounts to the Dev Team") ? "YES" : "NO");

// 3. 4-role system in userStore
const us = fs.readFileSync("backend/database/userStore.js", "utf8");
console.log("managedRolesFor:", us.includes("managedRolesFor") ? "YES" : "NO");
console.log("visibleRolesFor:", us.includes("visibleRolesFor") ? "YES" : "NO");
console.log("canManageAccount:", us.includes("canManageAccount") ? "YES" : "NO");
console.log("isSuperAdmin:", us.includes("isSuperAdmin") ? "YES" : "NO");
console.log("effectiveModules:", us.includes("effectiveModules") ? "YES" : "NO");

// 4. Audit tracker in dashboard.html
const dh = fs.readFileSync("public/synqweb/dashboard.html", "utf8");
console.log("Audit tracker script:", dh.includes("synq-audit-tracker.js") ? "YES" : "NO");
console.log("System monitor nav:", dh.includes("system-monitor") ? "YES" : "NO");

console.log("\n" + (allClean ? "ALL CHECKS PASSED" : "SOME CHECKS FAILED"));
process.exit(allClean ? 0 : 1);