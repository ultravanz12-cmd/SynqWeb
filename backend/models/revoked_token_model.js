const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/database");

/** Revoked JWT ids. connect-pg-simple keeps owning the session table. */
const RevokedToken = sequelize.define(
  "RevokedToken",
  {
    jti: {
      type: DataTypes.TEXT,
      primaryKey: true,
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "expires_at",
    },
    revokedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: "revoked_at",
    },
  },
  {
    tableName: "revoked_tokens",
    underscored: true,
    timestamps: false,
  }
);

module.exports = RevokedToken;
