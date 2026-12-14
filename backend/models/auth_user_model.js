const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/database");

/**
 * Authentication account (public.users).
 *
 * Separate from the ticketing `app_users` table: this table powers the
 * JWT/session auth flow and uses UUID ids plus admin/agent/user roles.
 */
const AuthUser = sequelize.define(
  "AuthUser",
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    username: {
      type: DataTypes.STRING(32),
      allowNull: false,
      unique: true,
    },
    displayName: {
      type: DataTypes.STRING(80),
      allowNull: false,
      field: "display_name",
    },
    role: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: "user",
      validate: {
        isIn: [["admin", "agent", "user"]],
      },
    },
    passwordHash: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: "password_hash",
    },
  },
  {
    tableName: "users",
    underscored: true,
    timestamps: true,
  }
);

module.exports = AuthUser;
