-- 033: Shift ke-2 per hari pada jadwal dinas (mis. OP + OS pada tanggal yang sama).
-- shift_code tetap shift utama (wajib); shift_code_2 opsional, NULL untuk data lama.
-- Tidak mengubah atau menghapus data.

ALTER TABLE schedule_entries
  ADD COLUMN IF NOT EXISTS shift_code_2 VARCHAR(20) REFERENCES shift_codes(code) ON UPDATE CASCADE;
