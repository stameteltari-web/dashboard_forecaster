-- 039: Prakicu Verifikator. Dua tabel baru; tidak mengubah tabel lain.

-- Prakicu harian: satu baris per tanggal target. data = { "<wilayah>": { "pagi", "siang", "malam", "dini" } }
CREATE TABLE IF NOT EXISTS prakicu_harian (
  tgl DATE PRIMARY KEY,
  forecaster_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  forecaster_name VARCHAR(128) NOT NULL,
  data JSONB NOT NULL,
  source VARCHAR(8) NOT NULL DEFAULT 'manual' CHECK (source IN ('json', 'gambar', 'manual')),
  updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Curah hujan per tanggal KEJADIAN (08.00 WITA s.d. 08.00 WITA esoknya) dan kab/kota. Isi angka (mm) atau kode, tidak keduanya.
CREATE TABLE IF NOT EXISTS curah_hujan_harian (
  tgl DATE NOT NULL,
  wilayah VARCHAR(24) NOT NULL,
  mm NUMERIC(6, 2) CHECK (mm >= 0),
  kode VARCHAR(4) CHECK (kode IN ('-', 'TTU', '8888', '9999')),
  updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tgl, wilayah),
  CHECK ((mm IS NULL) <> (kode IS NULL))
);
