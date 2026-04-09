const { Pool } = require('pg');
const pool = new Pool({
  connectionString: 'postgresql://postgres:admin@localhost:5432/portal_forecaster',
});

async function checkData() {
  try {
    const date = '2026-04-07';
    console.log(`Checking data for date: ${date}`);
    
    console.log("\n--- Harian ---");
    const harian = await pool.query("SELECT tgl_id, forecaster, status_qc, status_sosmed, resume_url, previews_json FROM database_harian WHERE tgl_id = $1", [date]);
    console.log(JSON.stringify(harian.rows, null, 2));
    
    console.log("\n--- Prospek ---");
    const prospek = await pool.query("SELECT tgl_id, forecaster, status_qc, status_sosmed, resume_url, previews_json FROM database_prospek WHERE tgl_id = $1", [date]);
    console.log(JSON.stringify(prospek.rows, null, 2));
    
    await pool.end();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkData();
