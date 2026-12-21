"use strict";

const fs = require("fs");
const { execFileSync } = require("child_process");

// Git writes conflict markers at the start of a line. "=======" alone is also
// a Markdown heading underline, so it only counts inside a <<<<<<< block.
const START_MARKER = /^<<<<<<< /;
const BASE_MARKER = /^\|\|\|\|\|\|\| /;
const MIDDLE_MARKER = /^=======\r?$/;
const END_MARKER = /^>>>>>>> /;

// Every file Git knows about, plus new files that are not ignored
function listRepoFiles() {
  const output = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );
  const unique = new Set(output.split("\0").filter(Boolean));
  return Array.from(unique).sort();
}

function readTextFile(file) {
  let buffer;
  try {
    buffer = fs.readFileSync(file);
  } catch (_err) {
    return null; // Deleted in the working tree
  }
  // A NUL byte near the start means an image, archive or other binary file
  if (buffer.subarray(0, 8000).includes(0)) return null;
  return buffer.toString("utf8");
}

// Line numbers (1-based) of every conflict marker in the text
function findConflictLines(text) {
  const found = [];
  let insideConflict = false;
  text.split("\n").forEach((line, index) => {
    if (START_MARKER.test(line)) {
      insideConflict = true;
      found.push(index + 1);
    } else if (END_MARKER.test(line)) {
      insideConflict = false;
      found.push(index + 1);
    } else if (insideConflict && (BASE_MARKER.test(line) || MIDDLE_MARKER.test(line))) {
      found.push(index + 1);
    }
  });
  return found;
}

function checkConflictMarkers() {
  console.log("=== Merge Conflict Verification ===\n");
  let files;
  try {
    files = listRepoFiles();
  } catch (err) {
    console.log("FAIL: could not list the repository files with git (" + err.message + ")");
    return false;
  }

  let scanned = 0;
  let allClean = true;
  for (const file of files) {
    const text = readTextFile(file);
    if (text === null) continue;
    scanned += 1;
    const lines = findConflictLines(text);
    if (lines.length) {
      allClean = false;
      console.log("FAIL: " + file + " has conflict marker(s) on line " + lines.join(", "));
    }
  }
  console.log((allClean ? "OK:   " : "\n") + "Scanned " + scanned + " text files" +
    (allClean ? " - no conflict markers" : ""));
  return allClean;
}

function readIfPresent(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (_err) {
    return "";
  }
}

function yesNo(text, needle) {
  return text.includes(needle) ? "YES" : "NO";
}

function reportFeatures() {
  console.log("\n=== Feature Verification ===\n");

  // Auto-add dev to team preserved
  const sc = readIfPresent("backend/controllers/settingsController.js");
  console.log("Auto-add dev to team:", yesNo(sc, "Automatically add new developer accounts to the Dev Team"));

  // 4-role system in userStore
  const us = readIfPresent("backend/database/userStore.js");
  ["managedRolesFor", "visibleRolesFor", "canManageAccount", "isSuperAdmin", "effectiveModules"]
    .forEach((name) => console.log(name + ":", yesNo(us, name)));

  // Audit tracker in dashboard.html
  const dh = readIfPresent("public/synqweb/dashboard.html");
  console.log("Audit tracker script:", yesNo(dh, "synq-audit-tracker.js"));
  console.log("System monitor nav:", yesNo(dh, "system-monitor"));
}

const allClean = checkConflictMarkers();
reportFeatures();
console.log("\n" + (allClean ? "ALL CHECKS PASSED" : "SOME CHECKS FAILED"));
process.exit(allClean ? 0 : 1);
