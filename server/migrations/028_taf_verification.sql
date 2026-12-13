-- TAF & METAR Database + TAF Verification Results (SOP/024/DM/X/2025)

CREATE TABLE IF NOT EXISTS database_taf (
  id SERIAL PRIMARY KEY,
  taf_key VARCHAR(32) NOT NULL UNIQUE, -- Format: YYYY-MM-DD_HH
  tanggal_utc DATE NOT NULL,
  jam_utc VARCHAR(2) NOT NULL CHECK (jam_utc IN ('00', '06', '12', '18')),
  station_icao VARCHAR(8) NOT NULL DEFAULT 'WATT',
  sandi_taf TEXT NOT NULL,
  source VARCHAR(16) NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('N8N', 'MANUAL')),
  forecaster_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  forecaster_name VARCHAR(128),
  assigned_by VARCHAR(128),
  assigned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_database_taf_tgl_jam ON database_taf(tanggal_utc DESC, jam_utc);
CREATE INDEX IF NOT EXISTS idx_database_taf_forecaster ON database_taf(forecaster_name);

CREATE TABLE IF NOT EXISTS database_metar (
  id SERIAL PRIMARY KEY,
  metar_key VARCHAR(64) NOT NULL UNIQUE,
  tanggal_utc DATE NOT NULL,
  jam_utc VARCHAR(8) NOT NULL,
  station_icao VARCHAR(8) NOT NULL DEFAULT 'WATT',
  sandi_metar TEXT NOT NULL,
  observed_at TIMESTAMPTZ,
  source VARCHAR(16) NOT NULL DEFAULT 'N8N_AUTO' CHECK (source IN ('N8N_AUTO', 'N8N_MANUAL', 'MANUAL')),
  observer_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  observer_name VARCHAR(128),
  assigned_by VARCHAR(128),
  assigned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_database_metar_tgl ON database_metar(tanggal_utc DESC, jam_utc);
CREATE INDEX IF NOT EXISTS idx_database_metar_obs_at ON database_metar(observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_database_metar_observer ON database_metar(observer_name);

CREATE TABLE IF NOT EXISTS taf_verification_results (
  id SERIAL PRIMARY KEY,
  taf_id INTEGER NOT NULL UNIQUE REFERENCES database_taf(id) ON DELETE CASCADE,
  taf_key VARCHAR(32) NOT NULL,
  tanggal_utc DATE NOT NULL,
  jam_utc VARCHAR(2) NOT NULL,
  forecaster_name VARCHAR(128) NOT NULL DEFAULT 'Tanpa Nama',
  verifikator_name VARCHAR(128) NOT NULL DEFAULT 'AMF 2 / Verifikator',
  status_label VARCHAR(64) NOT NULL,
  is_complete BOOLEAN NOT NULL DEFAULT FALSE,
  obs_count INTEGER NOT NULL DEFAULT 0,
  pct_arah NUMERIC(6, 2) NOT NULL DEFAULT 0,
  pct_kec NUMERIC(6, 2) NOT NULL DEFAULT 0,
  pct_vis NUMERIC(6, 2) NOT NULL DEFAULT 0,
  pct_precip NUMERIC(6, 2) NOT NULL DEFAULT 0,
  pct_jml_awan NUMERIC(6, 2) NOT NULL DEFAULT 0,
  pct_tinggi_awan NUMERIC(6, 2),
  rata_total NUMERIC(6, 2) NOT NULL DEFAULT 0,
  total_errors INTEGER NOT NULL DEFAULT 0,
  errors_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  wx_stats_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  gust_miss INTEGER NOT NULL DEFAULT 0,
  critical_events_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  detail_rows_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  raw_states_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_taf_verif_tgl ON taf_verification_results(tanggal_utc DESC, jam_utc);
CREATE INDEX IF NOT EXISTS idx_taf_verif_forecaster ON taf_verification_results(forecaster_name);

CREATE TABLE IF NOT EXISTS metar_sync_logs (
  id SERIAL PRIMARY KEY,
  trigger_type VARCHAR(16) NOT NULL CHECK (trigger_type IN ('AUTO_CRON', 'MANUAL', 'WEBHOOK')),
  status VARCHAR(16) NOT NULL CHECK (status IN ('SUCCESS', 'ERROR')),
  fetched_count INTEGER NOT NULL DEFAULT 0,
  inserted_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  message TEXT,
  triggered_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
