const pool = require('./db.js');
pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'database_harian'")
  .then(res => { console.log(res.rows); process.exit(0); })
  .catch(e => { console.error(e); process.exit(1); });