# Deployment Guide

Label: **[FAKTA]** · **[ASUMSI]** · **[BELUM DIKETAHUI]**. Tidak ada nilai credential di dokumen ini.

## 1. Komponen Docker (`docker-compose.yaml` di root)

> Nama file: `docker-compose.yaml` (bukan `.yml`).

| Service | Container | Image/Build | Port host | Volume | Peran |
|---|---|---|---|---|---|
| `portal_db` | portal_db | postgres:15-alpine | (tidak diekspos) | `postgres_data` (named) | Database portal |
| `portal_backend` | portal_backend | build `./server` | (tidak diekspos) | bind `./server/uploads:/app/uploads`, `./server/data_dashboard_products.json`, `./server/data_display_config.json` (sejak 2026-12-13), `./server/templates:/app/templates` (sejak 2026-12-23) | API Express :8000 |
| `portal_frontend` | portal_frontend | build `./client` (nginx) | `3001:80` | — | SPA + reverse proxy `/api`, `/uploads` |
| `n8n` | (default) | n8nio/n8n | `5678` | `n8n_data` | Otomasi (sosmed, TAF/METAR, SIGMET, aset) |
| `api` | evolution_api | evoapicloud/evolution-api:latest | `8080` | `evolution_instances` | WhatsApp gateway |
| `mysql` | evolution_mysql | mysql:8.0 | `3307:3306` | bind `./mysql_data` (named volume `mysql_data` dideklarasikan tetapi tidak dipakai) | DB Evolution API |
| `redis` | evolution_redis | redis:latest | — | `redis_data` | Cache Evolution API |

Jaringan: satu bridge `default_network`. Healthcheck: `portal_db` (`pg_isready`), `portal_backend` (`/api/health`), frontend (wget `/`). Urutan start: db → backend → frontend.

`client-display` **tidak** termasuk docker-compose dan **belum boleh di-deploy** (keputusan pemilik project, 2026-12-11). Ia memanggil `http://localhost:8000` secara hardcoded, sehingga hanya berjalan di development lokal.

## 2. Image
- **Backend** (`server/Dockerfile`): node:20-alpine + `poppler-utils`, `chromium`, font; `PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser`; `npm ci --omit=dev`; membuat `uploads/{pdfs,pngs,ttd,atmos_cache}`; `CMD node index.js`. `.dockerignore` mengecualikan `.env`, `uploads`, `scratch`.
- **Frontend** (`client/Dockerfile`): build node:22-alpine → nginx:stable-alpine dengan `nginx/default.conf` (proxy timeout 300 s, `client_max_body_size 20M`, SPA fallback).

## 3. Environment variables (nama saja)
Dibaca dari root `.env` (backend memuat `../.env` relatif `server/`). Template: `.env.example`.

| Kelompok | Variabel |
|---|---|
| Database | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL` |
| Backend | `PORT`, `NODE_ENV`, `COOKIE_SECURE`, `TRUST_PROXY_HOPS`, `JWT_SECRET` (wajib; server exit bila kosong), `CORS_ORIGINS`, `INITIAL_ADMIN_USER`, `INITIAL_ADMIN_PASSWORD` |
| Integrasi | `GEMINI_API_KEY`, `N8N_WEBHOOK_URL`, `N8N_SECRET_KEY`, `CLOUDCONVERT_API_KEY`, `GAS_WEBAPP_URL`, `GAS_TEMPLATE_ID_HARIAN`, `GAS_TEMPLATE_ID_MINGGUAN` |
| Aset/Upload | `ASSET_PROXY_ALLOWED_HOSTS`, `ASSET_PROXY_MAX_BYTES`, `PDF_UPLOAD_DIR`, `TTD_UPLOAD_DIR` |
| URL publik infografis (sosmed) | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL` (domain publik bucket: r2.dev / custom), `R2_ENDPOINT` (opsional), `PUBLIC_BASE_URL` (cadangan tanpa R2; harus domain publik) |
| Callback sosmed | `SOSMED_CALLBACK_URL` (opsional; default `PUBLIC_BASE_URL` + `/api/sosmed/publish-callback`, harus domain publik), `SOSMED_CALLBACK_WAIT_MINUTES` (default 5) |
| TAF/METAR (opsional) | `N8N_TAF_WEBHOOK_URL`, `N8N_METAR_WEBHOOK_URL`, `N8N_METAR_ALL_WEBHOOK_URL`, `N8N_WXREV_WEBHOOK_URL`, `N8N_WA_OBSERVER_WEBHOOK_URL`, `N8N_SYNOP_WEBHOOK_URL`, `METAR_SYNC_MINUTE_OFFSET`, `ENABLE_TAF_SCHEDULE_AUTO_ASSIGN` |
| Smoke test (tidak di compose) | `SMOKE_BASE_URL`, `SMOKE_ADMIN_USER`, `SMOKE_ADMIN_PASSWORD` |

Semua variabel di atas sudah tercantum di `portal_backend.environment` (`docker-compose.yaml`) dengan default kosong `${VAR:-}`; isi nilainya di `.env` server. Image backend **tidak** membawa `.env` (di-`.dockerignore`), jadi variabel yang tidak tercantum di compose tidak sampai ke container.
| Docker pendukung | `MYSQL_ROOT_PASSWORD`, `EVOLUTION_API_KEY`, `N8N_BASIC_AUTH_USER`, `N8N_BASIC_AUTH_PASSWORD` |

**`CORS_ORIGINS`** (sejak 2026-12-30) hanya perlu untuk situs lain yang memanggil API. Portal yang dibuka dari alamatnya sendiri (IP atau domain) diterima otomatis (`server/middleware/corsPolicy.js`), asalkan reverse proxy tambahan meneruskan header `Host` asli, atau portal dibuka lewat HTTPS. Alamat yang ditolak tercatat di log backend.

**`TRUST_PROXY_HOPS`** (2026-12-23) = jumlah reverse proxy di depan backend, supaya rate limit dan Audit Log memakai IP pengguna. Default compose `1` (nginx `portal_frontend`); tanpa Docker `0`.
- Setelah deploy, login dari dua perangkat lalu bandingkan kolom IP di Admin → Audit Log. Bila keduanya sama (mis. `172.x`), ada proxy lain di depan port 3001 (naikkan menjadi `2`, bila proxy itu mengirim `X-Forwarded-For`) atau Docker Desktop menyamarkan IP sumber (menaikkan nilai tidak menolong).
- Jangan mengisi lebih besar dari jumlah proxy sebenarnya: pengguna jadi bisa memalsukan IP dan melewati batas login.

Catatan keamanan: variabel rahasia di `docker-compose.yaml` direferensikan lewat `${VAR}` dari `.env` (bukan literal) **[FAKTA]**. `.env` dan `.env.example` sama-sama di-ignore git (pola `.env.*`) **[FAKTA]**, jadi `.env.example` tidak ikut repo. `SECURITY_ROLLOUT.md` menyarankan rotasi secret yang pernah tersimpan di source. Jangan menyalin nilai `.env` ke dokumen, log, atau issue.

## 4. Development lokal
```powershell
cd server; npm install; npm run dev        # node --watch index.js, port dari PORT (.env)
```
```powershell
cd client; npm install; npm run dev        # Vite :5173, proxy /api → 127.0.0.1:8005
```
```powershell
cd client-display; npm install; npm run dev  # Vite :3000 (strictPort)
```
Backend lokal harus berjalan di port **8005** agar cocok dengan proxy Vite dan default smoke test **[FAKTA]**; Docker memakai 8000.
Di Windows, konversi PDF→PNG memakai paket `pdf-poppler`; di Linux/Docker memakai `pdftocairo` **[FAKTA]**.

## 5. Database setup (perlu persetujuan eksplisit)
- Instalasi baru: `npm run db:setup` (migrations + seed + superadmin dari env).
- Update skema: `npm run db:migrate:status` untuk melihat yang tertunda, lalu `npm run db:migrate` — hanya menjalankan file yang belum tercatat di `schema_migrations`. Backup dahulu.
- **Pertama kali di database lama**: wajib baseline (`node migrate.js --baseline=027_nowcasting_infographic_slides.sql`), lihat [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) §1.
- Backend container **tidak** menjalankan migration otomatis saat start **[FAKTA]** (CMD hanya `node index.js`).

## 6. Prosedur deploy yang disarankan [ASUMSI]
1. Backup volume `postgres_data` (mis. `pg_dump`) dan folder `server/uploads`.
2. Backup `server/data_dashboard_products.json` & `server/data_display_config.json`. Sejak 2026-12-13 keduanya di-bind-mount dari host, jadi tidak hilang saat rebuild. **Pertama kali** memakai mount ini, salin dulu versi terbaru dari container lama ke host (`docker cp portal_backend:/app/data_dashboard_products.json server/`), karena file di host menggantikan isi container. File harus sudah ada di host; bila tidak, Docker membuat folder dan backend gagal membaca konfigurasi.
   - **`server/templates`** (sejak 2026-12-23) juga di-bind-mount karena template PDF (EJS) dapat diedit dari Admin → Produk Dashboard. Sebelum deploy pertama dengan mount ini, ambil template yang pernah diedit dari container lama **ke folder terpisah** (`docker cp portal_backend:/app/templates ./templates_container_lama`), bandingkan, lalu salin hanya editan yang ingin dipertahankan ke `server/templates`. Jangan langsung menimpa: container lama bisa berisi versi lebih lama daripada repo.
   - Hasil edit admin kini mengubah file yang ter-track git di server. Cek `git status` sebelum `git pull`.
3. `docker compose build portal_backend portal_frontend` lalu `docker compose up -d portal_backend portal_frontend`.
4. Migration hanya bila disetujui. Versi ini membutuhkan `037_metar_versions.sql`: sebelum dijalankan, METAR baru tidak bisa disimpan (sync gagal dengan pesan yang jelas), sedangkan data lama tetap terbaca. `038_lewotobi_sosmed.sql` diperlukan untuk kirim sosmed Lewotobi; sebelum dijalankan, hanya tombol kirim itu yang menolak. Aktifkan juga sakelar sosmed Lewotobi di Admin → Produk Dashboard, dan pastikan workflow n8n mengenali `produk: "lewotobi"`. `039_prakicu_verifikator.sql` diperlukan untuk Prakicu Verifikator; sebelum dijalankan, hanya halaman itu yang menampilkan pemberitahuan. `040_alarm_sound.sql` membuat bunyi alarm mengikuti akun; sebelum dijalankan, pilihannya hanya tersimpan di browser masing-masing (file unggahan tetap di `uploads/alarm/`). `041_met_report.sql` diperlukan untuk menyimpan Met Report dan PDF gabungannya. `042_bmkgsatu_templates.sql` diperlukan untuk template Sinoptik BMKGSatu; sesudahnya isi template bersama dengan `docker compose exec portal_backend node scripts/import-bmkgsatu-templates.js --jalankan`. `043_climat.sql` diperlukan untuk CLIMAT; sebelum dijalankan, hanya halaman itu yang menampilkan pemberitahuan. Sesudahnya admin memilih petugas di CLIMAT → Petugas. `044_siaran_pers.sql` diperlukan untuk Siaran Pers; sesudahnya impor slidenya (`node scripts/import-infographics.js --form=siaran-pers --jalankan`) dan pastikan workflow sosmed n8n mengenali `produk: "siaran-pers"`.
   - Papan Forecaster (2026-12-31): centang **Get Wxrev** sekali di Admin → Produk Dashboard, grup Tools, supaya baris WXREV NTT tampil. Tanpa migration.
   - Kirim GTS (2026-12-28): tambahkan webhook bernama memuat `GTS` di Admin → Webhook Umum (superadmin). Workflow-nya harus mengenali `produk` `taf`, `metar`, dan `aerodrome`, atau pakai webhook terpisah (`GTS METAR`). Pembaruan langsung memakai Server-Sent Events; bila ada reverse proxy lain di depan port 3001, pastikan `/api/realtime/stream` tidak ditampung (buffering).
5. Database baru/lain: masukkan slide infografis dari file (`docker compose exec portal_backend node scripts/import-infographics.js --jalankan`, lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §6). Tanpa ini infografis Harian/Mingguan/Bandara kosong.
6. Verifikasi `/api/health`, login, dan smoke test (lihat [TESTING_GUIDE.md](TESTING_GUIDE.md)).

**Jangan** menjalankan `docker compose down -v`, menghapus volume, atau folder `mysql_data`/`server/uploads`.

## 7. Yang belum diketahui
- Reverse proxy/TLS di depan port 3001 dan domain portal **[BELUM DIKETAHUI]** (`COOKIE_SECURE` dan `CORS_ORIGINS` bergantung pada ini).
- Proses backup yang berjalan saat ini **[BELUM DIKETAHUI]**.
- Host n8n yang dipakai produksi: compose mengarah ke satu domain, sedangkan default URL METAR di kode mengarah ke domain lain **[FAKTA]** — mana yang aktif **[BELUM DIKETAHUI]**.
