-- Riwayat aktivitas & versi konten per record produk (Arsip Seluruh Produk).
-- Tabel terpisah: kolom tabel produk tidak diubah, upsert per tgl_id tetap seperti semula.
-- "Dibuat Oleh" = event 'create' pertama, "Terakhir Diedit" = event 'update' terakhir.
-- Idempotent: aman dijalankan berulang, tidak mengubah data yang ada.
CREATE TABLE IF NOT EXISTS product_activity_logs (
  id BIGSERIAL PRIMARY KEY,
  product_type VARCHAR(20) NOT NULL,          -- harian|mingguan|bandara|aerodrome|flight|nowcasting
  record_key VARCHAR(100) NOT NULL,           -- tgl_id (harian/mingguan/bandara) atau id (lainnya)
  activity VARCHAR(30) NOT NULL,              -- create|update|qc|sosmed|pdf|download|lifecycle
  user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  user_name VARCHAR(255),                     -- nama saat aksi (tetap terbaca bila akun dihapus)
  description TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  snapshot JSONB,                             -- hanya create/update: isi konten (tanpa base64)
  version_no INTEGER,                         -- hanya create/update
  source VARCHAR(20) NOT NULL DEFAULT 'app',  -- app | audit_log (backfill)
  source_audit_id INTEGER UNIQUE,             -- cegah backfill ganda dari audit_logs
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pal_record ON product_activity_logs(product_type, record_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pal_user ON product_activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_pal_activity ON product_activity_logs(activity);
