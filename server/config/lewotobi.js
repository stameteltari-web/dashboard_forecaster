// Default pilihan form Informasi Cuaca Kawasan G. Lewotobi Laki-Laki.
// Daftar kecamatan & rekomendasi dapat diubah admin (Admin → Produk Dashboard → productSettings.lewotobi).
// Sumber daftar kecamatan: Wikipedia "List of districts of East Nusa Tenggara" (2026-12-18) — ejaan dapat dikoreksi admin.

const KECAMATAN_GROUPS = [
  {
    kabupaten: 'Flores Timur',
    kecamatan: [
      'Wulanggitang', 'Ile Bura', 'Titehena', 'Demon Pagong', 'Larantuka', 'Ile Mandiri', 'Lewolema',
      'Tanjung Bunga', 'Kelubagolit', 'Adonara', 'Adonara Barat', 'Adonara Tengah', 'Adonara Timur',
      'Ile Boleng', 'Witihama', 'Wotan Ulumado', 'Solor Barat', 'Solor Selatan', 'Solor Timur',
    ],
  },
  {
    kabupaten: 'Sikka',
    kecamatan: [
      'Talibura', 'Waiblama', 'Waigete', 'Doreng', 'Bola', 'Mapitara', 'Hewokloang', 'Kangae', 'Kewapante',
      'Koting', 'Lela', 'Alok', 'Alok Barat', 'Alok Timur', 'Magepanda', 'Mego', 'Nelle', 'Nita', 'Paga',
      'Palue', 'Tanawawo',
    ],
  },
  {
    kabupaten: 'Lembata',
    kecamatan: [
      'Nubatukan', 'Ile Ape', 'Ile Ape Timur', 'Lebatukan', 'Atadei', 'Wulandoni', 'Nagawutung', 'Omesuri', 'Buyasuri',
    ],
  },
];

const NEAREST = ['Wulanggitang', 'Ile Bura', 'Titehena', 'Talibura', 'Waiblama', 'Demon Pagong'];
// Kecamatan bawaan untuk mode Normal (lokasi G. Lewotobi Laki-Laki).
const NORMAL_DEFAULT = ['Wulanggitang', 'Ile Bura'];

// Intensitas → level (keterangan template PD).
const INTENSITAS = [
  { id: 'sedang-lebat', label: 'Sedang – Lebat', level: 'WASPADA' },
  { id: 'lebat-sangat-lebat', label: 'Lebat – Sangat Lebat', level: 'SIAGA' },
  { id: 'sangat-lebat-ekstrem', label: 'Sangat Lebat – Ekstrem', level: 'AWAS' },
];

const KETERANGAN_LEVEL = [
  { level: 'Waspada', text: 'Hujan Sedang – Lebat' },
  { level: 'Siaga', text: 'Hujan Lebat – Sangat Lebat' },
  { level: 'Awas', text: 'Hujan Sangat Lebat – Ekstrem' },
];

const DAMPAK = ['Banjir', 'Tanah Longsor', 'Jalan Licin', 'Pohon Tumbang', 'Banjir Lahar Hujan'];

const ARAH = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];
const KECEPATAN = ['perlahan', 'sedang', 'cepat'];

// {LEVEL} diganti WASPADA/SIAGA/AWAS sesuai intensitas.
const REKOMENDASI_NORMAL = [
  'Masyarakat dan pihak terkait agar terus mengikuti update informasi dari BMKG dan arahan/panduan dari Pemerintah Daerah setempat.',
];
const REKOMENDASI_PD = [
  'Masyarakat dihimbau untuk {LEVEL} (menjauhi bantaran sungai, menghindari beraktivitas di sekitar lereng rawan longsor, serta terus memonitor perkembangan informasi cuaca dari BMKG dan mematuhi arahan/panduan dari Pemerintah Daerah setempat).',
  'Pemerintah Daerah dan pihak terkait agar segera melakukan upaya mitigasi/pengurangan risiko bencana di lokasi berpotensi terdampak, terutama dengan menyebarluaskan peringatan dini ini ke warga masyarakat, serta dengan menutup sementara lokasi rawan tersebut di atas.',
];

// Kabupaten yang batas kecamatannya ditampilkan di peta interaktif (kabupaten lain hanya batas kab/kota).
const MAP_KECAMATAN_KAB = ['Flores Timur', 'Sikka', 'Lembata'];

// Peta interaktif: titik G. Lewotobi Laki-Laki & area tampilan bawaan [minLon, minLat, maxLon, maxLat] (± 4:3).
const MAP_VOLCANO = { name: 'G. Lewotobi Laki-Laki', lon: 122.775, lat: -8.542 };
const MAP_BBOX = [121.9, -9.05, 123.9, -7.55];

const DEFAULT_SETTINGS = {
  kecamatanGroups: KECAMATAN_GROUPS,
  mapKecamatanKab: MAP_KECAMATAN_KAB,
  nearest: NEAREST,
  normalDefault: NORMAL_DEFAULT,
  rekomendasiNormal: REKOMENDASI_NORMAL,
  rekomendasiPd: REKOMENDASI_PD,
};

module.exports = {
  DEFAULT_SETTINGS,
  INTENSITAS,
  KETERANGAN_LEVEL,
  DAMPAK,
  ARAH,
  KECEPATAN,
  MAP_VOLCANO,
  MAP_BBOX,
};
