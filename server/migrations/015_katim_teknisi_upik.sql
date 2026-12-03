-- =============================================
-- Portal Forecaster - Migration v15
-- Set default Ketua Tim Teknisi (Upik Rahmawati)
-- =============================================

UPDATE admin_users
SET team_role = 'KETUA_TIM_TEKNISI'
WHERE username = 'upik.rahmawati';
