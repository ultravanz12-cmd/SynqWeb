const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/database");
const {
  TICKET_STATUSES,
  TICKET_SEVERITIES,
  TICKET_PRIORITIES,
} = require("./enums");

const Ticket = sequelize.define(
  "Ticket",
  {
    ticketId: {
      type: DataTypes.BIGINT,
      primaryKey: true,
      autoIncrement: true,
      field: "ticket_id",
    },
    ticketNumber: {
      // BUG-0001 style value. Mirrors the database default expression so
      // Sequelize inserts the same value instead of a null.
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true,
      defaultValue: sequelize.literal(
        "('BUG-' || LPAD(nextval('ticket_number_seq')::text, 4, '0'))"
      ),
      field: "ticket_number",
    },
    projectId: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "project_id",
      references: { model: "projects", key: "project_id" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    reportedBy: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "reported_by",
      references: { model: "app_users", key: "user_id" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
    },
    assignedTo: {
      type: DataTypes.BIGINT,
      allowNull: true,
      field: "assigned_to",
      references: { model: "app_users", key: "user_id" },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
    },
    assignedBy: {
      type: DataTypes.BIGINT,
      allowNull: true,
      field: "assigned_by",
      references: { model: "app_users", key: "user_id" },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
    },
    status: {
      type: DataTypes.ENUM(...TICKET_STATUSES),
      allowNull: false,
      defaultValue: "open",
      validate: { isIn: [TICKET_STATUSES] },
    },
    severity: {
      type: DataTypes.ENUM(...TICKET_SEVERITIES),
      allowNull: true,
      validate: { isIn: [TICKET_SEVERITIES] },
    },
    priority: {
      type: DataTypes.ENUM(...TICKET_PRIORITIES),
      allowNull: true,
      validate: { isIn: [TICKET_PRIORITIES] },
    },
    environment: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    browser: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    operatingSystem: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: "operating_system",
    },
    stepsToReproduce: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "steps_to_reproduce",
    },
    expectedResult: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "expected_result",
    },
    actualResult: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "actual_result",
    },
    resolutionSummary: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "resolution_summary",
    },
    resolvedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "resolved_at",
    },
    closedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "closed_at",
    },
  },
  {
    tableName: "tickets",
    underscored: true,
    timestamps: true,
  }
);

module.exports = Ticket;
