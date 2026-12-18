-- 034: Informasi Cuaca Kawasan Gunung Lewotobi Laki-Laki (2026-12-18).
-- Satu record per terbitan (pemutakhiran 1–3 jam), bukan per tanggal. Self QC: default 'QC PASS'.
-- Idempotent; runner membungkus transaksi.
CREATE TABLE IF NOT EXISTS database_lewotobi (
  id SERIAL PRIMARY KEY,
  tgl_id DATE NOT NULL,
  jam_mulai VARCHAR(5) NOT NULL,
  durasi_jam SMALLINT NOT NULL CHECK (durasi_jam BETWEEN 1 AND 3),
  tgl_berakhir DATE NOT NULL,
  jam_berakhir VARCHAR(5) NOT NULL,
  mode VARCHAR(10) NOT NULL CHECK (mode IN ('NORMAL', 'PD')),
  input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  narasi TEXT,
  dampak TEXT,
  rekomendasi_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  radar_path TEXT,
  forecaster VARCHAR(150),
  nip VARCHAR(40),
  status_qc VARCHAR(20) NOT NULL DEFAULT 'QC PASS',
  pdf_file_path TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lewotobi_tgl ON database_lewotobi (tgl_id DESC, jam_mulai DESC);
