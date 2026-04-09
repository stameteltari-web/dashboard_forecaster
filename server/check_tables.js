const { Pool } = require('pg');
const pool = new Pool({
  connectionString: 'postgresql://postgres:admin@localhost:5432/portal_forecaster',
});

async function checkTables() {
  try {
    const res = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
    console.log(JSON.stringify(res.rows, null, 2));
    await pool.end();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkTables();
