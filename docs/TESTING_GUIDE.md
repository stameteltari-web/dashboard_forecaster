# Testing Guide

Label: **[FAKTA]** · **[ASUMSI]** · **[BELUM DIKETAHUI]**.

## 1. Kondisi saat ini
- **Tidak ada test runner/unit test** (tidak ada Jest/Vitest/Mocha, tidak ada script `test` di package.json manapun) **[FAKTA]**.
- Yang tersedia:

| Alat | Perintah | Cakupan |
|---|---|---|
| ESLint client | `cd client; npm run lint` | React hooks, refresh, unused vars |
| ESLint display | `cd client-display; npm run lint` | idem |
| Build client | `cd client; npm run build` | Memastikan bundle Vite berhasil |
| Syntax check server | `cd server; npm run lint` | Hanya `node --check index.js` (file lain tidak dicek) |
| Security smoke test | `cd server; npm run smoke:security` | Health 200, mutasi tanpa login 401, mutasi tanpa CSRF 403, data NIP/TTD & endpoint panel admin tanpa login 401, proxy aset ke host lokal/privat ditolak, webhook sosmed tanpa secret ditolak. Mode login butuh `SMOKE_ADMIN_USER`/`SMOKE_ADMIN_PASSWORD` (default base URL `http://127.0.0.1:8005`) |
| Regression manual | `server/scratch/regression_test.js` | Skrip ad-hoc; **menulis ke database** — baca dulu sebelum menjalankan |
| Checklist manual | `SECURITY_ROLLOUT.md` §5 | Login/logout, save & recall harian/mingguan/bandara, QC, PDF & PNG, sosmed/WA, audit log |

## 2. Minimum testing setelah perubahan

| Jenis perubahan | Wajib |
|---|---|
| Frontend (`client/`) | `npm run lint` + `npm run build`; uji manual halaman terkait di browser (dev server) |
| `client-display/` | `npm run lint` + `npm run build` |
| Backend route/service | `node --check <file>` untuk setiap file yang diubah; jalankan server lokal; panggil endpoint terkait (cek status code, auth 401/403, CSRF); `npm run smoke:security` |
| Auth/CSRF/role | Smoke test penuh (dengan kredensial test) + uji manual akses tiap role (lihat [AUTHORIZATION_MATRIX.md](AUTHORIZATION_MATRIX.md)) |
| PDF/EJS/Puppeteer | Generate PDF/preview untuk produk terkait; periksa hasil visual |
| SQL/migration | Hanya dengan persetujuan; uji pada database lokal/salinan; `npm run db:migrate:status` sebelum & sesudah; file tetap ditulis **idempotent**; cek efek data pada UPDATE/DELETE |
| TAF verification engine | Bandingkan hasil `run` untuk tanggal sampel sebelum & sesudah perubahan (persentase per parameter tidak boleh berubah tanpa alasan) |

## 3. Data uji
- Gunakan database lokal/dev, bukan produksi.
- Gunakan akun test dari `.env` lokal (`INITIAL_ADMIN_*` / `SMOKE_*`); jangan memakai kredensial personel nyata.
- Tanggal `tgl_id` adalah kunci unik — menyimpan produk dengan tanggal yang sudah ada **menimpa** record tersebut.

## 4. Rekomendasi (belum diimplementasikan) [ASUMSI]
- Tambah unit test untuk fungsi murni: `utils/security.js`, `services/tafVerificationEngine.js`, `utils/scheduleHelpers.js`, `utils/nowcastingHelper.js`.
- Tambah integration test API dengan database test terpisah.
Menambah framework test adalah perubahan dependency → minta persetujuan dahulu.
