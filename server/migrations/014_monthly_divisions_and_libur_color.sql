-- =============================================
-- Portal Forecaster - Migration v14
-- Gabungkan role observer -> forecaster,
-- Divisi per bulan (schedule_user_divisions),
-- dan warna khusus kode Libur (L)
-- =============================================

-- 1. Gabungkan role observer menjadi forecaster (Forecaster / Observer)
UPDATE admin_users
SET role = 'forecaster'
WHERE role = 'observer';

UPDATE admin_users
SET roles = ARRAY(
  SELECT DISTINCT CASE WHEN r = 'observer' THEN 'forecaster' ELSE r END
  FROM unnest(roles) AS r
)
WHERE 'observer' = ANY(roles);

-- 2. Warna khusus untuk Libur (L) agar kontras dan mudah dibedakan
UPDATE shift_codes
SET color_hex = '#FEE2E2',
    text_color_hex = '#B91C1C'
WHERE code = 'L';

-- 3. Tabel pembagian divisi per bulan (tiap bulan bisa berbeda)
CREATE TABLE IF NOT EXISTS schedule_user_divisions (
    id SERIAL PRIMARY KEY,
    schedule_id INT NOT NULL REFERENCES monthly_schedules(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    division VARCHAR(30) NOT NULL DEFAULT 'FORECAST',
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (schedule_id, user_id)
);
