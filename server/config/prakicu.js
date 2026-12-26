/** Prakicu Verifikator: 22 kab/kota NTT (nama form portal), lokasi prakicu (ibu kota), dan pilihan cuaca. */

// aliases: ejaan lain pada JSON/gambar prakicu dan header berkas curah hujan (dibandingkan tanpa tanda baca & huruf besar).
const WILAYAH = [
  { id: 'kota-kupang', nama: 'Kota Kupang', singkat: 'Kota Kpg', lokasi: 'Kupang', aliases: ['Kodya Kupang'] },
  { id: 'kab-kupang', nama: 'Kabupaten Kupang', singkat: 'Kab Kpg', lokasi: 'Oelamasi', aliases: ['Kab Kupang'] },
  { id: 'tts', nama: 'TTS', singkat: 'TTS', lokasi: 'Soe', aliases: ['Timor Tengah Selatan', "So'e"] },
  { id: 'ttu', nama: 'TTU', singkat: 'TTU', lokasi: 'Kefamenanu', aliases: ['Timor Tengah Utara', 'Kefa'] },
  { id: 'belu', nama: 'Belu', singkat: 'Belu', lokasi: 'Atambua', aliases: [] },
  { id: 'malaka', nama: 'Malaka', singkat: 'Malaka', lokasi: 'Betun', aliases: [] },
  { id: 'rote-ndao', nama: 'Rote Ndao', singkat: 'Rote', lokasi: "Ba'a", aliases: ['Rote'] },
  { id: 'sabu-raijua', nama: 'Sabu Raijua', singkat: 'Sabu', lokasi: 'Sabu', aliases: ['Seba'] },
  { id: 'manggarai-barat', nama: 'Manggarai Barat', singkat: 'Mabar', lokasi: 'Labuan Bajo', aliases: ['Mabar', 'Labuhan Bajo'] },
  { id: 'manggarai', nama: 'Manggarai', singkat: 'Manggarai', lokasi: 'Ruteng', aliases: [] },
  { id: 'manggarai-timur', nama: 'Manggarai Timur', singkat: 'Matim', lokasi: 'Borong', aliases: ['Matim'] },
  { id: 'ngada', nama: 'Ngada', singkat: 'Ngada', lokasi: 'Bajawa', aliases: [] },
  { id: 'nagekeo', nama: 'Nagekeo', singkat: 'Nagekeo', lokasi: 'Mbay', aliases: ['Nage Keo'] },
  { id: 'ende', nama: 'Ende', singkat: 'Ende', lokasi: 'Ende', aliases: [] },
  { id: 'sikka', nama: 'Sikka', singkat: 'Sikka', lokasi: 'Maumere', aliases: [] },
  { id: 'flores-timur', nama: 'Flores Timur', singkat: 'Flotim', lokasi: 'Larantuka', aliases: ['Flotim'] },
  { id: 'lembata', nama: 'Lembata', singkat: 'Lembata', lokasi: 'Lewoleba', aliases: [] },
  { id: 'alor', nama: 'Alor', singkat: 'Alor', lokasi: 'Alor', aliases: ['Kalabahi'] },
  { id: 'sumba-timur', nama: 'Sumba Timur', singkat: 'Sumtim', lokasi: 'Waingapu', aliases: ['Sumtim'] },
  { id: 'sumba-tengah', nama: 'Sumba Tengah', singkat: 'Sumteng', lokasi: 'Waibakul', aliases: ['Sumteng'] },
  { id: 'sumba-barat', nama: 'Sumba Barat', singkat: 'Sumbar', lokasi: 'Waikabubak', aliases: [] },
  { id: 'sumba-barat-daya', nama: 'Sumba Barat Daya', singkat: 'SBD', lokasi: 'Tambolaka', aliases: ['SBD'] },
];

const PERIODE = [
  { id: 'pagi', label: 'Pagi' },
  { id: 'siang', label: 'Siang' },
  { id: 'malam', label: 'Malam' },
  { id: 'dini', label: 'Dini Hari' },
];

const CUACA = [
  'Cerah', 'Cerah Berawan', 'Berawan', 'Berawan Tebal', 'Udara Kabur', 'Kabut/Asap', 'Petir',
  'Hujan Ringan', 'Hujan Sedang', 'Hujan Lebat', 'Hujan Sangat Lebat', 'Hujan Petir',
];
const CUACA_ALIASES = { kabut: 'Kabut/Asap', asap: 'Kabut/Asap', kabur: 'Udara Kabur', 'hujan disertai petir': 'Hujan Petir' };

module.exports = { WILAYAH, PERIODE, CUACA, CUACA_ALIASES };
