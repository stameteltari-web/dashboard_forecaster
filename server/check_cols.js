const { Pool } = require('pg');
const pool = new Pool({
  connectionString: 'postgresql://postgres:admin@localhost:5432/portal_forecaster',
});

async function checkColumns() {
  try {
    const harian = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'database_harian'");
    console.log("Harian:", harian.rows.map(r => r.column_name));
    
    const prospek = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'database_prospek'");
    console.log("Prospek:", prospek.rows.map(r => r.column_name));
    
    await pool.end();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkColumns();
