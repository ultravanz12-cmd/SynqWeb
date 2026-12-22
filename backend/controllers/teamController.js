"use strict";

/**
 * Dev Team module: developer roster, workload and specialty change requests.
 *
 * The Admin (or the Super Admin) creates developer accounts here (the account and its team
 * profile in one step), or adds a developer account made earlier in App
 * Settings. A developer is on the team while their profile (capacity,
 * availability) exists; removing them from the team keeps their account.
 * Workload (active and critical tickets, SLA on time) comes from the tickets
 * assigned to each developer.
 *
 * A developer's specialty is locked on the Dev Team screen. The Admin files a
 * specialty change request and the Super Admin approves or rejects it.
 *
 * A developer can edit part of their own profile (PATCH /team/me): their photo,
 * name, username, email, description, availability and availability note.
 * Everything else on the profile
 * (OWN_PROFILE_FIELDS is the allow-list) stays with the Admin and the Super Admin.
 * Photo and description are kept in developer_portfolio_profiles, shared with the
 * Portfolio form. Their first save must include a description: it sets
 * setup_completed_at and so finishes the one-time profile setup that the Dev
 * Portal shows before anything else.
 *
 * Roster routes run behind requireAuth("leadtech", "admin"); the specialty review routes
 * behind requireAuth("leadtech") (Super Admin). req.user is that account.
 * Both stores are read once per request and joined through Maps, so there are
 * no per-row lookups.
 */

const crypto = require("crypto");
const { asyncHandler, formatTimestamp, isValidEmail, validateAvatarUrl, validatePasswordStrength } = require("../global");
const { getDefaultModulesForUser, hashPassword, readStore, writeStore } = require("../database/userStore");
const { readWorkspaceStore, writeWorkspaceStore } = require("../database/workspaceStore");
const { getDeveloperProfile, saveDeveloperProfile } = require("../database/developerPortfolioStore");
const { logAuditFromReq } = require("../database/auditStore");
const { workloadByAssignee } = require("./ticketController");

const SPECIALTIES = Object.freeze(["Backend", "Frontend", "Fullstack", "Database", "Mobile", "Infrastructure"]);
const SPECIALTY_SET = new Set(SPECIALTIES);
const AVAILABILITY = new Set(["available", "out_of_office"]);
const ACCOUNT_STATUSES = new Set(["active", "disabled"]);
const REQUEST_STATUSES = new Set(["pending", "approved", "rejected"]);
const DECISIONS = { approve: "approved", reject: "rejected" };

// What a developer may send for their own profile; anything else is refused
// (field -> its name in the audit log).
const OWN_ACCOUNT_FIELDS = new Map([
  ["displayName", "name"],
  ["username", "username"],
  ["email", "email"],
]);
const OWN_SETUP_FIELDS = new Map([
  ["bio", "description"],
  ["avatarUrl", "photo"],
]);
const OWN_DUTY_FIELDS = new Map([
  ["availability", "availability"],
  ["availabilityNote", "availability note"],
]);
const OWN_PROFILE_FIELDS = new Set([
  ...OWN_ACCOUNT_FIELDS.keys(),
  ...OWN_SETUP_FIELDS.keys(),
  ...OWN_DUTY_FIELDS.keys(),
]);

const DEFAULT_CAPACITY = 5;
const MIN_CAPACITY = 1;
const MAX_CAPACITY = 20;
const MAX_LIST = 200;
const MAX_NAME_LENGTH = 120;
const MAX_OWN_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MAX_BIO_LENGTH = 500;
const MAX_NOTE_LENGTH = 80;
const MAX_REASON_LENGTH = 200;
const USERNAME_PATTERN = /^[A-Za-z0-9._@-]{3,60}$/;
const NO_LOAD = Object.freeze({ active: 0, critical: 0, resolved: 0, onTime: 0 });

function parseCapacity(value) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n) || n < MIN_CAPACITY || n > MAX_CAPACITY) return null;
  return n;
}

function parseLimit(value) {
  return Math.min(MAX_LIST, Math.max(1, Number.parseInt(value || String(MAX_LIST), 10) || MAX_LIST));
}

function cleanName(value) {
  return String(value || "").trim().slice(0, MAX_NAME_LENGTH);
}

function newProfile(userId, capacity, addedBy) {
  return {
    userId,
    capacity,
    availability: "available",
    availabilityNote: "",
    addedBy: addedBy || "",
    joinedAt: formatTimestamp(),
    updatedAt: formatTimestamp(),
  };
}

/**
 * Stores written before team membership existed treated every developer
 * account as a team member. Keep them on the team once, so upgrading the app
 * does not empty anyone's roster.
 */
function seedLegacyMembers(workspace, users) {
  if (workspace.teamSeeded) return false;
  const existing = new Set(workspace.teamProfiles.map((p) => p.userId));
  for (const user of users) {
    if (user.role === "dev" && !existing.has(user.id)) {
      workspace.teamProfiles.push(newProfile(user.id, DEFAULT_CAPACITY, ""));
    }
  }
  workspace.teamSeeded = true;
  return true;
}

async function loadContext() {
  const [userStore, workspace] = await Promise.all([readStore(), readWorkspaceStore()]);
  if (seedLegacyMembers(workspace, userStore.users)) {
    await writeWorkspaceStore(workspace);
  }
  return { userStore, workspace };
}

function resolveTeamStatus(user, profile, load) {
  if (user.status === "disabled") return "disabled";
  if (profile.availability === "out_of_office") return "out_of_office";
  if (load.active >= profile.capacity) return "at_capacity";
  return "available";
}

function toMember(user, profile, pendingRequest, load = NO_LOAD) {
  return {
    id: user.id,
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    specialty: user.specialty || "Fullstack",
    roleLabel: user.roleLabel || "Developer",
    accountStatus: user.status,
    capacity: profile.capacity,
    availability: profile.availability,
    availabilityNote: profile.availabilityNote || "",
    activeTickets: load.active,
    criticalTickets: load.critical,
    resolvedTickets: load.resolved,
    slaOnTimePct: load.resolved ? Math.round((load.onTime / load.resolved) * 1000) / 10 : null,
    teamStatus: resolveTeamStatus(user, profile, load),
    pendingSpecialtyRequest: pendingRequest
      ? { id: pendingRequest.id, requestedSpecialty: pendingRequest.requestedSpecialty, createdAt: pendingRequest.createdAt }
      : null,
    joinedAt: profile.joinedAt || null,
  };
}

function pendingRequestsByUser(requests) {
  const map = new Map();
  for (const r of requests) {
    if (r.status === "pending") map.set(r.userId, r);
  }
  return map;
}

function buildMembers(users, workspace) {
  const userById = new Map(users.filter((u) => u.role === "dev").map((u) => [u.id, u]));
  const pending = pendingRequestsByUser(workspace.specialtyRequests);
  const loads = workloadByAssignee(workspace.tickets);
  const members = [];
  for (const profile of workspace.teamProfiles) {
    const user = userById.get(profile.userId);
    if (user) members.push(toMember(user, profile, pending.get(user.id), loads.get(user.id)));
  }
  return members.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

function buildCandidates(users, profiles) {
  const onTeam = new Set(profiles.map((p) => p.userId));
  return users
    .filter((u) => u.role === "dev" && u.status === "active" && !onTeam.has(u.id))
    .map((u) => ({ id: u.id, displayName: u.displayName, email: u.email, specialty: u.specialty || "Fullstack" }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

function buildSummary(members) {
  const summary = {
    members: members.length,
    available: 0,
    atCapacity: 0,
    outOfOffice: 0,
    disabled: 0,
    pendingRequests: 0,
    onDutyActiveTickets: 0,
    onDutyCapacity: 0,
  };
  for (const m of members) {
    if (m.teamStatus === "available") summary.available += 1;
    else if (m.teamStatus === "at_capacity") summary.atCapacity += 1;
    else if (m.teamStatus === "out_of_office") summary.outOfOffice += 1;
    else if (m.teamStatus === "disabled") summary.disabled += 1;
    if (m.pendingSpecialtyRequest) summary.pendingRequests += 1;

    if (m.teamStatus === "available" || m.teamStatus === "at_capacity") {
      summary.onDutyActiveTickets += m.activeTickets;
      summary.onDutyCapacity += m.capacity;
    }
  }
  return summary;
}

function findMemberContext(userStore, workspace, userId) {
  const user = userStore.users.find((u) => u.id === userId && u.role === "dev");
  const profileIdx = workspace.teamProfiles.findIndex((p) => p.userId === userId);
  return { user, profileIdx };
}

// GET /api/workspace/team
const getTeam = asyncHandler(async (req, res) => {
  const limit = parseLimit(req.query.limit);
  const { userStore, workspace } = await loadContext();
  const members = buildMembers(userStore.users, workspace);

  res.status(200).json({
    members: members.slice(0, limit),
    candidates: buildCandidates(userStore.users, workspace.teamProfiles).slice(0, limit),
    summary: buildSummary(members),
    specialties: SPECIALTIES,
    limits: { minCapacity: MIN_CAPACITY, maxCapacity: MAX_CAPACITY },
  });
});

function loadFor(workspace, userId) {
  return workloadByAssignee(workspace.tickets.filter((t) => t.assigneeId === userId)).get(userId);
}

function validateNewDeveloper(body, users, requireStrong) {
  const input = {
    displayName: cleanName(body.displayName),
    username: String(body.username || "").trim(),
    email: String(body.email || "").trim().toLowerCase(),
    specialty: String(body.specialty || "").trim(),
    password: String(body.password || ""),
    capacity: parseCapacity(body.capacity === undefined ? DEFAULT_CAPACITY : body.capacity),
  };
  const fieldErrors = {};
  if (!input.displayName) fieldErrors.displayName = "Enter the developer's full name.";
  if (!USERNAME_PATTERN.test(input.username)) {
    fieldErrors.username = "Use 3 to 60 letters, numbers, dots, dashes or underscores, with no spaces.";
  }
  if (!isValidEmail(input.email)) fieldErrors.email = "Enter a valid email address, like name@company.com.";
  if (!SPECIALTY_SET.has(input.specialty)) fieldErrors.specialty = "Choose a specialty.";
  const passwordError = validatePasswordStrength(input.password, requireStrong);
  if (passwordError) fieldErrors.password = passwordError;
  if (input.capacity === null) fieldErrors.capacity = `Use a whole number from ${MIN_CAPACITY} to ${MAX_CAPACITY}.`;

  const username = input.username.toLowerCase();
  for (const u of users) {
    if (!fieldErrors.username && u.username.toLowerCase() === username) {
      fieldErrors.username = "That username is taken. Try another one.";
    }
    if (!fieldErrors.email && u.email.toLowerCase() === input.email) {
      fieldErrors.email = "Another account already uses this email.";
    }
  }
  return { input, fieldErrors };
}

// POST /api/workspace/team/developers  (Admin creates a developer account and adds it to the team)
const createDeveloper = asyncHandler(async (req, res) => {
  const { userStore, workspace } = await loadContext();
  const { input, fieldErrors } = validateNewDeveloper(
    req.body || {},
    userStore.users,
    Boolean(userStore.settings.requireStrongPasswords)
  );
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }

  const now = formatTimestamp();
  const account = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    username: input.username,
    email: input.email,
    displayName: input.displayName,
    role: "dev",
    roleLabel: `${input.specialty} Dev`,
    specialty: input.specialty,
    status: "active",
    isMain: false,
  };
  const user = {
    ...account,
    allowedModules: getDefaultModulesForUser(account),
    passwordHash: await hashPassword(input.password),
    createdAt: now,
    updatedAt: now,
  };
  userStore.users.unshift(user);
  await writeStore(userStore);

  const profile = newProfile(user.id, input.capacity, req.user.displayName);
  workspace.teamProfiles.push(profile);
  await writeWorkspaceStore(workspace);

  await logAuditFromReq(req, {
    category: "team",
    action: "team.developer_created",
    severity: "info",
    targetType: "user",
    targetId: user.id,
    targetLabel: `${user.displayName} (${user.email})`,
    details: `Created developer account "${user.username}" (${user.specialty}, capacity ${input.capacity}) and added to Dev Team.`,
    metadata: { userId: user.id, specialty: user.specialty, capacity: input.capacity },
  });

  res.status(201).json({ member: toMember(user, profile, null) });
});

// POST /api/workspace/team/members  { userId, capacity }
const addMember = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const userId = String(body.userId || "").trim();
  const capacity = parseCapacity(body.capacity === undefined ? DEFAULT_CAPACITY : body.capacity);

  const fieldErrors = {};
  if (!userId) fieldErrors.userId = "Choose a developer from the list.";
  if (capacity === null) fieldErrors.capacity = `Use a whole number from ${MIN_CAPACITY} to ${MAX_CAPACITY}.`;
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }

  const { userStore, workspace } = await loadContext();
  const { user, profileIdx } = findMemberContext(userStore, workspace, userId);
  if (!user) {
    return res.status(404).json({
      error: "That developer account no longer exists.",
      fieldErrors: { userId: "That developer account no longer exists. Pick another one." },
    });
  }
  if (user.status !== "active") {
    return res.status(409).json({
      error: "That account is disabled. Enable it in App Settings first.",
      fieldErrors: { userId: "This account is disabled. Enable it in App Settings first." },
    });
  }
  if (profileIdx !== -1) {
    return res.status(409).json({
      error: `${user.displayName} is already on the team.`,
      fieldErrors: { userId: `${user.displayName} is already on the team.` },
    });
  }

  const profile = newProfile(user.id, capacity, req.user.displayName);
  workspace.teamProfiles.push(profile);
  await writeWorkspaceStore(workspace);

  await logAuditFromReq(req, {
    category: "team",
    action: "team.member_added",
    severity: "info",
    targetType: "user",
    targetId: user.id,
    targetLabel: `${user.displayName} (${user.email})`,
    details: `Added ${user.displayName} to Dev Team with capacity ${capacity}.`,
    metadata: { userId: user.id, capacity },
  });

  res.status(201).json({ member: toMember(user, profile, null, loadFor(workspace, user.id)) });
});

// PATCH /api/workspace/team/members/:id
const updateMember = asyncHandler(async (req, res) => {
  const userId = String(req.params.id || "").trim();
  const body = req.body || {};
  const { userStore, workspace } = await loadContext();
  const { user, profileIdx } = findMemberContext(userStore, workspace, userId);

  if (!user || profileIdx === -1) {
    return res.status(404).json({ error: "Developer is not on the team." });
  }
  if (body.specialty !== undefined && String(body.specialty).trim() !== user.specialty) {
    return res.status(403).json({
      error: "Specialty changes need Super Admin approval. Use \"Request specialty change\" instead.",
    });
  }

  const nextProfile = { ...workspace.teamProfiles[profileIdx] };

  if (body.capacity !== undefined) {
    const capacity = parseCapacity(body.capacity);
    if (capacity === null) {
      return res.status(400).json({ error: `Capacity must be a whole number from ${MIN_CAPACITY} to ${MAX_CAPACITY}.` });
    }
    nextProfile.capacity = capacity;
  }
  if (body.availability !== undefined) {
    const availability = String(body.availability).trim().toLowerCase();
    if (!AVAILABILITY.has(availability)) {
      return res.status(400).json({ error: "Availability must be 'available' or 'out_of_office'." });
    }
    nextProfile.availability = availability;
  }
  if (body.availabilityNote !== undefined) {
    const note = String(body.availabilityNote).trim();
    if (note.length > MAX_NOTE_LENGTH) {
      return res.status(400).json({ error: `Availability note must be ${MAX_NOTE_LENGTH} characters or fewer.` });
    }
    nextProfile.availabilityNote = note;
  }
  if (nextProfile.availability === "available" && body.availabilityNote === undefined) {
    nextProfile.availabilityNote = "";
  }

  let nextUser = user;
  if (body.accountStatus !== undefined) {
    const status = String(body.accountStatus).trim().toLowerCase();
    if (!ACCOUNT_STATUSES.has(status)) {
      return res.status(400).json({ error: "Account status must be 'active' or 'disabled'." });
    }
    if (status !== user.status) {
      nextUser = { ...user, status, updatedAt: formatTimestamp() };
      userStore.users[userStore.users.findIndex((u) => u.id === userId)] = nextUser;
      await writeStore(userStore);
    }
  }

  nextProfile.updatedAt = formatTimestamp();
  workspace.teamProfiles[profileIdx] = nextProfile;
  await writeWorkspaceStore(workspace);

  await logAuditFromReq(req, {
    category: "team",
    action: nextUser.status !== user.status && nextUser.status === "disabled" ? "account.disabled" : "team.member_updated",
    severity: nextUser.status === "disabled" ? "warning" : "info",
    targetType: "user",
    targetId: userId,
    targetLabel: `${nextUser.displayName} (${nextUser.email})`,
    details: `Updated Dev Team member ${nextUser.displayName}: capacity=${nextProfile.capacity}, availability=${nextProfile.availability}, status=${nextUser.status}.`,
    metadata: {
      userId,
      capacity: nextProfile.capacity,
      availability: nextProfile.availability,
      accountStatus: nextUser.status,
    },
  });

  const pending = pendingRequestsByUser(workspace.specialtyRequests).get(userId);
  res.status(200).json({ member: toMember(nextUser, nextProfile, pending, loadFor(workspace, userId)) });
});

function cleanOwnProfile(body) {
  const input = {};
  for (const key of OWN_PROFILE_FIELDS) {
    if (body[key] !== undefined) input[key] = String(body[key] ?? "").replace(/\r\n/g, "\n").trim();
  }
  if (input.email !== undefined) input.email = input.email.toLowerCase();
  if (input.availability !== undefined) input.availability = input.availability.toLowerCase();
  return input;
}

function validateOwnProfile(input) {
  const fieldErrors = {};
  if (input.displayName === "") fieldErrors.displayName = "Enter your name.";
  else if (input.displayName && input.displayName.length > MAX_OWN_NAME_LENGTH) {
    fieldErrors.displayName = `Keep your name to ${MAX_OWN_NAME_LENGTH} characters or fewer.`;
  }
  if (input.username !== undefined && !USERNAME_PATTERN.test(input.username)) {
    fieldErrors.username = "Use 3 to 60 letters, numbers, dots, dashes or underscores, with no spaces.";
  }
  if (input.email !== undefined && (!isValidEmail(input.email) || input.email.length > MAX_EMAIL_LENGTH)) {
    fieldErrors.email = "Enter a valid email address, like name@company.com.";
  }
  if (input.bio && input.bio.length > MAX_BIO_LENGTH) {
    fieldErrors.bio = `Keep the description to ${MAX_BIO_LENGTH} characters or fewer.`;
  }
  const avatarError = validateAvatarUrl(input.avatarUrl);
  if (avatarError) fieldErrors.avatarUrl = avatarError;
  if (input.availability !== undefined && !AVAILABILITY.has(input.availability)) {
    fieldErrors.availability = "Choose Available or Out of Office.";
  }
  if (input.availabilityNote && input.availabilityNote.length > MAX_NOTE_LENGTH) {
    fieldErrors.availabilityNote = `Keep the note to ${MAX_NOTE_LENGTH} characters or fewer.`;
  }
  return fieldErrors;
}

// People sign in with either one, so neither may match another account's username or email
function findTakenSignIn(input, users, userId) {
  const fieldErrors = {};
  const others = users.filter((u) => u.id !== userId);
  const isTaken = (value) =>
    others.some((u) => u.username.toLowerCase() === value.toLowerCase() || u.email.toLowerCase() === value.toLowerCase());
  if (input.username !== undefined && isTaken(input.username)) {
    fieldErrors.username = "That username is taken. Try another one.";
  }
  if (input.email !== undefined && isTaken(input.email)) {
    fieldErrors.email = "Another account already uses this email.";
  }
  return fieldErrors;
}

/** Copies the given fields onto target and returns the labels of the ones that changed. */
function applyChanges(target, input, fields) {
  const changed = [];
  for (const [key, label] of fields) {
    if (input[key] === undefined || input[key] === (target[key] || "")) continue;
    target[key] = input[key];
    changed.push(label);
  }
  if (changed.length) target.updatedAt = formatTimestamp();
  return changed;
}

// PATCH /api/workspace/team/me  { any of OWN_PROFILE_FIELDS }
const updateOwnProfile = asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (Object.keys(body).some((key) => !OWN_PROFILE_FIELDS.has(key))) {
    return res.status(403).json({
      error: "You can only edit your photo, basic information, description and availability. Ask an Admin to change anything else.",
    });
  }
  const input = cleanOwnProfile(body);
  const fieldErrors = validateOwnProfile(input);
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }
  const [{ userStore, workspace }, savedSetup] = await Promise.all([loadContext(), getDeveloperProfile(req.user.id)]);
  const { user, profileIdx } = findMemberContext(userStore, workspace, req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found." });

  const takenErrors = findTakenSignIn(input, userStore.users, user.id);
  if (Object.keys(takenErrors).length) {
    return res.status(409).json({ error: "Please fix the highlighted fields.", fieldErrors: takenErrors });
  }
  const profile = workspace.teamProfiles[profileIdx] || null;
  if (!profile && [...OWN_DUTY_FIELDS.keys()].some((key) => input[key] !== undefined)) {
    return res.status(409).json({ error: "You are not on the Dev Team yet, so there is no duty status to change." });
  }

  // The row may already exist (e.g. from the Portfolio form) without the setup done
  const finishesSetup = !savedSetup || !savedSetup.completedAt;
  if (finishesSetup && !input.bio) {
    return res.status(400).json({
      error: "Please fix the highlighted fields.",
      fieldErrors: { bio: "Add a short description to finish your profile." },
    });
  }

  const accountChanges = applyChanges(user, input, OWN_ACCOUNT_FIELDS);
  if (accountChanges.length) await writeStore(userStore);
  const dutyChanges = profile ? applyChanges(profile, input, OWN_DUTY_FIELDS) : [];
  if (dutyChanges.length) await writeWorkspaceStore(workspace);

  // Saved last: if anything above fails, the setup is not marked as done
  let setup = savedSetup || { avatarUrl: "", bio: "" };
  const setupChanges = applyChanges(setup, input, OWN_SETUP_FIELDS);
  if (setupChanges.length || finishesSetup) setup = await saveDeveloperProfile(user.id, setup);

  const changed = [...accountChanges, ...setupChanges, ...dutyChanges];
  if (changed.length || finishesSetup) {
    await logAuditFromReq(req, {
      category: "team",
      action: finishesSetup ? "team.profile_setup_completed" : "team.profile_self_updated",
      severity: "info",
      targetType: "user",
      targetId: user.id,
      targetLabel: `${user.displayName} (${user.email})`,
      details: finishesSetup
        ? `${user.displayName} finished setting up their profile.`
        : `${user.displayName} updated their own profile: ${changed.join(", ")}.`,
      metadata: { userId: user.id, changed },
    });
  }

  res.status(200).json({
    profile: {
      displayName: user.displayName,
      username: user.username,
      email: user.email,
      bio: setup.bio,
      avatarUrl: setup.avatarUrl,
      profileCompletedAt: setup.completedAt,
      availability: profile ? profile.availability : "unassigned",
      availabilityNote: profile ? profile.availabilityNote || "" : "",
    },
    changed,
  });
});

// DELETE /api/workspace/team/members/:id  (removes from the team; the account stays)
const removeMember = asyncHandler(async (req, res) => {
  const userId = String(req.params.id || "").trim();
  const { workspace } = await loadContext();
  const profileIdx = workspace.teamProfiles.findIndex((p) => p.userId === userId);
  if (profileIdx === -1) {
    return res.status(404).json({ error: "Developer is not on the team." });
  }
  const load = loadFor(workspace, userId) || NO_LOAD;
  if (load.active > 0) {
    return res.status(409).json({
      error: `Reassign their ${load.active} active ticket${load.active === 1 ? "" : "s"} before removing them from the team.`,
    });
  }

  workspace.teamProfiles.splice(profileIdx, 1);
  // A request for someone who left the team can no longer be acted on
  workspace.specialtyRequests = workspace.specialtyRequests.filter(
    (r) => !(r.userId === userId && r.status === "pending")
  );
  await writeWorkspaceStore(workspace);

  await logAuditFromReq(req, {
    category: "team",
    action: "team.member_removed",
    severity: "warning",
    targetType: "user",
    targetId: userId,
    targetLabel: userId,
    details: `Removed developer (${userId}) from the active Dev Team roster.`,
    metadata: { userId },
  });

  res.status(200).json({ removedId: userId });
});

// POST /api/workspace/team/members/:id/specialty-requests  { requestedSpecialty, reason }
const createSpecialtyRequest = asyncHandler(async (req, res) => {
  const userId = String(req.params.id || "").trim();
  const body = req.body || {};
  const requestedSpecialty = String(body.requestedSpecialty || "").trim();
  const reason = String(body.reason || "").trim();

  const { userStore, workspace } = await loadContext();
  const { user, profileIdx } = findMemberContext(userStore, workspace, userId);
  if (!user || profileIdx === -1) {
    return res.status(404).json({ error: "Developer is not on the team." });
  }

  const fieldErrors = {};
  if (!SPECIALTY_SET.has(requestedSpecialty)) fieldErrors.requestedSpecialty = "Choose a specialty from the list.";
  else if (requestedSpecialty === user.specialty) fieldErrors.requestedSpecialty = `${user.displayName} is already ${user.specialty}.`;
  if (!reason) fieldErrors.reason = "Explain why the change is needed.";
  else if (reason.length > MAX_REASON_LENGTH) fieldErrors.reason = `Keep the reason to ${MAX_REASON_LENGTH} characters or fewer.`;
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }
  if (pendingRequestsByUser(workspace.specialtyRequests).has(userId)) {
    return res.status(409).json({ error: `${user.displayName} already has a pending specialty request.` });
  }

  const now = formatTimestamp();
  const request = {
    id: `spr-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    currentSpecialty: user.specialty || "Fullstack",
    requestedSpecialty,
    reason,
    requestedBy: req.user.displayName,
    status: "pending",
    createdAt: now,
    reviewedBy: "",
    reviewedAt: null,
  };
  workspace.specialtyRequests.unshift(request);
  await writeWorkspaceStore(workspace);

  await logAuditFromReq(req, {
    category: "team",
    action: "team.specialty_requested",
    severity: "info",
    targetType: "specialty_request",
    targetId: request.id,
    targetLabel: `${user.displayName}: ${request.currentSpecialty} -> ${requestedSpecialty}`,
    details: `Requested specialty change for ${user.displayName} (${request.currentSpecialty} to ${requestedSpecialty}): ${reason}`,
    metadata: { requestId: request.id, userId, from: request.currentSpecialty, to: requestedSpecialty },
  });

  res.status(201).json({ request });
});

// DELETE /api/workspace/team/specialty-requests/:id  (Admin withdraws a pending request)
const cancelSpecialtyRequest = asyncHandler(async (req, res) => {
  const requestId = String(req.params.id || "").trim();
  const { workspace } = await loadContext();
  const idx = workspace.specialtyRequests.findIndex((r) => r.id === requestId && r.status === "pending");
  if (idx === -1) {
    return res.status(404).json({ error: "Pending request not found. It may already have been reviewed." });
  }
  workspace.specialtyRequests.splice(idx, 1);
  await writeWorkspaceStore(workspace);

  await logAuditFromReq(req, {
    category: "team",
    action: "team.specialty_cancelled",
    severity: "info",
    targetType: "specialty_request",
    targetId: requestId,
    targetLabel: requestId,
    details: `Cancelled pending specialty change request ${requestId}.`,
    metadata: { requestId },
  });

  res.status(200).json({ deletedId: requestId });
});

// GET /api/workspace/team/specialty-requests?status=pending  (Super Admin review list in App Settings)
const listSpecialtyRequests = asyncHandler(async (req, res) => {
  const status = String(req.query.status || "pending").trim().toLowerCase();
  const limit = parseLimit(req.query.limit);
  if (status !== "all" && !REQUEST_STATUSES.has(status)) {
    return res.status(400).json({ error: "Status must be pending, approved, rejected or all." });
  }

  const { userStore, workspace } = await loadContext();
  const userById = new Map(userStore.users.map((u) => [u.id, u]));
  const requests = workspace.specialtyRequests
    .filter((r) => status === "all" || r.status === status)
    .slice(0, limit)
    .map((r) => {
      const user = userById.get(r.userId);
      return {
        ...r,
        displayName: user ? user.displayName : "Removed account",
        email: user ? user.email : "",
      };
    });

  res.status(200).json({ requests });
});

// PATCH /api/workspace/team/specialty-requests/:id  { decision: "approve" | "reject" }  (Super Admin)
const reviewSpecialtyRequest = asyncHandler(async (req, res) => {
  const requestId = String(req.params.id || "").trim();
  const body = req.body || {};
  const nextStatus = DECISIONS[String(body.decision || "").trim().toLowerCase()];
  if (!nextStatus) {
    return res.status(400).json({ error: "Decision must be 'approve' or 'reject'." });
  }

  const { userStore, workspace } = await loadContext();
  const idx = workspace.specialtyRequests.findIndex((r) => r.id === requestId);
  if (idx === -1) {
    return res.status(404).json({ error: "Request not found." });
  }
  const request = workspace.specialtyRequests[idx];
  if (request.status !== "pending") {
    return res.status(409).json({ error: `This request was already ${request.status}.` });
  }

  const now = formatTimestamp();
  if (nextStatus === "approved") {
    const userIdx = userStore.users.findIndex((u) => u.id === request.userId);
    if (userIdx === -1) {
      return res.status(404).json({ error: "The developer's account no longer exists." });
    }
    userStore.users[userIdx] = { ...userStore.users[userIdx], specialty: request.requestedSpecialty, updatedAt: now };
    await writeStore(userStore);
  }

  const reviewed = { ...request, status: nextStatus, reviewedBy: req.user.displayName, reviewedAt: now };
  workspace.specialtyRequests[idx] = reviewed;
  await writeWorkspaceStore(workspace);

  await logAuditFromReq(req, {
    category: "team",
    action: nextStatus === "approved" ? "team.specialty_approved" : "team.specialty_rejected",
    severity: "info",
    targetType: "specialty_request",
    targetId: requestId,
    targetLabel: `${request.currentSpecialty} -> ${request.requestedSpecialty}`,
    details: `${nextStatus === "approved" ? "Approved" : "Rejected"} specialty change request ${requestId} (${request.currentSpecialty} to ${request.requestedSpecialty}).`,
    metadata: { requestId, userId: request.userId, decision: nextStatus },
  });

  res.status(200).json({ request: reviewed });
});

module.exports = {
  getTeam,
  createDeveloper,
  addMember,
  updateMember,
  updateOwnProfile,
  removeMember,
  createSpecialtyRequest,
  cancelSpecialtyRequest,
  listSpecialtyRequests,
  reviewSpecialtyRequest,
};
