ALTER TABLE flight_doc_settings
  ADD COLUMN IF NOT EXISTS n8n_asset_webhook_url TEXT NOT NULL DEFAULT '';
