-- Data METAR menyimpan semua versi (asli, COR, SPECI); penyaringan versi terakhir dilakukan saat dibaca
-- (services/metarVersions.js). Tidak ada data yang dihapus.
ALTER TABLE database_metar ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ;            -- waktu terima di GTS; NULL = data lama
ALTER TABLE database_metar ADD COLUMN IF NOT EXISTS slot_at TIMESTAMPTZ;                -- data_timestamp GTS; bisa beda dari jam di sandi bila salah ketik
ALTER TABLE database_metar ADD COLUMN IF NOT EXISTS report_type VARCHAR(8) NOT NULL DEFAULT 'METAR';

UPDATE database_metar SET slot_at = observed_at WHERE slot_at IS NULL;
UPDATE database_metar SET report_type = 'SPECI' WHERE sandi_metar ~ '^\s*SPECI\M' AND report_type <> 'SPECI';

CREATE INDEX IF NOT EXISTS idx_database_metar_slot ON database_metar(slot_at DESC);
