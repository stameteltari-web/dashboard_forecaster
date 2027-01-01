import {
  LayoutDashboard,
  AlertTriangle,
  CloudSun,
  Plane,
  RadioTower,
  FileText,
  Zap,
  Mountain,
  Flame,
  CalendarRange,
  Newspaper,
  CheckSquare,
  BarChart3,
  ClipboardCheck,
  ShieldCheck,
  FileSpreadsheet,
  Database,
  ScrollText,
  UserCheck,
  Users,
  FileCode2,
  MessageSquareCode,
  Webhook,
  Image,
  Wand2,
  Share2,
  ExternalLink,
  Megaphone,
  History,
  Monitor,
  LayoutGrid,
  Layers,
  CalendarDays,
  Award,
  PlaneTakeoff,
  CloudRain,
  MapPinned,
  DownloadCloud,
  BookOpen,
  Globe,
} from 'lucide-react';

export const DASHBOARD_NAV = {
  id: 'dashboard',
  path: '/',
  label: 'Dashboard',
  subtitle: 'Ringkasan Operasional & Monitoring Produk Cuaca',
  icon: LayoutDashboard,
  exact: true,
};

/** Panduan pemakaian; publik, tampil juga untuk yang belum login. Tanpa `exact` agar aktif di /tutorial/<panduan>. */
export const TUTORIAL_NAV = {
  id: 'tutorial',
  path: '/tutorial',
  label: 'Tutorial',
  subtitle: 'Panduan Pemakaian Portal',
  icon: BookOpen,
};

export const PERFORMA_NAV = {
  id: 'performa',
  path: '/performa',
  label: 'Performa',
  subtitle: 'Evaluasi Kinerja & Akurasi Verifikasi TAF Forecaster',
  icon: Award,
  exact: true,
};

/** BMKGSatu (bmkgsatu.bmkg.go.id) di dalam portal; loginnya milik BMKGSatu. */
export const BMKGSATU_NAV = {
  id: 'bmkgsatu',
  path: '/bmkgsatu',
  label: 'BMKGSatu',
  subtitle: 'BMKGSatu di dalam Portal & Bahan Isian TAF/METAR',
  icon: Globe,
  exact: true,
};

export const DATABASE_NAV = [
  {
    id: 'database-taf',
    path: '/database/taf',
    label: 'Data TAF',
    subtitle: 'Database Sandi TAF (Otomatis n8n & Input Manual) + Assign Forecaster',
    shortSubtitle: 'TAFOR',
    icon: PlaneTakeoff,
    accentColor: 'sky',
    implemented: true,
  },
  {
    id: 'database-metar',
    path: '/database/metar',
    label: 'Data METAR',
    subtitle: 'Database Sandi METAR/SPECI (Otomatis tiap 30 Menit & Get Manual) + Assign Observer',
    shortSubtitle: 'METAR/SPECI',
    icon: CloudRain,
    accentColor: 'emerald',
    implemented: true,
  },
  {
    id: 'database-met-report',
    path: '/database/met-report',
    label: 'Data Met Report',
    subtitle: 'MET REPORT / SPECIAL REPORT tersimpan dan PDF gabungan',
    shortSubtitle: 'MET/SPECIAL REPORT',
    icon: FileCode2,
    accentColor: 'sky',
    implemented: true,
  },
];

export const MAIN_PRODUCTS = [
  {
    id: 'harian',
    path: '/harian',
    label: 'Peringatan Dini Harian',
    subtitle: 'Penyusunan Peringatan Dini Cuaca Wilayah NTT (3 Hari)',
    shortSubtitle: 'DAILY',
    icon: AlertTriangle,
    accentColor: 'emerald',
    implemented: true,
  },
  {
    id: 'mingguan',
    path: '/mingguan',
    label: 'Prospek Mingguan',
    subtitle: 'Prakiraan & Prospek Cuaca Mingguan Wilayah NTT',
    shortSubtitle: 'SEL / JUM',
    icon: CloudSun,
    accentColor: 'blue',
    implemented: true,
  },
  {
    id: 'bandara',
    path: '/bandara',
    label: 'Peringatan Bandara',
    subtitle: 'Prakiraan & Peringatan Cuaca Bandara El Tari Kupang',
    shortSubtitle: 'BESOK (H+1)',
    icon: Plane,
    accentColor: 'sky',
    implemented: true,
  },
  // Sementara di-hide dari produk utama
  // {
  //   id: 'jadwal-dinas',
  //   path: '/jadwal-dinas',
  //   label: 'Jadwal Dinas & Tukar Shift',
  //   subtitle: 'Jadwal Dinas Operasional, SOP Shift & Pengajuan Tukar Dinas',
  //   shortSubtitle: 'SHIFT WITA',
  //   icon: CalendarDays,
  //   accentColor: 'blue',
  //   implemented: true,
  // },
  {
    id: 'aerodrome',
    path: '/aerodrome',
    label: 'Aerodrome Warning',
    subtitle: 'Pembuatan, Penyebaran, Pembatalan & Pengakhiran AD & WS WRNG',
    shortSubtitle: 'AD & WS WRNG',
    icon: RadioTower,
    accentColor: 'orange',
    implemented: true,
  },
  {
    id: 'lewotobi',
    path: '/lewotobi',
    label: 'Info Cuaca Lewotobi',
    subtitle: 'Informasi Cuaca Kawasan G. Lewotobi Laki-Laki · Pemutakhiran 1–3 jam',
    shortSubtitle: 'NORMAL / PD',
    icon: Mountain,
    accentColor: 'orange',
    implemented: true,
  },
  {
    id: 'flight',
    path: '/flight-doc',
    label: 'Flight Document',
    subtitle: 'Modul Dokumentasi Penerbangan',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: FileText,
    accentColor: 'slate',
    implemented: false,
  },
  {
    id: 'nowcasting',
    path: '/nowcasting',
    label: 'Nowcasting',
    subtitle: 'Peringatan Dini Cuaca Ekstrem Sesaat (Perban No. 9 Tahun 2022)',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: Zap,
    accentColor: 'orange',
    implemented: false, // Helper Nowcasting ada di TOOLS_NAV
  },
];

export const OTHER_PRODUCTS = [
  {
    id: 'kemudahan-kebakaran',
    path: '/kemudahan-kebakaran',
    label: 'Prakiraan Kemudahan Kebakaran',
    subtitle: 'Prakiraan Tingkat Kemudahan Terjadi Kebakaran Hutan & Lahan',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: Flame,
    accentColor: 'orange',
    implemented: false,
  },
  {
    id: 'climat',
    path: '/climat',
    label: 'CLIMAT',
    subtitle: 'Sandi Data Iklim Bulanan dari BMKGSoft',
    shortSubtitle: 'BULANAN',
    icon: CalendarRange,
    accentColor: 'blue',
    implemented: true,
  },
  {
    id: 'siaran-pers',
    path: '/siaran-pers',
    label: 'Siaran Pers',
    subtitle: 'Dokumen & Infografis Siaran Pers Cuaca',
    shortSubtitle: 'PDF & INFOGRAFIS',
    icon: Newspaper,
    accentColor: 'sky',
    implemented: true,
  },
  {
    id: 'taf-verification',
    path: '/taf-verification',
    label: 'Taf Verification',
    subtitle: 'Verifikasi Akurasi Prakiraan TAF terhadap METAR (SOP/024/DM/X/2025)',
    shortSubtitle: 'SOP 024/2025',
    icon: BarChart3,
    accentColor: 'blue',
    implemented: true,
  },
  {
    id: 'prakicu-verifikator',
    path: '/prakicu-verifikator',
    label: 'Prakicu Verifikator',
    subtitle: 'Verifikasi Prakiraan Hujan Harian 22 Kab/Kota terhadap Curah Hujan',
    shortSubtitle: '22 KAB/KOTA',
    icon: ShieldCheck,
    accentColor: 'emerald',
    implemented: true,
  },
  {
    id: 'acs',
    path: '/acs',
    label: 'ACS',
    subtitle: 'Aviation Climatological Summary',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: FileSpreadsheet,
    accentColor: 'sky',
    implemented: false,
  },
  {
    id: 'metar-auto-log',
    path: '/metar-auto-log',
    label: 'METAR AUTO LOG',
    subtitle: 'Pencatatan & Monitoring Otomatis Sandi METAR',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: ScrollText,
    accentColor: 'slate',
    implemented: false,
  },
];

/**
 * Alat bantu (tanpa QC, arsip, atau sosmed). Semua tampil di kartu Tools dashboard; yang belum `implemented` lebih redup;
 * isi modalnya didaftarkan di components/dashboard/ToolsCard.jsx.
 */
export const TOOLS_NAV = [
  {
    id: 'nowcasting-helper',
    path: '/helper-nowcasting',
    label: 'Helper Nowcasting',
    subtitle: 'Teks peringatan dini menjadi peta kecamatan NTT',
    shortSubtitle: 'Teks peringatan → peta',
    icon: MapPinned,
    accentColor: 'orange',
    implemented: true,
  },
  {
    id: 'taf-validator',
    path: '/taf-validator',
    label: 'TAF Validator',
    subtitle: 'Validasi sandi TAF sesuai SOP TAF BMKG 2025 sebelum dikirim',
    shortSubtitle: 'Cek sandi SOP 2025',
    icon: CheckSquare,
    accentColor: 'emerald',
    implemented: true,
  },
  {
    id: 'metar-validator',
    path: '/metar-validator',
    label: 'METAR Validator',
    subtitle: 'Validasi sandi METAR/SPECI sesuai Perdeputi BMKG 1/2017 sebelum dikirim',
    shortSubtitle: 'Cek sandi METAR/SPECI',
    icon: CloudRain,
    accentColor: 'sky',
    implemented: true,
  },
  {
    id: 'get-wxrev',
    path: '/get-wxrev',
    label: 'Get Wxrev',
    subtitle: 'WXREV stasiun se-NTT dan stasiun yang belum mengirim',
    shortSubtitle: 'WXREV se-NTT',
    icon: DownloadCloud,
    accentColor: 'blue',
    implemented: true,
  },
  {
    id: 'me45-get',
    path: '/me45-get',
    label: 'GenME45',
    subtitle: 'Formulir ME45 satu hari dari sandi synop',
    shortSubtitle: 'Synop ke form ME45',
    icon: Database,
    accentColor: 'blue',
    implemented: true,
  },
  {
    id: 'met-report',
    path: '/met-report',
    label: 'Met Report Generator',
    tileLabel: 'Met Report', // label pendek di kartu Tools
    subtitle: 'Dokumen PDF MET REPORT / SPECIAL REPORT dari teks laporan petugas',
    shortSubtitle: 'Dokumen dari teks laporan',
    icon: FileCode2,
    accentColor: 'blue',
    implemented: true,
  },
  {
    id: 'met-report-teks',
    path: '/met-report-teks',
    label: 'Met Report Teks',
    subtitle: 'Teks MET REPORT siap kirim ke WhatsApp, input manual atau bantuan METAR',
    shortSubtitle: 'Teks MET REPORT untuk WhatsApp',
    icon: MessageSquareCode,
    accentColor: 'blue',
    implemented: true,
  },
  {
    id: 'metar-doc',
    path: '/metar-doc',
    label: 'Metar Doc Generator',
    tileLabel: 'Metar Doc', // label pendek di kartu Tools
    subtitle: 'Arsip METAR & SPECI per observer',
    shortSubtitle: 'Arsip METAR per observer',
    icon: FileText,
    accentColor: 'blue',
    implemented: true,
  },
];

export const ALL_PRODUCTS = [...MAIN_PRODUCTS, ...OTHER_PRODUCTS];

const startWith = (items, ids) => [
  ...ids.map((id) => items.find((i) => i.id === id)),
  ...items.filter((i) => !ids.includes(i.id)),
];
const OBSERVER_TOOLS = startWith(TOOLS_NAV, ['metar-validator', 'met-report-teks', 'met-report', 'metar-doc', 'me45-get']);
const OBSERVER_DATABASE = startWith(DATABASE_NAV, ['database-metar', 'database-met-report']);

/** Isi menu sama di kedua dashboard; di mode Observer alat dan data observasi didahulukan. */
export const toolsFor = (isObserver) => (isObserver ? OBSERVER_TOOLS : TOOLS_NAV);
export const databaseFor = (isObserver) => (isObserver ? OBSERVER_DATABASE : DATABASE_NAV);

export const OPERATIONAL_NAV = [
  DASHBOARD_NAV,
  TUTORIAL_NAV,
  PERFORMA_NAV,
  BMKGSATU_NAV,
  ...MAIN_PRODUCTS,
  ...DATABASE_NAV,
  ...TOOLS_NAV,
  ...OTHER_PRODUCTS,
];

/** Pintu masuk panel admin di sidebar operasional. */
export const ADMIN_HOME_NAV = {
  path: '/admin',
  label: 'Panel Admin',
  subtitle: 'Pengaturan portal',
  icon: ShieldCheck,
};

export const ADMIN_SUMMARY_NAV = {
  path: '/admin',
  label: 'Ringkasan',
  subtitle: 'Hal yang perlu ditindak, kesehatan sistem, dan aktivitas terakhir',
  icon: LayoutDashboard,
  exact: true,
};

/**
 * Menu panel admin per kelompok; juga sumber judul halaman admin (AdminLayout).
 * superadminOnly: hanya tampil untuk superadmin. hidden: tidak tampil di menu.
 */
export const ADMIN_NAV_GROUPS = [
  {
    title: 'Pengguna',
    items: [
      {
        path: '/admin/users',
        label: 'Akun Pengguna',
        subtitle: 'Akun, password, dan hak akses pengguna portal',
        icon: UserCheck,
      },
      {
        path: '/admin/forecasters',
        label: 'Data Forecaster & TTD',
        subtitle: 'Nama, NIP, dan tanda tangan untuk dokumen',
        icon: Users,
      },
      {
        path: '/admin/schedules',
        label: 'Jadwal Dinas',
        subtitle: 'Matriks jadwal bulanan, tukar shift, dan arsip resmi',
        icon: CalendarDays,
      },
    ],
  },
  {
    title: 'Produk & Konten',
    items: [
      {
        path: '/admin/dashboard-products',
        label: 'Produk Dashboard',
        subtitle: 'Produk yang tampil di dashboard dan pengaturan tiap form',
        icon: LayoutGrid,
      },
      {
        path: '/admin/infographics',
        label: 'Infografis',
        subtitle: 'Slide infografis, grup, dan grup event',
        icon: Layers,
      },
      {
        path: '/admin/templates',
        label: 'Template Narasi',
        subtitle: 'Paragraf siap pakai untuk form produk',
        icon: FileText,
      },
      {
        path: '/admin/sop',
        label: 'SOP Dinas',
        subtitle: 'Daftar tugas operasional per shift',
        icon: ClipboardCheck,
      },
      {
        path: '/admin/auto-format',
        label: 'Format Teks Otomatis',
        subtitle: 'Kata yang otomatis ditebalkan, dimiringkan, atau digarisbawahi',
        icon: Wand2,
      },
    ],
  },
  {
    title: 'Tampilan',
    items: [
      {
        path: '/admin/assets',
        label: 'Citra Atmosfer',
        subtitle: 'Sumber citra satelit, radar, dan model di carousel dashboard',
        icon: Image,
      },
      {
        path: '/admin/quick-links',
        label: 'Tautan Cepat',
        subtitle: 'Tautan operasional di dashboard',
        icon: ExternalLink,
      },
      {
        path: '/admin/ticker',
        label: 'Teks Berjalan',
        subtitle: 'Pesan informasi di bagian atas portal',
        icon: Megaphone,
      },
      {
        path: '/admin/display',
        label: 'Layar Display',
        subtitle: 'Tema, tata letak, dan widget layar signage',
        icon: Monitor,
      },
    ],
  },
  {
    title: 'Sistem',
    items: [
      {
        path: '/admin/database-webhooks',
        label: 'Webhook TAF & METAR',
        subtitle: 'Alamat n8n dan jadwal sinkronisasi TAF/METAR',
        icon: Database,
      },
      {
        path: '/admin/webhooks',
        label: 'Webhook Umum',
        subtitle: 'Webhook n8n dan WhatsApp, serta pengaturan Flight Document',
        icon: Webhook,
        superadminOnly: true,
      },
      {
        path: '/admin/history',
        label: 'Riwayat Produk',
        subtitle: 'Ubah status atau hapus riwayat produk',
        icon: History,
      },
      {
        path: '/admin/audit-log',
        label: 'Audit Log',
        subtitle: 'Catatan siapa melakukan apa dan kapan',
        icon: ScrollText,
      },
      {
        path: '/admin/sosmed',
        label: 'Slide Sosmed (alur lama)',
        subtitle: 'Slide wajib dan bawaan untuk alur sosmed lama',
        icon: Share2,
        // Hanya untuk alur sosmed lama yang tidak dipakai UI; tetap bisa dibuka lewat URL.
        hidden: true,
      },
    ],
  },
];

export const ADMIN_NAV = ADMIN_NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.title })));

export function getActiveRouteMeta(pathname) {
  const exactOp = OPERATIONAL_NAV.find((item) => item.path === pathname);
  if (exactOp) return exactOp;
  if (pathname.startsWith(`${TUTORIAL_NAV.path}/`)) return TUTORIAL_NAV;

  if (pathname === ADMIN_SUMMARY_NAV.path) return ADMIN_SUMMARY_NAV;

  const exactAdmin = ADMIN_NAV.find((item) => item.path === pathname);
  if (exactAdmin) return exactAdmin;

  if (pathname === '/profile') {
    return {
      path: pathname,
      label: 'Profil Saya',
      subtitle: 'Performa, Jadwal & Tukar Dinas, Aktivitas, dan Pengaturan Akun',
    };
  }

  if (pathname.startsWith('/admin')) {
    return {
      path: pathname,
      label: 'Pengaturan Admin',
      subtitle: 'Panel Konfigurasi Sistem Portal Operasional',
    };
  }

  return {
    path: pathname,
    label: 'Portal Operasional BMKG',
    subtitle: 'Stasiun Meteorologi Kelas I El Tari Kupang',
  };
}
