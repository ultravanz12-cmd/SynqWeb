const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/database");

const TicketAssignment = sequelize.define(
  "TicketAssignment",
  {
    assignmentId: {
      type: DataTypes.BIGINT,
      primaryKey: true,
      autoIncrement: true,
      field: "assignment_id",
    },
    ticketId: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "ticket_id",
      references: { model: "tickets", key: "ticket_id" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    assignedTo: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "assigned_to",
      references: { model: "app_users", key: "user_id" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
    },
    assignedBy: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "assigned_by",
      references: { model: "app_users", key: "user_id" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
    },
    assignedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: "assigned_at",
    },
    unassignedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "unassigned_at",
    },
    assignmentNote: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "assignment_note",
    },
  },
  {
    tableName: "ticket_assignments",
    underscored: true,
    timestamps: false,
  }
);

module.exports = TicketAssignment;
