ALTER TABLE database_flight_doc
  ADD COLUMN IF NOT EXISTS asset_pdf_base64 TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS pdf_base64 TEXT DEFAULT '';

ALTER TABLE flight_doc_settings
  ADD COLUMN IF NOT EXISTS asset_configs JSONB DEFAULT '[]'::jsonb;
