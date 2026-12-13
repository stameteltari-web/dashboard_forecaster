# Feature Inventory

Label: **[FAKTA]** · **[ASUMSI]** · **[BELUM DIKETAHUI]**. Akses per role: lihat [AUTHORIZATION_MATRIX.md](AUTHORIZATION_MATRIX.md). Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md).

## 1. Status fitur (dari `client/src/App.jsx` & `navConfig.js`)

Peta lengkap menu sidebar beserta deskripsi fitur yang belum diimplementasikan: [PROJECT_OVERVIEW.md §4](PROJECT_OVERVIEW.md).

| Fitur | Route UI | Status | Halaman |
|---|---|---|---|
| Dashboard | `/` (publik) | Aktif | `DashboardPage.jsx` |
| Peringatan Dini Harian | `/harian` | Aktif | `HarianPage.jsx` |
| Prospek Mingguan | `/mingguan` | Aktif | `MingguanPage.jsx` |
| Peringatan Bandara (H+1) | `/bandara` | Aktif | `BandaraPage.jsx` |
| Aerodrome & WS Warning | `/aerodrome` | Aktif | `AerodromePage.jsx` |
| Flight Document | `/flight-doc` | Halaman & API ada; nav menandai `implemented: false` / "UNDER CONSTRUCTION" | `FlightDocPage.jsx` |
| Nowcasting | `/nowcasting` | **Under Construction** sejak 2026-12-11 (route menampilkan `UnderConstructionPage`; `NowcastingPage.jsx` & API `/api/nowcasting` dipertahankan) | — |
| Data TAF | `/database/taf` | Aktif (belum di-commit) | `DatabaseTafPage.jsx` |
| Data METAR | `/database/metar` | Aktif (belum di-commit) | `DatabaseMetarPage.jsx` |
| TAF Verification | `/taf-verification` | Aktif (belum di-commit) | `TafVerificationPage.jsx` |
| Performa | `/performa` | Aktif (belum di-commit) | `PerformaPage.jsx` |
| Profil | `/profile` | Aktif | `ForecasterProfilePage.jsx` |
| Jadwal Dinas & Tukar Shift (user) | `/jadwal-dinas` | **Disembunyikan** (route & nav dikomentari); API tetap aktif | `JadwalDinasPage.jsx` |
| Kemudahan Kebakaran, CLIMAT, Siaran Pers, Taf Validator, Prakicu Verifikator, ACS, Met Report, ME45 GET, METAR AUTO LOG | masing-masing | Placeholder `UnderConstructionPage` | — |
| Login admin / login forecaster | `/login`, `/forecaster-login` | Aktif | `LoginPage.jsx`, `ForecasterLoginPage.jsx` |

## 2. Produk operasional

### 2.1 Peringatan Dini Harian
- **Form**: tanggal, forecaster (NIP diambil dari daftar forecaster), checkbox kategori peringatan per hari (Waspada/Siaga/Awas/Angin untuk Day 1–3, `WarningCategoryGrid`, `BulkInputModal`), poin Dinamika Atmosfer & Himbauan (`NarrativeList` + `RichTextEditor`, template dari `/api/templates`, auto-format).
- **Validasi UI**: tanggal & forecaster wajib. **Server**: `ID_Tanggal` format `YYYY-MM-DD`, sanitasi HTML untuk narasi, status QC/sosmed harus nilai valid.
- **Fitur**: autosave (`useAutoSave`), recall data tanggal yang sama, preview PNG (Puppeteer, watermark status QC), unduh PDF.
- **API**: `POST /api/daily/save`, `GET /api/daily/recall`, `/api/pdf/*`, `/api/qc/*`, `/api/sosmed/*`.
- **Tabel**: `database_harian` (1 baris per tanggal, upsert).
- **Infografis EJS** (background biru): slide Berita Atmosfer maks. 5 halaman dengan gambar fenomena signifikan (siklon/MJO/Kelvin/Rossby); upload manual bila gambar tidak tersedia. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §3–4.

### 2.2 Prospek Mingguan
- **Form**: tanggal, forecaster, pantauan atmosfer (mode teks atau parameter: SST, tekanan, kondisi umum), pilihan cuaca per pulau/wilayah (Timor, Rote, Sabu, Flores, Adsole, Alpan, Sumba) untuk 2 periode (`IslandTabs`, `WeatherPills`, `IslandWeatherCard`, `PantauanSection`), peringatan.
- **API**: `POST /api/weekly/save`, `GET /api/weekly/recall`, PDF Mingguan (GAS & Puppeteer).
- **Tabel**: `database_prospek`. Catatan mapping server: field `Dinamika_Atmosfer` → kolom `pantauan`, `Himbauan` → kolom `peringatan` **[FAKTA]** (`routes/weekly.js`).
- Sub-judul nav: "SEL / JUM" → **[ASUMSI]** diproduksi Selasa & Jumat.
- **Infografis EJS** (background putih, slide penutup Contact Person): diolah dari `raw_json`; gambar fenomena (siklon/MJO/Kelvin/Rossby) di slide Dinamika dengan upload manual bila gambar tidak tersedia. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §4b–4c.

### 2.3 Peringatan Bandara
- **Form**: periode-periode (`PeriodCard`) dengan pilihan cuaca/rentang (`RangeWarningModal`), teks peringatan; produk untuk H+1.
- **Input cepat** (2026-12-12): tombol **Muat Data Terakhir** (aktif setelah form dibuka) mengisi 4 periode + poin peringatan dari baris `database_bandara` terbaru; tanggal & forecaster tidak berubah, konfirmasi bila form sudah berisi, toast menyebut tanggal sumber. **Pembuat sandi awan** (`CloudCodeBuilder`) di bawah "Kondisi Awan": chip FEW/SCT/BKN/OVC + tinggi (ft) + CB/TCU opsional → ditambahkan ke teks, mis. `FEW 1800 FT - SCT CB 1700 FT`; teks tetap bisa diedit manual. Format simpan tidak berubah.
- **Preview & simpan** (2026-12-13): tombol **Preview Infografis** merender slide infografis aktif dari isian form (belum disimpan) di server, lalu **Simpan (QC PASS)** dari preview. Simpan langsung berstatus `QC PASS` (self QC).
- **API**: `POST /api/bandara/save`, `GET /api/bandara/recall`, `GET /api/bandara/latest`, `POST /api/bandara/preview-infographic` (login).
- **Tabel**: `database_bandara` (payload utuh di `raw_json`). Recall menggabungkan tiap periode dengan state kosong sehingga `raw_json` tidak lengkap/rusak tidak merusak form.
- **Infografis EJS** (background biru, 2026-12-12): 4 kartu periode (suhu, cuaca, hujan atau NOSIG, angin, visibilitas, awan) + kotak Peringatan Dini + slide Contact Person; foto background opsional. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §4e.

### 2.4 Aerodrome Warning & Wind Shear Warning
- **Form**: tipe (AD_WRNG/WS_WRNG), aksi ISSUE/CANCEL, nomor urut (saran dari `next-seq`), waktu berlaku, fenomena, pesan ICAO, narasi, remark/trend, verifikator (default dari pengaturan produk), diseminasi, catatan jam operasional.
- **Fitur**: daftar per tanggal/tipe/status, generate & unduh PDF (`aerodrome-warning.ejs`), pengakhiran (ENDED), hapus.
- **API**: `/api/aerodrome/*`. **Tabel**: `database_aerodrome_warnings`.

### 2.5 Flight Document
- **Form**: tanggal + jam UTC (termasuk jam kustom), validitas berangkat/tiba, nomor penerbangan & rute (default dari `flight_doc_settings`), TAF/METAR barat & timur, SIGMET, aset chart, shift leader, forecaster.
- **Fitur**: ambil TAF/METAR & SIGMET via webhook n8n, ambil aset chart (HTTP langsung dengan fallback n8n), upload aset manual (maks 2 MB), preview Puppeteer, PDF gabungan, DOCX.
- **API**: `/api/flight-doc/*`. **Tabel**: `database_flight_doc`, `flight_doc_settings`.

### 2.6 Nowcasting (sementara tidak dipakai — Under Construction)
> Kode di bawah masih ada dan dapat diaktifkan kembali dengan mengembalikan route di `App.jsx` dan `implemented: true` di `navConfig.js`. Arsip dashboard yang bertipe nowcasting tetap tampil, tetapi tautannya membuka halaman Under Construction.

- **Form**: mode BARU/UPDATE, wilayah, tanggal, jam buat, zona waktu, fenomena (wajib), jam berlaku/berakhir, daftar kab/kec peringatan & meluas (pilih dari peta SVG atau manual, dengan saran), narasi WA & plain, verifikator.
- **Fitur**: peta dari shapefile/GeoJSON yang di-upload (`/upload-map`, `/map-config`), copy narasi, infografis, arsip & muat ulang.
- **API**: `/api/nowcasting/*`. **Tabel**: `database_nowcasting`; file peta di `server/uploads/maps`.

### 2.7 Database TAF & METAR
- **TAF**: data dari webhook n8n (`POST /api/taf-db/webhook`) atau sync manual, input manual, assign forecaster, hapus.
- **METAR**: auto-sync 6-jam UTC (scheduler), sync manual, webhook n8n, input manual, assign observer (single & bulk), hapus.
- **Import CSV GTS** (khusus admin/superadmin, 2026-12-13): tombol **Import CSV GTS** di halaman Data TAF & Data METAR menerima file ekspor GTS (kolom `data_timestamp`, `type_message`, `sandi`, …). Baris header GTS (`FTID33 …`/`SAID33 …`) dibuang; METAR/SPECI disimpan per `data_timestamp`.
- **Tabel**: `database_taf`, `database_metar`, `metar_sync_logs`, `database_webhook_settings`.

### 2.8 Verifikasi TAF & Performa
- Menjalankan verifikasi TAF vs METAR/SPECI untuk 12 jam pertama, 6 parameter (lihat [BUSINESS_RULES.md](BUSINESS_RULES.md) §6), menyimpan hasil, rekap 5 tabel, laporan PDF harian.
- **Cetak PDF** (2026-12-13): sebelum mengunduh, portal memeriksa TAF tanggal itu yang verifikasinya belum genap 12 jam. Bila ada, muncul peringatan (daftar TAF + status BERJALAN) dengan pilihan Batal / Tetap Cetak. PDF diunduh lewat fetch (error tampil di halaman, tidak membuka tab JSON).
- **Ringkasan Rekapitulasi** (2026-12-13): tombol **Buat Ringkasan AI** di tab Rekapitulasi & Analitik mengirim 5 tabel rekap yang tampil ke Gemini. Bila AI gagal / kunci tidak ada, server membuat **ringkasan sistem** berbasis aturan dari angka yang sama (`services/tafRecapSummary.js`). Label sumber ditampilkan; ringkasan hilang saat filter berubah dan tidak disimpan.
- Performa: ringkasan kinerja per forecaster dari `taf_verification_results`.

## 3. Dashboard & statistik
- Arsip terpadu produk (harian, mingguan, bandara, aerodrome, flight, nowcasting) dari `GET /api/dashboard` (`ArsipTable`), status QC & sosmed, aksi QC PASS, render infografis arsip.
- **Kirim sosmed** (2026-12-13): tombol kirim membuka preview infografis dengan tombol **Kirim ke Sosmed** (`POST /api/sosmed/publish`; caption AI → manual acak). Lihat [BUSINESS_RULES.md](BUSINESS_RULES.md) §3a.
- Tile produksi hari ini (`ProductionTile`), jam (`ClockWidget`), carousel citra atmosfer (`AtmosferCarousel`, via proxy aset & analisis AI), logbook 24 jam + SOP shift hari ini (`LogbookSopCard`), quick links, ticker, kartu performa forecaster (`ForecasterPerformanceCard`).

## 4. Administrasi (`/admin/*`)

| Halaman | Fungsi | Muncul di `ADMIN_NAV`? |
|---|---|---|
| `users` | CRUD akun, multi-role, divisi, team role, NIP | Ya |
| `forecasters` | Data forecaster & upload TTD | Ya |
| `dashboard-products` | Pengaturan per produk (template EJS PDF, verifikator, webhook, sosmed, **caption sosmed (min. 3) + caption WA + AI generate** untuk Harian/Mingguan/Bandara, aset, flight doc defaults) | Ya |
| `sop` | SOP per shift & SOP per shift code | Ya |
| `schedules` | Matriks jadwal bulanan, import (sheet/OCR Gemini), publish/arsip, PDF, persetujuan tukar shift | Ya |
| `assets` | Sumber citra atmosfer | Ya |
| `auto-format` | Aturan format kata otomatis | Ya |
| `quick-links`, `ticker`, `display` | Konten dashboard & signage | Ya |
| `history` | Hapus riwayat produk, ubah status QC/sosmed | Ya |
| `database-webhooks` | Webhook n8n TAF/METAR & scheduler | Ya |
| `templates`, `infographics`, `webhooks`, `sosmed` | Template narasi, slide EJS infografis, webhook, konfigurasi slide sosmed | **Tidak** — hanya dapat diakses lewat URL langsung **[FAKTA]** |

## 4b. Sesi form (5 form produk)
- Harian, Mingguan, Bandara, Aerodrome, dan Flight Doc menyimpan draf isian di **localStorage browser** per akun & per form selama **24 jam** (`useFormSession`). Pindah menu atau refresh melanjutkan draf dan membuka kunci form; banner "Sesi sebelumnya dipulihkan" menyediakan **Mulai Baru**. Logout menghapus semua draf **[FAKTA]**.
- Draf hanya di browser — **bukan** penyimpanan ke server. Simpan ke database tetap lewat tombol Simpan atau auto-save server (`useAutoSave`, default nonaktif).
- Navigasi dari dashboard dengan tanggal tertentu (autoStart) didahulukan bila tanggalnya berbeda dari draf (Harian). Aerodrome hanya menyimpan draf setelah ada isian; Flight Doc setelah tanggal & jam dipilih dan tanpa aset.

## 5. Editor & konten
- `RichTextEditor` + `NarrativeList` untuk narasi poin; HTML disanitasi di server (tag diizinkan: b, strong, i, em, u, br, p, ul, ol, li) dan di client (`utils/sanitizeHtml.js`).
- Template narasi per produk (`templates.product_id`), auto-format rules per form.
- Editor EJS (CodeMirror) untuk infografis & template PDF produk, dengan preview. Alur olahan data & template infografis: [INFOGRAPHICS.md](INFOGRAPHICS.md).

## 6. Aplikasi display (`client-display/`)
- Status: **development saja, belum di-deploy** (keputusan pemilik project).
- Jam real-time, polling config tiap 10 detik dari backend, widget (`clock`, `ticker_dinamika`, `carousel_harian`, ...) sesuai `data_display_config.json`.

## 7. Dependensi antarfitur

```mermaid
flowchart LR
  Users[admin_users] --> Forecasters[forecasters TTD/NIP]
  Users --> Schedules[Jadwal dinas]
  Schedules --> SOP[SOP hari ini / Logbook card]
  Schedules -.->|auto-assign TAF disabled| TAF
  Forecasters --> PDF[PDF Harian/Mingguan/Aerodrome]
  Products[data_dashboard_products.json] --> PDF
  Products --> Aerodrome
  Products --> Nowcasting
  Templates[templates + auto_format] --> Harian & Mingguan & Bandara
  Harian & Mingguan & Bandara --> QC[QC status] --> Sosmed[n8n sosmed/WA]
  Infographics[infographic_templates] --> Dashboard
  TAF[database_taf] --> Verif[taf_verification_results] --> Performa
  METAR[database_metar] --> Verif
  FlightSettings[flight_doc_settings] --> FlightDoc
```
