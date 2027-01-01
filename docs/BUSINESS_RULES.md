# Business Rules

Hanya aturan yang **ditemukan di kode**. Label: **[FAKTA]** (dengan rujukan file) · **[ASUMSI]** · **[BELUM DIKETAHUI]**.
Jangan mengubah aturan di bawah tanpa persetujuan pemilik project.

## 1. Aturan umum produk (Harian, Mingguan, Bandara)

- **Satu record per tanggal**: `tgl_id` UNIQUE; simpan = upsert (`ON CONFLICT (tgl_id) DO UPDATE`). Menyimpan ulang menimpa record tanggal tersebut, termasuk `status_qc` dan `status_sosmed` yang dikirim client **[FAKTA]** (`routes/daily.js`, `weekly.js`, `bandara.js`).
- Tanggal wajib format `YYYY-MM-DD` (`requireDate`) **[FAKTA]**.
- Narasi disanitasi: hanya tag `b, strong, i, em, u, br, p, ul, ol, li`; atribut dibuang **[FAKTA]** (`utils/security.js`).
- Pemisah baris di dalam poin hanya `<br>` (di PDF menjadi poin tersendiri). Baris baru mentah (`\n`) dianggap spasi, sama seperti yang terlihat di editor (`flattenNarrative`, 2026-12-30). Sel cuaca Mingguan tetap memakai `\n` **[FAKTA]**.
- **Harian**: kalimat yang memuat "waspada" (termasuk waspadai, diwaspadai, kewaspadaan) seharusnya di Himbauan, bukan Dinamika Atmosfer (permintaan pengguna, 2026-12-30). Form hanya memperingatkan dan menawarkan pemindahan; server dan auto-save tidak menolak **[FAKTA]** (`client/src/utils/waspadaNarrative.js`).
- Nilai default status: `status_qc = 'NEED QC'`, `status_sosmed = 'Belum Terkirim'` **[FAKTA]**.
- Endpoint `recall` (GET) **tidak memerlukan login** **[FAKTA]**.
- Recall Harian & Mingguan mengembalikan **array berurutan** (meniru format GAS), bukan objek; client bergantung pada indeks (mis. `data[18]` = status sosmed harian, `data[19]` mingguan) **[FAKTA]** (`SosmedQCModal.jsx`). Mengubah urutan kolom akan merusak client.

## 2. Status QC

```mermaid
stateDiagram-v2
  [*] --> NEED_QC: save (default)
  NEED_QC --> QC_PASS: POST /api/qc/approve
  NEED_QC --> REJECTED: POST /api/qc/update
  NEED_QC --> REVISION: POST /api/qc/update
  QC_PASS --> NEED_QC: save ulang / qc/update
```
- Nilai valid: `NEED QC`, `QC PASS`, `REJECTED`, `REVISION` **[FAKTA]**.
- `qc/approve` & `qc/update` hanya butuh login — **tidak ada pembatasan role atau larangan self-approve di server** **[FAKTA]**.
- **QC mandiri adalah keputusan desain**: semua user login boleh memberi QC PASS, termasuk pembuat produk, agar produksi tidak tertunda menunggu verifikator (pemilik project, 2026-12-11). Jangan menambah pembatasan role QC tanpa persetujuan.
- **Tanggal Bandara memakai hari UTC** (pemilik project, 2026-12-31): target H+1 dihitung dari tanggal UTC, jadi pukul 00.00–07.59 WITA masih termasuk hari sebelumnya. Berlaku di form, Papan Produksi, dan alarm **[FAKTA]**.
- **Bandara memakai self QC** (pemilik project, 2026-12-13): form menyimpan dengan `statusQC = 'QC PASS'`, jadi tidak perlu menekan QC PASS di dashboard. Menyimpan ulang tetap QC PASS. Harian & Mingguan tidak berubah (default `NEED QC`).
- UI: tombol cetak/kirim sosmed untuk produk tertentu hanya aktif bila `QC PASS` (`ArsipTable.jsx`); dashboard menganggap produk "selesai" bila `QC PASS` **dan** `Terkirim` **[FAKTA]** (`DashboardPage.jsx`).
- Preview PNG diberi watermark sesuai status QC **[FAKTA]** (`pdfService.js`).

## 3. Distribusi sosial media / WhatsApp (via n8n)

### 3a. Alur aktif (2026-12-13, keputusan pemilik project)
n8n tidak lagi mengirim balik gambar preview. Alurnya:
1. Dashboard → tombol kirim → **preview infografis** (slide aktif grup infografis terpilih; pilihan grup muncul bila lebih dari 1 grup aktif, sejak 2026-12-19 — [INFOGRAPHICS.md](INFOGRAPHICS.md) §4f).
2. Tombol **Kirim ke Sosmed** → `POST /api/sosmed/publish` (produk harian/mingguan/bandara dan Lewotobi PD, harus `QC PASS`, `sosmedEnabled` tidak false).
3. Server membuat **caption**: AI (Gemini, `aiCaptionEnabled` default aktif) dulu; bila gagal → salah satu caption manual dipilih **acak**. Bila admin belum mengisi caption manual, dipakai 3 caption contoh bawaan.
4. Status `Sending`; di background slide dirender ke PNG, diunggah ke R2/`uploads/public`, lalu payload `{ produk, produk_label, tanggal, links[], caption, caption_source }` dikirim ke webhook.
5. Status ditentukan dari **response** n8n (keputusan pemilik project, 2026-12-13; workflow < 90 detik), ditunggu maks. **90 detik**. Workflow n8n perlu node **Respond to Webhook** di akhir:
   - `{ "status": "Terkirim" }` → `Terkirim`;
   - `{ "status": "ERROR", "pesan": "..." }`, HTTP 4xx/5xx, atau webhook tidak terjangkau → `ERROR` (kirim ulang dari dashboard);
   - timeout, HTTP 502/503/504/522/524, atau balasan tanpa field `status` (mis. mode respond "Immediately") → tetap `Sending` dan **menunggu callback** (lihat di bawah). Bila callback tidak tersedia/tidak datang → **`Belum Dikonfirmasi`**: ikon oranye di dashboard "cek akun sosmed, kirim ulang, atau hubungi admin" (klik → preview → Kirim ulang);
   - gagal render/unggah → `ERROR`.
   - `Sending` tanpa proses kirim aktif (mis. server restart di tengah pengiriman; pelacak in-memory `services/sosmedDispatchTracker.js`) ditampilkan sebagai `Belum Dikonfirmasi` di dashboard, dan boleh dikirim ulang.
6. **Callback n8n** (2026-12-13, keputusan pemilik project: workflow bisa > 90 detik). Payload publish juga berisi `send_id`, `callback_url`, `callback_token`. Di akhir workflow n8n memanggil `POST callback_url` dengan `{ "send_id": "...", "token": "<callback_token>", "status": "Terkirim" | "ERROR", "pesan": "..." }`.
   - Token = HMAC-SHA256(`send_id`) dengan kunci turunan `JWT_SECRET`; berlaku 24 jam, hanya untuk produk + tanggal + pengiriman itu. **Tanpa tabel baru / migration.**
   - Batas tunggu `SOSMED_CALLBACK_WAIT_MINUTES` (default 5 menit); lewat batas → `Belum Dikonfirmasi`. Callback yang terlambat tetap diterima dan mengganti status.
   - Callback dari pengiriman lama setelah ada kirim ulang ditolak (409). Selama menunggu callback, kirim ulang ditolak (409).
   - `callback_url` = `SOSMED_CALLBACK_URL` atau `PUBLIC_BASE_URL` + `/api/sosmed/publish-callback`; bila kosong/localhost/IP privat → `null` (n8n tidak bisa callback; status dari response saja).
   - Rekomendasi workflow: Webhook node respond **Immediately**, lalu HTTP Request ke `callback_url` di akhir (cabang sukses & gagal).
- Webhook: `productSettings[type].webhookUrl` (Admin → Produk Dashboard) → tabel `webhooks` n8n aktif → env `N8N_WEBHOOK_URL`.
- Caption WhatsApp (`waCaption`, satu template) disimpan tetapi **tidak** dikirim ke sosmed; disiapkan untuk tombol Kirim ke WA.
- Key caption `{{...}}`: umum `produk`, `tanggal`, `forecaster`; Harian `periode`, `ringkasan_peringatan`, `dinamika`, `himbauan`; Mingguan `periode`, `periode_1`, `periode_2`, `ringkasan_cuaca`, `dinamika`, `peringatan`; Bandara `ringkasan_periode`, `peringatan`; Siaran Pers `judul`, `periode`, `wilayah`, `analisis`, `himbauan` (teks singkat); Lewotobi `masa_berlaku`, `level`, `wilayah`, `narasi`, `dampak`, `rekomendasi`.

### 3b. Alur lama (tidak dipakai UI sejak 2026-12-13; endpoint dipertahankan)

```mermaid
sequenceDiagram
  participant UI as SosmedQCModal
  participant BE as Backend
  participant N as n8n
  UI->>BE: POST /api/sosmed/status (Sending)
  UI->>BE: POST /api/sosmed/send {tglId,type}
  BE->>BE: status_sosmed = On Process
  BE->>BE: render PNG infografis → R2 / uploads publik [background]
  BE-)N: payload (pdf_url, converted_images, infographic_images, narasi) [background]
  N->>BE: POST /api/sosmed/callback (secret) → previews, resumeUrl, Ready for QC
  UI->>BE: POST /api/sosmed/resume (pilihan slide)
  BE-)N: resumeUrl
  N->>BE: POST /api/sosmed/finalize (secret) → Terkirim / ERROR
```
- URL webhook diambil dari tabel `webhooks` (`name ILIKE '%n8n%' AND status='active'`), fallback `N8N_WEBHOOK_URL` **[FAKTA]**.
- **Infografis ke n8n** (2026-12-11, permintaan pemilik project). Bila produk punya slide infografis aktif, `/send` merender semua slide ke PNG di background, mengunggahnya ke penyimpanan publik, lalu menambahkan `infographic_images: [{ order, slide_id, slide_name, url }]` dan `infographic_storage` (`r2`/`local`) ke payload. Field lama (`pdf_url`, `converted_images`) tetap dikirim; workflow n8n memilih field mana yang dipakai.
  - Penyimpanan: Cloudflare R2 bila env `R2_*` lengkap; bila tidak, `server/uploads/public/` + `PUBLIC_BASE_URL`. Bila keduanya tidak tersedia, atau `PUBLIC_BASE_URL` menunjuk localhost/IP privat, `/send` **ditolak** dengan pesan, dan status sosmed tidak diubah.
  - Gagal render/upload → status `ERROR`, sama seperti kegagalan n8n.
  - Gambar fenomena yang belum diunggah tidak menghalangi: slide terkirim tanpa gambar itu.
  - URL diberi `?v=<timestamp>`; file ditimpa per tanggal (`infografis/<type>/<tgl>/NN-<slide>.png`).
- Sesi QC harian dipulihkan bila `status_sosmed='On Process'` dan `resume_url`+`previews_json` ada **[FAKTA]**.
- Slide wajib/default per tipe diatur di `sosmed_configs` **[FAKTA]**.
- Status sosmed valid: `Belum Terkirim`, `On Process`, `Ready for QC`, `Sending`, `Terkirim`, `ERROR`, `Belum Dikonfirmasi` (sejak 2026-12-13) **[FAKTA]**. Client juga mengirim `'Gagal'` (`SosmedQCModal.jsx`) bila pengiriman ke n8n gagal. Ini **disengaja**: workflow n8n tidak punya node error, jadi status gagal ditandai dari sisi portal (pemilik project, 2026-12-11). Namun `'Gagal'` belum ada di whitelist `STATUS_SOSMED` (`server/utils/security.js`), sehingga request tersebut saat ini **ditolak server (400)** dan status tidak tersimpan **[FAKTA]**.
- `api.finalizeSosmed` (`client/src/api/client.js`) memanggil `/api/sosmed/finalize` yang memerlukan secret webhook → panggilan dari browser akan 401 **[FAKTA]**; **[BELUM DIKETAHUI]** apakah masih dipakai.

## 4. Aerodrome Warning (AD_WRNG / WS_WRNG)
- `seqNo` wajib bilangan bulat ≥ 1; `validFrom` & `validTo` wajib **[FAKTA]** (`routes/aerodrome.js`).
- Aksi `ISSUE` → status `ACTIVE`. Aksi `CANCEL` → record baru dengan status `ENDED` dan `ended_at` diisi; bila `cancelledTargetId` ada, warning target diubah ke `CANCELLED` (dalam transaksi) **[FAKTA]**.
- `POST /:id/end` → status `ENDED` (komentar: "BAB V PerBMKG 1/2021") **[FAKTA]**.
- Nomor urut berikutnya disarankan via `GET /next-seq?tglUtc&type` **[FAKTA]**.
- Default stasiun `WATT`; jam operasional default produk 22:00–14:00 UTC (`opsConfig` di `dashboardProductsService.js`) **[FAKTA]**.

## 5. Flight Document
- `doc_key` unik per dokumen; dokumen per tanggal + jam UTC (termasuk jam kustom hingga 10 karakter) **[FAKTA]**.
- Generate PDF dan unduh DOCX/PDF dari form menyimpan dokumen lebih dulu, sehingga batas edit 1 jam dihitung sejak generate/unduh pertama bila belum pernah disimpan. `POST /generate-pdf` menolak (409) dokumen yang belum tersimpan (2026-12-24) **[FAKTA]**.
- Saat simpan: bila dokumen sudah ada dan **seluruh aset sudah OK, aset dikunci**; bila belum semua OK, aset boleh diperbarui **[FAKTA]** (komentar `routes/flightDoc.js` ~L350).
- Pengambilan aset: HTTP langsung (beberapa strategi header), fallback webhook n8n aset bila dikonfigurasi **[FAKTA]**.
- Upload aset manual maks 2 MB **[FAKTA]**.
- URL webhook: `flight_doc_settings` → pengaturan produk dashboard (`flight`) → tabel `webhooks` lama **[FAKTA]**.

## 5b. Info Cuaca Lewotobi (2026-12-18, permintaan pemilik project)
- Satu record per **terbitan** (bukan per tanggal); boleh banyak terbitan per hari **[FAKTA]** (`routes/lewotobi.js`).
- Masa berlaku **1, 2, atau 3 jam** dari jam mulai (WITA); jam & tanggal berakhir dihitung server (`computeEnd`) **[FAKTA]**.
- Mode `NORMAL` (Template 1) atau `PD` (Template 2). PD wajib intensitas + minimal 1 kecamatan. Level: Sedang–Lebat = WASPADA, Lebat–Sangat Lebat = SIAGA, Sangat Lebat–Ekstrem = AWAS (keterangan di template PD) **[FAKTA]** (`config/lewotobi.js`).
- Mode Normal mencakup cuaca **Cerah sampai Hujan Ringan** (permintaan pengguna, 2026-12-23); hujan sedang ke atas memakai mode PD.
- **Level per kecamatan** (2026-12-23, permintaan pengguna; opsional): satu terbitan PD boleh memuat beberapa level. Rinciannya disimpan di `input_json.kecamatanLevel`; `intensitas` dan `level` terbitan = yang **tertinggi** (dipakai arsip & kartu dashboard). Kecamatan tanpa level memakai intensitas terbitan. Bila semua kecamatan ternyata satu level, terbitan disimpan sebagai satu level biasa **[FAKTA]** (`resolveLevels`, `routes/lewotobi.js`).
- Wilayah disebut per **kecamatan** (keputusan pemilik project), bukan desa; desa boleh ditulis di "rincian lokasi".
- **Self QC**: simpan = `QC PASS` **[FAKTA]**.
- **Sosmed** (2026-12-25, permintaan pengguna; migration 038): hanya terbitan **PD**, dikirim per terbitan dari Arsip atau Papan Produksi lewat alur §3a. Mode Normal ditolak server. Menyimpan ulang terbitan mengembalikan status ke `Belum Terkirim`. Terbitan yang masa berlakunya lewat tetap bisa dikirim, dengan peringatan di preview **[FAKTA]**.
- Gambar PDF = komposisi peta interaktif menurut pilihan **Peta Upload / Overlay / Peta Lokasi Bawaan** (layer bawah radar/satelit opsional + peta batas wilayah + penanda) yang diekspor di browser; data URL PNG/JPEG ≤ 3 MB. Screenshot radar **tidak lagi wajib**: tanpa layer bawah, peta saja yang dimuat (keputusan pemilik project 2026-12-18). Layer bawah (≤ 4 MB) disimpan terpisah untuk edit ulang; Pemutakhiran menyalin posisi peta & penanda, tetapi tidak menyalin layer bawah. PDF dibuat ulang setiap simpan; bila gagal, data tetap tersimpan dan pesan `pdfError` dikembalikan **[FAKTA]**.
- Narasi/dampak/rekomendasi disimpan sebagai **teks polos** (tag HTML dibuang).

## 6. Verifikasi TAF (SOP/024/DM/X/2025)
Sumber: `services/tafVerificationEngine.js` **[FAKTA]**.
- Membandingkan TAF dengan METAR/SPECI pada **12 jam pertama**, 6 parameter: arah angin, kecepatan angin, visibilitas, presipitasi sedang/lebat, jumlah awan, tinggi awan.
- Arah angin benar bila selisih ≤ 60° atau kecepatan observasi < 10 kt; aturan khusus `VRB`.
- Kecepatan benar bila selisih ≤ 10 kt **dan** keberadaan gust sama.
- Visibilitas dibandingkan per kelas: <800, <1500, <3000, ≤5000, >5000 m.
- Jumlah awan: kelas (SKC/FEW/SCT/NSC/CAVOK/NCD) vs (BKN/OVC); otomatis benar bila NCD/CAVOK/NSC/SKC atau dasar awan > 5000 ft.
- Tinggi awan: benar bila keduanya ≥ 5000 ft; jika TAF < 1000 ft toleransi ±100 ft, selain itu ±30%. NCD dianggap 5000 ft.
- Grup BECMG: nilai di antara kondisi lama dan baru dianggap benar.
- Jam TAF valid: `00`, `06`, `12`, `18`; `taf_key = YYYY-MM-DD_HH` **[FAKTA]** (`routes/tafDatabase.js`, migration 028).
- `POST /api/taf-verification/run` dengan `resetAll=true` tanpa `date`/`month` **menghapus seluruh** `taf_verification_results` sebelum menghitung ulang **[FAKTA]**.
- Rekapitulasi 5 tabel: kinerja per forecaster, skill Wx & gust, change group, blindspot per 3 jam UTC, safety & severity log.

## 6b. TAF Validator (SOP TAF BMKG 2025, 2026-12-15)
Sumber: `server/utils/tafValidator.js` **[FAKTA]**. Validator hanya **memeriksa**; tidak mengubah alur Data TAF maupun verifikasi.
- Tingkat temuan: **galat** (format/aturan wajib), **peringatan** (anjuran SOP, perlu dicek forecaster), **info**. Galat tidak memblokir salin/simpan, tetapi meminta konfirmasi.
- **Identifikasi** (12.a): `TAF`/`TAF AMD`/`TAF COR`, ICAO harus bandara tanggung jawab El Tari (Lampiran 22: WATT FTID33; WATA, WATW, WATC, WATE, WATG, WATB, WATL, WATM, WATO, WATR, WATS, WATU, WATK FTID40; semua 24 jam), `YYGGggZ`, `NIL`/`CNL` tanpa kelompok sesudahnya, diakhiri `=` (15.c.3).
- **Validitas**: TAF biasa 24 jam mulai 00/06/12/18 (11.e, Tabel I); akhir jam 24.00 disandi tanggal berikutnya + 00 (12.h.1). AMD/COR: maks. 24 jam, awal tidak sebelum jam terbit; bila TAF slot itu ada di Data TAF, akhir periode harus sama dan awal di dalam periodenya (11.k, 11.n).
- **Angin** (12.b): `dddff(Gfmfm)KT`, ddd kelipatan 10, `00000KT` untuk tenang, P99 untuk ≥100 kt, gust ≥ ff + 10 kt; VRB dengan ff ≥3 kt → peringatan.
- **Visibilitas** (12.c): ≤800 m kelipatan 50, 800–5.000 m kelipatan 100, 5.000–9.999 m kelipatan 1.000, ≥10 km = 9999.
- **Urutan** angin → visibilitas → cuaca → awan (Template TAF; contoh TAF 5 "RA 4000" salah).
- **Cuaca** (12.d, Tabel 4678): kombinasi intensitas/deskriptor/fenomena valid, maks. 3 kelompok, `NSW` hanya di kelompok perubahan. Konsistensi FG <1.000 m, BR 1.000–5.000 m, HZ/FU/DU/SA ≤5.000 m → peringatan (Lampiran 21).
- **Awan** (12.e): `FEW/SCT/BKN/OVC hhh(CB/TCU)`, `VVhhh`, `NSC`; maks. 3 lapisan + CB/TCU, urut naik; lapisan II ≥SCT, III ≥BKN (peringatan); TS tanpa CB → peringatan. `SKC/NCD` tidak dipakai di TAF.
- **CAVOK** (12.f) tidak boleh bersama visibilitas/cuaca/awan.
- **Kelompok perubahan** (12.h): BECMG/TEMPO/FM/PROB30-40 [TEMPO]; periode di dalam validitas; BECMG 1–4 jam; PROB tidak dengan BECMG/FM; FM wajib memuat angin, visibilitas/CAVOK, dan awan/NSC; >5 kelompok (11.l), tumpang tindih BECMG/FM, atau urutan waktu mundur → peringatan.
- **Kriteria signifikan** (12.i): tiap kelompok dibandingkan dengan kondisi sebelumnya (TEMPO/PROB tidak mengubah kondisi dasar; BECMG menggabungkan; FM mengganti). Bila tidak ada kriteria yang terpenuhi (angin ≥60° dengan ≥10 kt, Δ ≥10 kt, gust; visibilitas melewati 150/350/600/800/1.500/3.000/5.000 m; mulai/akhir TS, presipitasi sedang/lebat, FZ, SQ, FC, DR/BL DU/SA, FG; ceiling/dasar awan melewati 100/200/500/1.000/1.500 ft; BKN/OVC <1.500 ft muncul/hilang; CB/TCU muncul/hilang) → peringatan. Ambang angin operasional runway (12.i.1.d) dan local minima (12.i.4.d) **[BELUM DIKETAHUI]** — belum diperiksa.
- **Waktu** (11.d, 15.c.4): terbit >1 jam sebelum validitas → peringatan; jendela kirim 60–45 menit sebelum validitas (mis. TAF 00Z 23.00–23.15 UTC); lewat → peringatan + saran BBB `RRA`.
- **Bulan sandi**: `DDHHmm` dibaca pada bulan terdekat ke hari ini, atau ke tanggal acuan `refDate` bila forecaster memilih tanggal slot sendiri (cek TAF terdahulu).
- **METAR** (11.d, WATT dan WATA): METAR/SPECI terakhir yang diamati **pada atau sebelum jam terbit** TAF (mis. TAF 00Z terbit 2300Z → METAR ≤ 2300Z), paling lama 3 jam sebelumnya, dibandingkan dengan grup awal memakai kriteria 12.i; berbeda signifikan → peringatan. Bila METAR jam penuh terakhir sebelum jam terbit belum ada di Data METAR, Validator mengambilnya dari n8n (otomatis maks. 3 kali per jam METAR, atau tombol manual; server membatasi sekali per 45 detik per bandara).
  - **WATA** (2026-12-29, permintaan pengguna): METAR diambil dari n8n saat TAF WATA diisi dan **tidak disimpan** ke Data METAR (hanya di memori server). Bila tidak ada METAR dalam 3 jam sampai jam terbit, NIL, atau n8n gagal, perbandingan dilewati tanpa temuan.
  - **WATW** tidak memiliki METAR; perbandingan selalu dilewati. Bandara lain belum punya sumber METAR.

### 6b-1. Skor kualitas TAF (2026-12-24)
Sumber: `server/services/tafQuality.js`, rumus di `server/utils/qualityScore.js` **[FAKTA]**. Menilai **penulisan sandi** menurut §6b, terpisah dari skor verifikasi (§6, kecocokan dengan METAR); keduanya tidak digabung.
- Skor = 100 − 20 × galat − 5 × peringatan, minimum 0. Bobot ini ketentuan portal **[ASUMSI]**, bukan dari SOP; ubah di konstanta `PENALTY`.
- Dihitung saat data dibaca, tidak disimpan: TAF lama ikut dinilai, dan skor berubah bila sandi atau aturan validator berubah.
- Tidak dinilai: jendela kirim (K1, waktu kirim tidak tercatat), kesesuaian dengan METAR awal (L1), dan periode AMD/COR terhadap TAF yang digantikan (M1). TAF NIL/CNL tidak diberi skor.
- Data TAF menyimpan versi terakhir per slot, jadi TAF yang sudah di-COR dinilai dari sandi koreksinya.
- Performa: rata-rata per forecaster dari **semua** TAF yang di-assign, termasuk yang belum diverifikasi. Peringkat tetap menurut akurasi.

## 6c. METAR Validator (Perdeputi BMKG No. 1/2017, 2026-12-24)
Sumber: `server/utils/metarValidator.js` **[FAKTA]**. Hanya **memeriksa**; tidak mengubah Data METAR maupun verifikasi. Nomor butir = Lampiran Perdeputi. **Galat** = melanggar ketentuan, **peringatan** = perlu dinilai observer. RMK adalah teks bebas dan tidak divalidasi.
- **Identifikasi** (A): `METAR|SPECI [COR] CCCC YYGGggZ [AUTO] [NIL]`; COR tepat setelah METAR/SPECI. METAR di luar menit 00/30 → peringatan.
- **Angin** (B): KT, kelipatan 10°, `00000KT`, P99; gust ≥ rata-rata + 10 kt; VRB ≥ 3 kt → peringatan; `dddVddd` hanya bila variasi 60°–<180° dan kecepatan ≥ 3 kt.
- **Jarak pandang** (C): dibulatkan ke bawah 50 m (< 800), 100 m (800–< 5.000), 1.000 m (5.000–< 10.000), `9999`; minimum + arah bila < 1.500 m atau < 50% dan < 5.000 m; CAVOK tidak bersama jarak pandang, cuaca, atau awan.
- **RVR** (D): langkah 25/50/100 m, P2000, maks. 4 runway, hanya bila jarak pandang/RVR < 1.500 m (peringatan).
- **Cuaca** (E): kombinasi Tabel 4678, maks. 3 kelompok, presipitasi digabung satu kelompok, intensitas hanya untuk presipitasi/DS/SS/FC; FG < 1.000 m, BR 1.000–5.000 m, HZ/FU/DU/SA ≤ 5.000 m; ≤ 5.000 m tanpa penyebab → peringatan.
- **Awan** (F): maks. 3 lapisan + CB/TCU, urut naik, lapisan II ≥ SCT dan III ≥ BKN (peringatan); NCD hanya untuk AUTO; TS atau RMK CB tanpa lapisan CB → peringatan.
- **Suhu & QNH** (G, H): titik embun ≤ suhu; QNH 4 digit hPa. Batas kewajaran NTT (suhu 5–42°C, QNH 995–1.025 hPa) → peringatan **[ASUMSI]**.
- **RE / WS** (I): RE tanpa intensitas, sesuai Tabel 2-10; `WS Rnn` / `WS ALL RWY`.
- **TREND** (J): 2 jam sejak pengamatan; NOSIG, BECMG (FM/TL/AT), TEMPO (FM/TL); tengah malam 0000 (FM/AT) dan 2400 (TL); tanpa PROB; isi yang tidak memenuhi kriteria J.4 → peringatan. Tanpa TREND pada METAR manual → peringatan.
- **Kriteria SPECI** (4): dibandingkan dengan laporan sebelumnya di Data METAR; "mencapai atau melewati" batas dihitung. SPECI tanpa kriteria terpenuhi → peringatan. Ambang angin operasional lokal (4.4) **[BELUM DIKETAHUI]**, belum diperiksa.
- **Kewajaran**: dibanding laporan ≤ 65 menit sebelumnya, suhu berubah ≥ 4°C (≥ 7°C bila ada hujan/TS) atau QNH ≥ 3 hPa → peringatan **[ASUMSI]**, ambang portal, bukan dari Perdeputi.

### 6c-1. Skor kualitas METAR/SPECI (2026-12-24)
Sumber: `server/services/metarQuality.js` **[FAKTA]**. Rumus dan bobot sama dengan skor kualitas TAF (§6b-1), aturan dari §6c, dihitung saat dibaca.
- Tiap laporan dinilai dari sandinya sendiri. Tidak dinilai: kriteria SPECI (S1), kewajaran suhu/QNH dan RE terhadap laporan sebelumnya (T1), serta temuan tingkat info. METAR NIL tidak diberi skor.
- Data METAR dan Performa hanya memakai **versi terakhir** tiap jam dan jenis laporan, jadi METAR yang sudah di-COR dinilai dari koreksinya.
- **METAR AUTO tidak dihitung di Performa** (permintaan pengguna, 2026-12-24) karena dibuat alat; skornya tetap tampil di Data METAR. TREND ikut dinilai pada observer yang di-assign.

## 6d. Met Report Teks (2026-12-24)
Sumber: `server/utils/metReport.js`, `client/src/utils/metReportText.js`, `client/src/utils/metReportInput.js` **[FAKTA]**. Istilah mengikuti SOP AWOS No. 001/2022 Lampiran III; tata letak mengikuti contoh WhatsApp petugas.
- METAR → `MET REPORT`, SPECI → `SPECIAL REPORT`; `COR` ikut ditulis. Tanggal `DD/MM/YYYY`, jam `HH.MM UTC`.
- Angin `ddd/ff KT`, gust → `MAX`, variasi → `VRB BTN ddd/ AND ddd/`, tenang → `CALM`. MNM tidak ada di METAR, diisi petugas.
- Jarak pandang: 9999 → `10 KM`, kelipatan 1.000 mulai 3 km → `KM`, lainnya `M`; di bawah 3 km selalu `M` (`2000 M`; permintaan pengguna, SOP tidak menyebut batas satuan). Jarak terpendek + arah (`4 KM 1200 M TO SW`) bila < 1.500 m atau < 50% jarak umum. Cuaca: `-` FBL, presipitasi tanpa tanda MOD, `+` HVY; tanpa cuaca → `NIL`. CAVOK → VIS `CAVOK`, WEATHER `NIL`, CLOUD `NSC`.
- RE dan WS dari METAR ditulis di RMK, karena format petugas tidak punya baris informasi tambahan.
- hPa dibulatkan ke bawah (SOP); inHg = hPa × 0,02953 dibulatkan 2 desimal **[ASUMSI]**.
- **QFE perkiraan** = QNH − selisih. Selisih awal WATT 12,8 hPa dihitung dari satu contoh laporan petugas (1008/29.78 dan 995/29.40) **[ASUMSI]**. Setelah petugas mengisi QNH desimal dan QFE lalu menyalin, selisih itu dipakai untuk laporan berikutnya di browser yang sama. Bandara lain tidak punya selisih awal.
- **Pemeriksaan isian** (pembulatan dan ambang sama dengan METAR Validator, §6c): arah kelipatan 10°; MAX ≥ rata-rata + 10 kt; variasi 60°–<180°; jarak pandang dibulatkan ke bawah 50/100/1.000 m; FG/BR/HZ sesuai jarak pandang; cuaca sesuai kombinasi tabel WX SOP, intensitas hanya untuk endapan (dan HVY untuk DS/SS/FC), maks. 3 kelompok; awan maks. 3 lapisan + CB/TCU, lapisan II ≥ SCT dan III ≥ BKN; TS atau RMK CB tanpa awan CB; titik embun ≤ suhu; QFE ≤ QNH; hPa cocok dengan inHg (toleransi 0,02). Suhu 5–42°C dan QNH 995–1.025 hPa = batas kewajaran portal **[ASUMSI]**.
- **Awan diisi per lapisan**; tanpa lapisan ditulis `NSC` (permintaan pengguna), jadi awan yang lupa diisi tidak lagi ditandai kosong.
- Input manual tidak pernah terisi nilai METAR; isian METAR yang belum diubah dibuang saat kembali ke Input manual.
- **Kirim ke WA** (2026-12-30, `server/services/waObserverService.js`): judul ditebalkan (`*…*`) dan isinya satu blok monospace WhatsApp dengan titik dua sejajar (sejak 2026-12-31, permintaan pengguna; DATE dan TIME tidak lagi tebal). Teks Salin tetap memakai spasi contoh petugas. Webhook: Admin → Webhook Umum, nama memuat `OBSERVER`; semua dinonaktifkan = tombol menolak kirim, belum ada = alamat bawaan. Dikirim hanya setelah konfirmasi; kekurangan isian ditampilkan sebagai peringatan dan tidak memblokir. Hasil dari balasan n8n (maks. 60 detik): `status` `success`/`error`, atau balasan Evolution API apa adanya (`key.id` = berhasil). Selain itu dan timeout = **belum pasti**. "Berhasil" berarti diterima gateway WhatsApp, bukan bukti sudah sampai atau dibaca. Teks yang sama persis meminta konfirmasi sebelum dikirim ulang, kecuali sebelumnya error.

## 6e. Met Report Generator (dokumen, 2026-12-24)
Sumber: `client/src/utils/metReportParser.js`, `server/routes/metReport.js`, `server/templates/met-report.ejs` **[FAKTA]**. Tata letak mengikuti contoh dokumen petugas; salah ketik "METEOROMOGI KLIMATOMOGI" pada contoh ditulis benar.
- RMK pada teks → SUPPLEMENTARY INFORMATION. TIME OF ISSUE diisi jam pengamatan + 1 menit (sejak 2026-12-30) dan bisa diubah. RVR kosong → `-`.
- Nama berkas `MET_REPORT_<kode>_DDMMYYYYHHMM.pdf` (`SPECIAL_REPORT_…`, `…_COR_…`), kode bandara WATT = KOE dan WATA = ABU (pola contoh petugas); bandara lain memakai ICAO.
- Pemeriksaan hPa–inHg menganggap hPa dibulatkan ke bawah, toleransi 0,02 inHg **[ASUMSI]**.
- **Penyimpanan** (2026-12-30, permintaan pengguna; migration 041, `server/services/metReportStore.js`): satu laporan per jenis, bandara, dan jam pengamatan. Tersimpan otomatis saat disalin atau dikirim ke WA dari Met Report Teks bila isiannya lengkap, atau lewat tombol Simpan. **Hanya versi terakhir**: COR mengganti aslinya; MET REPORT dan SPECIAL REPORT pada jam yang sama terpisah.
- Mengganti laporan milik petugas lain, atau mengganti COR dengan laporan biasa, meminta konfirmasi. Observer bawaan = akun yang menyimpan. Hapus hanya oleh observer, pembuat, atau admin. Isi yang berubah mengosongkan status WA.
- **PDF gabungan**: A4 mendatar, 2 laporan per halaman, urut jam pengamatan, maks. 200 laporan per PDF dan 31 hari per tampilan.

## 6f. GenME45 (Peraturan BMKG No. 10/2026, 2026-12-24)
Sumber: `server/utils/me45.js` **[FAKTA]**. Acuan: Lampiran II (sandi SYNOP) dan Lampiran IV huruf B (ME.45), pengganti SK.38/KT.104/KB/BMG-06.
- Isi kolom = angka sandi apa adanya, `/` ikut ditulis; kelompok yang tidak dilaporkan dikosongkan, tidak ditebak.
- UU, TwTwTw, dan E tidak ada di sandi SYNOP; diambil dari `rh`, `wetbulb`, dan `landcond`.
- RRR/tR dari seksi 1, bila tidak ada dari seksi 3. p24 negatif (59ppp) ditulis dengan 5 di depan (`59015` → `515`). Radiasi dibaca dari `2FFFF` setelah 55SSS (peraturan) atau kelompok setelah `55508` (bentuk yang dikirim stasiun). Angin > 99 knot → `XX` + catatan.
- Formulir memuat 2 lapisan awan, 1 puncak awan, dan 1 awan orografik/konvektif; sisanya ditulis di "Perlu dicek".
- Pemeriksaan: jam di sandi vs waktu data, iR dan iX vs kelompok yang ada, titik embun ≤ suhu, bola basah di antara keduanya, dan UU vs suhu/titik embun (selisih > 3%, ambang portal **[ASUMSI]**). Hanya memberi tahu.
- Dua data pada jam yang sama: yang terakhir di balasan n8n dipakai **[ASUMSI]**. Penulisan UU 100% di kolom 2 angka **[BELUM DIKETAHUI]**, ditulis `100`.

## 6g. Verifikasi prakicu (2026-12-25)
Sumber: `server/utils/prakicuVerification.js`, `server/routes/prakicu.js` **[FAKTA]**. Rumus sama dengan aplikasi GAS sebelumnya.
- **Prakiraan hujan** bila salah satu dari 4 periode berisi jenis hujan (termasuk Hujan Petir). **Petir** saja bukan hujan. Wilayah tanpa isian dilewati.
- **Curah hujan**: > 0 = hujan; `0` atau `-` = tidak hujan; `8888` atau `TTU` (tidak terukur) = hujan; `9999` atau kosong = tidak ada data, dilewati. Batas atas 1.000 mm **[ASUMSI]**. `TTU` dan `9999` adalah ketentuan portal, tidak ada di GAS.
- **Tanggal** curah hujan = hari kejadian (08.00 WITA sampai 08.00 esoknya), sama dengan tanggal prakicu. Berkas yang memakai tanggal penakaran digeser satu hari saat impor.
- a = hit, b = false alarm, c = miss, d = correct negative. PC = (a+d)/n; Bias = (a+b)/(a+c), N/A bila a+c = 0; TS = a/(a+b+c), N/A bila a+b+c = 0.
- **Peringkat**: PC tertinggi, lalu Bias terdekat ke 100%, lalu TS tertinggi, lalu abjad.
- Dihitung saat dibaca, tidak disimpan. Hanya tanggal yang punya prakicu dan curah hujan yang dihitung.
- **Hak isi**: prakicu oleh semua akun login (satu per tanggal, menimpa perlu konfirmasi); curah hujan oleh admin dan `KETUA_TIM_FCT`. Setelah curah hujan suatu tanggal terisi, prakicunya hanya bisa diubah oleh admin atau katim.
- Penanda tangan laporan: Kepala Stasiun (tetap di `pdfService.js`) dan akun `KETUA_TIM_FCT`.

## 6h. CLIMAT (Peraturan BMKG No. 5/2022, 2027-01-01)
Sumber: `server/utils/climat.js` **[FAKTA]**. Hanya untuk 97372 (WATT).
- **Hari** = 00.00–23.59 WITA. Rata-rata harian memakai 18 dan 21 UTC hari sebelumnya serta 00–15 UTC hari itu, jadi perlu data sehari sebelum. Hujan dihitung 06.01 UTC sampai 06.00 UTC esoknya dan matahari dibaca dari laporan 00 UTC esoknya, jadi perlu data sehari sesudah.
- **Rata-rata harian** dari 8 pengamatan, dibulatkan 1 desimal; bila ada yang kosong, 4 jam utama atau 4 jam sela; selain itu hari hilang. Uap air dihitung per jam dari RH dan suhu. Simpangan baku dari rata-rata harian dengan pembagi n−1.
- **Hujan**: 8888 = 0 mm; kosong dengan iR 3 = 0; kosong lainnya = hilang. 0 < R < 1 mm disandi `9999`, bulan tanpa hujan `0000`.
- **Data hilang**: lebih dari 10 hari, atau 5 hari berturut-turut → parameter tidak dihitung (Handbook WMO). Satu hari hilang → kelompok ekstrem parameter itu di seksi 4 tidak ditulis.
- **Kelompok nol** seksi 3 dan `711200` tidak ditulis, kecuali petugas mencentang "Tulis semua kelompok" (bentuk BMKGSatu).
- **Hari guntur**: otomatis dari ww 17 dan 91–99. Hari yang hanya punya ww 29 atau W1/W2 = 9 diputuskan petugas; sebelum diputuskan tidak dihitung. Hujan es selalu 00.
- **Data normal**: periode 10, 20, atau 30 tahun, parameter dipakai bila terisi minimal 10 tahun; bila tidak, seksi 2 tidak ditulis dan persen matahari `///`. **Rd** perlu 30 tahun lengkap sampai tahun akhir periode; bila tidak, `/`.
- Menyimpan laporan ikut mencatat nilai seksi 1 sebagai nilai tahun itu dan menggantikan nilai manual; setelah itu hanya berubah lewat laporannya.
- **Hak isi**: petugas yang dipilih admin (`climat_petugas`, id akun) dan admin, diperiksa di server. Simpan ditolak (409) bila laporan sudah disimpan orang lain sejak dibuka.
- Batas kirim yang ditampilkan: tanggal 4 bulan berikutnya, 03.00 UTC. Hanya pengingat.

## 6i. Siaran Pers (2027-01-01)
Sumber: `server/routes/siaranPers.js`, `server/config/siaranPers.js` **[FAKTA]**.
- Kunci = `id`, jadi boleh beberapa per tanggal. **Menunggu QC** (keputusan pengguna): setiap simpan kembali ke `NEED QC` dan `Belum Terkirim`. QC mandiri seperti §2.
- PDF dan DOCX boleh diunduh sebelum QC PASS karena diperlukan untuk tanda tangan. Kirim ke sosmed wajib QC PASS, lewat alur §3a dengan `produk: "siaran-pers"`.
- **Nomor** = `<depan>/<urut>/<unit>/<bulan Romawi>/<tahun>` dari tanggal surat. Nomor urut diketik petugas karena dipakai bersama surat lain; kosong = nomor dikosongkan.
- **Tanda tangan**: `${ttd}` untuk TTE e-office, TTD + cap, atau kosong. Portal tidak terhubung ke e-office.
- Kalimat peringatan dini yang diedit sendiri tidak lagi mengikuti pilihan kab/kota; slide Peringatan Dini lalu memakai kalimat itu.
- Semua akun login boleh mengubah dan menghapus, sama seperti Lewotobi.

## 7. TAF / METAR database
- **Versi METAR** (2026-12-30, permintaan pengguna; menggantikan aturan 2026-12-24 yang menyimpan semua versi): `database_metar` hanya menyimpan **versi terakhir** per jam dan jenis laporan. Laporan yang sudah dikoreksi tidak disimpan; bila koreksi datang belakangan, isi baris itu diganti, sedangkan observer dan sumbernya tetap. "Terakhir" = waktu terima GTS paling akhir; tanpa waktu terima, COR tidak digantikan laporan biasa. Input manual selalu menggantikan. SPECI tetap disimpan sebagai laporan sendiri. TAF sejak awal hanya menyimpan versi terakhir per slot **[FAKTA]** (`services/metarSyncService.js`).
- **Saringan** (`services/metarVersions.js`): semua pembacaan memakai versi terakhir, karena baris versi lama dari 24–30 Desember 2026 mungkin masih ada. Verifikasi TAF hanya memakai METAR menit 00/30 (baris manual/impor CSV di menit lain tetap dihitung seperti dulu) dan **tidak** memakai SPECI. TAF Validator, METAR Validator, Met Report Teks, dan kartu dashboard ikut membaca SPECI.
- **Metar Document**: METAR yang sudah milik observer lain tidak dimasukkan dan tidak ditimpa, termasuk bila dibuat oleh admin. Assign terjadi setelah PDF berhasil dibuat; bila sebagian lebih dulu di-assign orang lain, semuanya dibatalkan.
- Assign forecaster (TAF) / observer (METAR): bila sudah ter-assign, **hanya admin/superadmin** yang boleh mengganti (403 untuk lainnya) **[FAKTA]**.
- Sync TAF dari n8n mempertahankan `forecaster_id/name` yang sudah di-assign **[FAKTA]** (`tafSyncService.js`).
- **Slot TAF** (sejak 2026-12-13, sync n8n & import CSV): `tanggal_utc` + `jam_utc` diambil dari **awal masa berlaku** di sandi (`DDHH/DDHH`), bukan dari jam terbit. Contoh `TAF WATT 112300Z 1200/1300` → `2026-12-12_00`. TAF AMD yang berlaku di tengah slot masuk ke slot 6-jam yang memuatnya. Versi COR/AMD/CCA diproses setelah versi asli sehingga **versi terakhir menimpa** sandi; forecaster yang sudah di-assign tetap. Sebelumnya jam terbit (`05:00`, `11:00`, `17:00`, `23:00`) dipakai langsung sehingga semua TAF n8n dilewati ("0 TAF baru").
- TAF yang belum di-assign tetap diverifikasi dan direkap sebagai **`Belum Di-assign`**; assign forecaster setelahnya ikut memperbarui `taf_verification_results.forecaster_name` **[FAKTA]**.
- Auto-assign TAF berdasarkan jadwal dinas: hook ada tetapi **selalu mengembalikan null** (sengaja dinonaktifkan) **[FAKTA]**.
- **Auto-sync METAR** (2026-12-30, permintaan pengguna): tiap 30 menit di menit 03 dan 33 (admin bisa menggeser 3–10 menit; nilai lama di bawah 3 dianggap 3). Bila METAR slot itu belum masuk atau masih ada galat, diulang 3, 7, 12, dan 19 menit kemudian. Rentang 8 jam ke belakang, dan 48 jam pada 00/06/12/18 UTC **[FAKTA]** (`schedulerTick`, `services/metarSyncService.js`).
- **Pemberitahuan galat METAR** (`services/metarCheck.js`): METAR/SPECI WATT 6 jam terakhir divalidasi dengan METAR Validator. Bila ada **galat**, kartu Data METAR di Papan Produksi menjadi merah, paling atas, dan menyebut galat, jenis, hari, serta jam UTC. Hilang sendiri setelah koreksinya masuk atau setelah 6 jam. Peringatan (bukan galat) tidak diberitahukan. Jam di sandi yang berbeda dari jam GTS dihitung galat. METAR yang benar tidak memunculkan apa pun.

## 8. Jadwal dinas
- Satu jadwal per (bulan, tahun); status `DRAFT → PUBLISHED → ARCHIVED`. Jadwal ARCHIVED tidak dapat dipublikasikan ulang **[FAKTA]** (`routes/schedules.js`).
- SOP harian user diambil dari jadwal **PUBLISHED** untuk shift hari ini; fallback ke `config_sop` berdasarkan jam WITA (Pagi/Siang/Malam) **[FAKTA]** (`routes/sop.js`).
- Daftar personel jadwal: user dengan role operasional `forecaster/observer/teknisi` **[FAKTA]**.
- **2 shift per hari** (2026-12-17, keputusan pemilik project; migration 033): satu sel boleh berisi shift utama + shift ke-2 (`OP/OS`, `FM2/F3`). Kedua kode harus shift dinas (`counts_as_workday`) dan berbeda; mengganti shift utama ke kode non-dinas (L/CUTI/DL/TB/POSMET) atau ke kode yang sama dengan shift ke-2 mengosongkan shift ke-2. Hitungan: **1 hari dinas**, jam = jumlah kedua shift (OP+OS = 12 jam). Catatan: sheet sumber menghitung sel ganda 6 jam, jadi total portal bisa lebih besar.
- SOP harian untuk sel 2 shift memakai shift yang sedang berlangsung pada jam WITA saat itu (`/api/sop`, `/schedules/my/today-sop`).
- **Import CSV** (Admin → Jadwal Dinas → Import, `utils/scheduleCsvParser.js`): format sheet "Jadwal Dinas Operasional" dibaca langsung. Header = baris pertama yang berisi tanggal 1..n; kolom nama = `NAMA` atau kolom teks pertama sebelum tanggal; baris divisi/keterangan/tanda tangan dilewati. Teks `CUTI TAHUNAN`/`DINAS LUAR`/`TUGAS BELAJAR`/`DINAS POSMET …` → `CUTI`/`DL`/`TB`/`POSMET` dan diisi-lanjut ke sel kosong sesudahnya (sel gabungan). `PD*` → `PD`. Sel 2 kode (`OPOS`, `F1F2`, `FM2 F3`, `OP/OS`) → shift utama + ke-2. Tanggal surat & penanda tangan tidak diimpor.

## 9. Tukar shift

```mermaid
stateDiagram-v2
  [*] --> PENDING_PEER: requester mengajukan
  PENDING_PEER --> PENDING_ADMIN: target APPROVE
  PENDING_PEER --> REJECTED_PEER: target REJECT
  PENDING_ADMIN --> APPROVED: admin APPROVE (entri jadwal ditukar)
  PENDING_ADMIN --> REJECTED_ADMIN: admin REJECT
  PENDING_PEER --> CANCELLED: requester cancel
  PENDING_ADMIN --> CANCELLED: requester cancel
```
- Hanya target yang dapat merespons tahap peer; hanya pengaju yang dapat membatalkan; hanya status pending yang bisa dibatalkan **[FAKTA]** (`routes/shiftSwaps.js`).
- Setiap aksi dicatat di `shift_swap_logs` **[FAKTA]**.
- Persetujuan admin meng-update `schedule_entries.shift_code` kedua user (pertukaran kode shift) **[FAKTA]** (`routes/shiftSwaps.js` ~L280–290). Sel ditukar **utuh**: shift ke-2 ikut pindah; kode di riwayat pengajuan tersimpan sebagai `OP/OS`. Proteksi cuti tetap memakai shift utama.

## 10. Pengguna & role
- Role valid: `admin`, `superadmin`, `forecaster`, `observer`, `teknisi`; user dapat memiliki banyak role (`roles[]`) **[FAKTA]**.
- Akun superadmin hanya dapat diubah atau dihapus oleh superadmin (2026-12-23) **[FAKTA]** (`utils/superadminGuard.js`).
- Hanya superadmin yang dapat memberi role superadmin; admin (non-super) hanya dapat menghapus akun forecaster **[FAKTA]** (`routes/users.js`).
- Divisi default diturunkan dari role (teknisi→TEKNISI, observer→OBSERVASI, forecaster→FORECAST, lainnya→MANAJEMEN); akun operasional otomatis ditambahkan ke `forecasters` **[FAKTA]**.
- **Catatan**: migration 014 mengubah semua role `observer` menjadi `forecaster` **[FAKTA]**. Dulu terulang setiap migrate; dengan pencatat `schema_migrations` (setelah baseline) tidak lagi.

## 11. Konten admin (SOP, template, auto-format)
- Pengelolaan SOP, template narasi, dan auto-format rules dimaksudkan **khusus admin** (pemilik project, 2026-12-11). UI-nya hanya ada di `/admin/*`.
- Di server, endpoint mutasinya (`POST/PUT/DELETE /api/sop`, `/api/templates`, `/api/auto-format`) baru memeriksa **login**, belum role admin **[FAKTA]** — lihat [AUTHORIZATION_MATRIX.md](AUTHORIZATION_MATRIX.md) §5.

## 11b. Riwayat arsip (2026-12-15)
- Riwayat (`product_activity_logs`) hanya **mencatat**; tidak mengubah upsert per `tgl_id`, alur QC, maupun alur sosmed **[FAKTA]**.
- "Dibuat Oleh" = akun (`req.user`) yang menyimpan pertama kali dan tidak berubah saat diedit orang lain; "Terakhir Diedit" = akun terakhir yang menyimpan ulang isi. Status QC, sosmed, PDF, dan unduhan dicatat sebagai aktivitas terpisah dan **tidak** dihitung sebagai edit (permintaan pengguna: bedakan konten, status QC, dan unduhan).
- Versi = snapshot isi tiap simpan; simpan beruntun oleh akun sama ≤ 10 menit (mis. auto-save) digabung. File PDF/PNG tidak berversi.

## 11c. Audit log (2026-12-23)
- `audit_logs` hanya bisa dibaca dari portal; tidak ada tombol hapus atau batas umur data **[FAKTA]**. Kegagalan mencatat tidak membatalkan aksi utama.
- Password, hash, dan gambar TTD tidak boleh masuk `details`.

## 11d. Edit bersamaan (2026-12-28, permintaan pengguna)
- Hanya **peringatan**, tidak mengunci: semua akun tetap bisa membuka dan menyimpan **[FAKTA]**.
- Dianggap sama bila tanggal sama (Harian, Mingguan, Bandara), tanggal + jam sama (Flight Doc, Lewotobi, slot TAF Validator WATT), atau tanggal UTC + jenis sama (Aerodrome).
- Tab yang tidak disentuh 10 menit tidak lagi dihitung sedang mengedit. Akun yang sama di komputer lain ikut diperingatkan.
- Bila orang lain menyimpan data yang sedang diedit: auto-save dijeda (Harian, Mingguan, Bandara) dan Simpan meminta konfirmasi sebelum menimpa.

## 11e. Kirim GTS (2026-12-28, permintaan pengguna)
Sumber: `server/services/gtsService.js` **[FAKTA]**.
- TAF Validator, METAR Validator (sejak 2026-12-31), dan Aerodrome/WS Warning (termasuk CNL) mengirim buletin ke webhook n8n setelah konfirmasi. Tidak ada pengiriman otomatis.
- Webhook: tabel `webhooks` aktif yang namanya memuat **GTS**; bila memuat juga `TAF`, `METAR`, atau `AERODROME`, hanya untuk produk itu. Nama ber-GTS tidak pernah dipakai untuk sosmed, WhatsApp, atau Flight Document.
- Balasan n8n: `{ "status": "success" | "error", "message": "..." }` (node **Respond to Webhook** di akhir workflow), ditunggu maks. 60 detik. Timeout, gateway error, atau balasan tanpa status = **belum pasti**, tidak dianggap terkirim.
- Ditolak: masa berlaku sudah lewat, sandi tanpa heading, warning yang sudah dibatalkan/diakhiri. TAF dan METAR bergalat bisa dikirim setelah peringatan.
- **Heading METAR/SPECI**: `SAID33 WATT DDHHmm` (Perdeputi butir 5 no. 24) dan `SAID40 <ICAO> DDHHmm` untuk bandara NTT lain (dicek terhadap buletin di GTS, 28–31 Desember 2026); waktu = jam pengamatan. COR → `CCA`, bisa diganti `CCB`/`CCC` atau `RRx`. SPECI memakai `SPID33`/`SPID40` menurut kode data WMO **[ASUMSI]**: belum ada SPECI di data GTS untuk memastikannya.
- METAR/SPECI ditolak bila jam pengamatannya lebih dari 24 jam yang lalu atau lebih dari 30 menit lagi **[ASUMSI]**, ketentuan portal.
- Buletin yang sama persis meminta konfirmasi sebelum dikirim lagi (dicek dari `audit_logs`), kecuali pengiriman sebelumnya error.

## 11f. Alarm produk (2026-12-30, permintaan pengguna)
Sumber: `server/services/alarmService.js` **[FAKTA]**. Hanya mengingatkan; tidak mengunci atau mengirim apa pun.

| Produk | Mulai berbunyi | Berhenti sendiri bila | Paling lama |
|---|---|---|---|
| Harian | jam WITA dari admin (bawaan kosong = nonaktif) | QC PASS dan sosmed `Terkirim` atau sedang dikirim; cukup QC PASS bila sosmed produk dimatikan | 24.00 WITA |
| Bandara (H+1 dari hari UTC) | sama | sama | 24.00 UTC (08.00 WITA) |
| Mingguan | sama, hanya Selasa dan Jumat | sama | 24.00 WITA |
| TAF WATT 00/06/12/18Z | 10 menit sebelum jam kirim (22.50/04.50/10.50/16.50 UTC) | TAF slot itu ada di Data TAF, atau Kirim ke GTS berbalas success | alarm slot berikutnya |
| Flight Document 00/03/06/21 UTC | 30 menit sebelum jam dokumen | dokumen jam itu tersimpan | 1 jam setelah jam dokumen |
| Lewotobi | masa berlaku terbitan terakhir habis | ada terbitan yang masih berlaku | 3 jam |

- Mute berlaku untuk **satu produk pada satu waktu**, di **browser itu saja** (keputusan pengguna). Waktu berikutnya tetap berbunyi.
- **Bunyi per akun** (permintaan pengguna): Standar (bawaan), Jam digital, Bel, Lembut, Sirene, atau bunyi sendiri, berlaku untuk semua produk. Volume 30–100% (bawaan 60%); tidak bisa nol supaya alarm tidak mati tanpa disadari **[ASUMSI]**.
- **Bunyi sendiri**: file MP3/WAV/OGG/M4A maks. 5 MB, minimal 0,5 detik dan terdengar. Browser mengambil 10 detik pertama dan mengubahnya ke WAV mono 22 kHz (maks. ± 430 KB); server menolak format lain. Satu file per akun, unggahan baru mengganti yang lama, dan ikut terhapus bersama akun. Bila file gagal dimuat, alarm memakai bunyi Standar.
- Berbunyi untuk semua akun yang login; tidak melihat jadwal dinas.
- Batas "paling lama" untuk Lewotobi dan hari WITA adalah ketentuan portal **[ASUMSI]**.

## 11g. Dashboard Observer (2026-12-31, permintaan pengguna)
Sumber: `server/services/observerStatusService.js`, `server/utils/dutyShift.js` **[FAKTA]**. Hanya memberi tahu; tidak mengunci apa pun.
- **Met Report rutin** tiap 30 menit dari **21.00 UTC** (keputusan pengguna) sampai `opsConfig.endUtc` Aerodrome (sekarang 14.00 UTC, jadi 35 laporan, 05.00–22.00 WITA). Jam akhir ini dipakai walaupun Aerodrome dicentang 24 jam **[ASUMSI]**. Laporan dianggap belum dibuat 15 menit setelah jamnya; di luar jam itu tanpa peringatan. Papan pindah ke hari berikutnya 20.50 UTC.
- **METAR belum ada**: 6 jam terakhir, 20 menit setelah jam pengamatan karena sync masih mengulang sampai saat itu. Galat sandi mengikuti §7.
- **Rekap dinas** memakai shift yang sedang berjalan, atau yang selesai paling lama 12 jam lalu. Shift lewat tengah malam dan sel 2 shift digabung.
- **Alarm produk** (§11f) tidak berbunyi selama dashboard Observer dipilih, hanya di browser itu.
- WXREV adalah pekerjaan **forecaster** (keputusan pengguna), jadi tidak ada di papan Observer.

## 12. Hal yang belum dapat diverifikasi
- Aturan jam produksi (mis. batas waktu harian, jadwal Mingguan Selasa/Jumat) tidak ditegakkan di server **[BELUM DIKETAHUI]** apakah ada SOP di luar sistem.
