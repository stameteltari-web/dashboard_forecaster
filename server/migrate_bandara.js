const pool = require('./db.js');

const query = `
CREATE TABLE IF NOT EXISTS database_bandara (
  id SERIAL PRIMARY KEY,
  tgl_id DATE UNIQUE,
  forecaster VARCHAR,
  peringatan TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  status_qc VARCHAR DEFAULT 'NEED QC',
  status_sosmed VARCHAR DEFAULT 'Belum Terkirim',
  nip VARCHAR,
  resume_url TEXT,
  previews_json TEXT,
  pdf_file_path TEXT,
  raw_json JSONB
);
`;

pool.query(query)
  .then(() => {
    console.log('database_bandara table created successfully');
    process.exit(0);
  })
  .catch(e => {
    console.error('Error creating database_bandara:', e);
    process.exit(1);
  });
