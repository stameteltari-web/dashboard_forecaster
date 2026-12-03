-- =============================================
-- Portal Forecaster - Migration v11
-- Modul Jadwal Dinas Operasional, SOP Shift & Tukar Dinas
-- =============================================

-- 1. Perluasan admin_users untuk pengelompokan divisi & urutan matriks
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS division VARCHAR(30) DEFAULT 'FORECAST';
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS schedule_order INT DEFAULT 100;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS is_active_schedule BOOLEAN DEFAULT true;

-- 2. Master Kode Shift Operasional (WITA)
CREATE TABLE IF NOT EXISTS shift_codes (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(200) NOT NULL,
    division VARCHAR(30) NOT NULL DEFAULT 'FORECAST',
    start_time TIME,
    end_time TIME,
    duration_hours NUMERIC(4,1) NOT NULL DEFAULT 0,
    color_hex VARCHAR(20) NOT NULL DEFAULT '#E2E8F0',
    text_color_hex VARCHAR(20) NOT NULL DEFAULT '#1E293B',
    counts_as_workday BOOLEAN NOT NULL DEFAULT true,
    is_protected_leave BOOLEAN NOT NULL DEFAULT false,
    sort_order INT NOT NULL DEFAULT 0
);

-- 3. Relasi SOP Spesifik per Kode Shift
CREATE TABLE IF NOT EXISTS shift_code_sops (
    id SERIAL PRIMARY KEY,
    shift_code VARCHAR(20) NOT NULL REFERENCES shift_codes(code) ON DELETE CASCADE ON UPDATE CASCADE,
    task TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_shift_code_sops_code ON shift_code_sops(shift_code, sort_order);

-- 4. Jadwal Bulanan & Status Arsip
CREATE TABLE IF NOT EXISTS monthly_schedules (
    id SERIAL PRIMARY KEY,
    month INT NOT NULL CHECK (month BETWEEN 1 AND 12),
    year INT NOT NULL CHECK (year >= 2020),
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    published_at TIMESTAMPTZ,
    archived_at TIMESTAMPTZ,
    head_name VARCHAR(150) DEFAULT 'NENOT''EK',
    head_nip VARCHAR(50) DEFAULT '',
    korbid_name VARCHAR(150) DEFAULT 'HELNY Y. MEGA MILLA, S.Tr',
    korbid_nip VARCHAR(50) DEFAULT '',
    sign_date DATE,
    created_by INT REFERENCES admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (month, year)
);

-- 5. Entri Jadwal Harian per Pegawai
CREATE TABLE IF NOT EXISTS schedule_entries (
    id SERIAL PRIMARY KEY,
    schedule_id INT NOT NULL REFERENCES monthly_schedules(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    duty_date DATE NOT NULL,
    shift_code VARCHAR(20) NOT NULL REFERENCES shift_codes(code) ON UPDATE CASCADE,
    notes TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (schedule_id, user_id, duty_date)
);

CREATE INDEX IF NOT EXISTS idx_schedule_entries_sched_user ON schedule_entries(schedule_id, user_id);
CREATE INDEX IF NOT EXISTS idx_schedule_entries_user_date ON schedule_entries(user_id, duty_date);
CREATE INDEX IF NOT EXISTS idx_schedule_entries_date ON schedule_entries(duty_date);

-- 6. Pengajuan Tukar Dinas (Shift Swap)
CREATE TABLE IF NOT EXISTS shift_swap_requests (
    id SERIAL PRIMARY KEY,
    requester_id INT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    target_id INT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    requester_date DATE NOT NULL,
    target_date DATE NOT NULL,
    requester_shift_code VARCHAR(20) NOT NULL,
    target_shift_code VARCHAR(20) NOT NULL,
    reason TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_PEER'
        CHECK (status IN ('PENDING_PEER', 'PENDING_ADMIN', 'APPROVED', 'REJECTED_PEER', 'REJECTED_ADMIN', 'CANCELLED')),
    peer_responded_at TIMESTAMPTZ,
    admin_id INT REFERENCES admin_users(id) ON DELETE SET NULL,
    admin_responded_at TIMESTAMPTZ,
    admin_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shift_swap_requester ON shift_swap_requests(requester_id, status);
CREATE INDEX IF NOT EXISTS idx_shift_swap_target ON shift_swap_requests(target_id, status);
CREATE INDEX IF NOT EXISTS idx_shift_swap_status ON shift_swap_requests(status);

-- 7. Riwayat Log Pertukaran Shift
CREATE TABLE IF NOT EXISTS shift_swap_logs (
    id SERIAL PRIMARY KEY,
    swap_request_id INT NOT NULL REFERENCES shift_swap_requests(id) ON DELETE CASCADE,
    actor_id INT REFERENCES admin_users(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL,
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
