-- Migration 022: Aerodrome Warning PDF/Verifikator columns + Auto-Format applied_forms

ALTER TABLE database_aerodrome_warnings
  ADD COLUMN IF NOT EXISTS narrative_text TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS remark_trend TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS verifikator VARCHAR(128) DEFAULT '',
  ADD COLUMN IF NOT EXISTS verifikator_nip VARCHAR(64) DEFAULT '',
  ADD COLUMN IF NOT EXISTS pdf_file_path TEXT DEFAULT '';

ALTER TABLE auto_format_rules
  ADD COLUMN IF NOT EXISTS applied_forms JSONB DEFAULT '["harian","mingguan","bandara","aerodrome","flight"]'::jsonb;
