const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function run() {
  try {
    // Check existing admin users
    const existing = await pool.query('SELECT id, username, role, last_login FROM admin_users');
    console.log('Existing admin users:');
    if (existing.rows.length === 0) {
      console.log('  (none)');
    } else {
      existing.rows.forEach(r => console.log(`  id=${r.id} username=${r.username} role=${r.role} last_login=${r.last_login}`));
    }

    // Ensure superadmin exists
    const hash = await bcrypt.hash('admin123', 10);
    await pool.query(
      `INSERT INTO admin_users (username, password_hash, role)
       VALUES ($1, $2, 'superadmin')
       ON CONFLICT (username) DO UPDATE SET
         password_hash = EXCLUDED.password_hash,
         role = 'superadmin'`,
      ['superadmin', hash]
    );
    console.log('\n✅ superadmin account ensured with password admin123');
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await pool.end();
  }
}

run();
