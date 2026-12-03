-- =============================================
-- Portal Forecaster - Migration v12
-- Seed Master Shift Codes, SOP per Shift, dan Divisi Pegawai
-- =============================================

INSERT INTO shift_codes (
    code, name, division, start_time, end_time, duration_hours,
    color_hex, text_color_hex, counts_as_workday, is_protected_leave, sort_order
) VALUES
    -- Manajemen / QC
    ('P', 'Quality Kontrol Operasional', 'MANAJEMEN', '07:30', '16:00', 8.0, '#F1F5F9', '#0F172A', true, false, 1),
    ('F*', 'Quality Kontrol Fct + Shift Aerologi', 'FORECAST', '07:30', '16:00', 8.0, '#F8FAFC', '#1E293B', true, false, 2),
    ('O*', 'Quality Kontrol Obs', 'OBSERVASI', '07:30', '16:00', 8.0, '#F8FAFC', '#1E293B', true, false, 3),
    ('PD*', 'Peringatan Dini, Pengelolaan Sosial Media, Analisa Rason 00.00Z, Pibal 06.00Z', 'OBSERVASI', '07:30', '16:00', 6.0, '#FEF9C3', '#713F12', true, false, 4),
    ('PD', 'Peringatan Dini, Pengelolaan Sosial Media, Analisa Rason 00.00Z, Pibal 06.00Z', 'FORECAST', '07:30', '16:00', 8.0, '#FEF08A', '#713F12', true, false, 5),

    -- Forecaster (Divisi Forecast)
    ('FP', 'Prakirawan Pagi + Pibal 06.00Z + PD + Pelayanan Publik', 'FORECAST', '07:30', '13:30', 6.0, '#BBF7D0', '#14532D', true, false, 10),
    ('FS', 'Prakirawan Siang + PD + Pelayanan Publik', 'FORECAST', '13:30', '19:30', 6.0, '#FEF08A', '#713F12', true, false, 11),
    ('FM1', 'Prakirawan Malam + Pibal 18.00Z + PD + Pelayanan Publik', 'FORECAST', '19:30', '01:30', 6.0, '#FED7AA', '#7C2D12', true, false, 12),
    ('FM2', 'Prakirawan Malam (DP)', 'FORECAST', '01:30', '07:30', 6.0, '#FDE68A', '#78350F', true, false, 13),
    ('F1', 'Prakirawan Pagi (PD + Pelayanan Publik) + Aero', 'FORECAST', '07:30', '13:30', 6.0, '#86EFAC', '#14532D', true, false, 14),
    ('F2', 'Prakirawan Siang (PD + Pelayanan Publik) + Aero', 'FORECAST', '13:30', '19:30', 6.0, '#A7F3D0', '#064E3B', true, false, 15),
    ('FM3', 'Prakirawan Malam (PD + Pelayanan Publik) + Respon Cepat & Analisa Cuaca Ekstrem (Cueks)', 'FORECAST', '19:30', '01:30', 6.0, '#DDD6FE', '#4C1D95', true, false, 16),
    ('F3', 'Prakirawan Malam (PD + Pelayanan Publik) + Respon Cepat & Analisa Cuaca Ekstrem (Cueks)', 'FORECAST', '19:30', '01:30', 6.0, '#9333EA', '#FFFFFF', true, false, 17),
    ('FM4', 'Prakirawan Malam (PD + Pelayanan Publik) + BLC Jam 00.00Z', 'FORECAST', '01:30', '07:30', 6.0, '#C4B5FD', '#3B0764', true, false, 18),
    ('F4', 'Prakirawan Malam (PD + Pelayanan Publik) + BLC Jam 00.00Z', 'FORECAST', '01:30', '07:30', 6.0, '#7C3AED', '#FFFFFF', true, false, 19),

    -- Observasi & Teknisi
    ('OP', 'Synop dan Obs Penerbangan Pagi', 'OBSERVASI', '07:30', '13:30', 6.0, '#FEF08A', '#713F12', true, false, 20),
    ('OS', 'Synop dan Obs Penerbangan Siang', 'OBSERVASI', '13:30', '19:30', 6.0, '#FDBA74', '#7C2D12', true, false, 21),
    ('OM1', 'Synop dan Obs Penerbangan Malam + Pibal 18.00Z', 'OBSERVASI', '19:30', '01:30', 6.0, '#F59E0B', '#FFFFFF', true, false, 22),
    ('OM2', 'Synop dan Obs Penerbangan Malam + PD + Pelayanan Publik', 'OBSERVASI', '01:30', '07:30', 6.0, '#FDE047', '#713F12', true, false, 23),
    ('TP', 'Teknisi Pagi', 'TEKNISI', '07:30', '13:30', 6.0, '#FFFFFF', '#0F172A', true, false, 24),
    ('TS', 'Teknisi Siang', 'TEKNISI', '13:30', '19:30', 6.0, '#FFEDD5', '#7C2D12', true, false, 25),

    -- Status Non-Dinas / Khusus (0 jam dinas operasional)
    ('L', 'Libur', 'NON_DINAS', NULL, NULL, 0.0, '#FFFFFF', '#64748B', false, false, 30),
    ('CUTI', 'Cuti Tahunan', 'NON_DINAS', NULL, NULL, 0.0, '#38BDF8', '#0C4A6E', false, true, 31),
    ('DL', 'Dinas Luar', 'NON_DINAS', NULL, NULL, 0.0, '#22C55E', '#FFFFFF', false, true, 32),
    ('TB', 'Tugas Belajar', 'NON_DINAS', NULL, NULL, 0.0, '#EAB308', '#422006', false, true, 33),
    ('POSMET', 'Dinas Posmet Luar', 'NON_DINAS', NULL, NULL, 0.0, '#84CC16', '#1A2E05', false, true, 34)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    division = EXCLUDED.division,
    start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    duration_hours = EXCLUDED.duration_hours,
    color_hex = EXCLUDED.color_hex,
    text_color_hex = EXCLUDED.text_color_hex,
    counts_as_workday = EXCLUDED.counts_as_workday,
    is_protected_leave = EXCLUDED.is_protected_leave,
    sort_order = EXCLUDED.sort_order;

-- Seed SOP spesifik per kode shift (hanya jika belum ada untuk kode tersebut)
INSERT INTO shift_code_sops (shift_code, task, sort_order)
SELECT v.shift_code, v.task, v.sort_order
FROM (VALUES
    -- Manajemen / QC
    ('P', 'Quality Kontrol seluruh produk operasional harian, mingguan, dan penerbangan', 1),
    ('P', 'Supervisi kelengkapan logbook dan kesiapan personel shift', 2),
    ('F*', 'Quality Kontrol produk Forecast (Harian, Mingguan, Bandara) sebelum rilis', 1),
    ('F*', 'Koordinasi dan pengawasan shift Aerologi', 2),
    ('O*', 'Quality Kontrol data pengamatan Synop, METAR/SPECI, dan aerologi', 1),
    ('PD*', 'Pemantauan dan penyusunan Peringatan Dini Cuaca Ekstrem', 1),
    ('PD*', 'Pengelolaan dan publikasi informasi cuaca di Sosial Media resmi', 2),
    ('PD*', 'Analisa Rason jam 00.00Z dan pengamatan Pibal jam 06.00Z', 3),
    ('PD', 'Pemantauan dan penyusunan Peringatan Dini Cuaca Ekstrem', 1),
    ('PD', 'Pengelolaan konten Sosial Media, Analisa Rason 00.00Z, dan Pibal 06.00Z', 2),

    -- Forecaster
    ('FP', 'Menyusun Peringatan Dini Cuaca Harian & Prospek Mingguan (Selasa/Jumat)', 1),
    ('FP', 'Pengamatan dan pengolahan data Pibal 06.00Z', 2),
    ('FP', 'Pemantauan Peringatan Dini (PD) & Pelayanan Publik informasi cuaca', 3),
    ('FP', 'Update Logbook digital operasional shift pagi', 4),

    ('FS', 'Menyusun & memperbarui Peringatan Cuaca Bandara (H+1) dan Peringatan Dini (PD)', 1),
    ('FS', 'Pelayanan Publik & respon permintaan informasi cuaca masyarakat/instansi', 2),
    ('FS', 'Monitoring dinamika atmosfer, citra satelit Himawari, dan radar cuaca', 3),
    ('FS', 'Serah terima tugas dan pencatatan Logbook digital shift siang', 4),

    ('FM1', 'Monitoring Peringatan Dini Cuaca Ekstrem & Pelayanan Publik malam hari', 1),
    ('FM1', 'Pengamatan dan pengolahan data Pibal 18.00Z', 2),
    ('FM1', 'Pemutakhiran data cuaca bandara dan dinamika atmosfer regional', 3),
    ('FM1', 'Pencatatan Logbook digital shift malam 1', 4),

    ('FM2', 'Prakirawan Malam (DP): Monitoring kondisi cuaca dini hari & kesiapan produk pagi', 1),
    ('FM2', 'Verifikasi data pengamatan sinoptik dan penerbangan menjelang pergantian hari operasional', 2),
    ('FM2', 'Pencatatan Logbook digital & serah terima ke shift FP/F1', 3),

    ('F1', 'Menyusun Prakiraan & Peringatan Dini Cuaca Pagi + Pelayanan Publik', 1),
    ('F1', 'Pelaksanaan tugas Aerologi (Aero) dan analisis profil vertikal atmosfer', 2),
    ('F1', 'Update produk di Portal Forecaster dan Logbook digital', 3),

    ('F2', 'Menyusun Prakiraan & Peringatan Dini Cuaca Siang + Pelayanan Publik', 1),
    ('F2', 'Pelaksanaan tugas Aerologi (Aero) lanjutan dan pemantauan radar cuaca', 2),
    ('F2', 'Update produk di Portal Forecaster dan Logbook digital', 3),

    ('FM3', 'Monitoring Peringatan Dini & Pelayanan Publik shift malam', 1),
    ('FM3', 'Respon Cepat & Analisa Cuaca Ekstrem (Cueks) wilayah NTT', 2),
    ('FM3', 'Dokumentasi kejadian cuaca ekstrem dan update Logbook digital', 3),
    ('F3', 'Monitoring Peringatan Dini & Pelayanan Publik shift malam', 1),
    ('F3', 'Respon Cepat & Analisa Cuaca Ekstrem (Cueks) wilayah NTT', 2),
    ('F3', 'Dokumentasi kejadian cuaca ekstrem dan update Logbook digital', 3),

    ('FM4', 'Monitoring Peringatan Dini & Pelayanan Publik dini hari', 1),
    ('FM4', 'Penyusunan & pengiriman BLC (Briefing/Laporan Cuaca) jam 00.00Z', 2),
    ('FM4', 'Persiapan data awal prakiraan pagi & serah terima Logbook digital', 3),
    ('F4', 'Monitoring Peringatan Dini & Pelayanan Publik dini hari', 1),
    ('F4', 'Penyusunan & pengiriman BLC (Briefing/Laporan Cuaca) jam 00.00Z', 2),
    ('F4', 'Persiapan data awal prakiraan pagi & serah terima Logbook digital', 3),

    -- Observasi & Teknisi
    ('OP', 'Pengamatan Synop dan Observasi Penerbangan (METAR/SPECI) shift pagi', 1),
    ('OS', 'Pengamatan Synop dan Observasi Penerbangan (METAR/SPECI) shift siang', 1),
    ('OM1', 'Pengamatan Synop, Observasi Penerbangan malam, dan Pibal 18.00Z', 1),
    ('OM2', 'Pengamatan Synop, Observasi Penerbangan dini hari, PD, dan Pelayanan Publik', 1),
    ('TP', 'Pemeliharaan, kalibrasi ringan, dan pengecekan peralatan meteorologi shift pagi', 1),
    ('TS', 'Pemeliharaan, monitoring sensor, dan pengecekan peralatan meteorologi shift siang', 1)
) AS v(shift_code, task, sort_order)
WHERE NOT EXISTS (
    SELECT 1 FROM shift_code_sops s WHERE s.shift_code = v.shift_code AND s.sort_order = v.sort_order
);

-- Set pembagian divisi & urutan default untuk 18 akun forecaster/observer existing
UPDATE admin_users SET division = 'OBSERVASI', schedule_order = 10 WHERE username = 'mery.angi';
UPDATE admin_users SET division = 'OBSERVASI', schedule_order = 11 WHERE username = 'ignatius.arco';
UPDATE admin_users SET division = 'OBSERVASI', schedule_order = 12 WHERE username = 'yessie.puteri';
UPDATE admin_users SET division = 'OBSERVASI', schedule_order = 13 WHERE username = 'yuliana.parera';
UPDATE admin_users SET division = 'OBSERVASI', schedule_order = 14 WHERE username = 'paulina.margaretha';
UPDATE admin_users SET division = 'OBSERVASI', schedule_order = 15 WHERE username = 'jeremmy.dethan';
UPDATE admin_users SET division = 'OBSERVASI', schedule_order = 16 WHERE username = 'natalia.bajo';
UPDATE admin_users SET division = 'OBSERVASI', schedule_order = 17 WHERE username = 'hede.uly';

UPDATE admin_users SET division = 'FORECAST', schedule_order = 20 WHERE username = 'nonik.prianti';
UPDATE admin_users SET division = 'FORECAST', schedule_order = 21 WHERE username = 'riris.helen';
UPDATE admin_users SET division = 'FORECAST', schedule_order = 22 WHERE username = 'nanik.tresnawati';
UPDATE admin_users SET division = 'FORECAST', schedule_order = 23 WHERE username = 'vitro.nurvandyanto';
UPDATE admin_users SET division = 'FORECAST', schedule_order = 24 WHERE username = 'listy.aziza';
UPDATE admin_users SET division = 'FORECAST', schedule_order = 25 WHERE username = 'frengki.faot';
UPDATE admin_users SET division = 'FORECAST', schedule_order = 26 WHERE username = 'ketut.wisnu';
UPDATE admin_users SET division = 'FORECAST', schedule_order = 27 WHERE username = 'tulus.sianturi';

UPDATE admin_users SET division = 'LAINNYA', schedule_order = 40 WHERE username = 'isabela.restu';
UPDATE admin_users SET division = 'LAINNYA', schedule_order = 41 WHERE username = 'muhammad.isro';
