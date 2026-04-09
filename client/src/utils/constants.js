// NTT Region Map
export const nttMap = {
  "P. Timor": ["Kabupaten Kupang", "Kota Kupang", "TTS", "TTU", "Belu", "Malaka"],
  "Lainnya": ["Rote Ndao", "Sabu Raijua"],
  "Flores": ["Manggarai Barat", "Manggarai", "Manggarai Timur", "Ngada", "Nagekeo", "Ende", "Sikka", "Flores Timur", "Lembata", "Alor"],
  "P. Sumba": ["Sumba Timur", "Sumba Tengah", "Sumba Barat", "Sumba Barat Daya"]
};

export const warningCats = [
  { id: "waspada", label: "WASPADA (Hujan Sedang-Lebat)", color: "yellow-600" },
  { id: "siaga", label: "SIAGA (Hujan Lebat-Sangat Lebat)", color: "orange-600" },
  { id: "awas", label: "AWAS (Hujan Sangat Lebat-Ekstrem)", color: "red-600" },
  { id: "angin", label: "ANGIN KENCANG", color: "indigo-600" }
];

export const islandGroups = [
  { label: "Pulau Timor", id: "PTimor" },
  { label: "Pulau Rote", id: "PRote" },
  { label: "Pulau Sabu", id: "PSabu" },
  { label: "Pulau Flores", id: "PFlores" },
  { label: "Adonara-Lembata", id: "PAdsole" },
  { label: "Alor & Pantar", id: "PAlpan" },
  { label: "Pulau Sumba", id: "PSumba" }
];

export const weatherWeights = [
  "Cerah", "Cerah Berawan", "Berawan", "Berawan Tebal",
  "Kabut", "Kabur", "Hujan Ringan", "Hujan Sedang",
  "Hujan Lebat", "Hujan Petir"
];

export const rainOptions = [
  "Hujan Ringan", "Hujan Sedang", "Hujan Lebat", "Hujan Sangat Lebat", "Hujan Ekstrem"
];

export const NAV_ITEMS = [
  { path: '/', label: 'Dashboard Monitoring', icon: 'fa-chart-line', active: true },
  { path: '/harian', label: 'Peringatan Dini Harian', icon: 'fa-cloud-bolt', active: true },
  { path: '/mingguan', label: 'Prospek Cuaca Mingguan', icon: 'fa-calendar-week', active: true },
  { path: '/bandara', label: 'Prakiraan Cuaca Bandara', icon: 'fa-plane', active: false },
  { path: '/aerodrome', label: 'Aerodrome Warning', icon: 'fa-tower-broadcast', active: false },
  { path: '/flight-doc', label: 'Flight Document', icon: 'fa-file-alt', active: false },
];
