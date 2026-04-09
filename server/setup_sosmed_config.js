const { Pool } = require('pg');
const pool = new Pool({
  connectionString: 'postgresql://postgres:admin@localhost:5432/portal_forecaster',
});

async function setupSosmedConfigs() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS sosmed_configs (
        id SERIAL PRIMARY KEY,
        type VARCHAR(20) UNIQUE NOT NULL,
        mandatory_indices INTEGER[] DEFAULT '{}',
        default_indices INTEGER[] DEFAULT '{}',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Insert initial data if not exists
    await pool.query(`
      INSERT INTO sosmed_configs (type, mandatory_indices, default_indices)
      VALUES 
        ('harian', '{0}', '{0,1,2,3,4,5,6,7,8,9,10}'),
        ('mingguan', '{0}', '{0,1,2,3,4,5,6,7}')
      ON CONFLICT (type) DO NOTHING;
    `);

    console.log("Table sosmed_configs created and seeded.");
    await pool.end();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

setupSosmedConfigs();
