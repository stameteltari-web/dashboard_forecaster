-- =============================================
-- Portal Forecaster - Database Schema
-- PostgreSQL Migration v1
-- =============================================

-- 1. Forecasters
CREATE TABLE IF NOT EXISTS forecasters (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    nip VARCHAR(50),
    ttd_path TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Database Harian (Peringatan Dini 3 Harian)
-- Mapping dari Sheet "Database" (24 kolom)
CREATE TABLE IF NOT EXISTS database_harian (
    id SERIAL PRIMARY KEY,
    tgl_id DATE NOT NULL UNIQUE,
    forecaster VARCHAR(255),
    dinamika_atmosfer TEXT,
    himbauan TEXT,
    day1_waspada TEXT,
    day1_siaga TEXT,
    day1_awas TEXT,
    day1_angin TEXT,
    day2_waspada TEXT,
    day2_siaga TEXT,
    day2_awas TEXT,
    day2_angin TEXT,
    day3_waspada TEXT,
    day3_siaga TEXT,
    day3_awas TEXT,
    day3_angin TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    status_qc VARCHAR(50) DEFAULT 'NEED QC',
    status_sosmed VARCHAR(50) DEFAULT 'Belum Terkirim',
    raw_checkboxes JSONB,
    nip VARCHAR(50),
    resume_url TEXT,
    previews_json TEXT,
    pdf_file_path TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Database Prospek (Prospek Cuaca Mingguan)
-- Mapping dari Sheet "Database_Prospek"
CREATE TABLE IF NOT EXISTS database_prospek (
    id SERIAL PRIMARY KEY,
    tgl_id DATE NOT NULL UNIQUE,
    forecaster VARCHAR(255),
    pantauan TEXT,
    timor_p1 TEXT,
    timor_p2 TEXT,
    rote_p1 TEXT,
    rote_p2 TEXT,
    sabu_p1 TEXT,
    sabu_p2 TEXT,
    flores_p1 TEXT,
    flores_p2 TEXT,
    adsole_p1 TEXT,
    adsole_p2 TEXT,
    alpan_p1 TEXT,
    alpan_p2 TEXT,
    sumba_p1 TEXT,
    sumba_p2 TEXT,
    peringatan TEXT,
    raw_json JSONB,
    status_qc VARCHAR(50) DEFAULT 'NEED QC',
    status_sosmed VARCHAR(50) DEFAULT 'Belum Terkirim',
    resume_url TEXT,
    previews_json TEXT,
    pdf_file_path TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Config SOP (Tugas per Shift)
CREATE TABLE IF NOT EXISTS config_sop (
    id SERIAL PRIMARY KEY,
    shift VARCHAR(20) NOT NULL CHECK (shift IN ('Pagi', 'Siang', 'Malam')),
    task TEXT NOT NULL
);

-- 5. Templates (Narasi)
CREATE TABLE IF NOT EXISTS templates (
    id SERIAL PRIMARY KEY,
    category VARCHAR(100) NOT NULL,
    text TEXT NOT NULL
);

-- 6. Assets (Link gambar untuk n8n)
CREATE TABLE IF NOT EXISTS assets (
    id SERIAL PRIMARY KEY,
    label VARCHAR(100),
    angin_3000ft TEXT,
    angin_3000ft_h1 TEXT,
    mjo TEXT,
    olr TEXT,
    sst_analysis TEXT,
    tekanan_udara TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_harian_tgl ON database_harian(tgl_id);
CREATE INDEX IF NOT EXISTS idx_prospek_tgl ON database_prospek(tgl_id);
CREATE INDEX IF NOT EXISTS idx_sop_shift ON config_sop(shift);
CREATE INDEX IF NOT EXISTS idx_templates_cat ON templates(category);
