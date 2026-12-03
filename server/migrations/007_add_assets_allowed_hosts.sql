-- Add allowed_hosts JSONB column to assets table for admin-managed proxy allowlist
ALTER TABLE assets ADD COLUMN IF NOT EXISTS allowed_hosts JSONB DEFAULT '[]'::jsonb;
