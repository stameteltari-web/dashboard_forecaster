const path = require('path');
const fs = require('fs');
const envPath = path.join(__dirname, '../../.env');
console.log('Checking env path:', envPath);
console.log('Exists:', fs.existsSync(envPath));
require('dotenv').config({ path: envPath });
console.log('DATABASE_URL defined:', !!process.env.DATABASE_URL);
if (process.env.DATABASE_URL) {
  console.log('DATABASE_URL starts with:', process.env.DATABASE_URL.substring(0, 15));
}

const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.query('SELECT 1')
  .then(() => {
    console.log('DB Connection: SUCCESS');
    process.exit(0);
  })
  .catch(err => {
    console.error('DB Connection: FAILED', err.message);
    process.exit(1);
  });
