-- =============================================
-- Portal Forecaster - Migration v16
-- Ubah display_name menjadi Capital Each Word (kecuali Gelar tetap)
-- =============================================

UPDATE admin_users SET display_name = CASE username
  WHEN 'frengki.faot' THEN 'Frengki Arianto Faot, S.Tr'
  WHEN 'hede.uly' THEN 'Hede Jacobeth Mangngi Uly, S.Tr.,M.Han'
  WHEN 'ketut.wisnu' THEN 'I Ketut Wisnu Wardhana, S.Tr.,M.Han'
  WHEN 'ignatius.arco' THEN 'Ignatius Arco Harry Pradhana, S.Tr'
  WHEN 'isabela.restu' THEN 'Isabela Restu Astuti, S.Tr,Met'
  WHEN 'jeremmy.dethan' THEN 'Jeremmy Blanfripina Kezia Dethan, S.Tr'
  WHEN 'listy.aziza' THEN 'Listy Aziza Kurnianingrum, S.Tr'
  WHEN 'mery.angi' THEN 'Mery Angi, SST.,M.T'
  WHEN 'muhammad.isro' THEN 'Muhammad Isro, S.Tr.Met'
  WHEN 'nanik.tresnawati' THEN 'Nanik Tresnawati, S.Tr'
  WHEN 'natalia.bajo' THEN 'Natalia Ernesta Bajo, S.TP'
  WHEN 'nonik.prianti' THEN 'Ni Putu Nonik Prianti, SST.,M.Si'
  WHEN 'paulina.margaretha' THEN 'Paulina Margaretha, S.Tr'
  WHEN 'riris.helen' THEN 'Riris Eliza Helen, S.Si.,M.T'
  WHEN 'tulus.sianturi' THEN 'Tulus Gabe Cahyo Sianturi, S.Tr'
  WHEN 'vitro.nurvandyanto' THEN 'Vitro Nurvandyanto, S.Tr.Met'
  WHEN 'yessie.puteri' THEN 'Yessie Widya Synthiarani Puteri, S.Tr'
  WHEN 'yuliana.parera' THEN 'Yuliana Elisabeth Parera, S.Tr.Met'
  WHEN 'upik.rahmawati' THEN 'Upik Rahmawati, S.Tr'
  WHEN 'fransiska.alecia' THEN 'Fransiska Alecia Dai K, S.Tr'
  WHEN 'wangsa.satria' THEN 'Wangsa W. Satria W. Pamik, S.Tr'
  WHEN 'rizki.mubarok' THEN 'Rizki Mubarok, S.Tr'
  WHEN 'helny.milla' THEN 'Helny Y. Mega Milla, S.Tr'
  WHEN 'sti.nenotek' THEN 'Sti Nenot''ek, S.Si, M.Si'
  ELSE display_name
END
WHERE username IN (
  'frengki.faot', 'hede.uly', 'ketut.wisnu', 'ignatius.arco',
  'isabela.restu', 'jeremmy.dethan', 'listy.aziza', 'mery.angi',
  'muhammad.isro', 'nanik.tresnawati', 'natalia.bajo', 'nonik.prianti',
  'paulina.margaretha', 'riris.helen', 'tulus.sianturi', 'vitro.nurvandyanto',
  'yessie.puteri', 'yuliana.parera', 'upik.rahmawati', 'fransiska.alecia',
  'wangsa.satria', 'rizki.mubarok', 'helny.milla', 'sti.nenotek'
);

-- Sinkronkan juga ke tabel forecasters agar lookup TTD/PDF tetap konsisten
UPDATE forecasters f
SET name = u.display_name
FROM admin_users u
WHERE u.display_name IS NOT NULL
  AND UPPER(TRIM(f.name)) = UPPER(TRIM(u.display_name));
