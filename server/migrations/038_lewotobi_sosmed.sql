-- 038: status kirim sosmed Info Cuaca Lewotobi (hanya dipakai terbitan Cuaca Buruk / PD).
-- NULL = belum pernah dikirim. Tidak mengubah atau menghapus data.

ALTER TABLE IF EXISTS database_lewotobi
  ADD COLUMN IF NOT EXISTS status_sosmed VARCHAR(30);
