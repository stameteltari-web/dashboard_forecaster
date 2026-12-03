-- =============================================
-- Portal Forecaster - Migration v10
-- Add NIP & TTD path to admin_users and sync with forecasters table
-- =============================================

ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS nip VARCHAR(50);
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS ttd_path TEXT;

-- Sync existing NIP & TTD from forecasters table into admin_users (matching by name)
UPDATE admin_users u
SET
  nip = COALESCE(NULLIF(u.nip, ''), f.nip),
  ttd_path = COALESCE(NULLIF(u.ttd_path, ''), f.ttd_path)
FROM forecasters f
WHERE u.role = 'forecaster'
  AND UPPER(TRIM(COALESCE(u.display_name, u.username))) = UPPER(TRIM(f.name));

-- Ensure all forecaster accounts also exist in forecasters table for PDF/Sosmed lookups
INSERT INTO forecasters (name, nip, ttd_path)
SELECT COALESCE(u.display_name, u.username), u.nip, u.ttd_path
FROM admin_users u
WHERE u.role = 'forecaster'
  AND NOT EXISTS (
    SELECT 1 FROM forecasters f
    WHERE UPPER(TRIM(f.name)) = UPPER(TRIM(COALESCE(u.display_name, u.username)))
  );
