-- 043: sandi CLIMAT bulanan (menu CLIMAT, routes/climat.js).
-- Isinya hanya data cuaca; nama pengamat di berkas BMKGSoft tidak disimpan.

-- Akun yang boleh mengisi CLIMAT, dipilih admin. Admin selalu boleh.
CREATE TABLE IF NOT EXISTS climat_petugas (
  user_id    INTEGER PRIMARY KEY REFERENCES admin_users(id) ON DELETE CASCADE,
  added_by   INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Satu laporan per bulan. Sandi dihitung ulang dari data_jam setiap dibuka.
CREATE TABLE IF NOT EXISTS climat_laporan (
  bulan            CHAR(7) PRIMARY KEY CHECK (bulan ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  data_jam         JSONB   NOT NULL DEFAULT '{}'::jsonb,  -- { "YYYY-MM-DD HH" (UTC): { po, p, t, … } }
  koreksi          JSONB   NOT NULL DEFAULT '{}'::jsonb,  -- { "YYYY-MM-DD": { param: nilai } }
  koreksi_bulanan  JSONB   NOT NULL DEFAULT '{}'::jsonb,  -- { param: nilai }
  opsi             JSONB   NOT NULL DEFAULT '{}'::jsonb,  -- { tulisSemua, normalAwal, normalAkhir }
  versi            INTEGER NOT NULL DEFAULT 1,            -- naik setiap simpan, untuk mencegah saling menimpa
  updated_by       INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by_name  VARCHAR(150),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Nilai seksi 1 per bulan dan tahun, sumber data normal (seksi 2), persen matahari, dan Rd.
CREATE TABLE IF NOT EXISTS climat_nilai (
  tahun      SMALLINT NOT NULL CHECK (tahun BETWEEN 1950 AND 2100),
  bulan      SMALLINT NOT NULL CHECK (bulan BETWEEN 1 AND 12),
  po         NUMERIC(7,3),
  p          NUMERIC(7,3),
  t          NUMERIC(6,3),
  sd         NUMERIC(6,3),
  tx         NUMERIC(6,3),
  tn         NUMERIC(6,3),
  e          NUMERIC(6,3),
  r          NUMERIC(8,2),
  nr         NUMERIC(5,2),
  s          NUMERIC(7,2),
  sumber     VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (sumber IN ('laporan', 'manual')),
  updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tahun, bulan)
);
