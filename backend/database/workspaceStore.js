"use strict";

// Same two functions as the old JSON version, but saved in PostgreSQL.
const pool = require("./db");

// [field in the app, column in the table, type]
const TABLES = {
  projects: {
    table: "projects",
    fields: [
      ["id", "id"], ["projectCode", "project_code"], ["name", "name"], ["clientName", "client_name"],
      ["leadName", "lead_name"], ["status", "status"], ["priority", "priority"],
      ["progressPct", "progress_pct"], ["dueDate", "due_date", "day"], ["projectUrl", "project_url", "text"],
      ["logoUrl", "logo_url", "text"], ["description", "description", "text"],
      ["createdAt", "created_at", "stamp"], ["updatedAt", "updated_at", "stamp"],
    ],
  },
  portfolio: {
    table: "portfolio_items",
    fields: [
      ["id", "id"], ["projectId", "project_id", "project"], ["title", "title"], ["category", "category"],
      ["ownerName", "owner_name"], ["ticketRef", "ticket_ref", "text"],
      ["impactSummary", "impact_summary", "text"], ["status", "status"],
      ["publishedAt", "published_at", "stamp"], ["createdAt", "created_at", "stamp"],
    ],
  },
  teamProfiles: {
    table: "team_profiles",
    fields: [
      ["userId", "user_id"], ["capacity", "capacity"], ["availability", "availability"],
      ["availabilityNote", "availability_note", "text"], ["activeTickets", "active_tickets"],
      ["criticalTickets", "critical_tickets"], ["slaOnTimePct", "sla_on_time_pct"],
      ["addedBy", "added_by", "text"], ["joinedAt", "joined_at", "stamp"], ["updatedAt", "updated_at", "stamp"],
    ],
  },
  specialtyRequests: {
    table: "specialty_change_requests",
    fields: [
      ["id", "id"], ["userId", "user_id"], ["currentSpecialty", "current_specialty"],
      ["requestedSpecialty", "requested_specialty"], ["reason", "reason"],
      ["requestedBy", "requested_by", "text"], ["status", "status"], ["reviewedBy", "reviewed_by", "text"],
      ["reviewedAt", "reviewed_at", "time"], ["createdAt", "created_at", "stamp"],
    ],
  },
  tickets: {
    table: "tickets",
    fields: [
      ["id", "id"], ["code", "ticket_code"], ["title", "title"], ["description", "description", "text"],
      ["steps", "steps", "text"], ["category", "category"], ["priority", "priority"],
      ["projectId", "project_id", "project"], ["status", "status"], ["reporterId", "reporter_id", "user"],
      ["assigneeId", "assignee_id", "user"], ["assignedBy", "assigned_by", "user"],
      ["assignedAt", "assigned_at", "time"], ["startedAt", "started_at", "time"],
      ["resolvedAt", "resolved_at", "time"], ["closedAt", "closed_at", "time"],
      ["resolutionNote", "resolution_note", "text"], ["reopenCount", "reopen_count"],
      ["archived", "archived", "bool"], ["archivedAt", "archived_at", "time"],
      ["dueAt", "due_at", "time"], ["createdAt", "created_at", "stamp"], ["updatedAt", "updated_at", "stamp"],
    ],
  },
};

// Kept in workspace_meta. A database that has never been saved to has no rows
// yet (e.g. one built from synqweb.sql), so these stand in until the first save.
const DEFAULT_META = Object.freeze({ ticketSeq: 1000, teamSeeded: false });

const toDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

// Converts an app value into something the column accepts
function toColumn(value, type, ids) {
  if (type === "text") return value ?? "";
  if (type === "bool") return Boolean(value);
  if (type === "time") return toDate(value);
  if (type === "stamp") return toDate(value) || new Date();
  if (type === "day") return value || null;
  // Links to something that no longer exists are saved as empty
  if (type === "user") return ids.users.has(value) ? value : null;
  if (type === "project") return ids.projects.has(value) ? value : null;
  return value ?? null;
}

function fromColumn(value) {
  return value instanceof Date ? value.toISOString() : value;
}

async function inTransaction(begin, work) {
  const client = await pool.connect();
  try {
    await client.query(begin);
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function insert(client, table, row) {
  const columns = Object.keys(row);
  const marks = columns.map((_, i) => `$${i + 1}`);
  await client.query(`INSERT INTO ${table} (${columns}) VALUES (${marks})`, Object.values(row));
}

async function readWorkspaceStore() {
  return inTransaction("BEGIN ISOLATION LEVEL REPEATABLE READ", async (client) => {
    const meta = await client.query("SELECT key, value FROM workspace_meta");
    const store = { ...DEFAULT_META, ...Object.fromEntries(meta.rows.map((r) => [r.key, r.value])) };

    for (const [name, { table, fields }] of Object.entries(TABLES)) {
      // Dates without a time are read as text so the day does not shift
      const extra = name === "projects" ? ", to_char(due_date, 'YYYY-MM-DD') AS due_text" : "";
      const { rows } = await client.query(`SELECT *${extra} FROM ${table} ORDER BY sort_order`);
      store[name] = rows.map((row) =>
        Object.fromEntries(
          fields.map(([key, column, type]) => [key, fromColumn(row[type === "day" ? "due_text" : column])])
        )
      );
    }

    const events = await client.query("SELECT * FROM ticket_events ORDER BY id");
    const history = new Map(store.tickets.map((t) => [t.id, (t.history = [])]));
    for (const e of events.rows) {
      const entry = { type: e.event_type, actorId: e.actor_id, at: fromColumn(e.created_at), note: e.note };
      if (e.priority) entry.priority = e.priority;
      if (e.assignee_id) entry.assigneeId = e.assignee_id;
      history.get(e.ticket_id)?.push(entry);
    }

    return store;
  });
}

async function writeWorkspaceStore(store) {
  const complete = store && Object.keys(TABLES).every((name) => Array.isArray(store[name]));
  if (!complete || !Number.isInteger(store.ticketSeq)) {
    throw new Error("Refusing to save an incomplete workspace store.");
  }

  await inTransaction("BEGIN", async (client) => {
    // One save at a time
    await client.query("SELECT pg_advisory_xact_lock(727001)");

    const users = await client.query("SELECT id FROM users");
    const ids = {
      users: new Set(users.rows.map((r) => r.id)),
      projects: new Set(store.projects.map((p) => p.id)),
    };

    for (const table of ["ticket_events", "tickets", "portfolio_items", "projects",
      "specialty_change_requests", "team_profiles"]) {
      await client.query(`DELETE FROM ${table}`);
    }

    for (const [name, { table, fields }] of Object.entries(TABLES)) {
      for (const [index, item] of store[name].entries()) {
        // Profiles and requests belong to a user, so skip them if the user is gone
        if ((name === "teamProfiles" || name === "specialtyRequests") && !ids.users.has(item.userId)) continue;

        const row = { sort_order: index };
        for (const [key, column, type] of fields) row[column] = toColumn(item[key], type, ids);
        await insert(client, table, row);
      }
    }

    for (const ticket of store.tickets) {
      for (const e of ticket.history || []) {
        await insert(client, "ticket_events", {
          ticket_id: ticket.id,
          event_type: e.type,
          actor_id: toColumn(e.actorId, "user", ids),
          assignee_id: toColumn(e.assigneeId, "user", ids),
          priority: e.priority || null,
          note: e.note || "",
          created_at: toColumn(e.at, "stamp"),
        });
      }
    }

    for (const key of ["ticketSeq", "teamSeeded"]) {
      if (store[key] === undefined) continue;
      await client.query(
        `INSERT INTO workspace_meta (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [key, JSON.stringify(store[key])]
      );
    }
  });
}

module.exports = {
  readWorkspaceStore,
  writeWorkspaceStore,
  TABLES,
};
