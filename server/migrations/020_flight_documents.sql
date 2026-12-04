CREATE TABLE IF NOT EXISTS database_flight_doc (
  id SERIAL PRIMARY KEY,
  doc_key VARCHAR(32) UNIQUE NOT NULL,
  tgl_id DATE NOT NULL,
  jam_utc VARCHAR(2) NOT NULL,
  valid_departure VARCHAR(64) NOT NULL,
  valid_arrival VARCHAR(64) NOT NULL,
  flight_number TEXT DEFAULT '',
  route_from TEXT DEFAULT '',
  taf_barat TEXT DEFAULT '',
  taf_timur TEXT DEFAULT '',
  metar_barat TEXT DEFAULT '',
  metar_timur TEXT DEFAULT '',
  sigmet TEXT DEFAULT '',
  assets_json JSONB DEFAULT '[]'::jsonb,
  shift_leader VARCHAR(128) DEFAULT '',
  forecaster VARCHAR(128) DEFAULT '',
  pdf_file_path TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flight_doc_tgl_jam ON database_flight_doc(tgl_id, jam_utc);

CREATE TABLE IF NOT EXISTS flight_doc_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  default_flight_number TEXT NOT NULL DEFAULT '',
  default_route_from TEXT NOT NULL DEFAULT '',
  n8n_taf_metar_webhook_url TEXT NOT NULL DEFAULT '',
  n8n_sigmet_webhook_url TEXT NOT NULL DEFAULT '',
  icao_barat TEXT NOT NULL DEFAULT 'WAAA,WADD,WADL,WAHS,WALL,WALS,WAOO,WAWW,WATT,WICA,WIHH,WIII,WILL,WIPP,WARR',
  icao_timur TEXT NOT NULL DEFAULT 'WATA,WATB,WATC,WATE,WATG,WATK,WATL,WATM,WATO,WATR,WATS,WATU,WATW',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO flight_doc_settings (
  id,
  default_flight_number,
  default_route_from
) VALUES (
  1,
  'JT 691, ID 6549, IW 1923, IW 1831, GA 449, IW 1821, ID 6541, IN 641, IN 553, IN 523, IN 519, IN 771, SI 6159, SI 6167, SI257, SI256, SI 6166, SI 6156, SI 6157, SI 6158, IU796, IU797',
  'KOE TO SUB/CGK/DPS/WGP/ENE/MOF/LBJ/TMC/RTG/LKA/UPG'
) ON CONFLICT (id) DO NOTHING;
