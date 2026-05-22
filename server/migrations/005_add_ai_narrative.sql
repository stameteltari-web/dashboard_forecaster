-- Add ai_narrative and ai_updated_at to assets table
ALTER TABLE assets ADD COLUMN IF NOT EXISTS ai_narrative TEXT;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS ai_updated_at TIMESTAMPTZ;
