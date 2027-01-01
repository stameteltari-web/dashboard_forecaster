// Pilihan dan teks bawaan form Siaran Pers. Susunan dan himbauan mengikuti siaran pers stasiun 2025–2026.

const JENIS = ['SIARAN PERS', 'PRESS RELEASE'];

// Urut dari yang paling ringan. teks = penulisan di dokumen.
const TINGKAT = [
  { id: 'sedang-lebat', label: 'Sedang – Lebat', teks: 'Sedang hingga Lebat', dari: 1, sampai: 2, warna: '#FAC016' },
  { id: 'sedang-sangat-lebat', label: 'Sedang – Sangat Lebat', teks: 'Sedang hingga Sangat Lebat', dari: 1, sampai: 3, warna: '#F9A066' },
  { id: 'lebat-sangat-lebat', label: 'Lebat – Sangat Lebat', teks: 'Lebat hingga Sangat Lebat', dari: 2, sampai: 3, warna: '#F36821' },
  { id: 'sangat-lebat-ekstrem', label: 'Sangat Lebat – Ekstrem', teks: 'Sangat Lebat hingga Ekstrem', dari: 3, sampai: 4, warna: '#DD101A' },
];

const TTD_MODE = [
  { id: 'tte', label: 'TTE e-office' },
  { id: 'basah', label: 'TTD + cap' },
  { id: 'kosong', label: 'Dikosongkan' },
];

const IKON = [
  { id: 'tenang', label: 'Tetap tenang' },
  { id: 'perjalanan', label: 'Perjalanan & aktivitas luar' },
  { id: 'longsor', label: 'Longsor & banjir bandang' },
  { id: 'banjir', label: 'Banjir & genangan' },
  { id: 'gunung', label: 'Lahar hujan gunung api' },
  { id: 'petir', label: 'Petir' },
  { id: 'angin', label: 'Angin kencang & pohon tumbang' },
  { id: 'laut', label: 'Gelombang & pelayaran' },
  { id: 'panas', label: 'Cuaca panas' },
  { id: 'pantau', label: 'Pantau info BMKG' },
  { id: 'koordinasi', label: 'Koordinasi daerah' },
];

// pola: kata kunci di teks Analisis. faktor: true = bisa menjadi kartu faktor di infografis.
// Urutan = prioritas; "Siklon Tropis" tidak dihitung bila kemunculannya bagian dari "Bibit Siklon Tropis".
const ISTILAH = [
  { id: 'bibit-siklon', nama: 'Bibit Siklon Tropis', faktor: true, pola: ['bibit siklon tropis', 'bibit siklon'],
    ket: 'Mendukung pembentukan daerah pertemuan dan belokan angin.', arti: 'Pusat tekanan rendah di laut hangat yang berpotensi berkembang menjadi siklon tropis.' },
  { id: 'siklon', nama: 'Siklon Tropis', faktor: true, pola: ['siklon tropis'],
    ket: 'Memengaruhi pola angin dan pertumbuhan awan hujan.', arti: 'Badai dengan angin berputar kencang yang terbentuk di atas laut hangat dan dapat memengaruhi cuaca hingga jauh dari pusatnya.' },
  { id: 'sirkulasi-siklonik', nama: 'Sirkulasi Siklonik', faktor: true, pola: ['sirkulasi siklonik'],
    ket: 'Membentuk belokan dan pertemuan angin.', arti: 'Pola angin berputar di sekitar daerah tekanan rendah yang dapat memicu pertumbuhan awan hujan.' },
  { id: 'shear-line', nama: 'Shear Line', faktor: true, pola: ['shear line', 'shearline', 'belokan angin'],
    ket: 'Daerah belokan angin yang mendukung pembentukan awan hujan.', arti: 'Daerah pembelokan atau perubahan arah angin yang mendukung pembentukan awan hujan.' },
  { id: 'konvergensi', nama: 'Konvergensi', faktor: true, pola: ['konvergensi', 'perlambatan kecepatan angin', 'perlambatan angin'],
    ket: 'Daerah perlambatan kecepatan angin di sekitar NTT.', arti: 'Daerah berkumpul atau melambatnya angin sehingga udara terangkat dan membentuk awan hujan.' },
  { id: 'konfluensi', nama: 'Konfluensi', faktor: true, pola: ['konfluensi', 'pertemuan angin'],
    ket: 'Daerah pertemuan angin di sekitar NTT.', arti: 'Daerah pertemuan aliran angin dari arah berbeda yang dapat mendukung pertumbuhan awan.' },
  { id: 'monsun-asia', nama: 'Monsun Asia', faktor: true, pola: ['monsun asia'],
    ket: 'Membawa massa udara lembap ke wilayah NTT.', arti: 'Angin musiman dari Asia yang membawa udara lembap dan umumnya berkaitan dengan musim hujan di Indonesia.' },
  { id: 'monsun-australia', nama: 'Monsun Australia', faktor: true, pola: ['monsun australia'],
    ket: 'Membawa massa udara kering ke wilayah NTT.', arti: 'Angin musiman dari Australia yang membawa udara kering dan umumnya berkaitan dengan musim kemarau di NTT.' },
  { id: 'mjo', nama: 'Madden-Julian Oscillation (MJO)', faktor: true, pola: ['madden julian oscillation', 'mjo'],
    ket: 'Meningkatkan peluang pertumbuhan awan hujan.', arti: 'Gangguan cuaca berskala besar di sekitar ekuator yang bergerak ke timur dan dapat meningkatkan curah hujan di wilayah yang dilaluinya.' },
  { id: 'kelvin', nama: 'Gelombang Ekuatorial Kelvin', faktor: true, pola: ['kelvin'],
    ket: 'Aktif di wilayah NTT.', arti: 'Gelombang atmosfer di sekitar ekuator yang merambat ke timur dan meningkatkan peluang hujan di wilayah yang dilaluinya.' },
  { id: 'rossby', nama: 'Gelombang Ekuatorial Rossby', faktor: true, pola: ['rossby'],
    ket: 'Aktif di wilayah NTT.', arti: 'Gelombang atmosfer di sekitar ekuator yang merambat ke barat dan dapat meningkatkan peluang hujan di wilayah yang dilaluinya.' },
  { id: 'sst', nama: 'Suhu Muka Laut Hangat', faktor: true, pola: ['suhu muka laut'],
    ket: 'Menambah pasokan uap air pembentuk awan hujan.', arti: 'Laut yang lebih hangat menambah penguapan sehingga pasokan uap air pembentuk awan hujan meningkat.' },
  { id: 'la-nina', nama: 'La Nina', faktor: true, pola: ['la nina'],
    ket: 'Mendukung peningkatan curah hujan di Indonesia.', arti: 'Pendinginan suhu muka laut di Pasifik ekuator bagian tengah dan timur yang umumnya meningkatkan curah hujan di Indonesia.' },
  { id: 'el-nino', nama: 'El Nino', faktor: true, pola: ['el nino'],
    ket: 'Mendukung berkurangnya curah hujan di Indonesia.', arti: 'Pemanasan suhu muka laut di Pasifik ekuator bagian tengah dan timur yang umumnya mengurangi curah hujan di Indonesia.' },
  { id: 'kelembapan', nama: 'Kelembapan Udara Tinggi', faktor: true, pola: ['kelembapan udara', 'kelembaban udara'],
    ket: 'Mendukung pertumbuhan awan hujan.', arti: 'Kandungan uap air yang tinggi di udara, yang mendukung pertumbuhan awan hujan.' },
  { id: 'pancaroba', nama: 'Pancaroba', faktor: false, pola: ['pancaroba'], arti: 'Masa peralihan antara musim hujan dan musim kemarau.' },
  { id: 'hidrometeorologi', nama: 'Bencana Hidrometeorologi', faktor: false, pola: ['hidrometeorologi'],
    arti: 'Bencana yang dipicu cuaca dan air, seperti banjir, banjir bandang, tanah longsor, dan angin kencang.' },
  { id: 'lahar', nama: 'Banjir Lahar Hujan', faktor: false, pola: ['lahar hujan'],
    arti: 'Aliran material gunung api yang terbawa air saat hujan lebat.' },
];

const DEFAULTS = {
  judul: 'POTENSI CUACA EKSTREM',
  wilayahJudul: 'DI WILAYAH NUSA TENGGARA TIMUR',
  analisisJudul: 'Analisis',
  pdJudul: 'Peringatan Dini',
  himbauanJudul: 'Himbauan',
  nomorDepan: 'e.B/ME.02.04',
  nomorUnit: 'KKOE',
  penutup: 'Demikian disampaikan untuk menjadi perhatian dan kesiapsiagaan kita bersama.',
  // ringkas = teks pendek untuk infografis; kosong = memakai teks dokumen.
  himbauan: [
    { ikon: 'tenang', ringkas: 'Tetap tenang, tetapi tingkatkan kewaspadaan terhadap potensi bencana hidrometeorologi.', html: 'Masyarakat dihimbau agar tidak panik namun tetap meningkatkan kewaspadaan terhadap potensi dampak <b>Bencana Hidrometeorologi</b> akibat <b>Cuaca Ekstrem</b>.' },
    { ikon: 'perjalanan', ringkas: 'Lebih berhati-hati dalam merencanakan perjalanan darat, laut, dan udara serta kegiatan luar ruangan.', html: 'Lebih berhati-hati dalam merencanakan aktivitas, terutama perjalanan darat, laut dan udara, serta kegiatan luar ruangan seperti ibadah dan wisata.' },
    { ikon: 'longsor', ringkas: 'Waspada tanah longsor dan banjir bandang di daerah curam, bergunung, dan tebing.', html: 'Khusus untuk daerah bertopografi curam/bergunung/tebing patut waspada akan potensi <b>Tanah Longsor</b> dan <b>Banjir Bandang</b> pada saat terjadi hujan lebat dalam durasi yang panjang.' },
    { ikon: 'gunung', ringkas: 'Waspada banjir lahar hujan di sekitar Gunung Lewotobi Laki-Laki, Flores Timur.', html: 'Waspada potensi <b>Banjir Lahar Hujan</b> di sekitar Gunung Berapi Lewotobi Laki-Laki di wilayah Flores Timur.' },
    { ikon: 'pantau', ringkas: 'Pantau terus informasi cuaca dan peringatan dini resmi BMKG. Kepala Daerah dihimbau berkoordinasi dengan BPBD dan TNI/POLRI.', html: 'Mengingat cuaca bersifat dinamis, masyarakat diharapkan untuk terus memantau informasi cuaca terkini dan Peringatan Dini Cuaca Ekstrem dari Stasiun Meteorologi Kelas I El Tari Kupang melalui layanan informasi cuaca 24 jam 7 hari di <b>(0380) 881613</b>; WhatsApp: <b>0811-3940-4264</b> atau dapat langsung mengakses aplikasi iOS dan Android <b>InfoBMKG</b> dan media sosial <b>@infobmkgeltari</b>. Para Kepala Daerah dihimbau untuk dapat berkoordinasi dengan BPBD dan TNI/POLRI setempat dan terus mengikuti informasi yang disampaikan oleh BMKG.' },
  ],
};

const LAYANAN = { telepon: '(0380) 881613', whatsapp: '0811-3940-4264', aplikasi: 'InfoBMKG (iOS & Android)', sosmed: '@infobmkgeltari' };

module.exports = { JENIS, TINGKAT, TTD_MODE, IKON, ISTILAH, DEFAULTS, LAYANAN };
