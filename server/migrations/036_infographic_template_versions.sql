-- 036: Riwayat versi slide infografis (2026-12-24, permintaan pemilik project).
-- Satu baris per isi slide yang pernah disimpan (EJS + data contoh); baris terbaru = isi saat ini.
-- Aplikasi menyimpan 20 versi terakhir per slide. Tabel infographic_templates tidak diubah.
-- Idempotent; runner membungkus transaksi. Tidak menghapus data.
CREATE TABLE IF NOT EXISTS infographic_template_versions (
  id SERIAL PRIMARY KEY,
  slide_id INTEGER NOT NULL REFERENCES infographic_templates(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  slide_name VARCHAR(255) NOT NULL,
  ejs_content TEXT NOT NULL,
  dummy_data_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source VARCHAR(16) NOT NULL DEFAULT 'kode' CHECK (source IN ('awal', 'visual', 'kode', 'pulihkan', 'impor')),
  user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  user_name VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (slide_id, version_no)
);
