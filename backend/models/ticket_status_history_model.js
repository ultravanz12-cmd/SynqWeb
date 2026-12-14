const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/database");
const { TICKET_STATUSES } = require("./enums");

const TicketStatusHistory = sequelize.define(
  "TicketStatusHistory",
  {
    historyId: {
      type: DataTypes.BIGINT,
      primaryKey: true,
      autoIncrement: true,
      field: "history_id",
    },
    ticketId: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "ticket_id",
      references: { model: "tickets", key: "ticket_id" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    changedBy: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "changed_by",
      references: { model: "app_users", key: "user_id" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
    },
    previousStatus: {
      type: DataTypes.ENUM(...TICKET_STATUSES),
      allowNull: true,
      field: "previous_status",
      validate: { isIn: [TICKET_STATUSES] },
    },
    newStatus: {
      type: DataTypes.ENUM(...TICKET_STATUSES),
      allowNull: false,
      field: "new_status",
      validate: { isIn: [TICKET_STATUSES] },
    },
    changeNote: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "change_note",
    },
    changedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: "changed_at",
    },
  },
  {
    tableName: "ticket_status_history",
    underscored: true,
    timestamps: false,
  }
);

module.exports = TicketStatusHistory;
