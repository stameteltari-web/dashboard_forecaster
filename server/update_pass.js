const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function run() {
  try {
    const hash = await bcrypt.hash('adminBMKG', 10);
    await pool.query('UPDATE admin_users SET password_hash = $1 WHERE username = $2', [hash, 'superadmin']);
    console.log('Password updated successfully for superadmin.');
  } catch (err) {
    console.error(err);
  } finally {
    pool.end();
  }
}

run();
