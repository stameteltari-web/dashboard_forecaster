-- =============================================
-- Infographic EJS Templates (One-to-Many per Form)
-- =============================================

CREATE TABLE IF NOT EXISTS infographic_templates (
    id SERIAL PRIMARY KEY,
    form_id VARCHAR(64) NOT NULL,
    slide_order INTEGER NOT NULL DEFAULT 1,
    slide_name VARCHAR(150) NOT NULL,
    ejs_content TEXT NOT NULL DEFAULT '',
    dummy_data_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_infographic_templates_form_order
    ON infographic_templates (form_id, slide_order, id);
