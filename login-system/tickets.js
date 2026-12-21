const express = require('express');
const { rateLimit } = require('express-rate-limit');
const db = require('./db');

const router = express.Router();
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: { message: 'Too many tickets. Try again in 15 minutes.' }
});

router.post('/api/tickets', limiter, async (req, res) => {
  const { subject, description } = req.body || {};
  const valid = (v, max) => typeof v === 'string' && v.trim() && v.length <= max;
  if (!valid(subject, 120) || !valid(description, 2000)) {
    return res.status(400).json({ message: 'Fill in the subject and description.' });
  }
  try {
    const [result] = await db.execute(
      'INSERT INTO tickets (subject, description) VALUES (?, ?)',
      [subject.trim(), description.trim()]);
    res.status(201).json({ message: `Ticket TCK-${result.insertId} submitted. Thank you!` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

module.exports = router;
