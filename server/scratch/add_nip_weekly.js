const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function migrate() {
  try {
    console.log('Adding nip column to database_prospek...');
    await pool.query('ALTER TABLE database_prospek ADD COLUMN IF NOT EXISTS nip VARCHAR(50)');
    console.log('Success!');
  } catch (err) {
    console.error('Migration failed:', err.message);
  } finally {
    await pool.end();
  }
}
migrate();
