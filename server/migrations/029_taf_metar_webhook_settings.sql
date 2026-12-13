CREATE TABLE IF NOT EXISTS database_webhook_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  n8n_metar_webhook_url TEXT NOT NULL DEFAULT 'https://n8n.projecteltari.shop/webhook/gtsmetar',
  n8n_secret_key TEXT DEFAULT '',
  metar_auto_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  metar_sync_minute_offset INTEGER NOT NULL DEFAULT 2,
  taf_schedule_auto_assign_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(128),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO database_webhook_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;
