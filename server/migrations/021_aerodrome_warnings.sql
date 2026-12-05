CREATE TABLE IF NOT EXISTS database_aerodrome_warnings (
  id SERIAL PRIMARY KEY,
  warning_type VARCHAR(16) NOT NULL CHECK (warning_type IN ('AD_WRNG', 'WS_WRNG')),
  action_type VARCHAR(16) NOT NULL DEFAULT 'ISSUE' CHECK (action_type IN ('ISSUE', 'CANCEL')),
  station_icao VARCHAR(8) NOT NULL DEFAULT 'WATT',
  tgl_utc DATE NOT NULL,
  seq_no INTEGER NOT NULL,
  valid_from TIMESTAMPTZ NOT NULL,
  valid_to TIMESTAMPTZ NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CANCELLED', 'ENDED')),
  cancelled_target_id INTEGER REFERENCES database_aerodrome_warnings(id) ON DELETE SET NULL,
  cancelled_seq_no INTEGER,
  cancelled_valid_text VARCHAR(64) DEFAULT '',
  phenomena_json JSONB DEFAULT '{}'::jsonb,
  icao_message TEXT NOT NULL,
  dissemination_json JSONB DEFAULT '{}'::jsonb,
  operational_hours_ok BOOLEAN DEFAULT TRUE,
  operational_note TEXT DEFAULT '',
  forecaster VARCHAR(128) DEFAULT '',
  nip VARCHAR(64) DEFAULT '',
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aero_warn_tgl_type ON database_aerodrome_warnings(tgl_utc, warning_type);
CREATE INDEX IF NOT EXISTS idx_aero_warn_status ON database_aerodrome_warnings(status, valid_to);
