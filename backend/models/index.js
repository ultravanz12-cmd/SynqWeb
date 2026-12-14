"use strict";

const { sequelize } = require("../config/database");

const AuthUser = require("./auth_user_model");
const AppUser = require("./app_user_model");
const Project = require("./project_model");
const Ticket = require("./ticket_model");
const TicketAssignment = require("./ticket_assignment_model");
const TicketComment = require("./ticket_comment_model");
const TicketStatusHistory = require("./ticket_status_history_model");
const RevokedToken = require("./revoked_token_model");

/**
 * Associations mirror the foreign keys in the existing PostgreSQL schema.
 * The auth `users` table is intentionally unassociated: it has its own UUID
 * identity and no foreign key into the ticketing tables.
 */

AppUser.hasMany(Project, { as: "createdProjects", foreignKey: "createdBy" });
Project.belongsTo(AppUser, { as: "creator", foreignKey: "createdBy" });

Project.hasMany(Ticket, { as: "tickets", foreignKey: "projectId" });
Ticket.belongsTo(Project, { as: "project", foreignKey: "projectId" });

AppUser.hasMany(Ticket, { as: "reportedTickets", foreignKey: "reportedBy" });
Ticket.belongsTo(AppUser, { as: "reporter", foreignKey: "reportedBy" });

AppUser.hasMany(Ticket, { as: "assignedTickets", foreignKey: "assignedTo" });
Ticket.belongsTo(AppUser, { as: "assignee", foreignKey: "assignedTo" });

AppUser.hasMany(Ticket, { as: "assignedTicketsBy", foreignKey: "assignedBy" });
Ticket.belongsTo(AppUser, { as: "assigner", foreignKey: "assignedBy" });

Ticket.hasMany(TicketAssignment, {
  as: "assignments",
  foreignKey: "ticketId",
});
TicketAssignment.belongsTo(Ticket, { as: "ticket", foreignKey: "ticketId" });

AppUser.hasMany(TicketAssignment, {
  as: "assignmentsReceived",
  foreignKey: "assignedTo",
});
TicketAssignment.belongsTo(AppUser, {
  as: "assignee",
  foreignKey: "assignedTo",
});

AppUser.hasMany(TicketAssignment, {
  as: "assignmentsMade",
  foreignKey: "assignedBy",
});
TicketAssignment.belongsTo(AppUser, {
  as: "assigner",
  foreignKey: "assignedBy",
});

Ticket.hasMany(TicketComment, { as: "comments", foreignKey: "ticketId" });
TicketComment.belongsTo(Ticket, { as: "ticket", foreignKey: "ticketId" });

AppUser.hasMany(TicketComment, { as: "comments", foreignKey: "userId" });
TicketComment.belongsTo(AppUser, { as: "author", foreignKey: "userId" });

Ticket.hasMany(TicketStatusHistory, {
  as: "statusHistory",
  foreignKey: "ticketId",
});
TicketStatusHistory.belongsTo(Ticket, {
  as: "ticket",
  foreignKey: "ticketId",
});

AppUser.hasMany(TicketStatusHistory, {
  as: "statusChanges",
  foreignKey: "changedBy",
});
TicketStatusHistory.belongsTo(AppUser, {
  as: "changedByUser",
  foreignKey: "changedBy",
});

module.exports = {
  sequelize,
  AuthUser,
  AppUser,
  Project,
  Ticket,
  TicketAssignment,
  TicketComment,
  TicketStatusHistory,
  RevokedToken,
};
