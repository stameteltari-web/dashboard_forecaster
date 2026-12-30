-- 041: Met Report tersimpan (Tools: Met Report Teks & Generator). Satu baris = versi terakhir per jenis, bandara,
-- dan jam pengamatan; COR menggantikan aslinya (routes/metReport.js). Tidak mengubah tabel lain.

CREATE TABLE IF NOT EXISTS database_met_report (
  id              SERIAL PRIMARY KEY,
  report_type     VARCHAR(16) NOT NULL CHECK (report_type IN ('MET REPORT', 'SPECIAL REPORT')),
  station_icao    VARCHAR(4)  NOT NULL,
  observed_at     TIMESTAMPTZ NOT NULL,              -- jam pengamatan (UTC)
  is_cor          BOOLEAN     NOT NULL DEFAULT FALSE,
  issue_time      VARCHAR(20),                       -- TIME OF ISSUE, HH.MM UTC
  wind            VARCHAR(20),                       -- 290/05 atau CALM
  wind_max        VARCHAR(20),
  wind_min        VARCHAR(20),
  wind_var        VARCHAR(80),
  visibility      VARCHAR(80),
  rvr             VARCHAR(80),
  weather         VARCHAR(80),
  cloud           VARCHAR(80),
  temperature     VARCHAR(20),
  dew_point       VARCHAR(20),
  qnh             VARCHAR(20),
  qnh_inch        VARCHAR(20),
  qfe             VARCHAR(20),
  qfe_inch        VARCHAR(20),
  supplementary   VARCHAR(200),
  trend           VARCHAR(200),
  observer_id     INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  observer_name   VARCHAR(150),
  created_by      INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  created_by_name VARCHAR(150),
  updated_by      INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by_name VARCHAR(150),
  wa_status       VARCHAR(10),                       -- success / error / unknown; NULL = belum dikirim
  wa_sent_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (report_type, station_icao, observed_at)
);

CREATE INDEX IF NOT EXISTS idx_database_met_report_observed ON database_met_report(observed_at DESC);
