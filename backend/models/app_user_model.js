const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/database");
const { USER_ROLES } = require("./enums");

/** Ticketing user (public.app_users). */
const AppUser = sequelize.define(
  "AppUser",
  {
    userId: {
      type: DataTypes.BIGINT,
      primaryKey: true,
      autoIncrement: true,
      field: "user_id",
    },
    fullName: {
      type: DataTypes.STRING(150),
      allowNull: false,
      field: "full_name",
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    passwordHash: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: "password_hash",
    },
    role: {
      type: DataTypes.ENUM(...USER_ROLES),
      allowNull: false,
      validate: {
        isIn: [USER_ROLES],
      },
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: "is_active",
    },
  },
  {
    tableName: "app_users",
    underscored: true,
    timestamps: true,
  }
);

module.exports = AppUser;
