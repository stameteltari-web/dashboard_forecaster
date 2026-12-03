-- =============================================
-- Portal Forecaster - Migration v9
-- Seed 18 Forecaster/Observer accounts
-- Default password for all: 97372
-- =============================================

INSERT INTO admin_users (username, password_hash, role, display_name, avatar_path, motto)
VALUES
  ('frengki.faot', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'FRENGKI ARIANTO FAOT, S.Tr', '/favicon.svg', 'Siap siaga memantau dinamika atmosfer NTT setiap saat.'),
  ('hede.uly', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'HEDE JACOBETH MANGNGI ULY, S.Tr.,M.Han', '/favicon.svg', 'Ketelitian dalam analisis, ketepatan dalam prakiraan.'),
  ('ketut.wisnu', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'I KETUT WISNU WARDHANA, S.Tr.,M.Han', '/favicon.svg', 'Informasi cuaca akurat untuk keselamatan masyarakat.'),
  ('ignatius.arco', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'IGNATIUS ARCO HARRY PRADHANA, S.Tr', '/favicon.svg', 'Cepat, tepat, akurat, luas, dan mudah dipahami.'),
  ('isabela.restu', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'ISABELA RESTU ASTUTI, S.Tr,Met', '/favicon.svg', 'Melayani informasi meteorologi dengan sepenuh hati.'),
  ('jeremmy.dethan', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'JEREMMY BLANFRIPINA KEZIA DETHAN, S.Tr', '/favicon.svg', 'Dedikasi tinggi untuk keselamatan penerbangan El Tari.'),
  ('listy.aziza', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'LISTY AZIZA KURNIANINGRUM, S.Tr', '/favicon.svg', 'Setiap data cuaca adalah wujud kepedulian bagi sesama.'),
  ('mery.angi', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'MERY ANGI, SST.,M.T', '/favicon.svg', 'Profesional, berintegritas, dan responsif terhadap cuaca ekstrem.'),
  ('muhammad.isro', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'MUHAMMAD ISRO, S.Tr.Met', '/favicon.svg', 'Observasi presisi adalah kunci prakiraan yang andal.'),
  ('nanik.tresnawati', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'NANIK TRESNAWATI, S.Tr', '/favicon.svg', 'Bersama menjaga langit NTT tetap aman dan terinformasi.'),
  ('natalia.bajo', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'NATALIA ERNESTA BAJO, S.TP', '/favicon.svg', 'Bekerja ikhlas, cermat membaca setiap perubahan cuaca.'),
  ('nonik.prianti', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'NI PUTU NONIK PRIANTI, SST.,M.Si', '/favicon.svg', 'Inovasi dan kolaborasi dalam layanan meteorologi.'),
  ('paulina.margaretha', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'PAULINA MARGARETHA, S.Tr', '/favicon.svg', 'Peringatan dini tepat waktu, risiko bencana berkurang.'),
  ('riris.helen', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'RIRIS ELIZA HELEN, S.Si.,M.T', '/favicon.svg', 'Disiplin pantau atmosfer, sigap sampaikan informasi.'),
  ('tulus.sianturi', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'TULUS GABE CAHYO SIANTURI, S.Tr', '/favicon.svg', 'Tulus berkarya untuk layanan cuaca terbaik.'),
  ('vitro.nurvandyanto', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'VITRO NURVANDYANTO, S.Tr.Met', '/favicon.svg', 'Analisis tajam, prakiraan terpercaya untuk negeri.'),
  ('yessie.puteri', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'YESSIE WIDYA SYNTHIARANI PUTERI, S.Tr', '/favicon.svg', 'Tetap fokus dan semangat di setiap shift jaga.'),
  ('yuliana.parera', '$2b$10$pSDtJ3wjm50yoJAqFM7ooeHTUA5yquTbg3DNhvnpbMKvTCB4Hw9g2', 'forecaster', 'YULIANA ELISABETH PARERA, S.Tr.Met', '/favicon.svg', 'Memberikan layanan informasi cuaca yang prima dan humanis.')
ON CONFLICT (username) DO NOTHING;
