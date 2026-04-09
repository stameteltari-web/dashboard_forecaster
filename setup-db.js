/**
 * Database Setup Script
 * Run: node setup-db.js
 * 
 * Will create the database tables and seed data.
 * Make sure DATABASE_URL in .env is correct first.
 */
require('./server/node_modules/dotenv').config();
const { Pool } = require('./server/node_modules/pg');
const fs = require('fs');
const path = require('path');

async function setup() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    console.log('🔌 Connecting to PostgreSQL...');
    const client = await pool.connect();
    console.log('✅ Connected successfully!\n');

    // Run migration
    console.log('📦 Running migration...');
    const migrationSQL = fs.readFileSync(
      path.join(__dirname, 'migrations', '001_initial_schema.sql'), 'utf8'
    );
    await client.query(migrationSQL);
    console.log('✅ Migration completed!\n');

    // Run seed
    console.log('🌱 Seeding data...');
    const seedSQL = fs.readFileSync(
      path.join(__dirname, 'seeds', 'seed.sql'), 'utf8'
    );
    await client.query(seedSQL);
    console.log('✅ Seed data inserted!\n');

    // Verify
    const forecasters = await client.query('SELECT count(*) FROM forecasters');
    const sop = await client.query('SELECT count(*) FROM config_sop');
    const templates = await client.query('SELECT count(*) FROM templates');

    console.log(`📊 Verification:`);
    console.log(`   Forecasters: ${forecasters.rows[0].count} rows`);
    console.log(`   Config SOP: ${sop.rows[0].count} rows`);
    console.log(`   Templates: ${templates.rows[0].count} rows`);
    console.log('\n🎉 Database setup complete!');

    client.release();
  } catch (err) {
    console.error('❌ Error:', err.message);
    console.log('\n⚠️ Pastikan:');
    console.log('  1. PostgreSQL sudah running');
    console.log('  2. Database "portal_forecaster" sudah dibuat');
    console.log('     → CREATE DATABASE portal_forecaster;');
    console.log('  3. DATABASE_URL di .env sudah benar');
    console.log('     → Contoh: postgresql://postgres:PASSWORD@localhost:5432/portal_forecaster');
  } finally {
    await pool.end();
  }
}

setup();
