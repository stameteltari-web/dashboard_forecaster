-- Add items JSONB column to assets table
-- Stores array of objects: [{name, label, urlPattern}]
ALTER TABLE assets ADD COLUMN IF NOT EXISTS items JSONB DEFAULT '[]'::jsonb;
