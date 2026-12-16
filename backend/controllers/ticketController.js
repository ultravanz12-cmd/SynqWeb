"use strict";

/**
 * Issue tickets: the flow between the three account types.
 *
 *   End User   reports an issue                       -> status "open"
 *   Lead Tech  assigns it to a developer on the team  -> "assigned"
 *   Developer  starts work, then resolves with a note -> "in_progress" -> "resolved"
 *   End User   confirms the fix                       -> "closed"
 *              or says it is still broken             -> back to "assigned"
 *   Lead Tech  can also close a resolved ticket.
 *
 * Every route runs behind requireAuth, so req.user is the signed-in account.
 * What each role can see is decided here: End Users see what they reported,
 * Developers see what is assigned to them, Lead Techs see everything.
 *
 * Users and tickets are read once per request and joined through Maps.
 */

const crypto = require("crypto");
const { asyncHandler, formatTimestamp } = require("../global");
const { readStore } = require("../database/userStore");
const { readWorkspaceStore, writeWorkspaceStore } = require("../database/workspaceStore");
const { logAuditFromReq } = require("../database/auditStore");
const { sequelize } = require("../config/database");
const { QueryTypes } = require("sequelize");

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
});

const LIMITS = Object.freeze({ title: 120, description: 2000, steps: 2000, note: 500 });
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 50;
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
  if (user.role === "leadtech") return true;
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
const getTicketMeta = asyncHandler(async (_req, res) => {
  const workspace = await readWorkspaceStore();
  res.status(200).json({
    categories: CATEGORIES,
    priorities: PRIORITIES,
    slaHours: SLA_HOURS,
    limits: LIMITS,
    projects: workspace.projects
      .filter((p) => p.status !== "completed")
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

    // Only Lead Tech can filter by assignee
    const assigneeId =
        user.role === "leadtech"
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
     * Lead Tech can see all tickets.
     * Other users can see tickets they reported or are assigned to.
     *
     * Replace this condition if your existing canSee() uses
     * a different permission policy.
     */
    if (user.role !== "leadtech") {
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

    // Status filter
    const statusSet = STATUS_FILTERS[statusKey];

    if (statusSet) {
        conditions.push("status IN (:statuses)");
        replacements.statuses = [...statusSet];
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

    if (user.role !== "leadtech") {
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
            COUNT(*)::INTEGER AS total,
            COUNT(*) FILTER (WHERE status = 'open')::INTEGER AS open,
            COUNT(*) FILTER (WHERE status = 'assigned')::INTEGER AS assigned,
            COUNT(*) FILTER (WHERE status = 'in_progress')::INTEGER AS in_progress,
            COUNT(*) FILTER (WHERE status = 'resolved')::INTEGER AS resolved,
            COUNT(*) FILTER (WHERE status = 'closed')::INTEGER AS closed,
            COUNT(*) FILTER (
                WHERE due_at < CURRENT_TIMESTAMP
                AND status NOT IN ('resolved', 'closed')
            )::INTEGER AS overdue
        FROM public.tickets
        ${visibleWhere}
        `,
        {
            replacements: assigneeId
                ? { assigneeId, ...(user.role !== "leadtech" ? { userId: user.id } : {}) }
                : (user.role !== "leadtech" ? { userId: user.id } : {}),
            type: QueryTypes.SELECT
        }
    );

    const total = totalResult.total;

    return res.status(200).json({
        tickets,
        counts: countsResult[0],
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    });
});

// GET /api/tickets/:id
const getTicket = asyncHandler(async (req, res) => {
  const user = req.user;
  const ticketId = text(req.params.id);

  // Build visibility conditions based on user role
  const conditions = [];
  const replacements = {};

  if (user.role !== "leadtech") {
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
       due_at,
       assigned_at,
       started_at,
       resolved_at,
       closed_at,
       created_at,
       updated_at
     FROM public.tickets
     ${whereClause}
     AND (ticket_code = :ticketId OR id = :ticketId)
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

  // Additional visibility check for non-leadtech users
  // (the query already filters, but double-check for safety)
  if (user.role !== "leadtech") {
    const ticketObj = ticket[0];
    if (
      ticketObj.reporter_id !== user.id &&
      ticketObj.assignee_id !== user.id
    ) {
      return notFound(res);
    }
  }

  const ctx = await loadContext();
  const detail = toDetail(ticket[0], ctx, Date.now());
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
  if (!PRIORITY_SET.has(report.priority)) fieldErrors.priority = "Choose how serious the issue is.";
  if (report.projectId && !ctx.projectById.has(report.projectId)) {
    fieldErrors.projectId = "That project no longer exists. Choose another one.";
  }
  return { report, fieldErrors };
}

// POST /api/tickets  (End User reports an issue)
const createTicket = asyncHandler(async (req, res) => {
  const ctx = await loadContext();
  const { report, fieldErrors } = validateReport(req.body || {}, ctx);
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ error: "Please fix the highlighted fields.", fieldErrors });
  }

  const workspace = ctx.workspace;
  workspace.ticketSeq += 1;
  const now = formatTimestamp();
  const ticket = {
    id: `tck-${crypto.randomUUID().slice(0, 8)}`,
    code: `TCK-${workspace.ticketSeq}`,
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
    dueAt: dueAtFor(now, report.priority),
    createdAt: now,
    updatedAt: now,
    history: [{ type: "reported", actorId: req.user.id, at: now, priority: report.priority }],
  };
  workspace.tickets.unshift(ticket);
  await writeWorkspaceStore(workspace);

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

// PATCH /api/tickets/:id/assign  { assigneeId, priority?, note? }  (Lead Tech)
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
  start: { role: "dev", from: ["assigned"], noteRequired: false },
  resolve: { role: "dev", from: ["assigned", "in_progress"], noteRequired: true },
  confirm: { role: "enduser", from: ["resolved"], noteRequired: false },
  reopen: { role: "enduser", from: ["resolved"], noteRequired: true },
  close: { role: "leadtech", from: ["resolved"], noteRequired: false },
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
  if (req.user.role !== rule.role) {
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

module.exports = {
  getTicketMeta,
  listTickets,
  getTicket,
  createTicket,
  assignTicket,
  updateTicketStatus,
  workloadByAssignee,
};
