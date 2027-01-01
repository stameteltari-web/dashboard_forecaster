# Project Overview — Portal Forecaster (Dashboard Forecaster)

> Dokumen ini disusun dari audit source code pada 2026-12-10 (commit `12d46ca` + perubahan working tree yang belum di-commit).
> Label: **[FAKTA]** = terverifikasi di kode, **[ASUMSI]** = inferensi wajar, **[BELUM DIKETAHUI]** = tidak dapat diverifikasi dari repo.

## 1. Identitas

| Item | Nilai |
|---|---|
| Nama paket backend | `portal-forecaster-server` — "Backend API for Portal Forecaster BMKG El Tari" **[FAKTA]** (`server/package.json`) |
| Pengguna | Petugas operasional Stasiun Meteorologi El Tari Kupang (BMKG), wilayah NTT **[FAKTA]** (teks UI & template) |
| Bahasa UI / pesan error | Bahasa Indonesia **[FAKTA]** |
| Zona waktu operasional | WITA (UTC+8) untuk shift, UTC untuk produk penerbangan (TAF/METAR/aerodrome) **[FAKTA]** |

Nama resmi: **Stasiun Meteorologi Kelas I El Tari Kupang** (dikonfirmasi pemilik project, 2026-12-11). Teks "Kelas II" di `navConfig.js` dan `server/config/infographicForms.js` sudah dikoreksi. Sisa: motto satu akun di data migration `013` masih menyebut "Kelas II" (data, bisa diubah lewat halaman Profil). Sejak 2026-12-31 nama yang tampil di layar adalah **Portal Operasional**, karena dipakai forecaster, observer, dan petugas lain.

## 2. Tujuan sistem

Portal internal untuk **produksi, QC, arsip, dan distribusi produk informasi cuaca**, menggantikan alur lama berbasis Google Apps Script (banyak komentar `replaces GAS ...` di route) **[FAKTA]**:

- Peringatan Dini Harian (3 hari) — `/harian`
- Prospek Mingguan — `/mingguan`
- Peringatan Cuaca Bandara (H+1) — `/bandara`
- Aerodrome Warning & Wind Shear Warning (AD/WS WRNG) — `/aerodrome`
- Flight Document (dokumen penerbangan TAF/METAR/SIGMET + chart) — `/flight-doc`
- Informasi Cuaca Kawasan G. Lewotobi Laki-Laki (Normal / Peringatan Dini, PDF 1 halaman, pemutakhiran 1–3 jam) — `/lewotobi` (sejak 2026-12-18)
- Nowcasting (peringatan dini cuaca ekstrem sesaat, Perban 9/2022) — `/nowcasting` — **sementara Under Construction** (halaman & API dipertahankan, tidak dipakai)
- **Tools** (alat bantu, sejak 2026-12-24): Helper Nowcasting (`/helper-nowcasting`), TAF Validator (`/taf-validator`), METAR Validator (`/metar-validator`), Met Report Generator (`/met-report`), Met Report Teks (`/met-report-teks`), Get Wxrev (`/get-wxrev`), GenME45 (`/me45-get`), dan Metar Doc Generator (`/metar-doc`)
- Database TAF & METAR, Verifikasi TAF (SOP/024/DM/X/2025), Performa forecaster
- Jadwal dinas bulanan, tukar shift, SOP per shift, logbook, ticker, quick links
- Panel admin (pengguna, forecaster, template, infografis EJS, webhook, aset, dsb.)
- Aplikasi display (digital signage) terpisah: `client-display/`

## 3. Komponen utama

| Folder | Peran | Teknologi |
|---|---|---|
| `client/` | Dashboard utama (SPA) | React 19, Vite 8, React Router 7, Tailwind CSS 4, lucide-react, CodeMirror, html2canvas |
| `client-display/` | Layar display/signage, polling config | React 19, Vite 8, Tailwind CSS 4 |
| `server/` | REST API + PDF/DOCX/PNG generation + scheduler METAR | Node.js (Docker: node:20-alpine), Express 4, `pg`, JWT cookie, Puppeteer, EJS, docx/docxtemplater, Gemini |
| PostgreSQL | Database utama | postgres:15-alpine (Docker) |
| n8n, Evolution API (WhatsApp), MySQL, Redis | Layanan pendukung di `docker-compose.yaml` | Image pihak ketiga |

## 4. Peta menu sidebar (seluruh isi)

Sumber: `client/src/components/layout/Sidebar.jsx` + `navConfig.js` (2026-12-11). Status: **Aktif** = halaman berfungsi; **UC** = Under Construction (rute menampilkan `UnderConstructionPage`, atau ditandai `implemented: false`). Fitur UC adalah **rencana**; deskripsinya diambil dari judul/subjudul menu, bukan dari implementasi.

**Standalone**
| Menu | Path | Status | Keterangan |
|---|---|---|---|
| Dashboard | `/` | Aktif | Pilihan **Observer** atau **Forecaster** setelah login; tanpa login hanya jam, citra, dan tautan |
| Tutorial | `/tutorial` | Aktif | Panduan pemakaian portal per menu untuk petugas; publik, tampil juga tanpa login |
| Performa | `/performa` | Aktif | Evaluasi kinerja & akurasi verifikasi TAF per forecaster; tampil hanya bila login |
| BMKGSatu | `/bmkgsatu` | Aktif | BMKGSatu (iframe) dengan tab submenu template Sinoptik (perlu migration 042), dan panel Bahan isian TAF/METAR; tampil hanya bila login |

**Produk Utama** (`MAIN_PRODUCTS`, perlu login)
| Menu | Path | Status | Keterangan |
|---|---|---|---|
| Peringatan Dini Harian | `/harian` | Aktif | Peringatan dini cuaca wilayah NTT 3 hari (DAILY) |
| Prospek Mingguan | `/mingguan` | Aktif | Prakiraan & prospek cuaca mingguan NTT (SEL / JUM) |
| Peringatan Bandara | `/bandara` | Aktif | Prakiraan & peringatan cuaca Bandara El Tari, H+1 |
| Aerodrome Warning | `/aerodrome` | Aktif | Pembuatan, penyebaran, pembatalan & pengakhiran AD & WS WRNG |
| Info Cuaca Lewotobi | `/lewotobi` | Aktif (perlu migration 034) | Informasi cuaca Kawasan G. Lewotobi Laki-Laki: Normal (Template 1) / Cuaca Buruk PD (Template 2) → PDF; self QC |
| Flight Document | `/flight-doc` | UC (label) | Ditandai UC di menu, tetapi halaman `FlightDocPage` & API sudah berjalan |
| Nowcasting | `/nowcasting` | UC | Perban No. 9/2022; kode dipertahankan. Halaman ini memuat tombol ke Helper Nowcasting (pindah ke Tools) |
| Jadwal Dinas & Tukar Dinas | `/profile?tab=jadwal` | Aktif (2026-12-31) | Tab di Profil Saya, tidak ada menu sendiri; `/jadwal-dinas` dialihkan. Dikelola admin di `/admin/schedules` |

**Database** (`DATABASE_NAV`, perlu login)
| Menu | Path | Status | Keterangan |
|---|---|---|---|
| Data TAF | `/database/taf` | Aktif | Database sandi TAF (otomatis n8n & manual) + assign forecaster |
| Data METAR | `/database/metar` | Aktif | Database sandi METAR/SPECI (otomatis tiap 30 menit & manual) + assign observer |
| Data Met Report | `/database/met-report` | Aktif (perlu migration 041) | MET REPORT / SPECIAL REPORT tersimpan, ubah, hapus, dan PDF gabungan |

**Tools** (`TOOLS_NAV`, perlu login; sejak 2026-12-24) — alat bantu tanpa QC, arsip, atau sosmed
| Menu | Path | Status | Keterangan |
|---|---|---|---|
| Helper Nowcasting | `/helper-nowcasting` | Aktif | Teks peringatan dini → peta kecamatan NTT |
| TAF Validator | `/taf-validator` | Aktif | Validasi sandi TAF sesuai SOP TAF BMKG 2025 sebelum dikirim ke GTS/BMKGsatu |
| METAR Validator | `/metar-validator` | Aktif | Validasi sandi METAR/SPECI sesuai Perdeputi BMKG No. 1/2017 dan kirim ke GTS |
| Get Wxrev | `/get-wxrev` | Aktif | WXREV stasiun se-NTT dari n8n dan pemberitahuan stasiun yang belum mengirim |
| GenME45 | `/me45-get` | Aktif | Formulir ME.45 satu hari dari sandi synop (n8n), salin/unduh Excel |
| Met Report Generator | `/met-report` | Aktif | Dokumen PDF MET REPORT / SPECIAL REPORT dari teks laporan petugas |
| Met Report Teks | `/met-report-teks` | Aktif | Teks MET REPORT / SPECIAL REPORT format WhatsApp petugas, input manual atau bantuan METAR |
| Metar Doc Generator | `/metar-doc` | Aktif (perlu migration 037) | PDF arsip METAR/SPECI per observer dari Data METAR |

**Produk Lainnya** (`OTHER_PRODUCTS`, perlu login)
| Menu | Path | Status | Keterangan (rencana untuk UC) |
|---|---|---|---|
| Prakiraan Kemudahan Kebakaran | `/kemudahan-kebakaran` | UC | Prakiraan tingkat kemudahan terjadi kebakaran hutan & lahan |
| CLIMAT | `/climat` | Aktif (perlu migration 043) | Sandi CLIMAT bulanan dari data BMKGSoft; diisi petugas pilihan admin |
| Siaran Pers | `/siaran-pers` | Aktif (perlu migration 044) | Dokumen PDF/DOCX dan infografis siaran pers; QC dan kirim sosmed dari Dashboard |
| Taf Verification | `/taf-verification` | Aktif | Verifikasi akurasi TAF terhadap METAR (SOP/024/DM/X/2025) |
| Prakicu Verifikator | `/prakicu-verifikator` | Aktif (perlu migration 039) | Verifikasi prakiraan hujan harian 22 kab/kota terhadap curah hujan |
| ACS | `/acs` | UC | Aviation Climatological Summary |
| METAR AUTO LOG | `/metar-auto-log` | UC | Pencatatan & monitoring otomatis sandi METAR |

**Panel Admin** (`ADMIN_NAV_GROUPS`, hanya admin/superadmin; menu tampil saat membuka `/admin/*`), semuanya Aktif:
- **Ringkasan** (`/admin`): halaman awal panel admin
- **Pengguna**: Akun Pengguna, Data Forecaster & TTD, Jadwal Dinas
- **Produk & Konten**: Produk Dashboard, Infografis, Template Narasi, SOP Dinas, Format Teks Otomatis
- **Tampilan**: Citra Atmosfer, Tautan Cepat, Teks Berjalan, Layar Display
- **Sistem**: Webhook TAF & METAR, Webhook Umum (hanya superadmin), Riwayat Produk, Audit Log
- Tidak ada di menu, hanya lewat URL: `/admin/sosmed` (alur sosmed lama).

**Akun**: Profil Saya (`/profile`, semua akun: performa, jadwal, tukar dinas, aktivitas, pengaturan), Login/Logout.

Tools tampil di sidebar, tombol cepat, dan kartu **Tools** dashboard; tidak diatur dari Admin → Produk Dashboard. Menu yang sama (Produk Utama & Lainnya) juga dipakai oleh `FAB.jsx` (tombol cepat), tile dashboard (`DashboardPage.jsx`, tampil bila id ada di `visibleIds` konfigurasi Produk Dashboard), dan daftar status di Admin → Produk Dashboard.

## 5. Peta dokumentasi

- Arsitektur & alur data → [ARCHITECTURE.md](ARCHITECTURE.md)
- Skema database → [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)
- Daftar fitur → [FEATURE_INVENTORY.md](FEATURE_INVENTORY.md)
- Aturan bisnis → [BUSINESS_RULES.md](BUSINESS_RULES.md)
- Endpoint API → [API_REFERENCE.md](API_REFERENCE.md)
- Hak akses → [AUTHORIZATION_MATRIX.md](AUTHORIZATION_MATRIX.md)
- Deployment → [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)
- Testing → [TESTING_GUIDE.md](TESTING_GUIDE.md)
- Infografis EJS (alur olahan & template) → [INFOGRAPHICS.md](INFOGRAPHICS.md)
- Riwayat perubahan → [CHANGELOG.md](CHANGELOG.md)

## 6. Status repository saat audit

- Branch `main`, 12 commit. Pesan commit umumnya berupa daftar file (bukan deskripsi).
- Working tree berisi fitur TAF/METAR/Verifikasi/Performa yang **belum di-commit** (migration 028–030, route `tafDatabase`, `metarDatabase`, `tafVerification`, `databaseWebhooksAdmin`, halaman terkait).
- Tidak ada test suite otomatis (lihat [TESTING_GUIDE.md](TESTING_GUIDE.md)).
- Ada file legacy/eksperimen yang ter-track: `dashboardforecaster.tsx`, `implementation_plan1.md`, `new_dashboard_look.md`, `ringkasan_kode*.txt`, `server/scratch/*`, `server/check_*.js`, `server/add_cols.js`, `server/migrate3.js`, `server/migrate_bandara.js`, `server/temp_db.js`, `server/update_pass.js`, `server/setup_sosmed_config.js`. Folder `tmp_*` di-ignore git. **[ASUMSI]** sebagian besar adalah skrip debug/one-off — jangan dijalankan tanpa dibaca dahulu.

## 7. Keputusan pemilik project (2026-12-11)

- `client-display` **belum di-deploy** — tetap aplikasi development.
- QC bersifat **mandiri**: semua user login boleh memberi QC PASS (agar produksi tidak tertunda).
- Nowcasting sementara Under Construction.
- Proyek masih tahap development: webhook n8n belum memakai secret key.

## 8. Yang belum diketahui

- Lingkungan produksi aktual (host, reverse proxy/TLS, domain portal) **[BELUM DIKETAHUI]**.
- Isi workflow n8n (payload balikan, jadwal) — hanya kontrak sisi server yang terlihat **[BELUM DIKETAHUI]**.
