-- 042: template isian formulir Sinoptik BMKGSatu (menu BMKGSatu, routes/bmkgsatu.js).
-- Template pribadi ikut terhapus bersama akunnya; template bersama (dibuat admin) tidak punya pemilik.

CREATE TABLE IF NOT EXISTS bmkgsatu_templates (
  id              SERIAL PRIMARY KEY,
  owner_id        INTEGER REFERENCES admin_users(id) ON DELETE CASCADE,
  is_shared       BOOLEAN     NOT NULL DEFAULT FALSE,
  name            VARCHAR(60) NOT NULL,
  data            JSONB       NOT NULL,              -- { cuaca?, langit?, rendah?, menengah?, tinggi?, tanah? }
  updated_by_name VARCHAR(150),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT bmkgsatu_templates_pemilik CHECK (is_shared = (owner_id IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS bmkgsatu_templates_nama ON bmkgsatu_templates (COALESCE(owner_id, 0), LOWER(name));
