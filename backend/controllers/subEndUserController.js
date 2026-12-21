"use strict";

/**
 * Sub End Users: accounts that test one project and report its issues. A main
 * End User adds them from the Projects screen of the End User portal; the Admin
 * and the Super Admin add them from the project's details.
 *
 *   GET  /api/workspace/projects/:id/sub-end-users   End User: the ones I added
 *                                                    Staff: every one of the project
 *   POST /api/workspace/projects/:id/sub-end-users   add one (signs in right away)
 *
 * A Sub End User is an ordinary End User account with parentUserId (who added
 * it) and testerProjectId (the project it tests). It sees and reports on that
 * project only, and can add more testers to that same project. Changing, disabling or removing
 * one stays with the Admin and the Super Admin (App Settings > Accounts).
 */

const crypto = require("crypto");
const { asyncHandler, formatTimestamp, isValidEmail, validatePasswordStrength } = require("../global");
const { ROLE_LABELS, canAddSubEndUsers, isSubEndUser, hashPassword, readStore, writeStore } = require("../database/userStore");
const { readWorkspaceStore } = require("../database/workspaceStore");
const { logAuditFromReq } = require("../database/auditStore");

// Same limits as the End User form in the Developer portal
const LIMITS = Object.freeze({ name: 120, username: 60, email: 254, passwordMax: 128 });
const MAX_PER_PROJECT = 25;
// The Admin and the Super Admin manage every project's Sub End Users
const STAFF_ROLES = new Set(["leadtech", "admin"]);

function isStaff(user) {
  return Boolean(user && STAFF_ROLES.has(user.role));
}

function toSubEndUser(user) {
  return {
    id: user.id,
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    status: user.status,
    createdAt: user.createdAt,
  };
}

function addedFor(users, parentId, projectId) {
  return users.filter((u) => u.parentUserId === parentId && u.testerProjectId === projectId);
}

// Staff see who added each one ("Removed account" once that account is gone)
function withAddedBy(users, allUsers) {
  const nameById = new Map(allUsers.map((u) => [u.id, u.displayName || u.username]));
  return users.map((u) => ({ ...toSubEndUser(u), addedBy: nameById.get(u.parentUserId) || "Removed account" }));
}

function newestFirst(a, b) {
  return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
}

/**
 * The project from the URL, if it is one people can still report on and this
 * account may manage testers of (a Sub End User: only the project it tests).
 */
async function findOpenProject(req) {
  const projectId = String(req.params.id || "").trim();
  if (isSubEndUser(req.user) && projectId !== req.user.testerProjectId) return null;
  const workspace = await readWorkspaceStore();
  return workspace.projects.find((p) => p.id === projectId && p.status !== "completed") || null;
}

// Sends the response and returns true when this account may not manage Sub End Users
function refuse(req, res) {
  if (isStaff(req.user) || canAddSubEndUsers(req.user)) return false;
  res.status(403).json({ error: "This account cannot add Sub End Users." });
  return true;
}

function validate(body, requireStrong) {
  const input = {
    displayName: String(body.displayName || "").trim(),
    username: String(body.username || "").trim(),
    email: String(body.email || "").trim().toLowerCase(),
    password: String(body.password || ""),
  };
  const fieldErrors = {};

  if (!input.displayName) fieldErrors.displayName = "Enter the person's full name.";
  else if (input.displayName.length > LIMITS.name) {
    fieldErrors.displayName = `Keep the name to ${LIMITS.name} characters or fewer.`;
  }

  if (!input.username) fieldErrors.username = "Choose a username.";
  else if (/\s/.test(input.username)) fieldErrors.username = "A username cannot contain spaces.";
  else if (input.username.length > LIMITS.username) {
    fieldErrors.username = `Keep the username to ${LIMITS.username} characters or fewer.`;
  }

  if (!isValidEmail(input.email) || input.email.length > LIMITS.email) {
    fieldErrors.email = "Enter a valid email, like name@company.com.";
  }

  const passwordError = validatePasswordStrength(input.password, requireStrong);
  if (passwordError) fieldErrors.password = passwordError;
  else if (input.password.length > LIMITS.passwordMax) {
    fieldErrors.password = `Keep the password to ${LIMITS.passwordMax} characters or fewer.`;
  }

  return { input, fieldErrors };
}

// GET /api/workspace/projects/:id/sub-end-users
const listSubEndUsers = asyncHandler(async (req, res) => {
  if (refuse(req, res)) return undefined;
  const project = await findOpenProject(req);
  if (!project) return res.status(404).json({ error: "That project is not available." });

  const store = await readStore();
  if (isStaff(req.user)) {
    const testers = store.users.filter((u) => u.role === "enduser" && u.testerProjectId === project.id).sort(newestFirst);
    return res.status(200).json({ users: withAddedBy(testers, store.users), max: MAX_PER_PROJECT });
  }
  const users = addedFor(store.users, req.user.id, project.id).sort(newestFirst).map(toSubEndUser);

  return res.status(200).json({ users, max: MAX_PER_PROJECT });
});

// POST /api/workspace/projects/:id/sub-end-users
const createSubEndUser = asyncHandler(async (req, res) => {
  if (refuse(req, res)) return undefined;
  const project = await findOpenProject(req);
  if (!project) return res.status(404).json({ error: "That project is not available." });

  const store = await readStore();
  const { input, fieldErrors } = validate(req.body || {}, Boolean(store.settings.requireStrongPasswords));

  const taken = (field, value) => store.users.some((u) => String(u[field] || "").toLowerCase() === value.toLowerCase());
  if (!fieldErrors.username && taken("username", input.username)) {
    fieldErrors.username = "That username is already taken. Choose another one.";
  }
  if (!fieldErrors.email && taken("email", input.email)) {
    fieldErrors.email = "That email is already used by another account.";
  }
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }

  if (addedFor(store.users, req.user.id, project.id).length >= MAX_PER_PROJECT) {
    return res.status(409).json({ error: `You can add up to ${MAX_PER_PROJECT} Sub End Users to one project.` });
  }

  const now = formatTimestamp();
  const newUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    username: input.username,
    email: input.email,
    displayName: input.displayName,
    role: "enduser",
    roleLabel: ROLE_LABELS.enduser,
    specialty: "",
    status: "active",
    isMain: false,
    allowedModules: [],
    parentUserId: req.user.id,
    testerProjectId: project.id,
    passwordHash: await hashPassword(input.password),
    createdAt: now,
    updatedAt: now,
  };

  store.users.unshift(newUser);
  await writeStore(store);

  await logAuditFromReq(req, {
    category: "account",
    action: "account.sub_end_user_created",
    severity: "info",
    targetType: "user",
    targetId: newUser.id,
    targetLabel: `${newUser.displayName} (${newUser.email})`,
    details: `Added Sub End User "${newUser.username}" to test ${project.projectCode} ("${project.name}").`,
    metadata: { userId: newUser.id, parentUserId: req.user.id, projectId: project.id, role: newUser.role },
  });

  const user = isStaff(req.user) ? withAddedBy([newUser], store.users)[0] : toSubEndUser(newUser);
  return res.status(201).json({ user });
});

module.exports = { listSubEndUsers, createSubEndUser };
