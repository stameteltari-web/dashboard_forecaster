CREATE TABLE IF NOT EXISTS database_nowcasting (
  id SERIAL PRIMARY KEY,
  product_mode VARCHAR(16) NOT NULL DEFAULT 'BARU' CHECK (product_mode IN ('BARU', 'UPDATE')),
  wilayah VARCHAR(128) NOT NULL DEFAULT 'Nusa Tenggara Timur',
  tgl_id DATE NOT NULL,
  jam_buat VARCHAR(16) NOT NULL,
  zona_waktu VARCHAR(8) NOT NULL DEFAULT 'WITA',
  fenomena VARCHAR(128) NOT NULL,
  jam_berlaku VARCHAR(16) NOT NULL,
  jam_berakhir VARCHAR(16) NOT NULL,
  peringatan_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  meluas_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  unit_organisasi VARCHAR(128) NOT NULL DEFAULT 'Prakirawan BMKG Nusa Tenggara Timur',
  laman_resmi VARCHAR(255) NOT NULL DEFAULT 'https://nowcasting.bmkg.go.id',
  narrative_wa TEXT DEFAULT '',
  narrative_plain TEXT DEFAULT '',
  forecaster VARCHAR(128) DEFAULT '',
  nip VARCHAR(64) DEFAULT '',
  verifikator VARCHAR(128) DEFAULT '',
  status_qc VARCHAR(32) NOT NULL DEFAULT 'NEED QC',
  status_sosmed VARCHAR(32) NOT NULL DEFAULT 'Belum Terkirim',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nowcasting_tgl ON database_nowcasting(tgl_id DESC, created_at DESC);
