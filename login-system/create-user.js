// usage: node create-user.js <username> <password>
const bcrypt = require('bcryptjs');
const db = require('./db');

(async () => {
  const [username, password] = process.argv.slice(2);
  if (!username || !password) throw new Error('Usage: node create-user.js <username> <password>');
  await db.execute('INSERT INTO users (username, password_hash) VALUES (?, ?)',
    [username, await bcrypt.hash(password, 12)]);
  console.log('User created');
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => db.end());
