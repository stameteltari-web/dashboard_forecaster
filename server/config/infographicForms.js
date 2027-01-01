/**
 * Registry of dynamic operational forms and their input variable schemas
 * for the EJS Infographic Template Editor.
 */

const { DEFAULTS: SIARAN_DEFAULTS, ISTILAH: SIARAN_ISTILAH } = require('./siaranPers');
const { DEFAULT_SETTINGS: LEWOTOBI_SETTINGS } = require('./lewotobi');

const DEFAULT_STARTER_EJS = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px;
      height: 1350px;
      overflow: hidden;
      font-family: 'Segoe UI', Arial, sans-serif;
      background: linear-gradient(160deg, #0f172a 0%, #1e3a8a 55%, #0284c7 100%);
      color: #ffffff;
    }
    .canvas {
      width: 1080px;
      height: 1350px;
      padding: 64px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid rgba(255,255,255,0.2);
      padding-bottom: 28px;
    }
    .badge {
      background: #facc15;
      color: #0f172a;
      font-weight: 800;
      font-size: 22px;
      padding: 10px 24px;
      border-radius: 999px;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .title {
      font-size: 56px;
      font-weight: 900;
      line-height: 1.15;
      margin-top: 36px;
    }
    .card {
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 28px;
      padding: 36px;
      margin-top: 32px;
      font-size: 28px;
      line-height: 1.5;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 22px;
      opacity: 0.9;
      border-top: 2px solid rgba(255,255,255,0.2);
      padding-top: 24px;
    }
  </style>
</head>
<body>
  <div class="canvas">
    <div>
      <div class="header">
        <span class="badge">BMKG El Tari Kupang</span>
        <span style="font-size: 24px; font-weight: 700;"><%= computed.periode_label || data.tgl_id || '-' %></span>
      </div>
      <h1 class="title">Infografis Cuaca</h1>
      <div class="card">
        <p><strong>Forecaster:</strong> <%= data.forecaster || '-' %></p>
        <p style="margin-top: 16px;">Klik variabel di panel kiri untuk menyisipkan data form, variabel olahan otomatis, atau URL aset gambar.</p>
      </div>
    </div>
    <div class="footer">
      <span>Stasiun Meteorologi Kelas I El Tari</span>
      <span>NIP. <%= data.nip || '-' %></span>
    </div>
  </div>
</body>
</html>`;

const COMMON_ASSET_FIELDS = [
  { key: 'assets.bmkgLogo', label: 'Logo BMKG (Base64)', group: 'asset' },
  { key: 'assets.ornamen_komodo', label: 'Ornamen komodo + ombak, sementara tidak dipakai slide (server/templates/infographics/assets/ornamen-komodo.png)', group: 'asset' },
  { key: 'assets.supergrafis', label: 'Supergrafis resmi BMKG (server/templates/infographics/assets/supergrafis.png)', group: 'asset' },
  { key: 'theme', label: "Mode warna slide: 'biru' | 'putih' (toggle sebelum unduh/kirim; slide menandai <html data-theme-aware>)", group: 'computed' },
  { key: 'assets.angin_3000ft', label: 'Gambar Angin 3000ft (Admin Assets)', group: 'asset' },
  { key: 'assets.angin_3000ft_h1', label: 'Gambar Angin 3000ft H+1', group: 'asset' },
  { key: 'assets.mjo', label: 'Gambar MJO (Admin Assets)', group: 'asset' },
  { key: 'assets.olr', label: 'Gambar OLR (Admin Assets)', group: 'asset' },
  { key: 'assets.sst_analysis', label: 'Gambar SST Analysis (Admin Assets)', group: 'asset' },
  { key: 'assets.tekanan_udara', label: 'Gambar Tekanan Udara (Admin Assets)', group: 'asset' },
  { key: 'assets.items', label: 'Array Aset Tambahan (Admin Assets)', group: 'asset' },
  { key: 'assets.baseUrl', label: 'Base URL Server', group: 'asset' },
  { key: 'data.custom_images.peta_utama', label: 'Custom Image URL (Dummy/Override)', group: 'asset' },
];

// Gambar fenomena signifikan/regional pada slide Dinamika/Berita Atmosfer (Harian & Mingguan).
// Urutan = prioritas. image: { asset: '<kunci Atmosfer Assets>' } atau { url: 'https://...' }
// (host harus ada di allowlist proxy aset). Hanya fenomena signifikan/regional; poin rutin (suhu muka
// laut, tekanan udara) sengaja tidak diberi aturan agar tidak meminta upload setiap minggu.
// Kosong = tanpa gambar; bila fenomena disebut tetapi
// gambarnya kosong/gagal diambil, dashboard meminta upload manual sebelum infografis dibuat.
// Siklon, Kelvin, Rossby: sengaja tanpa URL — gambar diunggah manual saat infografis dibuat
// (keputusan pemilik project, 2026-12-11).
// Bawaan; admin dapat mengubah per form di Admin → Produk Dashboard → Infografis EJS
// (productSettings.<form>.phenomenonRules, lihat utils/infographicPhenomena.js).
// Kata kunci dicocokkan sebagai kata utuh ("siklon" tidak cocok dengan "siklonik"); frasa di
// excludeKeywords dibuang dulu dari poin sebelum dicocokkan (2026-12-18, permintaan pemilik project:
// sirkulasi siklonik bukan siklon/bibit siklon).
const SIGNIFICANT_PHENOMENA = [
  {
    id: 'siklon',
    label: 'Siklon / Bibit Siklon Tropis',
    keywords: ['bibit siklon', 'siklon', 'tropical cyclone', 'badai tropis'],
    excludeKeywords: ['sirkulasi siklonik'],
    image: { url: '' },
  },
  { id: 'mjo', label: 'Madden-Julian Oscillation (MJO)', keywords: ['madden-julian', 'madden julian', 'mjo'], excludeKeywords: [], image: { asset: 'mjo' } },
  { id: 'kelvin', label: 'Gelombang Kelvin', keywords: ['kelvin'], excludeKeywords: [], image: { url: '' } },
  { id: 'rossby', label: 'Gelombang Rossby', keywords: ['rossby'], excludeKeywords: [], image: { url: '' } },
];

const INFOGRAPHIC_FORMS = [
  {
    id: 'harian',
    label: 'Peringatan Dini Harian',
    description: 'Form Peringatan Dini Cuaca Wilayah NTT (3 Hari)',
    tableName: 'database_harian',
    fields: [
      { key: 'data.tgl_id', label: 'Tanggal ID (H+0)', group: 'input' },
      { key: 'data.forecaster', label: 'Nama Forecaster', group: 'input' },
      { key: 'data.nip', label: 'NIP Forecaster', group: 'input' },
      { key: 'data.dinamika_atmosfer', label: 'Dinamika Atmosfer (Raw)', group: 'input' },
      { key: 'data.himbauan', label: 'Himbauan / Dampak (Raw)', group: 'input' },
      { key: 'data.day1_waspada', label: 'Hari 1 - Waspada', group: 'input' },
      { key: 'data.day1_siaga', label: 'Hari 1 - Siaga', group: 'input' },
      { key: 'data.day1_awas', label: 'Hari 1 - Awas', group: 'input' },
      { key: 'data.day1_angin', label: 'Hari 1 - Angin Kencang', group: 'input' },
      { key: 'data.day2_waspada', label: 'Hari 2 - Waspada', group: 'input' },
      { key: 'data.day2_siaga', label: 'Hari 2 - Siaga', group: 'input' },
      { key: 'data.day2_awas', label: 'Hari 2 - Awas', group: 'input' },
      { key: 'data.day2_angin', label: 'Hari 2 - Angin Kencang', group: 'input' },
      { key: 'data.day3_waspada', label: 'Hari 3 - Waspada', group: 'input' },
      { key: 'data.day3_siaga', label: 'Hari 3 - Siaga', group: 'input' },
      { key: 'data.day3_awas', label: 'Hari 3 - Awas', group: 'input' },
      { key: 'data.day3_angin', label: 'Hari 3 - Angin Kencang', group: 'input' },
      { key: 'data.status_qc', label: 'Status QC', group: 'input' },
      { key: 'data.raw_checkboxes', label: 'Input Mentah Checkbox (h1_waspada, ...)', group: 'input' },

      { key: 'computed.source', label: 'Sumber Olahan (raw_checkboxes / text_fallback)', group: 'computed' },
      { key: 'computed.periode_label', label: 'Periode H+0 s.d H+2 (Otomatis)', group: 'computed' },
      { key: 'computed.periode_label_title', label: 'Periode H+0 s.d H+2 (Huruf Judul)', group: 'computed' },
      { key: 'computed.days', label: 'Array 3 Hari (index, hari, label_upper, levels, affected_count)', group: 'computed' },
      { key: 'computed.days[0].levels.waspada.text', label: 'Teks Kab/Kota H1 Waspada ("A, B dan C")', group: 'computed' },
      { key: 'computed.days[0].levels.waspada.count', label: 'Jumlah Kab/Kota H1 Waspada (dari raw)', group: 'computed' },
      { key: 'computed.days[0].levels.waspada.is_all', label: 'H1 Waspada Seluruh NTT? (22 Kab/Kota)', group: 'computed' },
      { key: 'computed.days[0].max_rain_level', label: 'Level Hujan Tertinggi H1', group: 'computed' },
      { key: 'computed.level_defs', label: 'Definisi Level (label, ambang, potensi dampak)', group: 'computed' },
      { key: 'computed.level_order', label: 'Urutan Level (waspada, siaga, awas, angin)', group: 'computed' },
      { key: 'computed.any_warning', label: 'Ada Peringatan dalam 3 Hari?', group: 'computed' },
      { key: 'computed.hari_1_label', label: 'Label Tanggal Hari 1 (H+0)', group: 'computed' },
      { key: 'computed.hari_2_label', label: 'Label Tanggal Hari 2 (H+1)', group: 'computed' },
      { key: 'computed.hari_3_label', label: 'Label Tanggal Hari 3 (H+2)', group: 'computed' },
      { key: 'computed.dinamika_list', label: 'Array Poin Dinamika Atmosfer', group: 'computed' },
      { key: 'computed.dinamika_pages', label: 'Halaman Berita Atmosfer (maks. 5) + gambar fenomena', group: 'computed' },
      { key: 'computed.himbauan_list', label: 'Array Poin Himbauan', group: 'computed' },
      { key: 'computed.ringkas.rows', label: 'Ringkasan 1 Halaman: 4 baris level (label, collapsed, cells[mode full/except/all/none, text, count])', group: 'computed' },
      { key: 'computed.ringkas.collapsed_rows', label: 'Ringkasan: level yang kosong 3 hari (baris diciutkan)', group: 'computed' },
      { key: 'computed.ringkas.imbauan_tiles', label: 'Ringkasan: tile imbauan sesuai kondisi ({ id, text, label singkat })', group: 'computed' },
      { key: 'computed.ringkas.pemicu', label: 'Ringkasan: label fenomena pemicu dari Dinamika', group: 'computed' },
      { key: 'computed.ringkas.berlaku_text', label: 'Ringkasan: teks masa berlaku', group: 'computed' },
      { key: 'computed.peta_harian.regions', label: 'Peta Harian: geometri 22 kab/kota (id, d = path SVG, label)', group: 'computed' },
      { key: 'computed.peta_harian.days', label: 'Peta Harian per hari: regions[{level, angin, show_label}], inset, lists[{id, label, count, names, text}], summary[], berlaku_text', group: 'computed' },
      { key: 'computed.peta_harian.inset', label: 'Peta Harian: inset Kota & Kab. Kupang (viewBox, focus, regions)', group: 'computed' },
      { key: 'computed.peta_harian.attribution', label: 'Peta Harian: atribusi batas wilayah (BPS)', group: 'computed' },
      { key: 'computed.stats.day1.waspada_count', label: 'Jml Kab/Kota H1 Waspada', group: 'computed' },
      { key: 'computed.stats.day1.siaga_count', label: 'Jml Kab/Kota H1 Siaga', group: 'computed' },
      { key: 'computed.stats.day1.awas_count', label: 'Jml Kab/Kota H1 Awas', group: 'computed' },
      { key: 'computed.stats.day1.angin_count', label: 'Jml Kab/Kota H1 Angin', group: 'computed' },
      { key: 'computed.stats.day1.total_count', label: 'Total Kab/Kota Terdampak H1', group: 'computed' },
      { key: 'computed.stats.day2.waspada_count', label: 'Jml Kab/Kota H2 Waspada', group: 'computed' },
      { key: 'computed.stats.day2.siaga_count', label: 'Jml Kab/Kota H2 Siaga', group: 'computed' },
      { key: 'computed.stats.day2.awas_count', label: 'Jml Kab/Kota H2 Awas', group: 'computed' },
      { key: 'computed.stats.day2.angin_count', label: 'Jml Kab/Kota H2 Angin', group: 'computed' },
      { key: 'computed.stats.day2.total_count', label: 'Total Kab/Kota Terdampak H2', group: 'computed' },
      { key: 'computed.stats.day3.waspada_count', label: 'Jml Kab/Kota H3 Waspada', group: 'computed' },
      { key: 'computed.stats.day3.siaga_count', label: 'Jml Kab/Kota H3 Siaga', group: 'computed' },
      { key: 'computed.stats.day3.awas_count', label: 'Jml Kab/Kota H3 Awas', group: 'computed' },
      { key: 'computed.stats.day3.angin_count', label: 'Jml Kab/Kota H3 Angin', group: 'computed' },
      { key: 'computed.stats.day3.total_count', label: 'Total Kab/Kota Terdampak H3', group: 'computed' },
      { key: 'computed.stats.total_all', label: 'Total Keseluruhan 3 Hari', group: 'computed' },

      ...COMMON_ASSET_FIELDS,
    ],
    sampleData: {
      tgl_id: '2026-12-03',
      forecaster: 'Budi Santoso, S.Tr',
      nip: '19900101 201501 1 001',
      dinamika_atmosfer: 'Terpantau daerah belokan angin di wilayah NTT|||Aktivitas Madden-Julian Oscillation (MJO) fase 4 mendukung pertumbuhan awan hujan di wilayah Indonesia bagian selatan termasuk NTT|||Kelembaban udara lapisan 850-700 mb berkisar 70-90%',
      himbauan: 'Masyarakat dihimbau waspada terhadap potensi hujan lebat disertai petir dan angin kencang berdurasi singkat.',
      day1_waspada: 'Kota Kupang, Kab. Kupang, TTS',
      day1_siaga: 'Manggarai, Manggarai Barat',
      day1_awas: '-',
      day1_angin: 'Rote Ndao, Sabu Raijua',
      day2_waspada: 'Belu, Malaka, TTU',
      day2_siaga: '-',
      day2_awas: '-',
      day2_angin: 'Kota Kupang, Rote Ndao',
      day3_waspada: 'Sumba Timur, Sumba Barat',
      day3_siaga: '-',
      day3_awas: '-',
      day3_angin: '-',
      raw_checkboxes: {
        h1_waspada: ['Kota Kupang', 'Kabupaten Kupang', 'TTS'],
        h1_siaga: ['Manggarai', 'Manggarai Barat'],
        h1_awas: [],
        h1_angin: ['Rote Ndao', 'Sabu Raijua'],
        h2_waspada: ['Belu', 'Malaka', 'TTU'],
        h2_siaga: [],
        h2_awas: [],
        h2_angin: ['Kota Kupang', 'Rote Ndao'],
        h3_waspada: ['Sumba Timur', 'Sumba Barat'],
        h3_siaga: [],
        h3_awas: [],
        h3_angin: [],
      },
      status_qc: 'APPROVED',
      custom_images: {
        peta_utama: '',
      },
    },
    phenomenonImages: SIGNIFICANT_PHENOMENA,
  },
  {
    id: 'mingguan',
    label: 'Prospek Mingguan',
    description: 'Form Prakiraan & Prospek Cuaca Mingguan Wilayah NTT',
    tableName: 'database_prospek',
    fields: [
      { key: 'data.tgl_id', label: 'Tanggal ID (Mulai)', group: 'input' },
      { key: 'data.forecaster', label: 'Nama Forecaster', group: 'input' },
      { key: 'data.nip', label: 'NIP Forecaster', group: 'input' },
      { key: 'data.pantauan', label: 'Pantauan / Dinamika Atmosfer', group: 'input' },
      { key: 'data.timor_p1', label: 'Pulau Timor - Periode 1', group: 'input' },
      { key: 'data.timor_p2', label: 'Pulau Timor - Periode 2', group: 'input' },
      { key: 'data.rote_p1', label: 'Pulau Rote - Periode 1', group: 'input' },
      { key: 'data.rote_p2', label: 'Pulau Rote - Periode 2', group: 'input' },
      { key: 'data.sabu_p1', label: 'Pulau Sabu - Periode 1', group: 'input' },
      { key: 'data.sabu_p2', label: 'Pulau Sabu - Periode 2', group: 'input' },
      { key: 'data.flores_p1', label: 'Pulau Flores - Periode 1', group: 'input' },
      { key: 'data.flores_p2', label: 'Pulau Flores - Periode 2', group: 'input' },
      { key: 'data.adsole_p1', label: 'Adonara-Solor-Lembata P1', group: 'input' },
      { key: 'data.adsole_p2', label: 'Adonara-Solor-Lembata P2', group: 'input' },
      { key: 'data.alpan_p1', label: 'Alor-Pantar P1', group: 'input' },
      { key: 'data.alpan_p2', label: 'Alor-Pantar P2', group: 'input' },
      { key: 'data.sumba_p1', label: 'Pulau Sumba - Periode 1', group: 'input' },
      { key: 'data.sumba_p2', label: 'Pulau Sumba - Periode 2', group: 'input' },
      { key: 'data.peringatan', label: 'Peringatan / Himbauan', group: 'input' },

      { key: 'computed.periode_label', label: 'Periode Mingguan H+0 s.d H+6', group: 'computed' },
      { key: 'computed.tgl_mulai_label', label: 'Tanggal Mulai (Indo)', group: 'computed' },
      { key: 'computed.tgl_akhir_label', label: 'Tanggal Akhir (Indo)', group: 'computed' },
      { key: 'computed.pantauan_list', label: 'Array Poin Pantauan', group: 'computed' },
      { key: 'computed.peringatan_list', label: 'Array Poin Peringatan', group: 'computed' },
      { key: 'data.raw_json', label: 'Input mentah form (weatherData, pantauanData)', group: 'input' },
      { key: 'computed.source', label: 'Sumber olahan (raw_json / text_fallback)', group: 'computed' },
      { key: 'computed.periode_label_title', label: 'Periode (huruf kapital awal)', group: 'computed' },
      { key: 'computed.forecaster', label: 'Forecaster on Duty', group: 'computed' },
      { key: 'computed.nip', label: 'NIP Forecaster', group: 'computed' },
      { key: 'computed.periods', label: 'Array 2 periode (p1: H..H+3, p2: H+4..H+6)', group: 'computed' },
      { key: 'computed.periods[0].label', label: 'Label Periode I', group: 'computed' },
      { key: 'computed.periods[0].islands', label: 'Array 7 pulau (urutan tetap)', group: 'computed' },
      { key: 'computed.periods[0].islands[0].umumnya', label: 'Pulau: "Umumnya ..."', group: 'computed' },
      { key: 'computed.periods[0].islands[0].potensi', label: 'Pulau: "Berpotensi ..." / "Tidak Berpotensi Hujan"', group: 'computed' },
      { key: 'computed.periods[0].islands[0].rain_level', label: 'Pulau: level hujan 0-4', group: 'computed' },
      { key: 'computed.periods[0].islands[0].icon', label: 'Pulau: ikon cuaca', group: 'computed' },
      { key: 'computed.periods[0].rain_islands_count', label: 'Jumlah pulau berpotensi hujan', group: 'computed' },
      { key: 'computed.any_rain', label: 'Ada potensi hujan dalam seminggu', group: 'computed' },
      { key: 'computed.dinamika_list', label: 'Array poin dinamika (dari pantauanData)', group: 'computed' },
      { key: 'computed.dinamika_pages', label: 'Halaman dinamika (maks. 5) + gambar fenomena', group: 'computed' },
      { key: 'computed.dinamika_page_count', label: 'Jumlah halaman dinamika', group: 'computed' },
      { key: 'computed.catatan_hujan', label: 'Kelas intensitas hujan', group: 'computed' },
      { key: 'computed.kontak', label: 'Kontak & media sosial (slide penutup)', group: 'computed' },

      ...COMMON_ASSET_FIELDS,
    ],
    sampleData: {
      tgl_id: '2026-12-03',
      forecaster: 'Siti Aminah, S.Si',
      nip: '19920512 201801 2 002',
      pantauan: 'MJO aktif di fase 4 dan gelombang Rossby ekuatorial melintasi wilayah Nusa Tenggara Timur.',
      timor_p1: 'Berawan - Hujan Ringan',
      timor_p2: 'Hujan Sedang - Lebat',
      rote_p1: 'Cerah Berawan',
      rote_p2: 'Berawan - Hujan Ringan',
      sabu_p1: 'Cerah Berawan',
      sabu_p2: 'Berawan',
      flores_p1: 'Hujan Ringan - Sedang',
      flores_p2: 'Hujan Sedang - Lebat',
      adsole_p1: 'Berawan',
      adsole_p2: 'Hujan Ringan',
      alpan_p1: 'Berawan',
      alpan_p2: 'Hujan Ringan',
      sumba_p1: 'Cerah Berawan',
      sumba_p2: 'Hujan Sedang',
      peringatan: 'Waspadai dampak Hujan Sedang - Lebat yang disertai Petir/Kilat dan Angin Kencang berdurasi singkat yang dapat menyebabkan bencana Hidrometeorologi.',
      raw_json: {
        weatherData: {
          PTimor: {
            p1: {
              genA: 'Cerah Berawan',
              genB: 'Berawan Tebal',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: false
            },
            p2: {
              genA: 'Cerah Berawan',
              genB: 'Berawan Tebal',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: false
            }
          },
          PRote: {
            p1: {
              genA: 'Cerah Berawan',
              genB: 'Berawan',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Sedang',
              petir: true,
              angin: false
            },
            p2: {
              genA: 'Cerah Berawan',
              genB: 'Berawan',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Sedang',
              petir: true,
              angin: false
            }
          },
          PSabu: {
            p1: {
              genA: 'Cerah Berawan',
              genB: 'Berawan',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: '-',
              petir: false,
              angin: false
            },
            p2: {
              genA: 'Cerah Berawan',
              genB: 'Berawan',
              rainOn: false,
              rainA: '-',
              rainB: '-',
              petir: false,
              angin: false
            }
          },
          PSumba: {
            p1: {
              genA: 'Cerah Berawan',
              genB: 'Berawan Tebal',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: false
            },
            p2: {
              genA: 'Cerah Berawan',
              genB: 'Berawan Tebal',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: true
            }
          },
          PFlores: {
            p1: {
              genA: 'Cerah Berawan',
              genB: 'Berawan Tebal',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: false
            },
            p2: {
              genA: 'Berawan',
              genB: 'Berawan Tebal',
              rainOn: true,
              rainA: 'Hujan Sedang',
              rainB: 'Hujan Sangat Lebat',
              petir: true,
              angin: true
            }
          },
          PAdsole: {
            p1: {
              genA: 'Cerah Berawan',
              genB: 'Berawan Tebal',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: false
            },
            p2: {
              genA: 'Cerah Berawan',
              genB: 'Berawan Tebal',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: false
            }
          },
          PAlpan: {
            p1: {
              genA: 'Cerah Berawan',
              genB: 'Berawan',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: false
            },
            p2: {
              genA: 'Cerah Berawan',
              genB: 'Berawan',
              rainOn: true,
              rainA: 'Hujan Ringan',
              rainB: 'Hujan Lebat',
              petir: true,
              angin: false
            }
          }
        },
        pantauanData: {
          musim: 'Angin Monsoon Timur mulai melemah sehingga sebagian wilayah Kabupaten di Pulau Flores telah memasuki musim hujan, sedangkan wilayah NTT lainnya masih berada dalam masa Pancaroba dari musim kemarau ke musim hujan.',
          regional: 'Terpantau adanya daerah belokan, perlambatan, dan pertemuan angin di wilayah NTT yang didukung oleh aktivitas dinamika atmosfer skala regional berupa Madden-Julian Oscillation (MJO). Kondisi ini berpotensi meningkatkan pertumbuhan awan hujan dengan intensitas sedang hingga lebat.',
          sigWeather: [
            'Terpantau Bibit Siklon Tropis 91S di Samudra Hindia selatan NTB yang berpotensi meningkatkan kecepatan angin dan gelombang tinggi di perairan selatan NTT.'
          ],
          suhuLaut: {
            min: '28',
            max: '32',
            anomaliMin: '-0.5',
            anomaliMax: '+2.0'
          },
          tekanan: {
            indoMin: '1008',
            indoMax: '1012',
            asiaMin: '1016',
            asiaMax: '1033',
            ausMin: '1008',
            ausMax: '1022'
          },
          general: {
            cuacaA: 'Cerah Berawan',
            cuacaB: 'Berawan Tebal',
            potensiOn: true,
            potensiA: 'Hujan Ringan',
            potensiB: 'Hujan Lebat',
            petir: true,
            angin: true,
            lokasi: 'Wilayah NTT',
            suhuMin: '16',
            suhuMax: '35',
            lembapMin: '50',
            lembapMax: '95'
          }
        }
      },
      custom_images: {
        peta_utama: '',
      },
    },
    phenomenonImages: SIGNIFICANT_PHENOMENA,
  },
  {
    id: 'bandara',
    label: 'Peringatan Bandara',
    description: 'Form Prakiraan & Peringatan Cuaca Bandara El Tari Kupang (H+1)',
    tableName: 'database_bandara',
    fields: [
      { key: 'data.tgl_id', label: 'Tanggal ID', group: 'input' },
      { key: 'data.forecaster', label: 'Nama Forecaster', group: 'input' },
      { key: 'data.nip', label: 'NIP Forecaster', group: 'input' },
      { key: 'data.peringatan', label: 'Peringatan Dini (poin dipisah |||)', group: 'input' },
      { key: 'data.raw_json', label: 'Isian per periode {pagi, siang, malam, dinihari}', group: 'input' },
      { key: 'data.status_qc', label: 'Status QC', group: 'input' },

      { key: 'computed.tgl_label', label: 'Hari & tanggal ("Sabtu, 12 Desember 2026")', group: 'computed' },
      { key: 'computed.forecaster', label: 'Forecaster on Duty', group: 'computed' },
      { key: 'computed.periods', label: 'Array 4 periode: label, jam, suhu_text, cuaca_text, hujan_text (NOSIG bila tanpa hujan), has_rain, angin_text, vis_text, awan_text, awan_long, icon, is_empty', group: 'computed' },
      { key: 'computed.any_rain', label: 'Ada potensi hujan di salah satu periode', group: 'computed' },
      { key: 'computed.peringatan_list', label: 'Array Poin Peringatan Dini', group: 'computed' },
      { key: 'computed.peringatan_long', label: 'Peringatan panjang (font dikecilkan)', group: 'computed' },
      { key: 'assets.foto_bandara', label: 'Foto background (server/templates/infographics/bandara/assets/background.jpg)', group: 'asset' },

      ...COMMON_ASSET_FIELDS,
    ],
    sampleData: {
      tgl_id: '2026-12-12',
      forecaster: 'Andi Wijaya, S.Tr',
      nip: '19940815 201902 1 003',
      peringatan: 'Waspada potensi Hujan yang dapat disertai petir dan angin kencang.',
      status_qc: 'NEED QC',
      raw_json: {
        pagi: { suhu_min: '28', suhu_max: '32', vis_val: '8', vis_unit: 'Km', genA: 'Cerah Berawan', genB: 'Berawan', angin_min: '2', angin_max: '15', arah_min: '80', arah_max: '160', awan: 'FEW 1800 FT - SCT 1700 FT', rainOn: false, rainA: '-', rainB: '-', petir: false, angin: false },
        siang: { suhu_min: '30', suhu_max: '35', vis_val: '5', vis_max: '7', vis_unit: 'Km', genA: 'Cerah Berawan', genB: 'Berawan Tebal', angin_min: '5', angin_max: '20', arah_min: '180', arah_max: '320', awan: 'SCT 1700 FT - FEW CB 1300 FT BKN 1400 FT', rainOn: true, rainA: 'Hujan Ringan', rainB: 'Hujan Sedang', petir: true, angin: false },
        malam: { suhu_min: '25', suhu_max: '28', vis_val: '8', vis_unit: 'Km', genA: 'Cerah Berawan', genB: 'Berawan', angin_min: '2', angin_max: '15', arah_min: '100', arah_max: '200', awan: 'FEW 1700 FT - SCT 1700 FT', rainOn: false, rainA: '-', rainB: '-', petir: false, angin: false },
        dinihari: { suhu_min: '25', suhu_max: '27', vis_val: '8', vis_unit: 'Km', genA: 'Cerah Berawan', genB: 'Berawan', angin_min: '2', angin_max: '5', arah_min: '80', arah_max: '140', awan: 'FEW 1700 FT - SCT 1700 FT', rainOn: false, rainA: '-', rainB: '-', petir: false, angin: false },
      },
    },
  },
  {
    id: 'lewotobi',
    label: 'Info Cuaca Lewotobi',
    description: 'Informasi Cuaca Kawasan G. Lewotobi Laki-Laki per terbitan (hanya Peringatan Dini; mode Normal tanpa infografis)',
    tableName: 'database_lewotobi',
    fields: [
      { key: 'data.narasi', label: 'Narasi kondisi cuaca (teks lengkap dokumen PDF)', group: 'input' },
      { key: 'data.dampak', label: 'Teks potensi dampak', group: 'input' },
      { key: 'data.input_json', label: 'Pilihan form (kecamatan, intensitas, dampak, map, …)', group: 'input' },

      { key: 'computed.is_pd', label: 'true = Peringatan Dini, false = Normal', group: 'computed' },
      { key: 'computed.level', label: 'WASPADA / SIAGA / AWAS / NORMAL (level_key = huruf kecil)', group: 'computed' },
      { key: 'computed.intensitas_text', label: 'Intensitas hujan ("Lebat – Sangat Lebat")', group: 'computed' },
      { key: 'computed.cuaca_text', label: 'Cuaca umumnya (mode Normal)', group: 'computed' },
      { key: 'computed.tgl_label', label: 'Hari & tanggal mulai (tgl_akhir_label, beda_hari bila lewat tengah malam)', group: 'computed' },
      { key: 'computed.jam_mulai', label: 'Jam mulai WITA (jam_berakhir, durasi_jam)', group: 'computed' },
      { key: 'computed.kecamatan', label: 'Array kecamatan (rincian = lokasi rinci/desa)', group: 'computed' },
      { key: 'computed.level_groups', label: 'Kecamatan per level, Awas → Waspada [{ level, key, intensitas_text, kecamatan[] }]', group: 'computed' },
      { key: 'computed.petir', label: 'Disertai kilat/petir (angin = angin kencang)', group: 'computed' },
      { key: 'computed.arah', label: 'Gerak awan { dari, kecepatan, sudut } atau null', group: 'computed' },
      { key: 'computed.narasi_manual', label: 'Narasi bila diedit manual ("" bila otomatis)', group: 'computed' },
      { key: 'computed.dampak_list', label: 'Array potensi dampak (dampak_lokasi, dampak_manual)', group: 'computed' },
      { key: 'computed.rekomendasi_list', label: 'Array teks rekomendasi', group: 'computed' },
      { key: 'computed.map', label: 'Peta SVG fokus kecamatan (utils/lewotobiMapSvg.js); mode svg | image | none', group: 'computed' },

      ...COMMON_ASSET_FIELDS,
    ],
    sampleData: {
      tgl_id: '2026-12-18',
      jam_mulai: '23.00',
      durasi_jam: 2,
      tgl_berakhir: '2026-12-19',
      jam_berakhir: '01.00',
      mode: 'PD',
      input_json: {
        kecamatan: ['Wulanggitang', 'Ile Bura', 'Titehena'],
        rincian: 'Klatanlo, Dulipali, Hokeng Jaya, Nawokote, Nobo, Nurabelen',
        intensitas: 'sedang-lebat', level: 'WASPADA', petir: true, angin: true, arah: 'Timur', kecepatan: 'perlahan',
        dampak: ['Banjir', 'Tanah Longsor', 'Jalan Licin'], dampakLokasiMode: 'same', dampakKecamatan: [],
        narasiManual: false, dampakManual: false,
        map: {
          view: null, base: null, basePath: '', fillOpacity: 1, showMap: true, showLabels: false,
          annotations: [{ type: 'arrow', x1: 121.72, y1: 8.542, x2: 121.44, y2: 8.542, color: '#DD101A' }],
        },
      },
      narasi: 'Berpotensi terjadi hujan dengan intensitas sedang – lebat yang dapat disertai kilat/petir dan angin kencang.',
      dampak: 'Banjir, Tanah Longsor dan Jalan Licin di Kec. Wulanggitang, Kec. Ile Bura dan Kec. Titehena dan sekitarnya.',
      rekomendasi_json: LEWOTOBI_SETTINGS.rekomendasiPd.map((t) => t.replace('{LEVEL}', 'WASPADA')),
      forecaster: 'Andi Wijaya, S.Tr',
      status_qc: 'QC PASS',
    },
  },
  {
    id: 'siaran-pers',
    label: 'Siaran Pers',
    description: 'Siaran pers / press release stasiun: grup Utama (biru & putih) dan grup Koran',
    tableName: 'database_siaran_pers',
    fields: [
      { key: 'data.judul', label: 'Judul (huruf kapital seperti di dokumen)', group: 'input' },
      { key: 'data.nomor', label: 'Nomor surat', group: 'input' },
      { key: 'data.isi_json', label: 'Isi form lengkap', group: 'input' },

      { key: 'computed.judul_title', label: 'Judul (wilayah_title = baris wilayah)', group: 'computed' },
      { key: 'computed.periode_label', label: 'Masa berlaku ("20 – 24 Desember 2026")', group: 'computed' },
      { key: 'computed.analisis_points', label: 'Paragraf analisis [{ text, html }] (pembuka = kalimat awal)', group: 'computed' },
      { key: 'computed.faktor', label: 'Faktor [{ nama, ket }] (dampak = teks dampak)', group: 'computed' },
      { key: 'computed.tingkat', label: 'Wilayah per tingkat, terberat dulu [{ label, warna, wilayah[], jumlah, text }]', group: 'computed' },
      { key: 'computed.intensitas', label: 'Rentang hujan keseluruhan (wilayah_ringkas, penyerta)', group: 'computed' },
      { key: 'computed.pd_points', label: 'Poin peringatan dini di dokumen (pd_manual = diedit manual)', group: 'computed' },
      { key: 'computed.bagian', label: 'Bagian tambahan [{ judul, poin[] }]', group: 'computed' },
      { key: 'computed.himbauan_list', label: 'Himbauan [{ ikon, text, slide{ text, html } }]', group: 'computed' },
      { key: 'computed.glosarium', label: 'Glosarium [{ istilah, arti }]', group: 'computed' },
      { key: 'computed.layanan', label: 'Kontak layanan 24 jam', group: 'computed' },
      { key: 'computed.cover', label: 'Foto cover (citra[] = gambar analisis)', group: 'computed' },
      { key: 'computed.peta', label: 'Peta NTT berwarna per tingkat (null bila belum ada wilayah)', group: 'computed' },

      ...COMMON_ASSET_FIELDS,
    ],
    sampleData: {
      tgl_id: '2026-12-19',
      jenis: 'SIARAN PERS',
      judul: 'POTENSI CUACA EKSTREM',
      periode_mulai: '2026-12-20',
      periode_akhir: '2026-12-24',
      nomor: 'e.B/ME.02.04/098/KKOE/XII/2026',
      isi_json: {
        wilayahJudul: 'DI WILAYAH NUSA TENGGARA TIMUR',
        analisisJudul: 'Analisis',
        analisis: ['Wilayah Nusa Tenggara Timur saat ini berada pada periode Musim Hujan. Terpantau adanya <b>Sirkulasi Siklonik</b> di selatan NTT yang membentuk daerah belokan angin (<b>shear line</b>) dan perlambatan kecepatan angin. Kondisi ini didukung aktifnya <b>Gelombang Ekuatorial Kelvin</b> serta <b>suhu muka laut</b> yang hangat sehingga meningkatkan potensi hujan sedang hingga sangat lebat yang dapat disertai petir dan angin kencang.'],
        faktor: [
          { nama: 'Sirkulasi Siklonik', ket: 'Terpantau di selatan NTT.' },
          { nama: 'Shear Line', ket: 'Daerah belokan angin yang mendukung pembentukan awan hujan.' },
          { nama: 'Gelombang Ekuatorial Kelvin', ket: 'Aktif di wilayah NTT.' },
          { nama: 'Suhu Muka Laut Hangat', ket: 'Menambah pasokan uap air pembentuk awan hujan.' },
        ],
        dampak: 'Genangan, banjir, banjir bandang, tanah longsor, dan pohon tumbang',
        pdJudul: 'Peringatan Dini',
        pdPoin: ['Waspada potensi hujan dengan intensitas <b>Lebat hingga Sangat Lebat</b> disertai petir/kilat dan angin kencang berdurasi singkat di Wilayah Manggarai Barat, Manggarai, Manggarai Timur, Ngada, Nagekeo dan Ende.', 'Waspada potensi hujan dengan intensitas <b>Sedang hingga Lebat</b> disertai petir/kilat dan angin kencang berdurasi singkat di Wilayah Kabupaten Kupang, Kota Kupang, TTS, TTU, Belu, Malaka, Rote Ndao, Sabu Raijua, Sumba Timur dan Sumba Barat.'],
        wilayah: {
          'Kabupaten Kupang': 'sedang-lebat', 'Kota Kupang': 'sedang-lebat', TTS: 'sedang-lebat', TTU: 'sedang-lebat', Belu: 'sedang-lebat',
          Malaka: 'sedang-lebat', 'Rote Ndao': 'sedang-lebat', 'Sabu Raijua': 'sedang-lebat', 'Sumba Timur': 'sedang-lebat', 'Sumba Barat': 'sedang-lebat',
          'Manggarai Barat': 'lebat-sangat-lebat', Manggarai: 'lebat-sangat-lebat', 'Manggarai Timur': 'lebat-sangat-lebat',
          Ngada: 'lebat-sangat-lebat', Nagekeo: 'lebat-sangat-lebat', Ende: 'lebat-sangat-lebat',
        },
        petir: true, angin: true, singkat: true, pdManual: false,
        bagian: [],
        himbauanJudul: 'Himbauan',
        himbauan: SIARAN_DEFAULTS.himbauan,
        glosarium: ['sirkulasi-siklonik', 'shear-line', 'kelvin', 'sst', 'hidrometeorologi']
          .map((id) => SIARAN_ISTILAH.find((x) => x.id === id)).map((x) => ({ istilah: x.nama, arti: x.arti })),
        gambar: { cover: '', citra: [] },
      },
      forecaster: 'Andi Wijaya, S.Tr',
      status_qc: 'QC PASS',
    },
  },
  {
    id: 'aerodrome',
    label: 'Aerodrome & WS Warning',
    description: 'Peringatan Cuaca Aerodrome (AD WRNG) dan Wind Shear Warning (WS WRNG)',
    tableName: 'database_aerodrome_warnings',
    fields: [
      { key: 'data.warning_type', label: 'Jenis (AD_WRNG / WS_WRNG)', group: 'input' },
      { key: 'data.seq_no', label: 'Nomor Urut', group: 'input' },
      { key: 'data.station_icao', label: 'ICAO Bandara', group: 'input' },
      { key: 'data.icao_message', label: 'Sandi ICAO', group: 'input' },
      { key: 'data.narrative_text', label: 'Narasi Peringatan', group: 'input' },
      { key: 'data.remark_trend', label: 'Remark / Trend', group: 'input' },
      { key: 'data.forecaster', label: 'Forecaster on Duty', group: 'input' },
      { key: 'data.verifikator', label: 'Verifikator', group: 'input' },
      ...COMMON_ASSET_FIELDS,
    ],
    sampleData: {
      warning_type: 'AD_WRNG',
      seq_no: 1,
      station_icao: 'WATT',
      icao_message: 'WATT AD WRNG 1 VALID 170220/170420 SFC WSPD 16KT MAX 28KT OBS AT 170220Z NC=',
      narrative_text: 'Terjadi angin kencang dengan kecepatan 16 knot maksimum 28 knot.',
      remark_trend: '2 jam ke depan tidak mengalami perubahan.',
      forecaster: 'Listy Aziza Kurnianingrum',
      verifikator: 'Ni Putu Nonik Prianti, SST.,M.Si',
      custom_images: { peta_utama: '' },
    },
  },
  {
    id: 'flight',
    label: 'Flight Document',
    description: 'Dokumentasi Meteorologi Penerbangan (TAF, METAR, SIGMET, SIGWX)',
    tableName: 'database_flight_doc',
    fields: [
      { key: 'data.tgl_id', label: 'Tanggal UTC', group: 'input' },
      { key: 'data.jam_utc', label: 'Jam UTC', group: 'input' },
      { key: 'data.flight_number', label: 'Flight Number', group: 'input' },
      { key: 'data.route_from', label: 'Rute Penerbangan', group: 'input' },
      { key: 'data.forecaster', label: 'Forecaster on Duty', group: 'input' },
      { key: 'data.shift_leader', label: 'Shift Leader', group: 'input' },
      ...COMMON_ASSET_FIELDS,
    ],
    sampleData: {
      tgl_id: '2026-12-06',
      jam_utc: '00',
      flight_number: 'JT 691, ID 6549, GA 449',
      route_from: 'KOE TO SUB/CGK/DPS/WGP',
      forecaster: 'Forecaster On Duty',
      shift_leader: 'Ni Putu Nonik Prianti, SST.,M.Si',
      custom_images: { peta_utama: '' },
    },
  },
  {
    id: 'nowcasting',
    label: 'Nowcasting (Perban 9)',
    description: 'Peringatan Dini Cuaca Ekstrem Sesaat 1-6 Jam (Perban BMKG No. 9/2022)',
    tableName: 'database_nowcasting',
    fields: [
      { key: 'data.product_mode', label: 'Jenis Produk (BARU / UPDATE)', group: 'input' },
      { key: 'data.wilayah', label: 'Wilayah (*1)', group: 'input' },
      { key: 'data.tgl_id', label: 'Tanggal (*2)', group: 'input' },
      { key: 'data.jam_buat', label: 'Jam Pembuatan (*3)', group: 'input' },
      { key: 'data.zona_waktu', label: 'Zona Waktu', group: 'input' },
      { key: 'data.fenomena', label: 'Kondisi Cuaca Ekstrem (*4)', group: 'input' },
      { key: 'data.jam_berlaku', label: 'Jam Berlaku (*5)', group: 'input' },
      { key: 'data.jam_berakhir', label: 'Jam Berakhir (*8)', group: 'input' },
      { key: 'data.unit_organisasi', label: 'Unit Organisasi (*9)', group: 'input' },
      { key: 'data.laman_resmi', label: 'Laman Resmi BMKG', group: 'input' },
      { key: 'data.narrative_wa', label: 'Narasi WhatsApp', group: 'input' },
      { key: 'data.narrative_plain', label: 'Narasi Teks Polos', group: 'input' },
      ...COMMON_ASSET_FIELDS,
    ],
    sampleData: {
      product_mode: 'UPDATE',
      wilayah: 'Nusa Tenggara Timur',
      tgl_id: '2026-12-07',
      jam_buat: '02:00',
      zona_waktu: 'WITA',
      fenomena: 'Angin Kencang',
      jam_berlaku: '02:10',
      jam_berakhir: '05:00',
      unit_organisasi: 'Prakirawan BMKG Nusa Tenggara Timur',
      laman_resmi: 'https://nowcasting.bmkg.go.id',
      custom_images: { peta_utama: '' },
    },
  },
];

function getInfographicFormById(formId) {
  return INFOGRAPHIC_FORMS.find((f) => f.id === formId) || null;
}

module.exports = {
  INFOGRAPHIC_FORMS,
  SIGNIFICANT_PHENOMENA,
  DEFAULT_STARTER_EJS,
  getInfographicFormById,
};
