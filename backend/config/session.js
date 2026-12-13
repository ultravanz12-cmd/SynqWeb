const session = require("express-session");
const connectPgSimple = require("connect-pg-simple");

const config = require("./auth");
const { pool } = require("./database");

const PgSessionStore = connectPgSimple(session);

/**
 * PostgreSQL-backed session store.
 *
 * Sessions now survive restarts and are shared across processes, which is what
 * makes server-side logout and the JWT revocation list reliable in production.
 * Expired rows are pruned automatically by the store.
 */
const sessionMiddleware = session({
  name: config.session.name,
  secret: config.session.secret,
  store: new PgSessionStore({
    pool,
    tableName: "user_sessions",
    createTableIfMissing: true,
    pruneSessionInterval: 60, // seconds
  }),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction(),
    maxAge: config.session.maxAge,
  },
});

module.exports = sessionMiddleware;
