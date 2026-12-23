"use strict";

/**
 * Issue tickets: the flow between the account types.
 *
 *   End User     reports a bug in a system, with a description
 *                and screenshots                             -> status "open"
 *   Admin        assigns it to a developer on the team       -> "assigned"
 *   Developer    starts work, then resolves with a note      -> "in_progress" -> "resolved"
 *   End User     confirms the fix                            -> "closed"
 *                or says it is still broken                  -> back to "assigned"
 *   Admin        can also close a resolved ticket.
 *   Super Admin  has every Admin ticket action (create, assign, archive,
 *                delete) on top of monitoring every ticket.
 *
 * Every route runs behind requireAuth, so req.user is the signed-in account.
 * What each role can see is decided here: End Users see what they reported,
 * Developers see what is assigned to them, the Admin and Super Admin see
 * everything.
 *
 * Users and tickets are read once per request and joined through Maps.
 */

const crypto = require("crypto");
const { asyncHandler, formatTimestamp } = require("../global");
const { readStore, isSubEndUser } = require("../database/userStore");
const { readWorkspaceStore, writeWorkspaceStore } = require("../database/workspaceStore");
const { logAuditFromReq } = require("../database/auditStore");
const { getDeveloperProfile } = require("../database/developerPortfolioStore");
const { sequelize } = require("../config/database");
const { QueryTypes } = require("sequelize");
const {
  findTicketRef,
  insertAttachment,
  listAttachments,
  readAttachment,
  deleteAttachmentsForTickets,
} = require("../database/attachmentStore");

// Staff see every ticket; the Admin works them, the Super Admin monitors them
const STAFF = new Set(["leadtech", "admin"]);

// Screenshots: one image per upload request, checked by its first bytes
const ATTACHMENT_TYPES = Object.freeze(["image/png", "image/jpeg", "image/webp"]);
const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
const MAX_ATTACHMENTS_PER_TICKET = 5;
const ATTACHMENT_EXTENSIONS = Object.freeze({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" });

const PRIORITIES = Object.freeze(["critical", "high", "medium", "low"]);
const PRIORITY_SET = new Set(PRIORITIES);
const PRIORITY_RANK = Object.freeze({ critical: 0, high: 1, medium: 2, low: 3 });
// Hours from the report to the fix, per priority
const SLA_HOURS = Object.freeze({ critical: 4, high: 8, medium: 24, low: 72 });
const AT_RISK_SHARE = 0.25; // last quarter of the SLA window

const CATEGORIES = Object.freeze([
  "Login & Account",
  "Display & Layout",
  "Feature Not Working",
  "Data Problem",
  "Performance",
  "Other",
]);

// Statuses: open, assigned, in_progress, resolved, closed
const ACTIVE = new Set(["assigned", "in_progress"]);
const STATUS_FILTERS = Object.freeze({
  all: null,
  open: new Set(["open"]),
  assigned: new Set(["assigned"]),
  in_progress: new Set(["in_progress"]),
  active: ACTIVE,
  unfinished: new Set(["open", "assigned", "in_progress"]),
  resolved: new Set(["resolved"]),
  closed: new Set(["closed"]),
  done: new Set(["resolved", "closed"]),
  archived: null,
});

const LIMITS = Object.freeze({ title: 120, description: 2000, steps: 2000, note: 500, otherCategory: 80 });
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 10;
const HOUR_MS = 60 * 60 * 1000;

function text(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

function dueAtFor(createdAt, priority) {
  return new Date(new Date(createdAt).getTime() + SLA_HOURS[priority] * HOUR_MS).toISOString();
}

/**
 * on_track / at_risk / overdue while the ticket is still being worked on;
 * met / missed once it is resolved or closed.
 */
function slaState(ticket, now) {
  const due = new Date(ticket.dueAt).getTime();
  if (ticket.status === "resolved" || ticket.status === "closed") {
    const resolved = new Date(ticket.resolvedAt || ticket.closedAt || ticket.updatedAt).getTime();
    return resolved <= due ? "met" : "missed";
  }
  if (now > due) return "overdue";
  const windowMs = SLA_HOURS[ticket.priority] * HOUR_MS;
  return due - now <= windowMs * AT_RISK_SHARE ? "at_risk" : "on_track";
}

function personRef(user) {
  if (!user) return null;
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    specialty: user.specialty || "",
    role: user.role,
  };
}

function toSummary(ticket, ctx, now) {
  const project = ticket.projectId ? ctx.projectById.get(ticket.projectId) : null;
  return {
    id: ticket.id,
    code: ticket.code,
    title: ticket.title,
    category: ticket.category,
    priority: ticket.priority,
    status: ticket.status,
    projectId: ticket.projectId || "",
    projectName: project ? project.name : "",
    reporter: personRef(ctx.userById.get(ticket.reporterId)),
    assignee: ticket.assigneeId ? personRef(ctx.userById.get(ticket.assigneeId)) : null,
    reopenCount: ticket.reopenCount || 0,
    resolutionNote: ticket.resolutionNote || "",
    archived: Boolean(ticket.archived),
    archivedAt: ticket.archivedAt || null,
    dueAt: ticket.dueAt,
    slaState: slaState(ticket, now),
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    resolvedAt: ticket.resolvedAt || null,
  };
}

function toDetail(ticket, ctx, now) {
  return {
    ...toSummary(ticket, ctx, now),
    description: ticket.description,
    steps: ticket.steps || "",
    assignedAt: ticket.assignedAt || null,
    startedAt: ticket.startedAt || null,
    closedAt: ticket.closedAt || null,
    attachments: (ticket.attachments || []).map((a) => toAttachmentRef(a, ctx)),
    history: (ticket.history || []).map((event) => {
      const actor = ctx.userById.get(event.actorId);
      const target = event.assigneeId ? ctx.userById.get(event.assigneeId) : null;
      return {
        type: event.type,
        at: event.at,
        note: event.note || "",
        actorName: actor ? actor.displayName : "Removed account",
        actorRole: actor ? actor.role : "",
        assigneeName: target ? target.displayName : "",
        priority: event.priority || "",
      };
    }),
  };
}

function toAttachmentRef(row, ctx) {
  const uploader = row.uploaded_by ? ctx.userById.get(row.uploaded_by) : null;
  return {
    id: row.id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    uploadedByName: uploader ? uploader.displayName : "",
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

function normalizeDbTicket(row, events) {
  return {
    id: row.id,
    code: row.ticket_code,
    title: row.title,
    description: row.description || "",
    steps: row.steps || "",
    category: row.category,
    priority: row.priority,
    status: row.status,
    projectId: row.project_id || "",
    reporterId: row.reporter_id || "",
    assigneeId: row.assignee_id || "",
    assignedBy: row.assigned_by || "",
    resolutionNote: row.resolution_note || "",
    reopenCount: Number(row.reopen_count || 0),
    archived: Boolean(row.archived),
    archivedAt: row.archived_at || null,
    dueAt: row.due_at,
    assignedAt: row.assigned_at || null,
    startedAt: row.started_at || null,
    resolvedAt: row.resolved_at || null,
    closedAt: row.closed_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    history: Array.isArray(events)
      ? events.map((ev) => ({
          type: ev.event_type,
          at: ev.created_at,
          note: ev.note || "",
          actorId: ev.actor_id,
          assigneeId: ev.assignee_id || "",
          priority: ev.priority || "",
        }))
      : [],
  };
}

async function loadContext() {
  const [userStore, workspace] = await Promise.all([readStore(), readWorkspaceStore()]);
  return {
    workspace,
    userById: new Map(userStore.users.map((u) => [u.id, u])),
    projectById: new Map(workspace.projects.map((p) => [p.id, p])),
  };
}

// What this account may see at all, before any filter
function canSee(user, ticket) {
  if (STAFF.has(user.role)) return true;
  if (user.role === "dev") return ticket.assigneeId === user.id;
  return ticket.reporterId === user.id;
}

function findVisibleTicket(ctx, user, ticketId) {
  const ticket = ctx.workspace.tickets.find((t) => t.id === ticketId || t.code === ticketId);
  return ticket && canSee(user, ticket) ? ticket : null;
}

function notFound(res) {
  return res.status(404).json({ error: "Ticket not found, or it is not yours to view." });
}

function addEvent(ticket, type, actorId, extra) {
  const at = formatTimestamp();
  ticket.history = ticket.history || [];
  ticket.history.push({ type, actorId, at, ...extra });
  ticket.updatedAt = at;
  return at;
}

function countTickets(tickets, now) {
  const today = new Date(now).toISOString().slice(0, 10);
  const counts = {
    all: tickets.length,
    open: 0,
    assigned: 0,
    in_progress: 0,
    active: 0,
    resolved: 0,
    closed: 0,
    done: 0,
    criticalActive: 0,
    overdue: 0,
    atRisk: 0,
    reopenedActive: 0,
    resolvedToday: 0,
  };
  for (const t of tickets) {
    counts[t.status] += 1;
    const working = t.status === "open" || ACTIVE.has(t.status);
    if (ACTIVE.has(t.status)) counts.active += 1;
    if (t.status === "resolved" || t.status === "closed") {
      counts.done += 1;
      if (String(t.resolvedAt || "").slice(0, 10) === today) counts.resolvedToday += 1;
    }
    if (working) {
      if (t.priority === "critical") counts.criticalActive += 1;
      if ((t.reopenCount || 0) > 0) counts.reopenedActive += 1;
      const sla = slaState(t, now);
      if (sla === "overdue") counts.overdue += 1;
      else if (sla === "at_risk") counts.atRisk += 1;
    }
  }
  return counts;
}

// Developer-only dashboard summary. This uses the same live ticket and team
// stores as the rest of the portal, but only exposes the signed-in developer's data.
const getDeveloperDashboardStats = asyncHandler(async (req, res) => {
  if (req.user.role !== "dev") {
    return res.status(403).json({ error: "Developer access is required." });
  }

  const [ctx, setup] = await Promise.all([loadContext(), getDeveloperProfile(req.user.id)]);
  const tickets = ctx.workspace.tickets.filter((ticket) => ticket.assigneeId === req.user.id);
  const now = Date.now();
  const counts = countTickets(tickets, now);

  const turnaroundMs = tickets
    .filter((ticket) => ticket.status === "resolved" || ticket.status === "closed")
    .map((ticket) => {
      const startedValue = ticket.startedAt || ticket.assignedAt || ticket.createdAt;
      const completedValue = ticket.resolvedAt || ticket.closedAt || ticket.updatedAt;
      const started = new Date(startedValue).getTime();
      const completed = new Date(completedValue).getTime();
      return Number.isFinite(started) && Number.isFinite(completed) && completed >= started
        ? completed - started
        : null;
    })
    .filter((duration) => duration !== null);

  const averageTurnaroundHours = turnaroundMs.length
    ? turnaroundMs.reduce((sum, duration) => sum + duration, 0) / turnaroundMs.length / HOUR_MS
    : null;

  const profile = ctx.workspace.teamProfiles.find((item) => item.userId === req.user.id) || null;
  let dutyStatus = "Unassigned";
  if (req.user.status === "disabled") dutyStatus = "Disabled";
  else if (!profile) dutyStatus = "Unassigned";
  else if (profile.availability === "out_of_office") dutyStatus = "Out of Office";
  else if (counts.active >= profile.capacity) dutyStatus = "At Capacity";
  else dutyStatus = "Available";

  let latestHandoff = null;
  tickets
    .filter((ticket) => ACTIVE.has(ticket.status))
    .forEach((ticket) => {
      (ticket.history || [])
        .filter((event) => event.type === "assigned" || event.type === "reassigned")
        .forEach((event) => {
          if (!latestHandoff || new Date(event.at).getTime() > new Date(latestHandoff.at).getTime()) {
            const actor = ctx.userById.get(event.actorId);
            latestHandoff = {
              at: event.at,
              note: event.note || "",
              actorName: actor ? actor.displayName : "Removed account",
              ticketCode: ticket.code,
            };
          }
        });
    });

  res.status(200).json({
    summary: {
      active: counts.active,
      critical: counts.criticalActive,
      dueSoon: counts.overdue + counts.atRisk,
      resolved: counts.done,
      resolvedToday: counts.resolvedToday,
      averageTurnaroundHours: averageTurnaroundHours === null
        ? null
        : Math.round(averageTurnaroundHours * 10) / 10,
      dutyStatus,
      latestHandoff,
    },
    profile: {
      displayName: req.user.displayName,
      username: req.user.username,
      email: req.user.email,
      avatarUrl: setup ? setup.avatarUrl : "",
      bio: setup ? setup.bio : "",
      profileCompletedAt: setup ? setup.completedAt : null,
      specialty: req.user.specialty || "Fullstack",
      capacity: profile ? profile.capacity : null,
      availability: profile ? profile.availability : "unassigned",
      availabilityNote: profile ? profile.availabilityNote || "" : "",
      activeTickets: counts.active,
    },
  });
});

function matchesSearch(ticket, ctx, query) {
  if (!query) return true;
  const reporter = ctx.userById.get(ticket.reporterId);
  const assignee = ticket.assigneeId ? ctx.userById.get(ticket.assigneeId) : null;
  return [
    ticket.code,
    ticket.title,
    ticket.category,
    reporter && reporter.displayName,
    reporter && reporter.email,
    assignee && assignee.displayName,
  ].some((value) => String(value || "").toLowerCase().includes(query));
}

function compareTickets(sort) {
  if (sort === "priority") {
    // Triage order: most urgent first, then the oldest report
    return (a, b) =>
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.createdAt.localeCompare(b.createdAt);
  }
  return (a, b) => b.updatedAt.localeCompare(a.updatedAt);
}

// GET /api/tickets/meta  (form options for every portal)
// A Sub End User reports on the one project it tests, so only that one is offered.
const getTicketMeta = asyncHandler(async (req, res) => {
  const workspace = await readWorkspaceStore();
  const onlyProjectId = isSubEndUser(req.user) ? req.user.testerProjectId : null;
  res.status(200).json({
    categories: CATEGORIES,
    priorities: PRIORITIES,
    slaHours: SLA_HOURS,
    limits: LIMITS,
    attachments: {
      types: ATTACHMENT_TYPES,
      maxBytes: MAX_ATTACHMENT_BYTES,
      maxFiles: MAX_ATTACHMENTS_PER_TICKET,
    },
    projects: workspace.projects
      .filter((p) => p.status !== "completed")
      .filter((p) => !onlyProjectId || p.id === onlyProjectId)
      .map((p) => ({ id: p.id, name: p.name, projectCode: p.projectCode })),
  });
});

// GET /api/tickets?status=&priority=&q=&assigneeId=&sort=&page=&limit=
// const listTickets = asyncHandler(async (req, res) => {
//   const user = req.user;
//   const statusKey = text(req.query.status || "all").toLowerCase();
//   if (!Object.prototype.hasOwnProperty.call(STATUS_FILTERS, statusKey)) {
//     return res.status(400).json({ error: `Status must be one of: ${Object.keys(STATUS_FILTERS).join(", ")}.` });
//   }
//   const priority = text(req.query.priority).toLowerCase();
//   if (priority && !PRIORITY_SET.has(priority)) {
//     return res.status(400).json({ error: "Priority must be critical, high, medium or low." });
//   }
//   const query = text(req.query.q).toLowerCase().slice(0, 100);
//   const assigneeId = user.role === "leadtech" ? text(req.query.assigneeId) : "";
//   const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
//   const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(req.query.limit, 10) || DEFAULT_PAGE_SIZE));

//   const ctx = await loadContext();
//   const now = Date.now();
//   const visible = ctx.workspace.tickets.filter(
//     (t) => canSee(user, t) && (!assigneeId || t.assigneeId === assigneeId)
//   );
//   const statusSet = STATUS_FILTERS[statusKey];
//   const filtered = visible
//     .filter((t) => (!statusSet || statusSet.has(t.status)) && (!priority || t.priority === priority))
//     .filter((t) => matchesSearch(t, ctx, query))
//     .sort(compareTickets(text(req.query.sort)));

//   const start = (page - 1) * limit;
//   res.status(200).json({
//     tickets: filtered.slice(start, start + limit).map((t) => toSummary(t, ctx, now)),
//     counts: countTickets(visible, now),
//     pagination: {
//       page,
//       limit,
//       total: filtered.length,
//       totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
//     },
//   });
// });


const listTickets = asyncHandler(async (req, res) => {
    const user = req.user;

    // Validate status filter
    const statusKey = text(req.query.status || "all").toLowerCase();

    if (!Object.prototype.hasOwnProperty.call(STATUS_FILTERS, statusKey)) {
        return res.status(400).json({
            error: `Status must be one of: ${Object.keys(STATUS_FILTERS).join(", ")}.`
        });
    }

    // Validate priority filter
    const priority = text(req.query.priority).toLowerCase();

    if (priority && !PRIORITY_SET.has(priority)) {
        return res.status(400).json({
            error: "Priority must be critical, high, medium or low."
        });
    }

    const search = text(req.query.q).slice(0, 100);

    // Only staff (Admin, Super Admin) can filter by assignee
    const assigneeId =
        STAFF.has(user.role)
            ? text(req.query.assigneeId)
            : "";

    // Pagination
    const page = Math.max(
        1,
        Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
        MAX_PAGE_SIZE,
        Math.max(
            1,
            Number.parseInt(req.query.limit, 10) || DEFAULT_PAGE_SIZE
        )
    );

    const offset = (page - 1) * limit;

    // Build SQL conditions
    const conditions = [];
    const replacements = {};

    /*
     * VISIBILITY RULE:
     * Staff (Admin, Super Admin) can see all tickets.
     * Other users can see tickets they reported or are assigned to.
     *
     * Replace this condition if your existing canSee() uses
     * a different permission policy.
     */
    if (!STAFF.has(user.role)) {
        conditions.push(`
            (
                reporter_id = :userId
                OR assignee_id = :userId
            )
        `);

        // Verify that req.user.id matches users.id
        replacements.userId = user.id;
    }

    // Assignee filter
    if (assigneeId) {
        conditions.push("assignee_id = :assigneeId");
        replacements.assigneeId = assigneeId;
    }

    // Status / Archive filter
    if (statusKey === "archived") {
        conditions.push("COALESCE(archived, FALSE) = TRUE");
    } else {
        conditions.push("COALESCE(archived, FALSE) = FALSE");
        const statusSet = STATUS_FILTERS[statusKey];
        if (statusSet) {
            conditions.push("status IN (:statuses)");
            replacements.statuses = [...statusSet];
        }
    }

    // Project filter
    const projectId = text(req.query.projectId);
    if (projectId) {
        conditions.push("project_id = :projectId");
        replacements.projectId = projectId;
    }

    // Category filter
    const category = text(req.query.category);
    if (category) {
        conditions.push("category = :category");
        replacements.category = category;
    }

    // Priority filter
    if (priority) {
        conditions.push("priority = :priority");
        replacements.priority = priority;
    }

    // Search filter
    if (search) {
        conditions.push(`
            (
                LOWER(ticket_code) LIKE :search
                OR LOWER(title) LIKE :search
                OR LOWER(description) LIKE :search
                OR LOWER(category) LIKE :search
            )
        `);

        replacements.search = `%${search.toLowerCase()}%`;
    }

    const whereClause = conditions.length
        ? `WHERE ${conditions.join(" AND ")}`
        : "";

    // Whitelisted sorting to prevent SQL injection
    const sortOptions = {
        newest: "created_at DESC",
        oldest: "created_at ASC",
        updated: "updated_at DESC",
        priority: `
            CASE priority
                WHEN 'critical' THEN 1
                WHEN 'high' THEN 2
                WHEN 'medium' THEN 3
                WHEN 'low' THEN 4
            END ASC
        `,
        due: "due_at ASC"
    };

    const sortKey = text(req.query.sort).toLowerCase();

    const orderBy = sortOptions[sortKey] || sortOptions.newest;

    // Fetch paginated tickets
    const tickets = await sequelize.query(
        `
        SELECT
            id,
            ticket_code,
            title,
            description,
            steps,
            category,
            priority,
            status,
            project_id,
            reporter_id,
            assignee_id,
            assigned_by,
            resolution_note,
            reopen_count,
            archived,
            archived_at,
            due_at,
            assigned_at,
            started_at,
            resolved_at,
            closed_at,
            created_at,
            updated_at
        FROM public.tickets
        ${whereClause}
        ORDER BY ${orderBy}
        LIMIT :limit
        OFFSET :offset
        `,
        {
            replacements: {
                ...replacements,
                limit,
                offset
            },
            type: QueryTypes.SELECT
        }
    );

    // Get filtered record count
    const [totalResult] = await sequelize.query(
        `
        SELECT COUNT(*)::INTEGER AS total
        FROM public.tickets
        ${whereClause}
        `,
        {
            replacements,
            type: QueryTypes.SELECT
        }
    );

    // Get counts for all visible tickets, independent of filters
    const visibleConditions = [];

    if (!STAFF.has(user.role)) {
        visibleConditions.push(`
            (
                reporter_id = :userId
                OR assignee_id = :userId
            )
        `);
    }

    if (assigneeId) {
        visibleConditions.push("assignee_id = :assigneeId");
    }

    const visibleWhere = visibleConditions.length
        ? `WHERE ${visibleConditions.join(" AND ")}`
        : "";

    const countsResult = await sequelize.query(
        `
        SELECT
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE)::INTEGER AS all,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE)::INTEGER AS total,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE AND status = 'open')::INTEGER AS open,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE AND status = 'assigned')::INTEGER AS assigned,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE AND status = 'in_progress')::INTEGER AS in_progress,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE AND status IN ('assigned', 'in_progress'))::INTEGER AS active,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE AND status = 'resolved')::INTEGER AS resolved,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE AND status = 'closed')::INTEGER AS closed,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = FALSE AND status IN ('resolved', 'closed'))::INTEGER AS done,
            COUNT(*) FILTER (WHERE COALESCE(archived, FALSE) = TRUE)::INTEGER AS archived,
            COUNT(*) FILTER (
                WHERE COALESCE(archived, FALSE) = FALSE
                AND due_at < CURRENT_TIMESTAMP
                AND status NOT IN ('resolved', 'closed')
            )::INTEGER AS overdue,
            COUNT(*) FILTER (
                WHERE COALESCE(archived, FALSE) = FALSE
                AND priority = 'critical'
                AND status IN ('open', 'assigned', 'in_progress')
            )::INTEGER AS "criticalActive",
            COUNT(*) FILTER (
                WHERE COALESCE(archived, FALSE) = FALSE
                AND status IN ('resolved', 'closed')
                AND DATE(resolved_at) = CURRENT_DATE
            )::INTEGER AS "resolvedToday"
        FROM public.tickets
        ${visibleWhere}
        `,
        {
            replacements: assigneeId
                ? { assigneeId, ...(!STAFF.has(user.role) ? { userId: user.id } : {}) }
                : (!STAFF.has(user.role) ? { userId: user.id } : {}),
            type: QueryTypes.SELECT
        }
    );

    const ctx = await loadContext();
    const now = Date.now();
    const mappedTickets = tickets.map((row) => toSummary(normalizeDbTicket(row), ctx, now));
    const total = totalResult.total;

    return res.status(200).json({
        tickets: mappedTickets,
        counts: countsResult[0],
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit))
        }
    });
});

// GET /api/tickets/portfolio (Developer's own resolved and closed tickets)
const listDeveloperPortfolioTickets = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number.parseInt(req.query.limit, 10) || DEFAULT_PAGE_SIZE)
  );
  const replacements = {
    userId: req.user.id,
    limit,
    offset: (page - 1) * limit,
  };
  const completedByDeveloper = `
    assignee_id = :userId
    AND status IN ('resolved', 'closed')
    AND COALESCE(archived, FALSE) = FALSE
  `;

  const [tickets, countRows] = await Promise.all([
    sequelize.query(
      `
      SELECT id, ticket_code, title, description, resolution_note, status,
             COALESCE(resolved_at, closed_at) AS resolved_at
      FROM public.tickets
      WHERE ${completedByDeveloper}
      ORDER BY COALESCE(resolved_at, closed_at, updated_at) DESC, id ASC
      LIMIT :limit
      OFFSET :offset
      `,
      { replacements, type: QueryTypes.SELECT }
    ),
    sequelize.query(
      `
      SELECT COUNT(*)::INTEGER AS total
      FROM public.tickets
      WHERE ${completedByDeveloper}
      `,
      { replacements: { userId: req.user.id }, type: QueryTypes.SELECT }
    ),
  ]);
  const total = countRows[0].total;

  res.status(200).json({
    tickets: tickets.map((ticket) => ({
      id: ticket.id,
      code: ticket.ticket_code,
      title: ticket.title,
      description: ticket.description,
      resolutionNote: ticket.resolution_note,
      status: ticket.status,
      resolvedAt: ticket.resolved_at,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

// GET /api/tickets/:id
const getTicket = asyncHandler(async (req, res) => {
  const user = req.user;
  const ticketId = text(req.params.id);

  // Build visibility conditions based on user role
  const conditions = [];
  const replacements = {};

  if (!STAFF.has(user.role)) {
    conditions.push(
      `(reporter_id = :userId OR assignee_id = :userId)`
    );
    replacements.userId = user.id;
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  // Try to find by ticket_code first, then by id
  const ticket = await sequelize.query(
    `SELECT
       id,
       ticket_code,
       title,
       description,
       steps,
       category,
       priority,
       status,
       project_id,
       reporter_id,
       assignee_id,
       assigned_by,
       resolution_note,
       reopen_count,
       archived,
       archived_at,
       due_at,
       assigned_at,
       started_at,
       resolved_at,
       closed_at,
       created_at,
       updated_at
     FROM public.tickets
     ${whereClause ? `${whereClause} AND` : "WHERE"} (ticket_code = :ticketId OR id = :ticketId)
     LIMIT 1`,
    {
      replacements: {
        ...replacements,
        ticketId
      },
      type: QueryTypes.SELECT
    }
  );

  if (!ticket || ticket.length === 0) return notFound(res);

  // Additional visibility check for non-staff users
  // (the query already filters, but double-check for safety)
  if (!STAFF.has(user.role)) {
    const ticketObj = ticket[0];
    if (
      ticketObj.reporter_id !== user.id &&
      ticketObj.assignee_id !== user.id
    ) {
      return notFound(res);
    }
  }

  const [events, attachments, ctx] = await Promise.all([
    sequelize.query(
      `SELECT event_type, actor_id, assignee_id, priority, note, created_at
       FROM public.ticket_events
       WHERE ticket_id = :id
       ORDER BY created_at ASC`,
      { replacements: { id: ticket[0].id }, type: QueryTypes.SELECT }
    ),
    listAttachments(ticket[0].id),
    loadContext(),
  ]);

  const detail = toDetail({ ...normalizeDbTicket(ticket[0], events), attachments }, ctx, Date.now());
  await logAuditFromReq(req, {
    category: "ticket",
    action: "ticket.viewed",
    severity: "info",
    targetType: "ticket",
    targetId: detail.code || ticket[0].ticket_code || ticketId,
    targetLabel: `${detail.code || ticket[0].ticket_code || ticketId}: ${detail.title || ticket[0].title || ""}`,
    details: `Viewed ticket details for ${detail.code || ticket[0].ticket_code || ticketId}.`,
    metadata: { ticketId: ticket[0].id, priority: ticket[0].priority, status: ticket[0].status },
  });
  res.status(200).json({ ticket: detail });
});

function validateReport(body, ctx) {
  const report = {
    title: text(body.title),
    description: text(body.description),
    steps: text(body.steps),
    category: text(body.category),
    otherCategory: text(body.otherCategory),
    priority: text(body.priority || "medium").toLowerCase(),
    projectId: text(body.projectId),
  };
  const fieldErrors = {};
  if (!report.title) fieldErrors.title = "Give the issue a short title.";
  else if (report.title.length > LIMITS.title) fieldErrors.title = `Keep the title to ${LIMITS.title} characters or fewer.`;
  if (!report.description) fieldErrors.description = "Describe what went wrong.";
  else if (report.description.length > LIMITS.description) {
    fieldErrors.description = `Keep the description to ${LIMITS.description} characters or fewer.`;
  }
  if (report.steps.length > LIMITS.steps) fieldErrors.steps = `Keep the steps to ${LIMITS.steps} characters or fewer.`;
  if (!CATEGORIES.includes(report.category)) fieldErrors.category = "Choose what kind of issue this is.";
  if (report.category === "Other") {
    if (!report.otherCategory) fieldErrors.otherCategory = "Specify the kind of problem.";
    else if (report.otherCategory.length > LIMITS.otherCategory) {
      fieldErrors.otherCategory = `Keep the problem type to ${LIMITS.otherCategory} characters or fewer.`;
    } else {
      const descriptionWithType = `Problem type: ${report.otherCategory}\n\n${report.description}`;
      if (descriptionWithType.length > LIMITS.description) {
        fieldErrors.description = `Keep the description and problem type to ${LIMITS.description} characters or fewer.`;
      } else {
        report.description = descriptionWithType;
      }
    }
  }
  if (!PRIORITY_SET.has(report.priority)) fieldErrors.priority = "Choose how serious the issue is.";
  if (report.projectId && !ctx.projectById.has(report.projectId)) {
    fieldErrors.projectId = "That project no longer exists. Choose another one.";
  }
  return { report, fieldErrors };
}

// POST /api/tickets  (End User reports an issue, or staff log one for them)
const createTicket = asyncHandler(async (req, res) => {
  const ctx = await loadContext();
  const { report, fieldErrors } = validateReport(req.body || {}, ctx);
  // A Sub End User's reports are about the project it tests (filled in when left empty)
  if (isSubEndUser(req.user) && !fieldErrors.projectId) {
    const ownProjectId = ctx.projectById.has(req.user.testerProjectId) ? req.user.testerProjectId : "";
    if (!report.projectId) report.projectId = ownProjectId;
    else if (report.projectId !== ownProjectId) {
      fieldErrors.projectId = "You can report issues for the project you test only.";
    }
  }
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }

  // ISO strings in UTC. The SQL casts them to TIMESTAMPTZ: a TIMESTAMP column
  // ignores the "Z" of a plain string and would store the UTC clock time.
  const now = formatTimestamp();
  const id = `tck-${crypto.randomUUID().slice(0, 8)}`;
  const dueAt = dueAtFor(now, report.priority);

  const [seqRow] = await sequelize.query(
    `SELECT COALESCE(MAX(CAST(NULLIF(REGEXP_REPLACE(ticket_code, '[^0-9]', '', 'g'), '') AS INTEGER)), 1000) + 1 AS next_seq
     FROM public.tickets`,
    { type: QueryTypes.SELECT }
  );
  const code = `TCK-${seqRow ? seqRow.next_seq : 1001}`;

  await sequelize.query(
    `INSERT INTO public.tickets (
       id, ticket_code, title, description, steps, category, priority, status,
       project_id, reporter_id, assignee_id, assigned_by, resolution_note,
       reopen_count, archived, due_at, created_at, updated_at
     ) VALUES (
       :id, :code, :title, :description, :steps, :category, :priority, 'open',
       :projectId, :reporterId, NULL, NULL, '',
       0, FALSE, CAST(:dueAt AS TIMESTAMPTZ), CAST(:now AS TIMESTAMPTZ), CAST(:now AS TIMESTAMPTZ)
     )`,
    {
      replacements: {
        id,
        code,
        title: report.title,
        description: report.description,
        steps: report.steps,
        category: report.category,
        priority: report.priority,
        projectId: report.projectId || null,
        reporterId: req.user.id,
        dueAt,
        now,
      },
      type: QueryTypes.INSERT,
    }
  );

  await sequelize.query(
    `INSERT INTO public.ticket_events (ticket_id, event_type, actor_id, priority, note, created_at)
     VALUES (:id, 'reported', :actorId, :priority, '', CAST(:now AS TIMESTAMPTZ))`,
    {
      replacements: { id, actorId: req.user.id, priority: report.priority, now },
      type: QueryTypes.INSERT,
    }
  );

  const ticket = {
    id,
    code,
    ...report,
    status: "open",
    reporterId: req.user.id,
    assigneeId: "",
    assignedBy: "",
    assignedAt: null,
    startedAt: null,
    resolvedAt: null,
    closedAt: null,
    resolutionNote: "",
    reopenCount: 0,
    archived: false,
    archivedAt: null,
    dueAt,
    createdAt: now,
    updatedAt: now,
    attachments: [],
    history: [{ type: "reported", actorId: req.user.id, at: now, priority: report.priority }],
  };

  await logAuditFromReq(req, {
    category: "ticket",
    action: "ticket.created",
    severity: ticket.priority === "critical" ? "critical" : "info",
    targetType: "ticket",
    targetId: ticket.code,
    targetLabel: `${ticket.code}: ${ticket.title}`,
    details: `Reported new ${ticket.priority} ticket (${ticket.category}): "${ticket.title}".`,
    metadata: { ticketId: ticket.id, code: ticket.code, priority: ticket.priority, category: ticket.category },
  });

  res.status(201).json({ ticket: toDetail(ticket, ctx, Date.now()) });
});

function assigneeProblem(user, profile) {
  if (!user || user.role !== "dev") return "Choose a developer from the list.";
  if (!profile) return `${user.displayName} is not on the Dev Team yet. Add them in Dev Team first.`;
  if (user.status !== "active") return `${user.displayName}'s account is disabled.`;
  if (profile.availability === "out_of_office") return `${user.displayName} is out of office.`;
  return "";
}

// PATCH /api/tickets/:id/assign  { assigneeId, priority?, note? }  (Admin, Super Admin)
const assignTicket = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const ctx = await loadContext();
  const ticket = findVisibleTicket(ctx, req.user, text(req.params.id));
  if (!ticket) return notFound(res);
  if (ticket.status === "resolved" || ticket.status === "closed") {
    return res.status(409).json({ error: `${ticket.code} is already ${ticket.status}. It can no longer be reassigned.` });
  }

  const assigneeId = text(body.assigneeId);
  const priority = text(body.priority || ticket.priority).toLowerCase();
  const note = text(body.note);
  const assignee = ctx.userById.get(assigneeId);
  const profile = ctx.workspace.teamProfiles.find((p) => p.userId === assigneeId);

  const fieldErrors = {};
  const problem = assigneeProblem(assignee, profile);
  if (problem) fieldErrors.assigneeId = problem;
  if (!PRIORITY_SET.has(priority)) fieldErrors.priority = "Choose a priority.";
  if (note.length > LIMITS.note) fieldErrors.note = `Keep the note to ${LIMITS.note} characters or fewer.`;
  if (!fieldErrors.assigneeId && assigneeId === ticket.assigneeId && priority === ticket.priority) {
    fieldErrors.assigneeId = `${assignee.displayName} already has this ticket.`;
  }
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }

  const isReassign = Boolean(ticket.assigneeId) && ticket.assigneeId !== assigneeId;
  const type = !ticket.assigneeId ? "assigned" : isReassign ? "reassigned" : "priority_changed";
  if (priority !== ticket.priority) {
    ticket.priority = priority;
    ticket.dueAt = dueAtFor(ticket.createdAt, priority);
  }
  if (ticket.assigneeId !== assigneeId) {
    ticket.assigneeId = assigneeId;
    ticket.assignedBy = req.user.id;
    ticket.status = "assigned";
    ticket.startedAt = null;
    ticket.assignedAt = addEvent(ticket, type, req.user.id, { assigneeId, priority, note });
  } else {
    addEvent(ticket, type, req.user.id, { priority, note });
  }
  await writeWorkspaceStore(ctx.workspace);

  await logAuditFromReq(req, {
    category: "ticket",
    action: `ticket.${type}`,
    severity: priority === "critical" ? "critical" : "info",
    targetType: "ticket",
    targetId: ticket.code,
    targetLabel: `${ticket.code}: ${ticket.title}`,
    details:
      type === "priority_changed"
        ? `Changed priority on ${ticket.code} to ${priority}${note ? ` — Note: ${note}` : ""}.`
        : `${type === "reassigned" ? "Reassigned" : "Assigned"} ${ticket.code} to ${assignee.displayName} (${priority})${note ? ` — Note: ${note}` : ""}.`,
    metadata: { ticketId: ticket.id, assigneeId, assigneeName: assignee.displayName, priority, note },
  });

  res.status(200).json({ ticket: toDetail(ticket, ctx, Date.now()) });
});

/**
 * Status changes. "who" is checked against the ticket, not only the role:
 * a developer can only move tickets assigned to them, and an End User only the
 * tickets they reported (canSee already guarantees both).
 */
const STATUS_ACTIONS = Object.freeze({
  start: { roles: ["dev"], from: ["assigned"], noteRequired: false },
  resolve: { roles: ["dev"], from: ["assigned", "in_progress"], noteRequired: true },
  confirm: { roles: ["enduser"], from: ["resolved"], noteRequired: false },
  reopen: { roles: ["enduser"], from: ["resolved"], noteRequired: true },
  close: { roles: ["admin", "leadtech"], from: ["resolved"], noteRequired: false },
});

const NOTE_PROMPTS = {
  resolve: "Explain what you fixed so the reporter can check it.",
  reopen: "Tell the developer what is still wrong.",
};

function applyAction(ticket, action, actorId, note, ctx) {
  if (action === "start") {
    ticket.status = "in_progress";
    ticket.startedAt = addEvent(ticket, "started", actorId, { note });
  } else if (action === "resolve") {
    ticket.status = "resolved";
    ticket.resolutionNote = note;
    ticket.resolvedAt = addEvent(ticket, "resolved", actorId, { note });
  } else if (action === "confirm" || action === "close") {
    ticket.status = "closed";
    ticket.closedAt = addEvent(ticket, action === "confirm" ? "confirmed" : "closed", actorId, { note });
  } else if (action === "reopen") {
    // Back to the same developer when they can still take it, else to triage
    const dev = ctx.userById.get(ticket.assigneeId);
    const profile = ctx.workspace.teamProfiles.find((p) => p.userId === ticket.assigneeId);
    const keepAssignee = Boolean(dev && dev.status === "active" && profile);
    ticket.status = keepAssignee ? "assigned" : "open";
    if (!keepAssignee) ticket.assigneeId = "";
    ticket.reopenCount = (ticket.reopenCount || 0) + 1;
    ticket.resolvedAt = null;
    ticket.startedAt = null;
    addEvent(ticket, "reopened", actorId, { note });
  }
}

// PATCH /api/tickets/:id/status  { action, note }
const updateTicketStatus = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const action = text(body.action).toLowerCase();
  const rule = STATUS_ACTIONS[action];
  if (!rule) {
    return res.status(400).json({ error: `Action must be one of: ${Object.keys(STATUS_ACTIONS).join(", ")}.` });
  }
  if (!rule.roles.includes(req.user.role)) {
    return res.status(403).json({ error: "Your account type cannot do this." });
  }

  const ctx = await loadContext();
  const ticket = findVisibleTicket(ctx, req.user, text(req.params.id));
  if (!ticket) return notFound(res);
  if (!rule.from.includes(ticket.status)) {
    return res.status(409).json({ error: `${ticket.code} is ${ticket.status.replace("_", " ")}, so it cannot be changed that way.` });
  }

  const note = text(body.note);
  if (rule.noteRequired && !note) {
    return res.status(400).json({ error: NOTE_PROMPTS[action], fieldErrors: { note: NOTE_PROMPTS[action] } });
  }
  if (note.length > LIMITS.note) {
    const message = `Keep the note to ${LIMITS.note} characters or fewer.`;
    return res.status(400).json({ error: message, fieldErrors: { note: message } });
  }

  applyAction(ticket, action, req.user.id, note, ctx);
  await writeWorkspaceStore(ctx.workspace);

  const actionEventName =
    action === "start"
      ? "ticket.started"
      : action === "resolve"
        ? "ticket.resolved"
        : action === "confirm"
          ? "ticket.confirmed"
          : action === "reopen"
            ? "ticket.reopened"
            : "ticket.closed";

  await logAuditFromReq(req, {
    category: "ticket",
    action: actionEventName,
    severity: action === "reopen" ? "warning" : "info",
    targetType: "ticket",
    targetId: ticket.code,
    targetLabel: `${ticket.code}: ${ticket.title}`,
    details: `Ticket ${ticket.code} moved to "${ticket.status}" via "${action}"${note ? ` — Note: ${note}` : ""}.`,
    metadata: { ticketId: ticket.id, action, status: ticket.status, priority: ticket.priority, note },
  });

  res.status(200).json({ ticket: toDetail(ticket, ctx, Date.now()) });
});

/**
 * Per-developer workload for the Dev Team screen: one pass over the tickets.
 * Returns Map userId -> { active, critical, resolved, onTime }.
 */
function workloadByAssignee(tickets) {
  const stats = new Map();
  for (const t of tickets) {
    if (!t.assigneeId) continue;
    let s = stats.get(t.assigneeId);
    if (!s) {
      s = { active: 0, critical: 0, resolved: 0, onTime: 0 };
      stats.set(t.assigneeId, s);
    }
    if (ACTIVE.has(t.status)) {
      s.active += 1;
      if (t.priority === "critical") s.critical += 1;
    } else if ((t.status === "resolved" || t.status === "closed") && t.resolvedAt) {
      s.resolved += 1;
      if (new Date(t.resolvedAt) <= new Date(t.dueAt)) s.onTime += 1;
    }
  }
  return stats;
}

// PATCH /api/tickets/:id/archive  { archived: true | false }  (Admin, Super Admin)
const archiveTicket = asyncHandler(async (req, res) => {
  const ticketId = text(req.params.id);
  const archived = req.body && req.body.archived !== undefined ? Boolean(req.body.archived) : true;
  const now = formatTimestamp();

  const updated = await sequelize.query(
    `UPDATE public.tickets
     SET archived = :archived,
         archived_at = CAST(:archivedAt AS TIMESTAMPTZ),
         updated_at = CAST(:now AS TIMESTAMPTZ)
     WHERE id = :ticketId OR ticket_code = :ticketId
     RETURNING id, ticket_code, archived, archived_at`,
    {
      replacements: {
        ticketId,
        archived,
        archivedAt: archived ? now : null,
        now,
      },
      type: QueryTypes.SELECT,
    }
  );

  if (!updated || !updated.length) return notFound(res);

  await sequelize.query(
    `INSERT INTO public.ticket_events (ticket_id, event_type, actor_id, note, created_at)
     VALUES (:id, :eventType, :actorId, '', CAST(:now AS TIMESTAMPTZ))`,
    {
      replacements: {
        id: updated[0].id,
        eventType: archived ? "archived" : "unarchived",
        actorId: req.user.id,
        now,
      },
      type: QueryTypes.INSERT,
    }
  );

  res.status(200).json({
    id: updated[0].id,
    code: updated[0].ticket_code,
    archived: Boolean(updated[0].archived),
    archivedAt: updated[0].archived_at,
  });
});

// DELETE /api/tickets/:id  (Admin, Super Admin)
const deleteTicket = asyncHandler(async (req, res) => {
  const ticketId = text(req.params.id);
  const deleted = await sequelize.query(
    `DELETE FROM public.tickets
     WHERE id = :ticketId OR ticket_code = :ticketId
     RETURNING id, ticket_code`,
    {
      replacements: { ticketId },
      type: QueryTypes.SELECT,
    }
  );

  if (!deleted || !deleted.length) return notFound(res);
  await deleteAttachmentsForTickets([deleted[0].id]);
  res.status(200).json({ deleted: true, id: deleted[0].id, code: deleted[0].ticket_code });
});

// POST /api/tickets/bulk  { ids: string[], action: 'archive' | 'unarchive' | 'delete' }  (Admin, Super Admin)
const bulkTickets = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const action = text(body.action).toLowerCase();
  const rawIds = Array.isArray(body.ids) ? body.ids : [];
  const ids = [...new Set(rawIds.map((v) => text(v)).filter(Boolean))].slice(0, MAX_PAGE_SIZE);

  if (!ids.length) {
    return res.status(400).json({ error: "Select at least one ticket." });
  }
  if (!["archive", "unarchive", "delete"].includes(action)) {
    return res.status(400).json({ error: "Bulk action must be archive, unarchive, or delete." });
  }

  if (action === "delete") {
    const deleted = await sequelize.query(
      `DELETE FROM public.tickets WHERE id IN (:ids) RETURNING id`,
      { replacements: { ids }, type: QueryTypes.SELECT }
    );
    await deleteAttachmentsForTickets(deleted.map((r) => r.id));
    return res.status(200).json({ action, count: deleted.length, ids: deleted.map((r) => r.id) });
  }

  const archived = action === "archive";
  const now = formatTimestamp();
  const updated = await sequelize.query(
    `UPDATE public.tickets
     SET archived = :archived,
         archived_at = CAST(:archivedAt AS TIMESTAMPTZ),
         updated_at = CAST(:now AS TIMESTAMPTZ)
     WHERE id IN (:ids)
     RETURNING id`,
    {
      replacements: { ids, archived, archivedAt: archived ? now : null, now },
      type: QueryTypes.SELECT,
    }
  );

  if (updated.length) {
    const eventType = archived ? "archived" : "unarchived";
    await sequelize.query(
      `INSERT INTO public.ticket_events (ticket_id, event_type, actor_id, note, created_at)
       SELECT id, :eventType, :actorId, '', CAST(:now AS TIMESTAMPTZ)
       FROM public.tickets
       WHERE id IN (:updatedIds)`,
      {
        replacements: {
          eventType,
          actorId: req.user.id,
          now,
          updatedIds: updated.map((r) => r.id),
        },
        type: QueryTypes.INSERT,
      }
    );
  }

  return res.status(200).json({ action, count: updated.length, ids: updated.map((r) => r.id) });
});

/** PNG, JPEG or WebP by the file's first bytes; null for anything else. */
function sniffImageType(buffer) {
  if (buffer.length >= 8 && buffer.readUInt32BE(0) === 0x89504e47 && buffer.readUInt32BE(4) === 0x0d0a1a0a) {
    return "image/png";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

// The name the browser sent (X-File-Name, URI-encoded), without paths or control characters
function cleanFileName(header, mimeType, index) {
  let name = "";
  try {
    name = decodeURIComponent(String(header || ""));
  } catch {
    name = "";
  }
  name = name.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f"]/g, "").trim().slice(0, 120);
  return name || `screenshot-${index}.${ATTACHMENT_EXTENSIONS[mimeType]}`;
}

// Content-Disposition for a stored name (ASCII fallback plus the UTF-8 original)
function dispositionFor(fileName) {
  const ascii = fileName.replace(/[^A-Za-z0-9._-]/g, "_") || "screenshot";
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

// POST /api/tickets/:id/attachments  (raw PNG/JPEG/WebP body; End User who reported it, or staff)
const uploadAttachment = asyncHandler(async (req, res) => {
  const content = Buffer.isBuffer(req.body) ? req.body : null;
  if (!content || !content.length) {
    return res.status(400).json({ error: "Attach a PNG, JPEG or WebP screenshot." });
  }
  const mimeType = sniffImageType(content);
  if (!mimeType) {
    return res.status(400).json({ error: "Only PNG, JPEG or WebP screenshots can be attached." });
  }

  const ticket = await findTicketRef(text(req.params.id));
  const mayAttach = ticket && (STAFF.has(req.user.role) || ticket.reporter_id === req.user.id);
  if (!mayAttach) return notFound(res);
  if (ticket.status === "closed") {
    return res.status(409).json({ error: `${ticket.ticket_code} is closed, so it cannot take new screenshots.` });
  }

  const row = await insertAttachment({
    id: `att-${crypto.randomUUID().slice(0, 12)}`,
    ticketId: ticket.id,
    fileName: cleanFileName(req.get("x-file-name"), mimeType, 1),
    mimeType,
    content,
    uploadedBy: req.user.id,
    maxPerTicket: MAX_ATTACHMENTS_PER_TICKET,
  });
  if (!row) {
    return res.status(409).json({
      error: `${ticket.ticket_code} already has ${MAX_ATTACHMENTS_PER_TICKET} screenshots, the most a ticket can have.`,
    });
  }

  await logAuditFromReq(req, {
    category: "ticket",
    action: "ticket.attachment_added",
    severity: "info",
    targetType: "ticket",
    targetId: ticket.ticket_code,
    targetLabel: `${ticket.ticket_code}: ${ticket.title}`,
    details: `Attached screenshot "${row.file_name}" (${Math.ceil(row.size_bytes / 1024)} KB) to ${ticket.ticket_code}.`,
    metadata: { ticketId: ticket.id, attachmentId: row.id, mimeType, sizeBytes: row.size_bytes },
  });

  const ctx = { userById: new Map([[req.user.id, req.user]]) };
  res.status(201).json({ attachment: toAttachmentRef(row, ctx) });
});

// GET /api/tickets/:id/attachments/:attachmentId  (anyone who can see the ticket)
const getAttachment = asyncHandler(async (req, res) => {
  const ticket = await findTicketRef(text(req.params.id));
  const visible = ticket && canSee(req.user, { reporterId: ticket.reporter_id, assigneeId: ticket.assignee_id });
  if (!visible) return notFound(res);

  const file = await readAttachment(ticket.id, text(req.params.attachmentId));
  if (!file) {
    return res.status(404).json({ error: "Screenshot not found." });
  }

  res.set({
    "Content-Type": file.mime_type,
    "Content-Length": String(file.content.length),
    "Content-Disposition": dispositionFor(file.file_name),
    "Cache-Control": "private, max-age=3600",
  });
  res.status(200).send(file.content);
});

module.exports = {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  uploadAttachment,
  getAttachment,
  getTicketMeta,
  getDeveloperDashboardStats,
  listTickets,
  listDeveloperPortfolioTickets,
  getTicket,
  createTicket,
  assignTicket,
  updateTicketStatus,
  archiveTicket,
  deleteTicket,
  bulkTickets,
  workloadByAssignee,
};
