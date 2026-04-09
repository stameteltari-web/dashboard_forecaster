-- =============================================
-- Seed Data - Portal Forecaster
-- =============================================

-- Forecasters (dari Sheet Forecaster)
INSERT INTO forecasters (name, nip, ttd_path) VALUES
    ('Nanik Tresnawati, S. Tr', '199003122012012001', NULL),
    ('Sti Nenotek, S.Si., M. Si', '198805152011012008', NULL)
ON CONFLICT DO NOTHING;

-- Config SOP (Tugas Shift)
INSERT INTO config_sop (shift, task) VALUES
    ('Pagi', 'Pengamatan Cuaca Permukaan (Metar/Speci)'),
    ('Pagi', 'Update Data Prakiraan Cuaca Harian'),
    ('Pagi', 'Monitoring Radar Cuaca'),
    ('Pagi', 'Pengamatan Sinoptik (00 UTC)'),
    ('Pagi', 'Penyusunan Peringatan Dini Cuaca'),
    ('Pagi', 'Koordinasi dengan ATC/Airlines'),
    ('Siang', 'Pengamatan Cuaca Permukaan (Metar/Speci)'),
    ('Siang', 'Update Prakiraan Cuaca Bandara'),
    ('Siang', 'Monitoring Citra Satelit'),
    ('Siang', 'Pengamatan Sinoptik (06 UTC)'),
    ('Siang', 'Update Sosial Media (IG, Twitter)'),
    ('Siang', 'Serah Terima Shift Malam'),
    ('Malam', 'Pengamatan Cuaca Permukaan (Metar/Speci)'),
    ('Malam', 'Monitoring Radar dan Satelit'),
    ('Malam', 'Pengamatan Sinoptik (12 UTC)'),
    ('Malam', 'Penyiapan Data Prakiraan Esok Hari'),
    ('Malam', 'Pengamatan Sinoptik (18 UTC)'),
    ('Malam', 'Serah Terima Shift Pagi')
ON CONFLICT DO NOTHING;

-- Templates (Narasi contoh)
INSERT INTO templates (category, text) VALUES
    ('dinamikaatmosfer', 'Berdasarkan analisis citra satelit, terpantau adanya pertumbuhan awan konvektif di wilayah NTT bagian barat.'),
    ('dinamikaatmosfer', 'Pola angin pada lapisan 850mb menunjukkan adanya konvergensi di sekitar Laut Sawu yang berpotensi memicu pembentukan awan hujan.'),
    ('dinamikaatmosfer', 'Indeks MJO berada pada fase aktif di Maritime Continent, mendukung peningkatan aktivitas konveksi di wilayah Indonesia bagian timur.'),
    ('dinamikaatmosfer', 'Suhu muka laut di perairan sekitar NTT berkisar antara 28-30°C, mendukung proses evaporasi dan pembentukan awan.'),
    ('himbauan', 'Masyarakat di wilayah rawan banjir dan longsor diimbau untuk meningkatkan kewaspadaan.'),
    ('himbauan', 'Petani dan nelayan diimbau untuk memperhatikan informasi cuaca terkini sebelum beraktivitas.'),
    ('himbauan', 'Pengguna jalan diimbau berhati-hati terhadap potensi genangan air di jalan raya akibat hujan lebat.'),
    ('himbauan', 'Masyarakat di pesisir pantai diimbau mewaspadai gelombang tinggi dan angin kencang.'),
    ('pantauan', 'Anomali Suhu Muka Laut di perairan NTT berkisar antara +0.5°C s/d +1.5°C dari kondisi normal.'),
    ('pantauan', 'Tekanan udara di wilayah NTT umumnya berkisar antara 1008 - 1012 hPa.'),
    ('pantauan', 'Angin dominan bertiup dari arah Barat Daya - Barat Laut dengan kecepatan 10-40 km/jam.'),
    ('peringatandini', 'Potensi hujan lebat disertai petir dan angin kencang di wilayah pegunungan.'),
    ('peringatandini', 'Waspada potensi banjir bandang di daerah aliran sungai.'),
    ('peringatandini', 'Potensi gelombang tinggi 2.5-4.0 meter di perairan selatan NTT.')
ON CONFLICT DO NOTHING;

-- Assets (Data Awal Kosong)
INSERT INTO assets (label) VALUES ('default')
ON CONFLICT DO NOTHING;
