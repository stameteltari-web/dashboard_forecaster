const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function check() {
  try {
    const cols = await pool.query(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_name='audit_logs' ORDER BY ordinal_position`
    );
    console.log('✅ audit_logs table exists with columns:');
    cols.rows.forEach(row => console.log(`   ${row.column_name} (${row.data_type})`));

    const count = await pool.query('SELECT COUNT(*) as cnt FROM audit_logs');
    console.log(`\nTotal rows: ${count.rows[0].cnt}`);
  } catch (err) {
    console.error('❌ Error:', err.message);
  } finally {
    await pool.end();
  }
}

check();
