const { Pool } = require('pg');
const pool = new Pool({
  connectionString: 'postgresql://postgres:admin@localhost:5432/portal_forecaster',
});

async function addSosmedColumns() {
  try {
    console.log("Adding columns to database_harian...");
    await pool.query(`ALTER TABLE database_harian ADD COLUMN IF NOT EXISTS resume_url TEXT, ADD COLUMN IF NOT EXISTS previews_json TEXT`);
    
    console.log("Adding columns to database_prospek...");
    await pool.query(`ALTER TABLE database_prospek ADD COLUMN IF NOT EXISTS resume_url TEXT, ADD COLUMN IF NOT EXISTS previews_json TEXT`);
    
    console.log("Columns added successfully.");
    await pool.end();
  } catch (err) {
    console.error("Error adding columns:", err);
    process.exit(1);
  }
}

addSosmedColumns();
