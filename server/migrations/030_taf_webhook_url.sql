ALTER TABLE database_webhook_settings
ADD COLUMN IF NOT EXISTS n8n_taf_webhook_url TEXT DEFAULT '';
