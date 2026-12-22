"use strict";

const { asyncHandler, isValidEmail, validateAvatarUrl } = require("../global");
const {
  getDeveloperPortfolioProfile,
  saveDeveloperPortfolioProfile,
} = require("../database/developerPortfolioStore");
const { logAuditFromReq } = require("../database/auditStore");

const FIELD_LIMITS = Object.freeze({
  fullName: 100,
  professionalTitle: 100,
  email: 254,
  contactNumber: 40,
  location: 100,
  bio: 500,
  skillCount: 20,
  skillLength: 60,
});

const ALLOWED_FIELDS = new Set([
  "fullName",
  "professionalTitle",
  "profilePicture",
  "email",
  "contactNumber",
  "location",
  "bio",
  "technicalSkills",
]);

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validateProfile(body) {
  const fieldErrors = {};
  const input = {
    fullName: cleanText(body.fullName),
    professionalTitle: cleanText(body.professionalTitle),
    profilePicture: cleanText(body.profilePicture),
    email: cleanText(body.email),
    contactNumber: cleanText(body.contactNumber),
    location: cleanText(body.location),
    bio: cleanText(body.bio),
    technicalSkills: Array.isArray(body.technicalSkills)
      ? body.technicalSkills.map(cleanText).filter(Boolean)
      : [],
  };

  if (Object.keys(body).some((key) => !ALLOWED_FIELDS.has(key))) {
    fieldErrors.profile = "The request contains unsupported fields.";
  }
  for (const [field, maxLength] of Object.entries(FIELD_LIMITS)) {
    if (field === "skillCount" || field === "skillLength") continue;
    if (!input[field]) fieldErrors[field] = "This field is required.";
    else if (input[field].length > maxLength) {
      fieldErrors[field] = `Keep this field to ${maxLength} characters or fewer.`;
    }
  }
  if (input.email && !isValidEmail(input.email)) {
    fieldErrors.email = "Enter a valid email address.";
  }
  const pictureError = validateAvatarUrl(input.profilePicture);
  if (!input.profilePicture) {
    fieldErrors.profilePicture = "Choose a profile picture.";
  } else if (pictureError) {
    fieldErrors.profilePicture = pictureError;
  }
  if (!Array.isArray(body.technicalSkills)
      || input.technicalSkills.length === 0
      || input.technicalSkills.length > FIELD_LIMITS.skillCount) {
    fieldErrors.technicalSkills = `Enter between 1 and ${FIELD_LIMITS.skillCount} technical skills.`;
  } else if (input.technicalSkills.some((skill) => skill.length > FIELD_LIMITS.skillLength)) {
    fieldErrors.technicalSkills = `Keep each skill to ${FIELD_LIMITS.skillLength} characters or fewer.`;
  }
  if (input.technicalSkills.join(", ").length > 300) {
    fieldErrors.technicalSkills = "Keep the combined skills list to 300 characters or fewer.";
  }

  return { input, fieldErrors };
}

const getMyPortfolioProfile = asyncHandler(async (req, res) => {
  const profile = await getDeveloperPortfolioProfile(req.user.id);
  res.status(200).json({ profile });
});

const saveMyPortfolioProfile = asyncHandler(async (req, res) => {
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body)
    ? req.body
    : {};
  const { input, fieldErrors } = validateProfile(body);
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }

  const profile = await saveDeveloperPortfolioProfile(req.user.id, input);
  await logAuditFromReq(req, {
    category: "team",
    action: "team.portfolio_profile_saved",
    severity: "info",
    targetType: "user",
    targetId: req.user.id,
    targetLabel: `${req.user.displayName} (${req.user.email})`,
    details: `${req.user.displayName} saved their portfolio personal information.`,
    metadata: { userId: req.user.id },
  });
  res.status(200).json({ profile });
});

module.exports = {
  getMyPortfolioProfile,
  saveMyPortfolioProfile,
};
