-- =============================================
-- Portal Forecaster - Migration v8
-- Add forecaster/observer role support & profile fields
-- =============================================

-- Add profile columns to admin_users
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS display_name VARCHAR(100);
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS avatar_path TEXT;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS motto TEXT;
