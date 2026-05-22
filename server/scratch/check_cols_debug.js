const path = require('path');
const fs = require('fs');
const envPath = path.join(__dirname, '../.env');
console.log('Env path:', envPath);
console.log('Exists:', fs.existsSync(envPath));

require('dotenv').config({ path: envPath });
console.log('DATABASE_URL:', process.env.DATABASE_URL);

const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function check() {
  try {
    const res = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'database_prospek'
      ORDER BY column_name
    `);
    console.table(res.rows);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}
check();
