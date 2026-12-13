-- Mencatat kolom nip pada database_prospek (Mingguan) yang dipakai routes/weekly.js.
-- Sebelumnya hanya ditambahkan lewat skrip ad-hoc server/scratch/add_nip_weekly.js.
-- Idempotent: aman dijalankan berulang dan tidak mengubah data yang ada.
ALTER TABLE database_prospek ADD COLUMN IF NOT EXISTS nip VARCHAR(50);
