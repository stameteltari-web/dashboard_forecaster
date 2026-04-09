const { Pool } = require('pg');
const pool = new Pool({
  connectionString: 'postgresql://postgres:admin@localhost:5432/portal_forecaster',
});

async function checkRecentData() {
  try {
    const harian = await pool.query("SELECT tgl_id, forecaster, status_qc, status_sosmed, (previews_json IS NOT NULL) as has_previews FROM database_harian ORDER BY created_at DESC LIMIT 5");
    console.log("Harian:", JSON.stringify(harian.rows, null, 2));
    
    const prospek = await pool.query("SELECT tgl_id, forecaster, status_qc, status_sosmed, (previews_json IS NOT NULL) as has_previews FROM database_prospek ORDER BY created_at DESC LIMIT 5");
    console.log("Prospek:", JSON.stringify(prospek.rows, null, 2));
    
    await pool.end();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkRecentData();
