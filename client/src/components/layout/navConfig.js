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
  Webhook,
  Image,
  Wand2,
  Share2,
  ExternalLink,
  Megaphone,
  History,
  Monitor,
  LayoutGrid,
  CalendarDays,
  Award,
  PlaneTakeoff,
  CloudRain,
} from 'lucide-react';

export const DASHBOARD_NAV = {
  id: 'dashboard',
  path: '/',
  label: 'Dashboard',
  subtitle: 'Ringkasan Operasional & Monitoring Produk Cuaca',
  icon: LayoutDashboard,
  exact: true,
};

export const PERFORMA_NAV = {
  id: 'performa',
  path: '/performa',
  label: 'Performa',
  subtitle: 'Evaluasi Kinerja & Akurasi Verifikasi TAF Forecaster',
  icon: Award,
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
    subtitle: 'Database Sandi METAR/SPECI (Otomatis 6 Jam UTC & Get Manual) + Assign Observer',
    shortSubtitle: 'METAR/SPECI',
    icon: CloudRain,
    accentColor: 'emerald',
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
    label: 'Nowcasting & Helper',
    subtitle: 'Helper: teks peringatan dini menjadi peta kecamatan NTT',
    shortSubtitle: 'HELPER PETA KECAMATAN',
    icon: Zap,
    accentColor: 'orange',
    implemented: false, // form Nowcasting tetap Under Construction; hanya tab Helper yang aktif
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
    subtitle: 'Pelaporan & Pengolahan Data Klimatologi Bulanan',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: CalendarRange,
    accentColor: 'blue',
    implemented: false,
  },
  {
    id: 'siaran-pers',
    path: '/siaran-pers',
    label: 'Siaran Pers',
    subtitle: 'Penyusunan & Publikasi Siaran Pers Cuaca',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: Newspaper,
    accentColor: 'sky',
    implemented: false,
  },
  {
    id: 'taf-validator',
    path: '/taf-validator',
    label: 'Taf Validator',
    subtitle: 'Validasi Format & Sandi Terminal Aerodrome Forecast (TAF)',
    shortSubtitle: 'VALIDASI SOP TAF 2025',
    icon: CheckSquare,
    accentColor: 'emerald',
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
    subtitle: 'Verifikasi Akurasi Prakiraan Cuaca',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: ShieldCheck,
    accentColor: 'emerald',
    implemented: false,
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
    id: 'met-report',
    path: '/met-report',
    label: 'Met Report Doc Generate',
    subtitle: 'Generator Dokumen Laporan Meteorologi',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: FileCode2,
    accentColor: 'slate',
    implemented: false,
  },
  {
    id: 'me45-get',
    path: '/me45-get',
    label: 'ME45 GET',
    subtitle: 'Pengambilan & Pengolahan Data Form ME45',
    shortSubtitle: 'UNDER CONSTRUCTION',
    icon: Database,
    accentColor: 'blue',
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

export const ALL_PRODUCTS = [...MAIN_PRODUCTS, ...OTHER_PRODUCTS];

export const OPERATIONAL_NAV = [
  DASHBOARD_NAV,
  PERFORMA_NAV,
  ...MAIN_PRODUCTS,
  ...DATABASE_NAV,
  ...OTHER_PRODUCTS,
];

export const ADMIN_NAV = [
  {
    path: '/admin/users',
    label: 'Admin Users',
    subtitle: 'Manajemen Akun & Hak Akses Pengguna',
    icon: UserCheck,
  },
  {
    path: '/admin/forecasters',
    label: 'Data Forecaster',
    subtitle: 'Daftar Petugas Prakirawan & Tanda Tangan',
    icon: Users,
  },
  {
    path: '/admin/dashboard-products',
    label: 'Produk Dashboard',
    subtitle: 'Kontrol Tampilan Prioritas & Status Produk di Dashboard',
    icon: LayoutGrid,
  },
  {
    path: '/admin/sop',
    label: 'Konfigurasi SOP',
    subtitle: 'Pengaturan Daftar Tugas Operasional per Shift',
    icon: ClipboardCheck,
  },
  {
    path: '/admin/schedules',
    label: 'Jadwal Dinas & Arsip',
    subtitle: 'Editor Matriks Jadwal Bulanan, Tukar Shift & Arsip Resmi',
    icon: CalendarDays,
  },
  {
    path: '/admin/assets',
    label: 'Atmosfer Assets',
    subtitle: 'Konfigurasi Sumber Citra Satelit, Radar & Model Carousel Dashboard',
    icon: Image,
  },
  {
    path: '/admin/auto-format',
    label: 'Auto Format Rules',
    subtitle: 'Aturan Pemformatan Teks Narasi Otomatis',
    icon: Wand2,
  },
  {
    path: '/admin/quick-links',
    label: 'Quick Access',
    subtitle: 'Pengaturan Tautan Cepat Operasional',
    icon: ExternalLink,
  },
  {
    path: '/admin/ticker',
    label: 'Manage Ticker',
    subtitle: 'Pengelolaan Teks Berjalan Informasi Operasional',
    icon: Megaphone,
  },
  {
    path: '/admin/history',
    label: 'Hapus History',
    subtitle: 'Pemeliharaan & Penghapusan Riwayat Produk',
    icon: History,
  },
  {
    path: '/admin/display',
    label: 'Display Manager',
    subtitle: 'Pengaturan Tata Letak Layar Digital Signage',
    icon: Monitor,
  },
  {
    path: '/admin/database-webhooks',
    label: 'Webhook Database',
    subtitle: 'Konfigurasi Webhook n8n & Scheduler Database TAF/METAR',
    icon: Webhook,
  },
];

export function getActiveRouteMeta(pathname) {
  const exactOp = OPERATIONAL_NAV.find((item) => item.path === pathname);
  if (exactOp) return exactOp;

  const exactAdmin = ADMIN_NAV.find((item) => item.path === pathname);
  if (exactAdmin) return exactAdmin;

  if (pathname === '/profile') {
    return {
      path: pathname,
      label: 'Profil Saya',
      subtitle: 'Pengaturan Nama, Foto Profil, Password, NIP, TTD & Motto',
    };
  }

  if (pathname.startsWith('/admin')) {
    return {
      path: pathname,
      label: 'Pengaturan Admin',
      subtitle: 'Panel Konfigurasi Sistem Portal Forecaster',
    };
  }

  return {
    path: pathname,
    label: 'Portal Forecaster BMKG',
    subtitle: 'Stasiun Meteorologi Kelas I El Tari Kupang',
  };
}
