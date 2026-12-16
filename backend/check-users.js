const { pool } = require("./db");
pool.query("SELECT * FROM users").then(rows => {
  console.log("Users in DB:");
  rows.rows.forEach(u => console.log(" -", u.username, u.email, "status:", u.status, "isMain:", u.is_main));
}).catch(err => console.error("DB error:", err));