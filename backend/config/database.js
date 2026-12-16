const { Sequelize, QueryTypes } = require("sequelize");
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, ".env"),
    quiet: true
});

const sequelize = new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASSWORD,
    {
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        dialect: "postgres",
        // Keep the database's own time zone, like the pg pool in
        // backend/database/db.js. By default Sequelize switches every
        // connection to UTC, so CURRENT_TIMESTAMP and the TIMESTAMP columns
        // it writes would be hours apart from the rows the rest of the app
        // writes in local time (tickets showed as 8 hours old in UTC+8).
        keepDefaultTimezone: true
    }
);

module.exports = {
    sequelize
};