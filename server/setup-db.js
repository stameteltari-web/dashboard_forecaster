/**
 * Database Setup Script
 * Run: node setup-db.js
 * 
 * Will create the database tables and seed data.
 * Make sure DATABASE_URL in .env is correct first.
 */
require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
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

    // Run all migrations
    console.log('📦 Running migrations...');
    const migrationDir = path.join(__dirname, 'migrations');
    const migrationFiles = fs.readdirSync(migrationDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    for (const file of migrationFiles) {
      console.log(`   📄 Running ${file}...`);
      const sql = fs.readFileSync(path.join(migrationDir, file), 'utf8');
      await client.query(sql);
    }
    console.log('✅ All migrations completed!\n');

    // Run seed
    console.log('🌱 Seeding data...');
    const seedSQL = fs.readFileSync(
      path.join(__dirname, 'seeds', 'seed.sql'), 'utf8'
    );
    await client.query(seedSQL);
    console.log('✅ Seed data inserted!\n');

    if (process.env.INITIAL_ADMIN_USER && process.env.INITIAL_ADMIN_PASSWORD) {
      const hash = await bcrypt.hash(process.env.INITIAL_ADMIN_PASSWORD, 10);
      await client.query(
        `INSERT INTO admin_users (username, password_hash, role, roles)
         VALUES ($1, $2, 'superadmin', ARRAY['superadmin']::TEXT[])
         ON CONFLICT (username) DO UPDATE SET
           password_hash = EXCLUDED.password_hash,
           role = 'superadmin',
           roles = ARRAY['superadmin']::TEXT[]`,
        [process.env.INITIAL_ADMIN_USER, hash]
      );
      console.log('✅ Initial superadmin ensured from environment!\n');
    } else {
      console.log('ℹ️ INITIAL_ADMIN_USER/PASSWORD not set; skipping initial admin seed.\n');
    }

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
