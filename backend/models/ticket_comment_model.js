const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/database");
const { COMMENT_TYPES } = require("./enums");

const TicketComment = sequelize.define(
  "TicketComment",
  {
    commentId: {
      type: DataTypes.BIGINT,
      primaryKey: true,
      autoIncrement: true,
      field: "comment_id",
    },
    ticketId: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "ticket_id",
      references: { model: "tickets", key: "ticket_id" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    userId: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: "user_id",
      references: { model: "app_users", key: "user_id" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
    },
    commentType: {
      type: DataTypes.ENUM(...COMMENT_TYPES),
      allowNull: false,
      defaultValue: "comment",
      field: "comment_type",
      validate: { isIn: [COMMENT_TYPES] },
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
  },
  {
    tableName: "ticket_comments",
    underscored: true,
    timestamps: true,
  }
);

module.exports = TicketComment;
