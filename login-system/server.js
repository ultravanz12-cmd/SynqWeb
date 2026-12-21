require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const { rateLimit } = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { loginIpLimiter, loginAccountLimiter } = require('./rateLimiters');

if (!process.env.SESSION_SECRET) throw new Error('Set SESSION_SECRET in .env');

const app = express();
app.use(express.json());
app.use(require('./tickets'));
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  // add secure: true once you serve over HTTPS
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

// const limiter = rateLimit({
//   windowMs: 15 * 60 * 1000,
//   limit: 10,
//   message: { message: 'Too many attempts. Try again in 15 minutes.' }
// });

// used when the username does not exist, so response time stays similar
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 12);

app.post('/api/login', loginIpLimiter, loginAccountLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).json({ message: 'Enter your username and password.' });
  }
  try {
    const [rows] = await db.execute(
      'SELECT id, password_hash FROM users WHERE username = ?', [username]);
    const match = await bcrypt.compare(password, rows[0]?.password_hash || DUMMY_HASH);
    if (!rows[0] || !match) {
      return res.status(401).json({ message: 'Wrong username or password.' });
    }
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ message: 'Login failed. Try again.' });
      req.session.userId = rows[0].id;
      res.json({ message: 'OK' });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error. Try again.' });
  }
});

app.get('/dashboard', (req, res) => {
  if (!req.session.userId) return res.redirect('/');
  res.sendFile(path.join(__dirname, 'views', 'dashboard.html'));
});

app.get('/dev', (req, res) => {
  if (!req.session.userId) return res.redirect('/');
  res.sendFile(path.join(__dirname, 'views', 'dev.html'));
});

app.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/')));


const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`Running on http://localhost:${PORT}`));
