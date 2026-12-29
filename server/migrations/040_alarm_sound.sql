-- 040: bunyi alarm produk per akun: { "bunyi": "<id>", "volume": 30-100, "nama"?: "<nama file unggahan>" }.
-- NULL = bunyi bawaan. Tidak mengubah atau menghapus data.

ALTER TABLE IF EXISTS admin_users
  ADD COLUMN IF NOT EXISTS alarm_sound JSONB;
