# CLAUDE.md — Portal Forecaster (Dashboard Forecaster) BMKG El Tari

Instruksi permanen untuk Claude Code. Detail ada di `docs/` — baca dokumen terkait sebelum mengubah area tersebut.
Bahasa UI, pesan error, dan dokumentasi: **Bahasa Indonesia**.

## 1. Identitas project
Portal internal **Stasiun Meteorologi Kelas I El Tari Kupang** (BMKG, wilayah NTT) untuk produksi, QC, arsip, dan distribusi produk cuaca: Peringatan Dini Harian, Prospek Mingguan, Peringatan Bandara, Aerodrome/WS Warning, Flight Document, Database TAF/METAR, Verifikasi TAF, jadwal dinas & tukar shift, serta panel admin. Menggantikan alur lama Google Apps Script. Status: **masih development**.
Nowcasting & banyak menu "Produk Lainnya" berstatus Under Construction — peta lengkap menu sidebar & statusnya: @docs/PROJECT_OVERVIEW.md (§4).

## 2. Technology stack (terverifikasi dari package.json & Dockerfile)
- **client/**: React 19, Vite 8, React Router 7, Tailwind CSS 4, lucide-react, CodeMirror, html2canvas. Alias `@` → `client/src`. Font Poppins (judul/label) + Nunito (isi).
- **client-display/**: React 19, Vite 8, Tailwind 4 (satu komponen `App.jsx`).
- **server/**: Node.js (Docker node:20-alpine), Express 4, `pg` (SQL mentah, tanpa ORM), JWT di cookie HttpOnly, bcryptjs, helmet, express-rate-limit, multer, Puppeteer + EJS (PDF/PNG), docx/docxtemplater, pdf-lib, poppler, p-queue, Gemini (`@google/generative-ai`), axios. CommonJS (`require`).
- **Database**: PostgreSQL 15. **Infra**: Docker Compose (nginx frontend, backend, Postgres, n8n, Evolution API WhatsApp + MySQL + Redis).

## 3. Struktur project
```
client/            SPA utama: src/{api,components/<modul>,context,hooks,pages,pages/admin,utils}
client-display/    Aplikasi display/signage (polling /api/display/settings)
server/            index.js, db.js, middleware/, routes/ (37 router), services/, utils/,
                   config/, migrations/ (SQL), seeds/, templates/ (EJS/DOCX/gambar), scripts/, uploads/
docs/              Dokumentasi project (sumber kebenaran detail)
docker-compose.yaml  (ekstensi .yaml)
```
Abaikan: `node_modules/`, `dist/`, `.vite/`, `coverage/`, `tmp_*/`, `server/uploads/`. File legacy/debug (`server/scratch/*`, `server/check_*.js`, `server/add_cols.js`, `server/migrate3.js`, `server/temp_db.js`, `server/update_pass.js`, `dashboardforecaster.tsx`) **jangan dijalankan** tanpa dibaca dan disetujui — sebagian menulis ke database.

## 4. Arsitektur singkat
Browser → nginx (`portal_frontend`, host :3001) → `/api` & `/uploads` diproxy ke Express :8000 → PostgreSQL. Backend memanggil n8n (sosmed/WA, TAF/METAR, SIGMET, aset), GAS (PDF legacy), Gemini; n8n memanggil balik endpoint webhook ber-secret. Dev: Vite :5173 proxy ke backend **:8005**.
Detail & diagram: @docs/ARCHITECTURE.md

## 5. Fungsi tiap aplikasi
- **client**: routing di `src/App.jsx`, menu di `components/layout/navConfig.js`. Semua HTTP lewat `src/api/client.js` (otomatis header `X-CSRF-Token`). `ProtectedRoute` untuk halaman produk, `AdminLayout` untuk `/admin/*`.
- **client-display**: layar signage; URL backend hardcoded `http://localhost:8000`; tidak ada di docker-compose. **Jangan di-deploy** sampai diputuskan lain.
- **server**: REST API + pembuatan PDF/PNG/DOCX + scheduler METAR (`setInterval`) + job queue in-memory.

## 6. Database
Tabel produk berkunci `tgl_id` UNIQUE (upsert per tanggal); akun semua role di `admin_users` (`roles TEXT[]`); jadwal, TAF/METAR, verifikasi, konten admin. Sebagian konfigurasi disimpan di file JSON (`server/data_dashboard_products.json`, `server/data_display_config.json`), bukan DB.
Migration dicatat di tabel `schema_migrations` (`server/utils/migrationRunner.js`): tiap file hanya jalan sekali. Database lama wajib baseline sekali (`node migrate.js --baseline=<file>`); cek status dengan `npm run db:migrate:status`.
Detail: @docs/DATABASE_SCHEMA.md

## 7. Business logic
Keputusan desain yang harus dipertahankan: **QC mandiri** (semua user login boleh QC PASS), status sosmed `Gagal` ditandai dari portal (n8n tidak punya node error), SOP/template/auto-format adalah konten khusus admin, webhook n8n belum memakai secret selama development.
Status QC (`NEED QC`/`QC PASS`/`REJECTED`/`REVISION`), status sosmed (`Belum Terkirim`/`On Process`/`Ready for QC`/`Sending`/`Terkirim`/`ERROR`), alur sosmed via n8n, aerodrome ISSUE/CANCEL/ENDED, jadwal DRAFT→PUBLISHED→ARCHIVED, tukar shift dua tahap (peer → admin), verifikasi TAF 6 parameter.
Detail: @docs/BUSINESS_RULES.md · fitur: @docs/FEATURE_INVENTORY.md · endpoint: @docs/API_REFERENCE.md · hak akses: @docs/AUTHORIZATION_MATRIX.md
**Infografis EJS**: data diolah di server (`utils/infographicDataEnricher.js`, dari input mentah mis. `raw_checkboxes`), template hanya menampilkan `data`/`computed`/`assets`; desain wajib mengikuti skill `bmkg-key-visual`. Detail: @docs/INFOGRAPHICS.md

## 8. Coding conventions (ikuti pola yang ada)
- Backend: CommonJS; satu router per domain di `server/routes/`, di-mount di `server/index.js`; SQL berparameter (`$1..$n`) via `pool` dari `db.js`; jangan interpolasi input ke SQL — nama tabel dinamis hanya lewat `getTableForType()` (`utils/tableHelper.js`).
- Proteksi endpoint: `requireAuth`, lalu `requireRole('admin', ...)` dengan **argumen terpisah** (bukan array).
- Validasi/sanitasi via `utils/security.js` (`requireDate`, `normalizeStatus`, `sanitizeFields`, `handleRouteError`).
- Catat aksi penting dengan `auditLog(req, 'domain.action', details)`.
- Frontend: komponen fungsional + hooks, Tailwind utility class, ikon `lucide-react`, import pakai alias `@/`; tambah fungsi API baru di `src/api/client.js`, jangan `fetch` langsung.
- Form/input UI wajib mengikuti skill `bmkg-form-ui` (komponen `components/form/`, sesi `useFormSession`).
- Pertahankan format response yang sudah dipakai client (mis. recall Harian/Mingguan berupa **array berurutan** yang diakses per indeks).
- Teks yang tampil ke user dalam Bahasa Indonesia.

## 9. Development workflow
- Jangan membuat ulang aplikasi yang sudah ada; pelajari implementasi dan dokumen terkait sebelum mengubah.
- Pertahankan fitur yang berjalan; hindari perubahan arsitektur tanpa alasan kuat dan persetujuan.
- **Jangan mengubah business logic tanpa persetujuan** pemilik project.
- Perubahan kecil dan terfokus; jangan merapikan/refactor file yang tidak terkait.
- Dev lokal: `server` → `npm run dev` (port dari `.env`, harus 8005 untuk proxy Vite); `client` → `npm run dev`; `client-display` → `npm run dev`.

## 10. Database safety rules
- **Jangan menjalankan migration (`npm run db:migrate` / `db:setup`) tanpa persetujuan eksplisit.**
- Jangan melakukan perubahan langsung pada database produksi.
- Jangan menghapus tabel, kolom, atau data tanpa persetujuan.
- Migration baru: file baru bernomor berikutnya; **jangan mengedit file yang sudah tercatat** (tidak akan dijalankan ulang); tetap tulis idempotent (`IF NOT EXISTS`, `ON CONFLICT`); jangan tulis `BEGIN`/`COMMIT` di file (runner sudah membungkus transaksi).
- Jangan menjalankan `--baseline` tanpa persetujuan — opsi ini menandai file sebagai sudah diterapkan tanpa menjalankannya.
- Ingat `setup-db.js` meng-overwrite password superadmin dari env, dan `POST /api/taf-verification/run` dengan `resetAll` menghapus seluruh hasil verifikasi.

## 11. Security rules
- Jangan membaca, menampilkan, mengubah, atau meng-commit `.env` atau credential; jangan menyalin nilai secret ke kode, dokumen, log, atau output.
- Jangan membaca data pribadi di `server/uploads/` (TTD, avatar, PDF) atau data personel di migration seed kecuali perlu dan disetujui.
- Endpoint mutasi baru harus melewati `requireAuth` + CSRF (otomatis via middleware global); webhook baru wajib memvalidasi secret dan didaftarkan di `EXEMPT_PATHS` hanya bila memang dipanggil server-ke-server.
- Temuan keamanan yang diketahui tercatat di @docs/AUTHORIZATION_MATRIX.md §5 — perbaikannya mengubah perilaku akses, jadi minta persetujuan dulu.

## 12. Docker & deployment rules
- **Jangan menghapus Docker volumes** (`postgres_data`, `n8n_data`, `evolution_instances`, `redis_data`) atau bind folder (`server/uploads`, `mysql_data`); jangan `docker compose down -v`.
- Jangan mengubah container/konfigurasi runtime tanpa persetujuan. Backend container tidak menjalankan migration otomatis.
- Rebuild image menghapus perubahan pada file JSON konfigurasi di dalam container — backup dulu.
Detail: @docs/DEPLOYMENT_GUIDE.md

## 13. Git workflow
- Jangan commit/push kecuali diminta. Jangan force-push, `git reset --hard`, atau operasi destruktif lain.
- Jangan commit `.env`, file di `uploads/`, atau `tmp_*`.
- Pesan commit deskriptif (apa & mengapa), bukan sekadar daftar file.

## 14. Testing requirements
Tidak ada unit test. Setelah perubahan minimal: `client` → `npm run lint` + `npm run build`; server → `node --check <file yang diubah>`, jalankan server dan uji endpoint terkait; perubahan auth/CSRF/role → `npm run smoke:security`. Laporkan apa yang diuji dan apa yang tidak.
Detail: @docs/TESTING_GUIDE.md

## 15. Documentation maintenance
- Setelah mengubah fitur, endpoint, skema, role, atau aturan bisnis: perbarui dokumen `docs/` yang relevan dan tambahkan entri di `docs/CHANGELOG.md` bagian [Unreleased].
- Di docs, pisahkan **[FAKTA]**, **[ASUMSI]**, dan **[BELUM DIKETAHUI]**; jangan menulis credential atau data pribadi.
- Jaga CLAUDE.md tetap ringkas (< 200 baris); detail masuk ke `docs/`.
