-- Fix missing columns in database_prospek
ALTER TABLE database_prospek ADD COLUMN IF NOT EXISTS resume_url TEXT;
ALTER TABLE database_prospek ADD COLUMN IF NOT EXISTS previews_json TEXT;
ALTER TABLE database_prospek ADD COLUMN IF NOT EXISTS pdf_file_path TEXT;
