# Changelog

Disusun dari `git log` dan working tree pada 2026-12-10. Pesan commit asli umumnya berupa daftar file, sehingga ringkasan di bawah adalah interpretasi dari file yang berubah **[ASUMSI]** kecuali disebut lain.

## [Unreleased] — working tree belum di-commit
- **NIP forecaster di `migrate.js`** (2026-12-13): `seedForecasterNips()` mengisi NIP 18 akun forecaster (daftar per username, format `8 6 1 3`) **hanya bila kosong**, lalu menyalinnya ke tabel `forecasters` yang NIP-nya kosong. NIP yang sudah diisi/diubah lewat UI tidak ditimpa. `helny.milla` belum punya NIP di data mana pun.
- **Callback status kirim sosmed** (2026-12-13): workflow n8n bisa > 90 detik. Payload publish kini berisi `send_id`, `callback_url`, `callback_token`; n8n memanggil `POST /api/sosmed/publish-callback` `{ send_id, token, status, pesan }`. Token HMAC per pengiriman (tanpa tabel/migration). Bila response n8n tanpa status/timeout → tunggu callback maks. `SOSMED_CALLBACK_WAIT_MINUTES` (default 5) → `Belum Dikonfirmasi`. Callback pengiriman lama ditolak (409).
- **docker-compose** (2026-12-13): `portal_backend` meneruskan `R2_*`, `PUBLIC_BASE_URL`, `SOSMED_CALLBACK_*`, `N8N_TAF/METAR_WEBHOOK_URL`, `METAR_SYNC_MINUTE_OFFSET`, `ENABLE_TAF_SCHEDULE_AUTO_ASSIGN` (default kosong); bind-mount `data_dashboard_products.json` & `data_display_config.json`. `.env.example` dilengkapi.
- **Verifikasi TAF: peringatan cetak & ringkasan rekap** (2026-12-13): `GET /api/taf-verification/report-check` + modal "Ada TAF yang masih berjalan" sebelum Cetak PDF; `POST /api/taf-verification/ai-summary` (AI Gemini → cadangan ringkasan sistem) dengan panel di tab Rekapitulasi & Analitik.
- **Perbaikan PDF rusak** (2026-12-13): Laporan Verifikasi TAFOR (`/api/taf-verification/report-pdf`) dan PDF Jadwal Dinas (`/api/schedules/monthly/:id/pdf`) tidak bisa dibuka. Puppeteer 23 mengembalikan `Uint8Array`, yang dikirim Express sebagai JSON (`{"0":37,...}`). Hasil `page.pdf()` kini dibungkus `Buffer.from()`.
- **Perbaikan Get TAF n8n** (2026-12-13): payload n8n memakai jam terbit (`05:00:00`, …), sehingga semua TAF dilewati ("0 TAF baru"). Slot kini dibaca dari masa berlaku di sandi; baris header GTS dibuang; versi COR menimpa versi asli (`services/tafSyncService.js`).
- **Import CSV GTS TAF & METAR** (khusus admin/superadmin): `POST /api/taf-db/import-csv`, `/api/metar-db/import-csv`, parser `utils/gtsCsv.js`, tombol `components/shared/CsvImportButton.jsx`. Dicatat `taf.import_csv` / `metar.import_csv`.
- **Status kirim sosmed dari response n8n** (2026-12-13): portal menunggu balasan maks. 90 detik. `{status:'Terkirim'}` → Terkirim; `{status:'ERROR'}` / HTTP error / webhook tidak terjangkau → ERROR; timeout/524/balasan tanpa status → status baru **`Belum Dikonfirmasi`** (ikon oranye, klik untuk kirim ulang). `Sending` yang terputus karena server restart juga tampil `Belum Dikonfirmasi` (pelacak in-memory `services/sosmedDispatchTracker.js`). Workflow n8n perlu node Respond to Webhook di akhir.
- **Tampilan** (2026-12-13): jarak kiri-kanan semua halaman disamakan dengan Harian/Mingguan (`w-full px-3 sm:px-4 mt-4`). Yang diubah: Bandara (`fullWidth`), Aerodrome, Flight Doc (lepas `container`/`max-w-6xl`), Data TAF, Data METAR, Verifikasi TAF, Performa (sebelumnya tanpa padding), dan halaman Under Construction. Aturan dicatat di skill `bmkg-form-ui`.
- **Kirim sosmed alur baru** (2026-12-13, permintaan pemilik project; n8n tidak lagi mengembalikan gambar preview):
  - Tombol kirim di arsip dashboard membuka **preview infografis**; tombol **Kirim ke Sosmed** ada di preview. `SosmedQCModal` tidak dipakai lagi (file & endpoint lama dipertahankan).
  - Endpoint baru `POST /api/sosmed/publish`. Payload ke n8n: `{ produk, produk_label, tanggal, links[], caption, caption_source }`. Status `Sending` → `Terkirim` (n8n membalas 2xx) / `ERROR`.
  - **Caption**: AI generate (Gemini) dulu; bila gagal/nonaktif → salah satu caption manual dipilih **acak**. Caption manual (min. 3), caption WhatsApp (satu, belum dikirim), toggle & instruksi AI diatur di Admin → Produk Dashboard → Webhook & Sosmed. Template memakai key `{{...}}` dari data form (`server/utils/sosmedCaption.js`).
  - Endpoint admin `GET /api/sosmed/caption-keys`, `POST /api/sosmed/caption-preview`.
- **Bandara** (2026-12-13, permintaan pemilik project):
  - **Self QC**: simpan langsung berstatus `QC PASS`, tanpa menekan QC PASS di dashboard.
  - Tombol preview kini menampilkan **infografis EJS** dari isian form yang belum disimpan (`POST /api/bandara/preview-infographic`), dengan tombol **Simpan (QC PASS)** di preview. `PreviewBandaraModal` tidak dipakai lagi.
  - **Diperbaiki**: modal "Data Ditemukan" saat recall tidak bisa diklik karena prop salah (`onAction`/`onClose` → `onEdit`/`onDashboard`/`onDismiss`).
- **Diperbaiki** (2026-12-13): pop over pindah level di form Harian kini muncul di dekat kursor. Koordinat diambil dari event klik asli (`nativeEvent`), lalu kotak diletakkan di atas/bawah kursor dan dijaga tetap di dalam layar.
- Server: `renderSlidesForRow()` dipisah dari `renderArchiveSlides()` (`services/infographicRenderService.js`) agar bisa merender baris sementara; perilaku arsip tidak berubah.
- **Diperbaiki** (2026-12-12): Simpan Bandara gagal 400 "Invalid statusSosmed" karena `buildBandaraPayload` mengirim default `'-'`; kini `Belum Terkirim` (sama dengan Harian/Mingguan dan default server). Bug lama, bukan dari perubahan form 2026-12-12.
- **Ditambahkan** (2026-12-12): Infografis EJS **Prakiraan Cuaca Bandara** (varian biru, `server/templates/infographics/bandara/`: 4 kartu periode + Peringatan Dini, dan Contact Person) dengan slot foto background opsional. **Diperbaiki**: `computeBandara` kini membaca `raw_json` asli `{pagi,siang,malam,dinihari}` (sebelumnya mencari `raw_json.periods` sehingga selalu kosong); `sampleData` & variabel editor diperbarui. Slide dimasukkan ke DB lokal dalam status nonaktif. Lihat INFOGRAPHICS.md §4e.
- **Ditambahkan** (2026-12-12): Form Bandara — tombol **Muat Data Terakhir** (endpoint baru `GET /api/bandara/latest`, login, hanya baca) dan **pembuat sandi awan** (`components/bandara/CloudCodeBuilder.jsx`). **Diperbaiki**: `parseBandaraRecallData` menggabungkan tiap periode dengan state kosong (`raw_json` tidak lengkap tidak merusak form); baris Cuaca di `PreviewBandaraModal` kini memakai `genA`/`genB` (sebelumnya field `cuaca_1/2` yang tidak ada). Format `raw_json`/`peringatan` tidak berubah.
- **Diubah** (2026-12-12): Font aplikasi diganti dari Inter menjadi **Poppins** (judul, label, tombol) + **Nunito** (isi); JetBrains Mono untuk sandi. Link font disatukan di `client/index.html` (Roboto dihapus); meta description dikoreksi ke "Kelas I".
- **Ditambahkan** (2026-12-12): Komponen form bersama `client/src/components/form/` (`FormCard`, `Field`, `Button`, `Badge`, `SegmentedTabs`, `SessionBanner`, `fieldClass`). `FormHeader` & `ProductFormLayout` memakainya. Tampilan 5 form produk (Harian, Mingguan, Bandara, Aerodrome, Flight Doc) dan sub-komponen/modalnya diseragamkan: card `rounded-2xl` border `#E6E7E8`, label min. 12px, palet BMKG.
- **Ditambahkan** (2026-12-12): Sesi form di browser (`hooks/useFormSession.js`): isian 5 form produk disimpan di localStorage per akun & per form selama 24 jam. Pindah menu / refresh melanjutkan draf (banner "Sesi sebelumnya dipulihkan"); dihapus lewat **Mulai Baru** atau logout. Flight Doc hanya menyimpan field teks (aset tidak). Tidak mengubah payload save/recall.
- **Ditambahkan** (2026-12-12): Skill `.claude/skills/bmkg-form-ui` (aturan desain form) dan `.claude/launch.json` (dev server client).
- **Ditambahkan**: Database TAF (`/database/taf`, `routes/tafDatabase.js`, `services/tafSyncService.js`).
- **Ditambahkan**: Database METAR + scheduler sync 6-jam UTC (`/database/metar`, `routes/metarDatabase.js`, `services/metarSyncService.js`).
- **Ditambahkan**: Verifikasi TAF SOP/024/DM/X/2025 & laporan PDF (`/taf-verification`, `routes/tafVerification.js`, `services/tafVerificationEngine.js`).
- **Ditambahkan**: Halaman Performa forecaster (`/performa`).
- **Ditambahkan**: Admin Webhook Database (`/admin/database-webhooks`, `routes/databaseWebhooksAdmin.js`).
- **Migration**: `028_taf_verification.sql`, `029_taf_metar_webhook_settings.sql`, `030_taf_webhook_url.sql`.
- **Diubah**: `App.jsx`, `api/client.js`, `ForecasterPerformanceCard.jsx`, `Sidebar.jsx`, `navConfig.js`, `server/index.js`, `middleware/csrfProtection.js` (pengecualian CSRF webhook TAF/METAR).
- **Dokumentasi**: folder `docs/` dan `CLAUDE.md` dibuat (audit onboarding).
- **Diubah (2026-12-11)**: Nowcasting kembali Under Construction — route `/nowcasting` menampilkan `UnderConstructionPage`, `navConfig.js` `implemented: false`. Halaman & API tidak dihapus.
- **Diperbaiki (2026-12-11)**: teks "Kelas II" → "Kelas I" di `navConfig.js` (subjudul default) dan `server/config/infographicForms.js` (footer template contoh).
- **Migration (2026-12-11)**: `031_prospek_nip.sql` mencatat kolom `database_prospek.nip` (idempotent, belum dijalankan).
- **Diubah (2026-12-11)**: pencatat migration `schema_migrations` (`server/utils/migrationRunner.js`); `migrate.js` & `setup-db.js` hanya menjalankan file yang belum tercatat, per file dalam transaksi; opsi `--status`, `--baseline`, `--baseline=<file>`; script `npm run db:migrate:status`. Database lama wajib baseline sekali. **Database lokal** (`localhost/portal_forecaster`): baseline sampai `027` dijalankan 2026-12-11, `028`–`031` diterapkan. Database produksi: belum.
- **Diperbaiki (2026-12-11)**: olahan Infografis EJS Harian dihitung dari input mentah `raw_checkboxes` (sebelumnya memecah teks agregat — jumlah kab/kota salah untuk "A dan B" / "Seluruh … NTT"); `tgl_id` bertipe Date kini dibaca benar (sebelumnya infografis arsip memakai tanggal hari ini); `computeNowcasting` tidak lagi memanggil fungsi yang tidak ada. Variabel baru `computed.days[]`, `level_defs`, `level_order`, `any_warning`, `source` (`utils/infographicDataEnricher.js`, `config/infographicForms.js`).
- **Diperbaiki (2026-12-11)**: `POST /api/dashboard/render-infographic` memakai konteks EJS yang sama dengan preview editor (`data`, `computed`, `assets`, `formId`) via `buildInfographicAssets()`; konteks lama tetap tersedia.
- **Ditambahkan (2026-12-11)**: template Infografis EJS Peringatan Dini 3 Harian (4 slide) di `server/templates/infographics/harian/` sesuai key visual BMKG. Di database **lokal** dimasukkan ke `infographic_templates` (form `harian`, slide_order 3–6, nama `PD3 KV - …`) dalam status **nonaktif**; slide lama tidak diubah. Database produksi belum. Skill desain `.claude/skills/bmkg-key-visual/`. Dokumentasi `docs/INFOGRAPHICS.md`.
- **Ditambahkan (2026-12-11)**: Infografis EJS Prospek Cuaca Mingguan (background putih, 10 file: cover, Dinamika maks. 5 halaman, peta 2 periode, peringatan dini, Contact Person) di `server/templates/infographics/mingguan/`. Di DB **lokal** dimasukkan sebagai slide nonaktif `PMG KV - …`. Olahan Mingguan dari `raw_json` (`computed.periods`, `dinamika_pages`, `catatan_hujan`), `computed.kontak` untuk semua form (`server/config/infographicContact.js`).
- **Ditambahkan (2026-12-11)**: gambar fenomena signifikan/regional di slide Dinamika (`phenomenonImages` di konfigurasi form; `utils/infographicPhenomena.js`). Endpoint `POST /api/dashboard/infographic-image` untuk upload manual bila gambar kosong/gagal; `render-infographic` kini mengembalikan `missingImages` dan melewati slide yang hasilnya kosong; panel upload di `ArchiveInfographicModal`; preview editor menampilkan placeholder untuk slide kosong.
- **Diperbaiki (2026-12-11)**: `computeMingguan` salah memecah kolom `pantauan` (literal array PostgreSQL).
- **Diubah (2026-12-11)**: helper format Mingguan dipindah dari `routes/pdf.js` ke `utils/mingguanFormat.js`, dan validasi proxy aset dari `routes/assets.js` ke `utils/assetProxyHelper.js`. Perilaku tidak berubah: payload PDF Mingguan identik, smoke test lolos.
- **Diubah (2026-12-11)**: skill `bmkg-key-visual` — varian background biru/putih (`references/base-slide-blue.ejs`, `base-slide-white.ejs`), kerangka `contact-slide.ejs`, aturan gambar fenomena.
- **Diubah (2026-12-11)**: Infografis Harian — slide Berita Atmosfer kini maks. 5 halaman (`03-berita-atmosfer-1..5.ejs`, `computed.dinamika_pages`) dengan gambar fenomena + upload manual, sama seperti Mingguan. Aturan fenomena dipakai bersama (`SIGNIFICANT_PHENOMENA`). Halaman ringkas (lebih dari 5 halaman) memakai `font_scale` agar tidak meluap, juga untuk slide Dinamika Mingguan. DB lokal: slide id 7 diganti jadi halaman 1, halaman 2–5 ditambahkan.
- **Diperbaiki (2026-12-11)**: Unduh PNG infografis arsip kini identik dengan preview. Endpoint baru `POST /api/dashboard/infographic-png` merender ulang slide di server dan memotretnya dengan Puppeteer, menggantikan html2canvas di `ArchiveInfographicModal`. Logika render dipindah ke `renderArchiveSlides()` (`routes/dashboard.js`); respons `render-infographic` tidak berubah.
- **Ditambahkan (2026-12-11)**: slide Contact Person Harian varian biru (`server/templates/infographics/harian/05-contact-person.ejs`). Di DB lokal: `PD3 KV - Contact Person`, urutan terakhir, aktif seperti slide Himbauan.
- **Ditambahkan (2026-12-11)**: tombol **Unduh Semua** di modal infografis arsip (`POST /api/dashboard/infographic-zip`, ZIP berisi PNG semua slide).
- **Diubah (2026-12-11)**: Kirim Sosmed menambahkan `infographic_images` (URL publik PNG infografis) ke payload n8n; field lama tetap. Penyimpanan publik baru `server/services/publicStorage.js`: Cloudflare R2 (dependensi baru `@aws-sdk/client-s3`) atau `uploads/public` + `PUBLIC_BASE_URL`. Env baru dicatat di `.env.example` (tanpa nilai). Render infografis dipindah ke `server/services/infographicRenderService.js`.
- **Dokumentasi (2026-12-11)**: peta lengkap menu sidebar di `PROJECT_OVERVIEW.md` §4; keputusan pemilik project (QC mandiri, status `Gagal`, client-display belum di-deploy, webhook tanpa key selama development).

## 2026-12-08
- `12d46ca` Flight Doc: webhook aset n8n (`026_flight_doc_asset_webhook.sql`), pengaturan di Admin Dashboard Products.
- `d612b40` TTD: seed tanda tangan forecaster dari `server/templates/TTD/` dalam `migrate.js`; perubahan route forecasters/pdf/profile & pdfService.
- `b5c5160`, `95dfb94`, `1bd3c4a`, `1966da2` Flight Document: generator DOCX (`docxService.js`), perbaikan template & halaman Flight Doc.

## 2026-12-03 – 2026-12-06
- `7094ff8` Portal forecaster, jadwal dinas & tukar shift, infografis, hardening keamanan (pesan commit asli).
- `ed92e56`, `59fa3c9`, `97a124f` Dockerfile/nginx client, perubahan App/API client.

## 2026-05-22
- `a460413` Hardening auth portal & kualitas frontend (pesan commit asli).

## 2026-04-09
- `b090bdc` Initial commit.

---
Aturan pemeliharaan: tambahkan entri di bagian **[Unreleased]** untuk setiap perubahan fitur, skema, API, atau aturan bisnis; pindahkan ke tanggal rilis saat di-deploy.
