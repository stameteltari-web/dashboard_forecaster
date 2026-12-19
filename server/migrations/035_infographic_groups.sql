-- 035: Grup infografis (2026-12-19, permintaan pemilik project).
-- Slide EJS dikelompokkan per produk. Grup biasa aktif bila minimal 1 halamannya aktif (dihitung, tidak disimpan).
-- Grup event tidak punya halaman: memakai halaman grup dasar (base_group_id) dengan latar belakang
-- dari admin (background_json: { default, slides{slideId: file}, overlay{color, opacity} }), aktif lewat is_active.
-- Slide lama masuk grup bawaan "Utama". Slide dengan group_id NULL dianggap milik grup bawaan.
-- Idempotent; runner membungkus transaksi. Tidak menghapus data.
CREATE TABLE IF NOT EXISTS infographic_groups (
  id SERIAL PRIMARY KEY,
  form_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  kind VARCHAR(16) NOT NULL DEFAULT 'normal' CHECK (kind IN ('normal', 'event')),
  base_group_id INTEGER REFERENCES infographic_groups(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  background_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (form_id, name)
);

CREATE INDEX IF NOT EXISTS idx_infographic_groups_form ON infographic_groups (form_id, sort_order, id);

ALTER TABLE infographic_templates
  ADD COLUMN IF NOT EXISTS group_id INTEGER REFERENCES infographic_groups(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_infographic_templates_group ON infographic_templates (group_id);

-- Grup bawaan "Utama" untuk setiap produk yang sudah punya slide.
INSERT INTO infographic_groups (form_id, name, kind, is_default, sort_order)
SELECT DISTINCT t.form_id, 'Utama', 'normal', TRUE, 1
FROM infographic_templates t
WHERE NOT EXISTS (SELECT 1 FROM infographic_groups g WHERE g.form_id = t.form_id AND g.is_default = TRUE)
ON CONFLICT (form_id, name) DO NOTHING;

UPDATE infographic_templates t
SET group_id = g.id
FROM infographic_groups g
WHERE t.group_id IS NULL AND g.form_id = t.form_id AND g.is_default = TRUE;
