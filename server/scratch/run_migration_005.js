require('dotenv').config({ path: '../.env' });
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

async function migrate() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    console.log('🔌 Connecting to DB...');
    const client = await pool.connect();
    
    console.log('📜 Reading migration 005...');
    const sql = fs.readFileSync(path.join(__dirname, '../migrations/005_add_ai_narrative.sql'), 'utf8');
    
    console.log('🚀 Running migration...');
    await client.query(sql);
    
    console.log('✅ Migration successful!');
    client.release();
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
  } finally {
    await pool.end();
  }
}

migrate();
