-- 044: Siaran Pers (menu Siaran Pers, routes/siaranPers.js).
-- Satu baris per siaran pers; boleh beberapa per tanggal. Isi dokumen dan infografis ada di isi_json.
-- Idempotent; hanya menambah tabel. Runner membungkus transaksi.
CREATE TABLE IF NOT EXISTS database_siaran_pers (
  id             SERIAL PRIMARY KEY,
  tgl_id         DATE NOT NULL,                       -- tanggal surat
  jenis          VARCHAR(20) NOT NULL DEFAULT 'SIARAN PERS' CHECK (jenis IN ('SIARAN PERS', 'PRESS RELEASE')),
  judul          VARCHAR(300) NOT NULL,
  periode_mulai  DATE NOT NULL,
  periode_akhir  DATE NOT NULL,
  nomor          VARCHAR(80),                         -- kosong = belum bernomor
  isi_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
  forecaster     VARCHAR(150),
  nip            VARCHAR(40),
  status_qc      VARCHAR(20) NOT NULL DEFAULT 'NEED QC',
  status_sosmed  VARCHAR(30),                         -- NULL = belum terkirim
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (periode_akhir >= periode_mulai)
);

CREATE INDEX IF NOT EXISTS idx_siaran_pers_tgl ON database_siaran_pers (tgl_id DESC, id DESC);
