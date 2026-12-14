/**
 * Verify the Sequelize integration against the live database.
 *
 * Every CRUD/constraint check runs inside a transaction that is rolled back.
 * The JWT revocation check uses the real helper, then deletes its own probe
 * row; like any revocation it also prunes already-expired rows.
 *
 * Usage: npm run db:verify
 */

const path = require("path");
const assert = require("assert");

require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const {
  sequelize,
  AuthUser,
  AppUser,
  Project,
  Ticket,
  TicketAssignment,
  TicketComment,
  TicketStatusHistory,
  RevokedToken,
} = require("../models");
const { checkConnection, closeDatabase } = require("../config/database");

const models = {
  AuthUser,
  AppUser,
  Project,
  Ticket,
  TicketAssignment,
  TicketComment,
  TicketStatusHistory,
  RevokedToken,
};

async function captureCounts() {
  const counts = {};
  for (const [name, model] of Object.entries(models)) {
    counts[name] = await model.count();
  }
  return counts;
}

async function verifyConnection() {
  const db = await checkConnection();
  assert.ok(db.database, "database name missing");
  console.log(`connection: ${db.database} (${db.version.split(",")[0]})`);
}

async function verifyModelsAndAssociations() {
  for (const [name, model] of Object.entries(models)) {
    assert.ok(model.getTableName(), `${name} has no table`);
    await model.findOne();
  }

  const ticket = await Ticket.findOne({
    include: [
      { model: Project, as: "project" },
      { model: AppUser, as: "reporter" },
      { model: AppUser, as: "assignee" },
      { model: TicketComment, as: "comments", include: [{ model: AppUser, as: "author" }] },
      { model: TicketAssignment, as: "assignments" },
      { model: TicketStatusHistory, as: "statusHistory" },
    ],
    order: [["ticketId", "ASC"]],
  });

  assert.ok(ticket, "no tickets available for association check");
  assert.ok(ticket.project, "ticket -> project association failed");
  assert.ok(ticket.reporter, "ticket -> reporter association failed");
  assert.ok(Array.isArray(ticket.comments), "ticket -> comments association failed");
  assert.ok(Array.isArray(ticket.assignments), "ticket -> assignments association failed");
  assert.ok(
    Array.isArray(ticket.statusHistory) && ticket.statusHistory.length > 0,
    "ticket -> status history association failed"
  );

  const comment = await TicketComment.findOne({
    include: [{ model: AppUser, as: "author" }],
  });
  if (comment) {
    assert.ok(comment.author, "comment -> author association failed");
  }

  console.log("models + eager-loaded associations: OK");
}

async function verifyCrud() {
  const transaction = await sequelize.transaction();
  try {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const email = `orm-verify-${suffix}@example.com`;

    const user = await AppUser.create(
      {
        fullName: "ORM Verification",
        email,
        passwordHash: "not-a-real-hash",
        role: "developer",
        isActive: true,
      },
      { transaction }
    );

    const project = await Project.create(
      {
        projectName: `ORM verification ${suffix}`,
        projectDescription: "Temporary row rolled back by db:verify",
        createdBy: user.userId,
      },
      { transaction }
    );

    const ticket = await Ticket.create(
      {
        projectId: project.projectId,
        title: "ORM verification ticket",
        description: "Created by backend/scripts/verify_sequelize.js",
        reportedBy: user.userId,
        status: "open",
        severity: "low",
        priority: "normal",
      },
      { transaction }
    );

    assert.match(ticket.ticketNumber, /^BUG-\d+$/, "ticket number default not applied");
    assert.strictEqual(ticket.status, "open");

    const comment = await TicketComment.create(
      {
        ticketId: ticket.ticketId,
        userId: user.userId,
        commentType: "finding",
        content: "Temporary comment",
      },
      { transaction }
    );

    await TicketAssignment.create(
      {
        ticketId: ticket.ticketId,
        assignedTo: user.userId,
        assignedBy: user.userId,
        assignedAt: new Date(),
        assignmentNote: "Temporary assignment",
      },
      { transaction }
    );

    const assigned = await Ticket.findByPk(ticket.ticketId, { transaction });
    assert.strictEqual(
      String(assigned.assignedTo),
      String(user.userId),
      "assignment trigger did not sync tickets.assigned_to"
    );

    await ticket.update({ status: "resolved" }, { transaction });
    await ticket.reload({ transaction });
    assert.ok(ticket.resolvedAt, "status trigger did not set resolved_at");

    const matching = await Ticket.findAndCountAll({
      where: { projectId: project.projectId, status: "resolved" },
      limit: 10,
      order: [["ticketId", "ASC"]],
      transaction,
    });
    assert.strictEqual(matching.count, 1, "filtered/paginated query returned wrong count");

    const eager = await Ticket.findByPk(ticket.ticketId, {
      include: [
        { model: AppUser, as: "reporter" },
        { model: Project, as: "project" },
      ],
      transaction,
    });
    assert.strictEqual(eager.reporter.email, email);
    assert.strictEqual(eager.project.projectId, project.projectId);

    await comment.destroy({ transaction });
    const remaining = await TicketComment.count({
      where: { ticketId: ticket.ticketId },
      transaction,
    });
    assert.strictEqual(remaining, 0, "ticket comment delete failed");

    console.log("CRUD + triggers + pagination: OK (rolled back)");
  } finally {
    await transaction.rollback();
  }
}

async function verifyUniqueConstraint() {
  const transaction = await sequelize.transaction();
  try {
    const existing = await AppUser.findOne({ attributes: ["email"], transaction });
    assert.ok(existing, "no existing app_user to test uniqueness");

    await AppUser.create(
      {
        fullName: "Duplicate Email",
        email: existing.email,
        passwordHash: "not-a-real-hash",
        role: "tester",
      },
      { transaction }
    );

    throw new Error("duplicate email was accepted");
  } catch (error) {
    if (error.name !== "SequelizeUniqueConstraintError") throw error;
    console.log("unique constraint: OK");
  } finally {
    await transaction.rollback();
  }
}

async function verifyForeignKeyConstraint() {
  const transaction = await sequelize.transaction();
  try {
    const user = await AppUser.findOne({ attributes: ["userId"], transaction });
    assert.ok(user, "no app_user to test foreign keys");

    await Ticket.create(
      {
        projectId: 999999999,
        title: "Invalid project",
        description: "Should be rejected by the foreign key",
        reportedBy: user.userId,
      },
      { transaction }
    );

    throw new Error("missing project foreign key was accepted");
  } catch (error) {
    if (error.name !== "SequelizeForeignKeyConstraintError") throw error;
    console.log("foreign key constraint: OK");
  } finally {
    await transaction.rollback();
  }
}

async function verifyTokenDenylist() {
  const { revokeToken, isTokenRevoked } = require("../utils/token_denylist");
  const jti = `orm-verify-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  await revokeToken(jti, Date.now() + 60_000);
  try {
    assert.strictEqual(await isTokenRevoked(jti), true, "revoked token not found");
  } finally {
    await RevokedToken.destroy({ where: { jti } });
  }

  assert.strictEqual(await isTokenRevoked(jti), false, "deleted token still revoked");
  console.log("JWT revocation store: OK");
}

async function main() {
  await verifyConnection();
  await verifyModelsAndAssociations();

  // Runs first because revocation intentionally prunes already-expired rows.
  await verifyTokenDenylist();
  const before = await captureCounts();

  await verifyCrud();
  await verifyUniqueConstraint();
  await verifyForeignKeyConstraint();

  const after = await captureCounts();
  assert.deepStrictEqual(after, before, "row counts changed; a transaction did not roll back");
  console.log("row counts unchanged: OK");
  console.log("Sequelize verification passed.");
}

main()
  .catch(async (error) => {
    console.error("Sequelize verification failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });
