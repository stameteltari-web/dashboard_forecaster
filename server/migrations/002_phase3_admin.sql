-- =============================================
-- Portal Forecaster - Database Schema
-- PostgreSQL Migration v2 - Admin Auth & Settings
-- =============================================

-- 1. Admin Users
CREATE TABLE IF NOT EXISTS admin_users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'admin',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ
);

-- 2. Webhooks
CREATE TABLE IF NOT EXISTS webhooks (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    url TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'active'
);

-- Seed default webhooks
INSERT INTO webhooks (name, url)
VALUES ('n8n', 'http://localhost:5678/webhook/test'), ('whatsapp', 'http://localhost:5678/webhook/wa')
ON CONFLICT DO NOTHING;

-- 3. Auto Format Rules
CREATE TABLE IF NOT EXISTS auto_format_rules (
    id SERIAL PRIMARY KEY,
    word VARCHAR(100) NOT NULL,
    format_type VARCHAR(50) NOT NULL -- 'bold', 'italic', 'underline'
);

-- Seed some default format rules
INSERT INTO auto_format_rules (word, format_type)
VALUES 
    ('Hujan Sedang', 'bold'),
    ('Hujan Lebat', 'bold'),
    ('Angin Kencang', 'bold')
ON CONFLICT DO NOTHING;
