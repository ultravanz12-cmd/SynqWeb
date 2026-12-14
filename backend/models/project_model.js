const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/database");

const Project = sequelize.define(
  "Project",
  {
    projectId: {
      type: DataTypes.BIGINT,
      primaryKey: true,
      autoIncrement: true,
      field: "project_id",
    },
    projectName: {
      type: DataTypes.STRING(150),
      allowNull: false,
      field: "project_name",
    },
    projectDescription: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "project_description",
    },
    createdBy: {
      type: DataTypes.BIGINT,
      allowNull: true,
      field: "created_by",
      references: {
        model: "app_users",
        key: "user_id",
      },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
    },
  },
  {
    tableName: "projects",
    underscored: true,
    timestamps: true,
    updatedAt: false,
  }
);

module.exports = Project;
