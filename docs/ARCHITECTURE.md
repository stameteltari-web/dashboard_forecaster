# Architecture

Label: **[FAKTA]** terverifikasi di kode · **[ASUMSI]** inferensi · **[BELUM DIKETAHUI]**.

## 1. Gambaran sistem

```mermaid
flowchart LR
  subgraph Browser
    C[client SPA<br/>React + Vite]
    D[client-display<br/>React + Vite]
  end
  subgraph Docker["docker-compose.yaml (default_network)"]
    FE[portal_frontend<br/>nginx :80 → host 3001]
    BE[portal_backend<br/>Express :8000]
    DB[(portal_db<br/>PostgreSQL 15)]
    N8N[n8n :5678]
    EVO[evolution_api :8080<br/>WhatsApp]
    MY[(mysql 8)]
    RD[(redis)]
  end
  EXT1[Google Apps Script<br/>PDF legacy]
  EXT2[Gemini API]
  EXT3[CloudConvert]
  EXT4[Sumber citra eksternal<br/>bmkg.go.id, bom.gov.au, ...]
  EXT5[Cloudflare R2<br/>PNG infografis publik]

  C -->|/api, /uploads| FE --> BE
  D -->|GET /api/display/settings<br/>http://localhost:8000 hardcoded| BE
  BE --> DB
  BE -->|webhook sosmed/WA, TAF/METAR/SIGMET/asset| N8N
  N8N -->|callback/finalize, taf-db/metar-db webhook| BE
  EVO --> MY
  EVO --> RD
  BE --> EXT1
  BE --> EXT2
  BE -.-> EXT3
  BE --> EXT4
  BE -.->|PNG infografis untuk sosmed| EXT5
```

- Di Docker, nginx (`client/nginx/default.conf`) menyajikan build SPA dan mem-proxy `/api` & `/uploads` ke `portal_backend:8000` **[FAKTA]**.
- Di development, Vite dev server `:5173` mem-proxy `/api` & `/uploads` ke `http://127.0.0.1:8005` **[FAKTA]** (`client/vite.config.js`). Artinya backend lokal diharapkan berjalan di port 8005 (via `PORT` di `.env`) **[ASUMSI]**.
- `client-display` memanggil `http://localhost:8000/api/display/settings` secara hardcoded dan polling tiap 10 detik **[FAKTA]**; tidak ada di docker-compose **[FAKTA]**.
- Relasi n8n ↔ Evolution API (WhatsApp) **[ASUMSI]**: backend hanya memanggil URL webhook n8n; pengiriman WA dilakukan di workflow n8n.

## 2. Backend (`server/`)

Struktur:

| Folder/File | Isi |
|---|---|
| `index.js` | Bootstrap Express: helmet, CORS allowlist (`CORS_ORIGINS`), body limit (default 1 MB; `/api/pdf` 10 MB; `/api/flight-doc` 25 MB), cookie-parser, CSRF, rate limiter, mount 43 router, `/api/health`, error handler, `startMetarScheduler()` |
| `db.js` | Satu `pg.Pool` dari `DATABASE_URL` |
| `middleware/` | `requireAuth` (JWT dari cookie `token`), `requireRole(...roles)` (superadmin selalu lolos), `csrfProtection` (double-submit cookie) |
| `routes/` | 43 file router; logika bisnis + SQL langsung di route (tidak ada layer controller/repository) |
| `services/` | PDF (Puppeteer+EJS), DOCX, job queue in-memory (p-queue), sync METAR/TAF dari n8n, engine verifikasi TAF, config produk & display (file JSON) |
| `utils/` | `security.js` (sanitasi HTML, validasi tanggal/status/role), `tableHelper.js` (whitelist tipe→tabel), `auditLog.js`, `migrationRunner.js` (pencatat `schema_migrations`), helper jadwal, nowcasting, infografis, flight asset |
| `config/infographicForms.js` | Definisi form & field infografis per produk |
| `templates/` | EJS (harian, mingguan, aerodrome-warning, flight-doc, jadwal-dinas, kop-surat), DOCX template, gambar kop/cap/TTD |
| `userscripts/` | Userscript penghubung BMKGSatu (dipasang di browser petugas) |
| `migrations/` | 45 file SQL berurutan (lihat [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)) |
| `data/geo/` | GeoJSON batas wilayah NTT (kab/kota, kecamatan; BPS via HDX COD-AB) untuk peta interaktif Lewotobi & infografis; dibaca `utils/geoData.js`, disajikan `GET /api/geo/:layer`. Lihat `data/geo/README.md` |
| `seeds/seed.sql` | Seed awal (forecasters, config_sop, templates, assets) |
| `scripts/security-smoke-test.js` | Smoke test keamanan via HTTP |
| `uploads/` | File runtime (pdfs, pngs, ttd, avatars, atmos_cache, dll.) — di-mount sebagai volume di Docker |
| `data_dashboard_products.json`, `data_display_config.json` | **State konfigurasi yang disimpan di file**, bukan DB **[FAKTA]** |

Pola umum route **[FAKTA]**:
- SQL ditulis langsung dengan `pool.query` dan parameter `$1..$n`. Nama tabel dinamis hanya lewat `getTableForType()` (whitelist).
- Error dikembalikan via `handleRouteError` (pesan generik di production untuk status ≥ 500).
- Aksi penting dicatat ke `audit_logs` via `auditLog(req, action, details)`; label tampilannya di `config/auditActions.js`.

### Pemrosesan dokumen

| Kebutuhan | Implementasi |
|---|---|
| PDF Harian/Mingguan (legacy) | Google Apps Script Web App (`GAS_WEBAPP_URL`, template ID via env) — `/api/pdf/generate`, `/generate-mingguan` |
| PDF Harian/Mingguan (baru) | Puppeteer + EJS, dijalankan lewat job queue; polling `/api/pdf/job/:jobId` |
| Preview QC PNG | Puppeteer screenshot dengan watermark status QC |
| PDF → PNG | `pdftocairo` (poppler-utils di Docker) atau `pdf-poppler` (Windows/Mac) |
| Aerodrome, Flight Doc, Jadwal Dinas, laporan TAF | Puppeteer + EJS / HTML |
| DOCX Flight Doc | Library `docx` (`services/docxService.js`) |
| Infografis | Template EJS di tabel `infographic_templates`, dirender ke gambar |
| OCR jadwal | Gemini Vision (`/api/schedules/monthly/:id/ocr-parse`) |
| Analisis citra atmosfer | Gemini (`/api/ai/analyze`) |
| CloudConvert | `services/cloudConvert.js` ada tetapi **[ASUMSI]** tidak dipakai route manapun (tidak ditemukan pemanggil) |

### Proses latar belakang
- `jobQueue.js`: antrean in-memory (konkurensi PDF = 1), status hilang saat restart **[FAKTA]**.
- `startMetarScheduler()`: `setInterval` 60 detik; sync METAR dari n8n tiap 30 menit (menit 03/33, diulang bila METAR belum masuk atau ada galat) bila `metar_auto_sync_enabled` **[FAKTA]**.

### Pembaruan langsung (2026-12-28)
- `services/realtimeHub.js` + `routes/realtime.js`: Server-Sent Events. Server hanya mengirim pemberitahuan kecil (apa yang berubah, siapa sedang mengedit); data tetap diambil lewat endpoint biasa **[FAKTA]**.
- Sumber pemberitahuan: `recordActivity` (semua produk), `realtimeMiddleware` untuk TAF/METAR DB, logbook, quick links, pengaturan produk, Met Report, jadwal, dan tukar dinas (`utils/realtimeEvents.js`), serta sync METAR.
- Status edit dan 100 perubahan terakhir ada di memori: hilang saat restart, dan hanya untuk satu instance backend.
- Client: `utils/realtime.js` (satu koneksi per tab, putus bila tab tersembunyi > 1 menit karena browser membatasi ±6 koneksi per alamat), `hooks/useRealtime.js`, `hooks/useEditPresence.js`. Polling 60 detik dashboard tetap jalan sebagai cadangan.

## 3. Frontend utama (`client/`)

```mermaid
flowchart TD
  main[main.jsx] --> BR[BrowserRouter] --> AP[AuthProvider] --> APP[AppProvider] --> TP[ToastProvider] --> App
  App --> MS[MainShell: Sidebar + TopNavbar + Ticker]
  App --> PR[ProtectedRoute<br/>isAuthenticated?]
  App --> AL[AdminLayout<br/>roles ⊇ admin/superadmin]
  MS --> Pages[pages/*.jsx]
  AL --> AdminPages[pages/admin/*.jsx]
  Pages --> API[api/client.js]
  AdminPages --> API
  API -->|fetch /api + X-CSRF-Token| Server
```

- Routing di `client/src/App.jsx`; semua halaman lazy-loaded. `/` (Dashboard) dan `/tutorial` publik; halaman produk dibungkus `ProtectedRoute` (redirect ke `/forecaster-login`); `/admin/*` dibungkus `AdminLayout` (redirect `/login` jika belum login, `/` jika bukan admin) **[FAKTA]**.
- Navigasi didefinisikan di `components/layout/navConfig.js` (`MAIN_PRODUCTS`, `OTHER_PRODUCTS`, `DATABASE_NAV`, `TOOLS_NAV`, `ADMIN_NAV_GROUPS`) **[FAKTA]**. Di `/admin/*` sidebar hanya menampilkan `ADMIN_NAV_GROUPS`; judul halaman admin diambil dari sumber yang sama oleh `AdminLayout`.
- Komponen halaman admin di `components/admin/ui/`: `AdminPageHeader`, `AdminPageActions` (tombol di judul), `AdminTable` (paginasi, geser horizontal, kolom aksi menempel), `AdminFormPanel` (form tambah/edit di panel samping), `SearchField`, `RowActions` (tombol Edit/Hapus per baris) **[FAKTA]**. Pengaturan bawaan Flight Document dipakai bersama oleh Webhook Umum dan Produk Dashboard lewat `components/admin/FlightDocSettings.jsx` + `utils/flightDocDefaults.js`; endpoint simpannya mengosongkan field yang tidak dikirim, jadi selalu kirim lengkap.
- Semua panggilan API lewat `src/api/client.js` (`fetchWithError`, otomatis menambahkan `X-CSRF-Token` untuk method non-GET; 401 memicu event `unauthorized` → `GlobalLoginModal`) **[FAKTA]**. Pengecualian: `Ticker.jsx`/`TopNavbar.jsx` memakai `fetch` langsung untuk endpoint GET ticker.
- Alias import `@` → `client/src` **[FAKTA]**.
- Modul komponen: `admin`, `bandara`, `dashboard`, `editor`, `harian`, `layout`, `mingguan`, `modals`, `nowcasting`, `shared` **[FAKTA]** (folder `layout` dan `modals` juga ada, selain daftar awal di brief).
- State global: `AuthContext` (user dari `/api/auth/me`), `DashboardModeContext` (pilihan Observer/Forecaster), `AppContext`, `ToastContext`. Hook: `useAutoSave`, `useDashboard`, `useCheckboxExclusivity`, `useFormSession` (draf form di localStorage, key `formSession:v1:<userId>:<formId>`, TTL 24 jam, dihapus saat logout via `utils/formSessionStorage.js`).
- Komponen UI form bersama di `components/form/` (`FormCard`, `Field`, `Button`, `Badge`, `SegmentedTabs`, `SessionBanner`, `fieldClass`); aturan desain: skill `bmkg-form-ui`. Font: Poppins (`font-display`) + Nunito (`font-sans`) **[FAKTA]** (`index.css`).
- Tema (2026-12-25): `src/theme.css` memetakan kelas warna Tailwind ke palet BMKG, menyediakan token `surface`, `ink`, `line`, `accent`, dll., dan membalik tangga warnanya di mode gelap (class `dark` di `<html>`; sakelar di menu profil `TopNavbar`, dipasang lebih awal oleh skrip di `index.html`). Warna hex langsung (`bg-[#…]`) tidak ikut berbalik: pakai token, atau tambahkan padanannya di berkas itu **[FAKTA]**.
- Catatan: setiap route membungkus halaman dengan `MainShell` sendiri, sehingga pindah menu me-unmount halaman; karena itu state form dipertahankan lewat `useFormSession`, bukan state React **[FAKTA]**.

## 4. Aplikasi display (`client-display/`)

Satu komponen `App.jsx` (189 baris): jam, polling `GET /api/display/settings` tiap 10 detik, render widget sesuai config (`theme`, `layout_mode`, `widgets[]`). Config diedit dari `/admin/display` dan disimpan di `server/data_display_config.json` **[FAKTA]**.

## 5. Hubungan frontend–backend–database (ringkas)

| Halaman | Router API | Tabel utama |
|---|---|---|
| Dashboard `/` | `dashboard`, `logbook`, `quicklinks`, `dashboard-products`, `schedules/my/today-sop`, `assets`, `ticker` | `database_harian`, `database_prospek`, `database_bandara`, `database_aerodrome_warnings`, `database_flight_doc`, `database_nowcasting`, `dashboard_logbook`, `dashboard_quick_links`, `assets`, `dashboard_ticker` |
| Harian | `daily`, `pdf`, `qc`, `sosmed`, `templates`, `auto-format` | `database_harian` |
| Mingguan | `weekly`, `pdf`, `qc`, `sosmed` | `database_prospek` |
| Bandara | `bandara`, `qc`, `sosmed` | `database_bandara` |
| Aerodrome | `aerodrome` | `database_aerodrome_warnings` |
| Flight Doc | `flight-doc` | `database_flight_doc`, `flight_doc_settings` |
| Nowcasting | `nowcasting` | `database_nowcasting` (+ file peta di uploads) |
| Data TAF / METAR | `taf-db`, `metar-db` | `database_taf`, `database_metar`, `metar_sync_logs` |
| Verifikasi TAF / Performa | `taf-verification` | `taf_verification_results` |
| Prakicu Verifikator | `prakicu` | `prakicu_harian`, `curah_hujan_harian` |
| CLIMAT | `climat` | `climat_laporan`, `climat_nilai`, `climat_petugas` |
| Siaran Pers | `siaran-pers`, `qc`, `sosmed` | `database_siaran_pers` (+ gambar di `uploads/siaran-pers/`) |
| Jadwal & tukar shift | `schedules`, `shift-swaps` | `monthly_schedules`, `schedule_entries`, `shift_codes`, `shift_code_sops`, `schedule_user_divisions`, `shift_swap_*` |

Detail lengkap: [FEATURE_INVENTORY.md](FEATURE_INVENTORY.md), [API_REFERENCE.md](API_REFERENCE.md).

## 6. Catatan arsitektur & risiko (observasi)

1. Dua file konfigurasi disimpan sebagai JSON, bukan di database:
   - `server/data_dashboard_products.json` — diedit dari **Admin → Produk Dashboard**: produk yang tampil di dashboard (`visibleIds`), template PDF per produk, mode verifikator, webhook, sosmed on/off, caption sosmed/WA & opsi AI, aset form, jam operasional aerodrome, jam alarm produk (`alarms`).
   - `server/data_display_config.json` — diedit dari **Admin → Display Manager**: tema, layout, dan widget untuk `client-display`.
   Keduanya ter-track git dan ikut di-COPY ke image. Sejak 2026-12-13 `docker-compose.yaml` mem-bind-mount keduanya dari `server/` di host, sehingga perubahan dari UI admin (termasuk caption sosmed) tidak hilang saat image di-rebuild **[FAKTA]**.
2. Job queue & status METAR scheduler in-memory; tidak aman untuk multi-instance.
3. `index.js` menyajikan static `../public` dan fallback `index.html`, tetapi folder `public/` tidak ada di repo → catch-all non-API akan error **[FAKTA]** (frontend disajikan oleh nginx/Vite, bukan Express).
4. Beberapa URL/identitas di-hardcode di kode (URL webhook n8n default, data kepala stasiun/ketua tim di PDF).
