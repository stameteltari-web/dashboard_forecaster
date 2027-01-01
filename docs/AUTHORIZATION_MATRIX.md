# Authorization Matrix

Label: **[FAKTA]** · **[ASUMSI]** · **[BELUM DIKETAHUI]**.

## 1. Mekanisme autentikasi
- Login `POST /api/auth/login` → bcrypt compare → JWT (payload: `id, username, role, roles, division, team_role, display_name`, berlaku 24 jam) disimpan di cookie **HttpOnly** `token`, `sameSite=strict`, `secure` mengikuti `COOKIE_SECURE` atau deteksi HTTPS **[FAKTA]**.
- CSRF double-submit: cookie `csrfToken` (bukan HttpOnly) harus sama dengan header `X-CSRF-Token` untuk method non-GET/HEAD/OPTIONS **bila cookie `token` ada** **[FAKTA]** (`middleware/csrfProtection.js`).
  - Path dikecualikan: `/api/auth/login`, `/api/webhook/callback`, `/api/sosmed/callback`, `/api/sosmed/finalize`, `/api/sosmed/publish-callback`, `/api/taf-db/webhook`, `/api/metar-db/webhook`.
- `requireAuth` memverifikasi JWT; role diambil dari **payload token**, bukan DB → perubahan role baru berlaku setelah login ulang **[FAKTA]**.
- `requireRole(...roles)`: lolos bila user punya salah satu role yang diminta, atau `superadmin` **[FAKTA]**.
- Tidak ada lock akun / MFA; rate limit login 10 percobaan / 15 menit per IP **[FAKTA]**.
- Login berhasil dan password salah (untuk username yang ada) dicatat di `audit_logs` sejak 2026-12-23. IP pengguna (audit log & rate limit) diambil dari `X-Forwarded-For` sesuai jumlah proxy di `TRUST_PROXY_HOPS`, lihat [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) §3.

## 2. Role
| Role | Keterangan |
|---|---|
| `superadmin` | Akses penuh; satu-satunya yang dapat hapus history produk, kelola `webhooks_admin`, memberi role superadmin |
| `admin` | Panel admin, konfigurasi, jadwal, user (terbatas) |
| `forecaster` | Akun operasional prakirawan |
| `observer` | Akun operasional observasi (catatan: migration 014 mengonversi `observer` → `forecaster`; dengan pencatat migration hal ini tidak terulang setelah baseline) |
| `teknisi` | Akun operasional teknisi |

`team_role` (mis. KETUA_TIM_FCT, KOORBID, KEPALA_STASIUN) dan `division` dipakai untuk jadwal/verifikator; **tidak** dipakai untuk otorisasi API **[FAKTA]**, kecuali Prakicu Verifikator: `KETUA_TIM_FCT` boleh mengisi curah hujan (`canManage` di `services/prakicuService.js`, dibaca dari DB).

## 3. Matriks akses API (ringkas)

`✔` diizinkan · `—` ditolak · `P` publik (tanpa login).

| Kelompok endpoint | Publik | forecaster/observer/teknisi | admin | superadmin |
|---|---|---|---|---|
| Recall produk (GET daily/weekly/bandara recall), dashboard arsip, ticker, quick links, logbook GET, assets GET & proxy, display GET, nowcasting GET, templates GET, auto-format GET, sop GET, sosmed config GET, aerodrome list/pdf, dashboard-products GET, taf performance | P | ✔ | ✔ | ✔ |
| Simpan produk (daily/weekly/bandara/aerodrome/flight-doc/nowcasting), muat data Bandara terakhir (`GET /bandara/latest`), prospek Mingguan sebelumnya (`GET /weekly/previous`), input terakhir Cari Template (`GET /daily|weekly|bandara/recent`), preview infografis Bandara (`POST /bandara/preview-infographic`), PDF, QC approve/update, sosmed send/publish/status/resume/whatsapp, logbook POST, AI analyze, render & ekspor PNG/ZIP infografis arsip, daftar grup infografis aktif (`GET /dashboard/infographic-groups`), upload gambar fenomena, arsip terpaginasi/riwayat/versi/ekspor CSV & catat unduhan (`/dashboard/archive*`), status produksi dashboard (`GET /dashboard/production-status`) | — | ✔ | ✔ | ✔ |
| Data ber-NIP/TTD: `GET /forecasters`, `/dashboard-products/katim-forecaster`, `/aerodrome/default-verifikator` (sejak 2026-12-23) | — | ✔ | ✔ | ✔ |
| Templates, auto-format, SOP (CRUD), assets POST | — | ✔ (**tidak dibatasi role**) | ✔ | ✔ |
| TAF/METAR DB CRUD, rekap kualitas METAR (`GET /metar-db/quality`), sync, verifikasi run, cek cetak & ringkasan rekap verifikasi, TAF Validator (`/taf-validator/*`, hanya baca kecuali `sync-metar` yang mengisi Data METAR dari n8n), METAR Validator (`/metar-validator/validate`, hanya baca), Met Report Teks & Generator (`/met-report/*`; hapus laporan tersimpan hanya observer, pembuat, atau admin), Get Wxrev (`GET /wxrev`, tidak menyimpan), GenME45 (`/me45`, tidak menyimpan), Metar Doc Generator (`/metar-doc/*`, meng-assign METAR yang belum punya observer) | — | ✔ | ✔ | ✔ |
| Pembaruan langsung (`/realtime/*`: nama yang sedang mengedit), kirim GTS TAF, METAR & Aerodrome (`/taf-validator/send-gts`, `/metar-validator/send-gts`, `/aerodrome/:id/send-gts`), kirim Met Report ke WhatsApp (`/met-report/send-wa`) | — | ✔ | ✔ | ✔ |
| Dashboard Observer (`/dashboard/observer/*`, hanya baca), aktivitas akun sendiri (`/profile/activity`) | — | ✔ | ✔ | ✔ |
| Template BMKGSatu (`/bmkgsatu/templates`): baca, simpan dan hapus milik sendiri | — | ✔ | ✔ | ✔ |
| Template BMKGSatu bersama: buat, ubah, hapus | — | — | ✔ | ✔ |
| Alarm produk (`GET /alarms`, hanya baca), bunyi alarm akun sendiri (`/alarms/sound`, `/alarms/sound/file`) | — | ✔ | ✔ | ✔ |
| Pengaturan alarm produk (`/alarms/settings`) | — | — | ✔ | ✔ |
| Prakicu Verifikator: rekap, PDF, baca berkas, simpan prakicu (`/prakicu/*`) | — | ✔ (prakicu terkunci setelah curah hujan terisi) | ✔ | ✔ |
| Prakicu Verifikator: isi & impor curah hujan, hapus prakicu, ubah prakicu yang terkunci | — | hanya `team_role` `KETUA_TIM_FCT` | ✔ | ✔ |
| CLIMAT: baca laporan, hitung tanpa menyimpan, data normal (`GET /climat/*`, `POST /climat/:bulan/hitung`) | — | ✔ | ✔ | ✔ |
| CLIMAT: unggah, simpan laporan dan data normal | — | hanya akun di `climat_petugas` | ✔ | ✔ |
| CLIMAT: memilih petugas (`/climat/petugas`) | — | — | ✔ | ✔ |
| Siaran Pers (`/siaran-pers/*`: baca, preview, simpan, unduh, hapus) | — | ✔ | ✔ | ✔ |
| Import CSV GTS TAF/METAR (`/taf-db/import-csv`, `/metar-db/import-csv`) | — | — | ✔ | ✔ |
| Re-assign TAF/METAR yang sudah ter-assign | — | — | ✔ | ✔ |
| Jadwal: `my`, `today-sop`, archives, PDF, shift-codes GET; tukar shift (ajukan, respon peer, batal) | — | ✔ | ✔ | ✔ |
| Jadwal: kelola bulanan, publish/arsip, OCR, team leaders, SOP shift code; respon admin tukar shift | — | — | ✔ | ✔ |
| Ringkasan admin & audit log (`GET /admin/summary`, `/admin/audit-logs`) | — | — | ✔ | ✔ |
| Users (CRUD) | — | — | ✔ (hapus hanya forecaster; tidak dapat memberi superadmin; tidak dapat mengubah/menghapus akun superadmin) | ✔ |
| Forecasters PUT/DELETE/TTD, quicklinks/ticker/display/sosmed config & caption-keys/caption-preview/dashboard-products/flight-doc defaults/infographics (termasuk grup & latar event, editor visual, pustaka gambar, riwayat versi)/database-webhooks-admin | — | — | ✔ | ✔ |
| Info Cuaca Lewotobi (`/lewotobi/*`: opsi, data peta, daftar, preview, simpan, unduh PDF, hapus), data batas wilayah (`GET /geo/*`, hanya baca) | — | ✔ | ✔ | ✔ |
| Nowcasting upload-map & map-config | — | — | — (bug, lihat §5) | ✔ |
| Hapus history produk (`DELETE /dashboard/:type/:tglId`), `webhooks_admin` | — | — | — | ✔ |
| Webhook n8n (`sosmed/callback`, `sosmed/finalize`, `webhook/callback`, `taf-db/webhook`, `metar-db/webhook`) | Shared secret | | | |
| Callback kirim sosmed (`sosmed/publish-callback`) | Token HMAC per pengiriman (tanpa login) | | | |

## 4. Matriks akses UI (frontend)
| Area | Penjaga | Perilaku |
|---|---|---|
| `/` Dashboard | tidak ada | Publik; aksi tertentu memerlukan login (401 → `GlobalLoginModal`) |
| `/tutorial` | tidak ada | Publik; hanya teks panduan, tanpa data dari server |
| Halaman produk & database & profil & BMKGSatu | `ProtectedRoute` | Belum login → `/forecaster-login` |
| `/admin/*` | `AdminLayout` | Belum login → `/login`; tanpa role admin/superadmin → `/` |
| Menu admin di sidebar | `Sidebar.jsx` | Hanya tampil untuk admin/superadmin |
| Menu profil | `Sidebar.jsx`/`TopNavbar.jsx` | Semua akun yang login (sejak 2026-12-31) |
| Pilihan dashboard Observer/Forecaster | `DashboardModeContext` | Hanya mengatur tampilan dan alarm; tidak membatasi halaman |

**Sesi habis saat halaman terbuka** (`GlobalLoginModal`): akun dengan role forecaster/observer/teknisi (termasuk yang juga admin) memilih nama, dengan nama pemilik sesi sudah terpilih; akun khusus admin mengetik username. Tanpa data akun, `/admin/*` memakai form admin dan halaman lain form petugas. Kedua form bisa ditukar.

Penjagaan UI hanya kosmetik; otorisasi sebenarnya ada di server.

## 5. Temuan otorisasi & keputusan pemilik project (2026-12-11)

| # | Temuan | Keputusan / status |
|---|---|---|
| 1 | **Nowcasting map**: `requireRole([...])` dengan array → hanya superadmin lolos (`routes/nowcasting.js` L38, L60) | Nowcasting sementara Under Construction; bug dibiarkan sampai modul diaktifkan lagi |
| 2 | **CRUD SOP/templates/auto-format & `POST /assets`** hanya memerlukan login | Dimaksudkan khusus admin; **server belum menegakkan** (hanya UI yang membatasi) |
| 3 | **QC approve** oleh user login mana pun | **Disengaja** — QC mandiri |
| 4 | **Recall produk & `/dashboard` publik** | Belum dibahas |
| 5 | **`/uploads` publik** | TTD kini disimpan sebagai base64 di DB (`admin_users.ttd_path`, `forecasters.ttd_path`), bukan file — risiko TTD via `/uploads` berkurang. PDF/PNG/avatar tetap publik |
| 6 | **`POST /api/webhook/callback`** lolos bila `N8N_SECRET_KEY` kosong | **Diterima selama development** (n8n belum mengirim key). Wajib diaktifkan sebelum produksi |
| 7 | **`taf-db`/`metar-db` webhook** tanpa secret bila DB & env kosong | Sama dengan #6 |
| 8 | `GET /api/auth/forecasters` publik (dropdown login) | Belum dibahas |
| 9 | Admin biasa dapat mengubah password/role atau menghapus akun superadmin | **Diperbaiki** (2026-12-23): `assertCanManageAccount` di `routes/users.js` & `routes/forecasters.js` → 403 |
| 10 | NIP & TTD dapat diambil tanpa login lewat 3 endpoint GET | **Diperbaiki** (2026-12-23): wajib login |

Perubahan perilaku akses tetap **memerlukan persetujuan pemilik project**.
