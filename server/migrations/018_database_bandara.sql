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

CREATE INDEX IF NOT EXISTS idx_bandara_tgl ON database_bandara(tgl_id);
