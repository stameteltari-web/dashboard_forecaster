-- =============================================
-- Portal Forecaster - Migration v13
-- Double Role (roles[]), Role Teknisi & Observer,
-- Penyatuan PD* -> PD, Akun Koorbid/Kepala/Teknisi, & Team Role
-- =============================================

-- 1. Tambah kolom roles (TEXT[]) dan team_role pada admin_users
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS roles TEXT[];
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS team_role VARCHAR(30) DEFAULT 'NONE';

UPDATE admin_users
SET roles = ARRAY[role]::TEXT[]
WHERE roles IS NULL OR array_length(roles, 1) IS NULL;

ALTER TABLE admin_users ALTER COLUMN roles SET DEFAULT ARRAY['forecaster']::TEXT[];

-- Admin murni tidak masuk ke matriks jadwal operasional
UPDATE admin_users
SET is_active_schedule = false
WHERE role IN ('admin', 'superadmin')
  AND NOT (roles && ARRAY['forecaster', 'observer', 'teknisi']::TEXT[]);

-- 2. Satukan kode shift PD* dan PD menjadi PD saja
INSERT INTO shift_code_sops (shift_code, task, sort_order)
SELECT 'PD', task, sort_order
FROM shift_code_sops
WHERE shift_code = 'PD*'
  AND NOT EXISTS (
    SELECT 1 FROM shift_code_sops s2 WHERE s2.shift_code = 'PD' AND s2.task = shift_code_sops.task
  );

UPDATE schedule_entries SET shift_code = 'PD' WHERE shift_code = 'PD*';
DELETE FROM shift_codes WHERE code = 'PD*';

UPDATE shift_codes
SET name = 'Peringatan Dini, Pengelolaan Sosial Media, Analisa Rason 00.00Z, Pibal 06.00Z',
    division = 'OBSERVASI',
    duration_hours = 8.0
WHERE code = 'PD';

-- 3. Update role & division akun Observer existing
UPDATE admin_users
SET role = 'observer',
    roles = ARRAY['observer']::TEXT[],
    division = 'OBSERVASI'
WHERE username IN (
  'mery.angi', 'ignatius.arco', 'yessie.puteri', 'yuliana.parera',
  'paulina.margaretha', 'jeremmy.dethan', 'natalia.bajo', 'hede.uly'
);

-- Set default Ketua Tim Observer (Mery) & Ketua Tim Forecaster (Putu)
UPDATE admin_users SET team_role = 'KETUA_TIM_OBS' WHERE username = 'mery.angi';
UPDATE admin_users SET team_role = 'KETUA_TIM_FCT' WHERE username = 'nonik.prianti';

-- 4. Seed akun Teknisi (4 orang), Koorbid (Helny - double role), & Kepala Stasiun (Sti Nenot'ek - admin only)
-- Default password untuk semua: 97372
INSERT INTO admin_users (
  username, password_hash, role, roles, display_name, avatar_path, motto,
  division, team_role, schedule_order, is_active_schedule
) VALUES
  (
    'upik.rahmawati',
    '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2',
    'teknisi', ARRAY['teknisi']::TEXT[],
    'UPIK RAHMAWATI, S.Tr', '/favicon.svg',
    'Menjaga keandalan peralatan meteorologi setiap saat.',
    'TEKNISI', 'NONE', 30, true
  ),
  (
    'fransiska.alecia',
    '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2',
    'teknisi', ARRAY['teknisi']::TEXT[],
    'FRANSISKA ALECIA DAI K, S.Tr', '/favicon.svg',
    'Presisi alat adalah fondasi akurasi data cuaca.',
    'TEKNISI', 'NONE', 31, true
  ),
  (
    'wangsa.satria',
    '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2',
    'teknisi', ARRAY['teknisi']::TEXT[],
    'WANGSA W. SATRIA W. PAMIK, S.Tr', '/favicon.svg',
    'Siaga pemeliharaan sistem observasi El Tari.',
    'TEKNISI', 'NONE', 32, true
  ),
  (
    'rizki.mubarok',
    '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2',
    'teknisi', ARRAY['teknisi']::TEXT[],
    'RIZKI MUBAROK, S.Tr', '/favicon.svg',
    'Teknologi meteorologi tangguh untuk layanan terbaik.',
    'TEKNISI', 'NONE', 33, true
  ),
  (
    'helny.milla',
    '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2',
    'forecaster', ARRAY['forecaster', 'admin']::TEXT[],
    'HELNY Y. MEGA MILLA, S.Tr', '/favicon.svg',
    'Sinergi observasi dan informasi meteorologi yang andal.',
    'MANAJEMEN', 'KOORBID', 1, true
  ),
  (
    'sti.nenotek',
    '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2',
    'admin', ARRAY['admin']::TEXT[],
    'STI NENOT''EK, S.Si, M.Si', '/favicon.svg',
    'Memimpin Stasiun Meteorologi Kelas II El Tari Kupang.',
    'MANAJEMEN', 'KEPALA_STASIUN', 0, false
  )
ON CONFLICT (username) DO UPDATE SET
  roles = EXCLUDED.roles,
  display_name = EXCLUDED.display_name,
  division = EXCLUDED.division,
  team_role = EXCLUDED.team_role,
  schedule_order = EXCLUDED.schedule_order,
  is_active_schedule = EXCLUDED.is_active_schedule;
