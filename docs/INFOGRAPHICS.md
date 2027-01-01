# Infografis EJS

Label: **[FAKTA]** terverifikasi di kode · **[ASUMSI]** · **[BELUM DIKETAHUI]**. Audit 2026-12-11.
Panduan desain (warna, font, logo, footer, zona aman, varian background biru/putih, slide Contact Person): skill `.claude/skills/bmkg-key-visual/SKILL.md`.

## 1. Prinsip
Setiap form operasional menghasilkan infografis dari **input mentahnya sendiri**. Pengolahan data (hitung kab/kota, format tanggal, teks wilayah, definisi level) dikerjakan **di server** oleh `server/utils/infographicDataEnricher.js`. Template EJS hanya menampilkan hasilnya. Dengan begitu, isi infografis sepenuhnya dikendalikan portal, bukan oleh teks turunan atau oleh layanan luar.

## 2. Alur

```mermaid
flowchart LR
  F[Form Harian<br/>checkbox + narasi] -->|POST /api/daily/save| DB[(database_harian<br/>raw_checkboxes JSONB<br/>dayN_* teks agregat)]
  DB --> E[infographicDataEnricher<br/>computed.*]
  A[(assets)] --> X[buildInfographicAssets]
  T[(infographic_templates<br/>slide EJS per form_id)] --> R
  E --> R[ejs.render<br/>data · computed · assets · formId]
  X --> R
  R --> UI[ArchiveInfographicModal<br/>preview iframe srcDoc]
  R --> PNG[POST /api/dashboard/infographic-png<br/>Puppeteer/Chromium → PNG]
```

| Titik | Lokasi | Keterangan |
|---|---|---|
| Daftar form & variabel editor | `server/config/infographicForms.js` | `fields` (input/computed/asset) + `sampleData` untuk dummy preview |
| Olahan | `server/utils/infographicDataEnricher.js` | `enrichInfographicData(formId, row)`, `buildInfographicAssets()` |
| Editor & preview admin | `POST /api/infographics/preview` (`routes/infographics.js`), UI `components/admin/InfographicEjsEditor.jsx` | Router admin-only. Editor terbuka layar penuh; word wrap; panel Variabel & Preview/JSON bisa diciutkan (diingat di `localStorage`) |
| Render arsip | `POST /api/dashboard/render-infographic` (`routes/dashboard.js`) | Slide aktif `form_id = type` dari grup terpilih (§4f), urut `slide_order` |
| Penyimpanan slide | Tabel `infographic_templates` (DB) | Aplikasi **hanya membaca dari DB**. File `server/templates/infographics/<form>/*.ejs` adalah sumbernya; masukkan ke DB dengan `npm run infographics:import` (lihat §6) |

**Konteks EJS** (sama di editor dan arsip sejak 2026-12-11) **[FAKTA]**:
- `data`: baris DB mentah
- `computed`: olahan
- `assets`: logo base64, citra atmosfer, override dari dummy
- `formId`

Untuk template lama, isi `computed` juga di-spread ke top-level dan `LOGO_URL` tetap tersedia.

## 3. Olahan Peringatan Dini Harian (`computed.*`)
Sumber utama adalah **`raw_checkboxes`** (`h{1..3}_{waspada|siaga|awas|angin}` berisi array nama kab/kota). Teks agregat `dayN_*` hanya menjadi fallback untuk data lama tanpa raw (`computed.source` = `raw_checkboxes` atau `text_fallback`).

| Variabel | Isi |
|---|---|
| `periode_label` / `periode_label_title` | "28 - 30 NOVEMBER 2026" / "28 - 30 November 2026" |
| `days[i]` | `index`, `tgl`, `hari` (Senin…), `label`, `label_upper`, `levels`, `max_rain_level`, `has_warning`, `affected_count` (kab/kota unik) |
| `days[i].levels.<level>` | Berisi: `list` (urut master 22 kab/kota), `short_list` ("Kab. Kupang"), `count`, `active`, `is_all`, `text`, ditambah semua field dari `level_defs`. `text` berbentuk "A, B dan C", atau "Seluruh Kabupaten dan Kota di Wilayah NTT" bila 22 |
| `level_defs` | `label`, `sublabel` (Waspada "Hujan Sedang", Siaga "Hujan Lebat", Awas "Hujan Sangat Lebat-Ekstrem"; sejak 2026-12-17, keputusan pemilik project — sama dengan dokumen PDF `harian.ejs` dan template DOCX Harian), `threshold` (20-50 mm/hari, 50-100 mm/hari, >100 mm/hari, >30 km/jam), `dampak` (teks potensi dampak dari contoh infografis Humas) |
| `level_order`, `any_warning` | Urutan level; ada peringatan atau tidak dalam 3 hari |
| `dinamika_list`, `himbauan_list` | Poin narasi (dipisah `|||`), tag HTML dibuang, entitas di-decode |
| `dinamika_pages` | Poin dinamika dibagi ke maks. **5 halaman** Berita Atmosfer + gambar fenomena (mekanisme sama dengan Mingguan, §4b; tata letak `DINAMIKA_LAYOUT_HARIAN`) |
| `stats.dayN.*`, `stats.total_*` | Format lama, kini dihitung dari raw (kompatibel dengan slide lama) |

## 4. Template baru Peringatan Dini 3 Harian
Lokasi: `server/templates/infographics/harian/`. Template dibuat mengikuti *Template Biru* Humas Stamet El Tari dan key visual BMKG. Ukurannya 1080×1350, berdiri sendiri (tidak memakai include), sehingga isinya bisa langsung ditempel ke editor admin.

| File | Isi |
|---|---|
| `01-cover.ejs` | Judul, pill periode, ringkasan 3 hari (jumlah kab/kota per level + jumlah terdampak), slot `assets.ilustrasi_cover`, tombol NEXT |
| `02-wilayah-pd3.ejs` | Tabel 4 level × 3 hari + Potensi Dampak. Tinggi baris menyesuaikan jumlah kab/kota; sel kosong menampilkan "Tidak Ada Peringatan Dini" |
| `03-berita-atmosfer-1..5.ejs` | Berita Atmosfer, maks. 5 halaman (`computed.dinamika_pages`); halaman yang tidak ada dilewati. Poin yang menyebut fenomena signifikan (siklon/MJO/Kelvin/Rossby) tampil sebagai kartu bergambar; gambar kosong → upload manual di dashboard. Menggantikan `03-berita-atmosfer.ejs` (2026-12-11), yang memasangkan citra Atmosfer Assets ke poin secara berurutan tanpa melihat isinya |
| `04-himbauan.ejs` | Poin himbauan (1 poin = paragraf, >1 = daftar bernomor), slot `assets.ilustrasi_himbauan` |
| `05-contact-person.ejs` | Slide penutup Contact Person varian **biru** (isi dari `computed.kontak`, sama dengan Mingguan) |
| `10-ringkasan-1-halaman.ejs` | **Ringkasan 1 Halaman** (2026-12-20, permintaan pimpinan): satu gambar berisi judul + periode, tabel level × 3 hari, strip masa berlaku + pemicu, dan tile imbauan. Untuk WA/Story/cetak. Pakai di grup tersendiri (mis. "Ringkasan 1 Halaman") agar dipilih saat unduh/kirim; lihat §4g |
| `11-peta-harian-1..3.ejs` | **Peta Hari 1/2/3** (2026-12-20, varian **putih**): satu slide per hari, berisi peta NTT berwarna per level, inset Kota & Kab. Kupang, daftar wilayah, dan navigasi hari. Pakai di grup tersendiri (mis. "Peta Harian"); lihat §4h |
| `12-lengkap-3-peta.ejs`, `13-lengkap-peta-besar.ejs`, `14-lengkap-peta-atas.ejs` | **Lengkap 1 Halaman** (2027-01-01): satu gambar berisi peta, daftar wilayah, serta teks asli Dinamika Atmosfer dan Himbauan. Masing-masing di grup sendiri; lihat §4m |

Hasil uji render (Puppeteer) untuk tiga jenis data tidak menunjukkan teks yang terpotong:
- data contoh;
- data ekstrem (22 kab/kota, 18 kab/kota, semua level);
- data kosong.

Slide lama di DB (`Cover`, `Wilayah PD3`) **tidak diubah dan tidak dihapus**.

Status (2026-12-11): di database **lokal**, keempat slide sudah dimasukkan sebagai slide **nonaktif** `PD3 KV - Cover`, `PD3 KV - Wilayah PD3`, `PD3 KV - Berita Atmosfer`, `PD3 KV - Himbauan` (form `harian`, urutan 3–6, dummy = `sampleData`). Database produksi belum.

Pembaruan (2026-12-11): slide `PD3 KV - Berita Atmosfer` (id 7) diganti menjadi `PD3 KV - Berita Atmosfer 1`, dan halaman 2–5 ditambahkan sesudahnya. Status aktif halaman baru mengikuti halaman 1; slide sesudahnya digeser 4 urutan. Isi id 7 dicek identik dengan file sebelum diganti.

Cara memakai: buka Admin → Infografis (`/admin/infographics`), pilih form `harian`, buka slide `PD3 KV - …`, cek preview, lalu aktifkan. Nonaktifkan slide lama (`Cover`, `Wilayah PD3`) agar dua versi tidak tampil bersamaan di arsip dashboard. Untuk database lain, buat slide baru dan tempel isi file.

## 4g. Ringkasan 1 Halaman PD3 (2026-12-20)
Pimpinan meminta infografis PD3 dalam satu gambar (contoh berupa kop surat, tabel, catatan, 5 ikon imbauan, dan kontak). Hasil audit: contoh terlalu rapat untuk feed (± 230 kata, teks sel ± 15 px) dan menyimpang dari key visual (tanpa footer wajib, latar foto, kop surat, baris kosong berwarna penuh, teks statis). Versi portal mempertahankan susunan isinya tetapi mengikuti `bmkg-key-visual`:
- Header = tab logo, footer wajib. **Tanpa kop surat** (keputusan pengguna). Kontak lengkap tetap di slide Contact Person.
- Latar gradasi turunan warna primer (`#182168 → #1A499A → #2A68B4`) + ornamen resmi (wave, titik, busur, sparkle, blob, siluet awan).
- **Dinamika Atmosfer tidak dimuat** (paragraf panjang tidak muat tanpa dipotong). Sebagai gantinya ada chip **Pemicu** dari fenomena yang terdeteksi di poin dinamika (mis. "MJO · Siklon").
- Olahan `computed.ringkas` (`buildRingkas` di enricher):
  - `rows[]`: 4 level; `collapsed` = kosong 3 hari → ditampilkan sebagai strip tipis "Tidak ada peringatan dini…", bukan baris berwarna penuh;
  - `cells[].mode`: `full`, `all` (22 kab/kota), `except` (≥ 13 kab/kota → "Seluruh Kab/Kota di NTT kecuali …", agar sel tetap terbaca), `none`;
  - `imbauan_tiles[]`: dipilih sesuai kondisi — hujan → payung (teks "hujan sedang"/"hujan lebat" mengikuti level tertinggi) + banjir/longsor; Siaga ke atas atau kata petir/kilat di narasi → petir; angin kencang → pohon tumbang; ada peringatan → listrik; tanpa peringatan → pantau info BMKG + unduh InfoBMKG;
  - `pemicu[]` (label ringkas), `berlaku_text` (08.00–08.00 WITA).
- Tata letak (revisi 2026-12-20): isi berada di `<main class="stage">` flex column (padding 164/60/116 px, `justify-content: space-between`, gap 24 px), sehingga jarak ke tab logo (berakhir di Y 132) dan ke garis footer (≥ 36 px) tetap lega. Level kosong digabung dalam **satu strip** berisi semua chip-nya. Tinggi baris tabel sesuai kebutuhan teks, maks. 300 px (min. 210 px bila hanya 1 baris), sehingga ruang sisa menjadi white space di luar tabel; panel "Tidak Ada Peringatan Dini" mengisi ruang yang tersedia.
- Font sel satu ukuran untuk semua baris: 22 px turun sampai muat. Kasus sangat padat (4 level penuh) memakai sel ringkas, dengan font minimum 13 px.
- Ikon: **Lucide** (lucide.dev, lisensi ISC, sama dengan `lucide-react` di client), digaya duotone (lingkaran gradasi + garis putih + aksen kuning). Flaticon tidak dipakai karena lisensi gratisnya mewajibkan atribusi dan banyak ikonnya tidak bergaya garis.
- Uji render (Puppeteer): data contoh, data contoh pimpinan 19–21 Des, ekstrem (4 level terisi, 22 kab/kota angin), seluruh NTT, kosong, baris DB terbaru — tanpa teks meluap. Font sel: 18–24 px pada data realistis.
- Status: DB **lokal** sudah berisi slide `PD3 KV - Ringkasan 1 Halaman` (id 49; kini aktif di grup "Ringkas" yang dibuat pengguna). Untuk database lain: Admin → Infografis → buat grup, pindahkan slide ke sana, aktifkan. Produksi belum.
- Mode biru/putih: §4i. Ornamen komodo **sementara dilepas** (2026-12-23, permintaan pengguna); sudut kanan atas memakai busur lime.

## 4h. Peta Harian PD3 (2026-12-20)
Permintaan pengguna: satu slide peta per hari, mengacu pada contoh pimpinan, tanpa harus mengikutinya 100%. Varian **putih** `bmkg-key-visual`.

- **Geometri**:
  - `server/utils/nttMapSvg.js` (`getNttMapGeometry`) mengubah GeoJSON BPS 22 kab/kota (`server/data/geo/ntt_kabkota.geojson`, data yang sama dengan peta Lewotobi) menjadi path SVG 960 px. Caranya: proyeksi equirectangular dengan koreksi cos(lintang), lalu simplifikasi Douglas-Peucker 0,6 px. Hasilnya di-cache di memori.
  - Tanpa library baru.
  - Nama BPS dipetakan ke nama master form (`Kupang` → `Kabupaten Kupang`, `Timor Tengah Selatan/Utara` → `TTS/TTU`).
- **Olahan** `computed.peta_harian` (`buildPetaHarian` di enricher):
  - `regions[]`: geometri bersama, berisi `id`, `d`, dan `label` (posisi label + callout).
  - `inset`: `viewBox`, `focus` (kotak penanda di peta utama), `regions`.
  - `days[0..2]`: `regions[{level, angin, show_label}]` (urutan sama dengan geometri), `inset`, `lists[]` (per level: nama pendek, jumlah, `is_all`), `summary[]` (untuk navigasi), `berlaku_text` (08.00–08.00 WITA).
  - `attribution` ("Batas wilayah: BPS (HDX COD-AB)", wajib menurut lisensi CC BY-IGO).
  - Bila geometri gagal dibaca, `ready: false` dan slide tampil tanpa peta.
- **Tampilan**:
  - Warna wilayah = level hujan tertinggi hari itu (Awas merah, Siaga oranye, Waspada kuning, nihil abu-abu). Angin kencang = arsir garis biru di atas warna level.
  - Label hanya untuk wilayah terdampak. Wilayah di Flores dan sebagian Sumba diberi label callout bergantian ke utara/selatan pulau.
  - Kota Kupang terlalu kecil di peta utama, jadi labelnya hanya di **inset**. Inset dihubungkan dengan garis putus-putus ke kotak penanda.
  - Daftar wilayah memakai chip berwarna (font 18–16 px). Bila tidak muat, dipakai teks rapat (19–12 px); 22 kab/kota ditulis "Seluruh Kab/Kota di NTT (22)". Level yang kosong digabung dalam satu baris "Tidak ada peringatan: …".
  - Hari tanpa peringatan: peta abu-abu + badge, dan kartu daftar diganti pesan "Tidak Ada Peringatan Dini".
  - Navigasi bawah menampilkan ketiga hari beserta jumlah per level, dengan hari aktif disorot.
- **Improvisasi terhadap contoh**: tanpa kop surat (header = tab logo, footer wajib); tanpa "Gelombang Tinggi" (tidak ada datanya di form Harian).
- **File**: `11-peta-harian-1.ejs`, `-2`, `-3` hanya berbeda di baris pertama (`var DAY = 0/1/2`).
- **Uji render** (Puppeteer, tiap hari) dengan data: contoh pimpinan, data contoh form, ekstrem (semua level + angin 22), seluruh NTT, kosong, dan baris DB terbaru. Hasilnya:
  - tidak ada teks meluap atau bagian bertumpuk;
  - label tidak bertabrakan dengan label lain, inset, maupun legenda;
  - warna tiap wilayah sesuai data (cek otomatis).
  - HTML per slide ± 300–400 KB (logo base64 + path peta).
- **Status**: DB **lokal** berisi `PD3 KV - Peta Hari 1/2/3` (id 50–52, **nonaktif**, grup bawaan). Untuk memakai: Admin → Infografis → buat grup "Peta Harian", pindahkan ketiga slide ke sana, lalu aktifkan. Produksi belum.

## 4i. Mode warna Biru/Putih (2026-12-20)
Permintaan pengguna: warna slide bisa dipilih lewat toggle sebelum unduh/kirim, tanpa membuat slide kedua.

- **Server**: parameter `theme` (`biru` bawaan | `putih`; nilai lain → `biru`) di `render-infographic`, `infographic-png`, `infographic-zip`, `sosmed/publish`, dan `bandara/preview-infographic`. Nilai diteruskan ke konteks EJS sebagai variabel `theme` (`normalizeTheme` di `services/infographicRenderService.js`). Respons render juga memuat `theme` dan `themeSupported`.
- **Penanda slide**: slide yang mendukung kedua mode menulis `<html data-theme-aware class="t-<%= theme %>">`. `themeSupported` = ada slide hasil render yang memuat penanda itu; slide lain tidak terpengaruh dan tetap warna aslinya.
- **Client**: `ArchiveInfographicModal` menampilkan toggle **Warna: Biru | Putih** di baris grup bila `themeSupported`. Mengganti mode merender ulang di server, dan pilihan dikirim ke Unduh PNG/ZIP dan Kirim ke Sosmed (`DashboardPage`). Preview form Bandara juga memakai toggle ini (sejak 2026-12-24), dan pilihannya ikut ke Unduh & Simpan.
- **Slide yang mendukung**: `10-ringkasan-1-halaman.ejs`, `12-lengkap-3-peta.ejs`, `13-lengkap-peta-besar.ejs`, `14-lengkap-peta-atas.ejs` (Harian) dan semua slide Bandara (§4e). Mode putih mengikuti varian putih `bmkg-key-visual`:
  - latar putih dengan semburat biru;
  - judul Royal Blue berbayangan kuning, pill periode biru;
  - kartu dan tile berbingkai biru muda;
  - catatan berlatar biru pucat;
  - footer biru;
  - ornamen Sky Blue.
- **Ornamen komodo + ombak** — **sementara tidak dipakai slide mana pun sejak 2026-12-23** (permintaan pengguna). File dan `assets.ornamen_komodo` dipertahankan agar mudah dipasang lagi. Catatan pemasangan sebelumnya (`assets.ornamen_komodo`, file `server/templates/infographics/assets/ornamen-komodo.png`, 640 px, ±105 KB):
  - Sumbernya SVG pengguna ("Desain tanpa judul.svg", berisi PNG ber-mask). Mask digabung menjadi alpha, margin dipangkas, lalu disematkan sebagai data URI oleh `loadSharedAsset` di enricher.
  - Di slide Ringkasan dipasang di sudut kanan atas, dicerminkan agar kepala komodo menghadap ke dalam slide, sebagian keluar kanvas.
  - Mode biru: siluet putih 22%. Mode putih: warna asli 32%.
  - Tanpa file, ornamen busur lama yang dipakai.
- **Uji**:
  - render 6 kasus data × 2 mode tanpa luapan;
  - jalur server: `theme` putih/biru/tidak dikenal; slide Peta → `themeSupported: false`;
  - browser (dashboard lokal): toggle tampil hanya di grup Ringkas, dan preview berganti;
  - PNG `infographic-png` mengikuti mode (piksel latar putih vs biru).
  - Kirim ke Sosmed **tidak** diuji ujung-ke-ujung agar tidak benar-benar terkirim.

## 4j. Info Cuaca Lewotobi (2026-12-23)
Permintaan pengguna: merombak infografis Lewotobi lama (oranye, 1:1) menjadi 4:5 varian **putih** `bmkg-key-visual` dengan aksen peringatan. Satu slide per **terbitan** (`database_lewotobi.id`, dikirim sebagai `recordId`), **hanya mode PD**. Mode Normal tidak dibuatkan infografis: HTML slide kosong dan `hasInfographic` di arsip `false` (menu Infografis disembunyikan).

- **Template** `server/templates/infographics/lewotobi/01-info-cuaca.ejs` (1080×1350). Urutan isi: garis bahaya kuning-navy, bar judul Royal Blue di kanan atas (sejajar logo), garis waktu masa berlaku (dua tanggal bila lewat tengah malam), peta, baris wilayah per level, kartu petir/angin/arah awan, potensi dampak, **satu** kotak Rekomendasi berpoin, footer tipe 1.
- **Level** tidak ditampilkan sebagai tag di judul. Level ada di baris wilayah (`computed.level_groups`, urut Awas → Waspada: nama level, intensitas, kecamatan), warna peta, dan legenda.
- **Beberapa level dalam satu terbitan**: slide sudah mendukung lewat `input_json.kecamatanLevel` (`{ "Ile Bura": "AWAS" }`; kecamatan tanpa entri memakai level terbitan). Diisi dari form lewat pilihan **Berbeda per kecamatan** (sejak 2026-12-23, [BUSINESS_RULES.md](BUSINESS_RULES.md) §5b).
- **Olahan** `computeLewotobi` (enricher), dari kolom tabel + `input_json`. Bila narasi/dampak **diedit manual**, teks forecaster ditampilkan apa adanya menggantikan kartu fakta/ikon dampak, supaya isinya tidak berbeda dari PDF.
- **Peta** `utils/lewotobiMapSvg.js`: digambar ulang di server dari state peta form (`input_json.map`: layer bawah radar/satelit, panah, kotak, opacity), otomatis di-zoom ke kecamatan terpilih + gunung + penanda. Label yang tidak muat dilewati (nama lengkap tetap ada di baris wilayah). Bila peta disembunyikan di form atau terbitan lama tanpa state peta, gambar komposisi PDF (`radar_path`) yang dipakai.
- **Teks panjang**: font rekomendasi 24–15 px. Bila tetap tidak muat, teks dipotong dengan "…" dan catatan "Rekomendasi lengkap ada di dokumen PDF."
- **Pemakaian**: Arsip dashboard → baris Info Cuaca Lewotobi → Lihat/Unduh Infografis atau Kirim ke Sosmed (sejak 2026-12-25, [BUSINESS_RULES.md](BUSINESS_RULES.md) §5b). PNG tiap terbitan disimpan di folder `infografis/lewotobi/<tgl>/<id>/`.
- **Uji render** (Puppeteer): Waspada lintas tengah malam, Siaga dengan radar (baris DB), Awas 16 kecamatan + 5 dampak, campuran 3 level 16 kecamatan, narasi manual, 5 rekomendasi, kotak sebaran, peta disembunyikan — tanpa luapan atau tabrakan footer; Normal & data kosong dilewati.
- **Status**: DB **lokal** berisi `LWT KV - Info Cuaca` (id 53, **aktif**). Produksi belum: `node scripts/import-infographics.js --form=lewotobi --jalankan` (perlu migration 034 & 035).

## 4b. Olahan Prospek Cuaca Mingguan (`computed.*`) — 2026-12-11
Sumber utama adalah **`raw_json`** dari form Mingguan:
- `weatherData[PTimor|PRote|PSabu|PSumba|PFlores|PAdsole|PAlpan][p1|p2]` = `{genA, genB, rainOn, rainA, rainB, petir, angin}`;
- `pantauanData` = parameter dinamika atmosfer.

Bila `weatherData` tidak ada, kolom teks `timor_p1` dst. dipakai sebagai cadangan (`computed.source` = `raw_json` atau `text_fallback`). Logika teks memakai helper yang sama dengan PDF Mingguan (`server/utils/mingguanFormat.js`, dipindahkan dari `routes/pdf.js` tanpa mengubah hasil; payload PDF diuji identik untuk 43 baris lokal) **[FAKTA]**.

| Variabel | Isi |
|---|---|
| `periode_label` / `periode_label_title` | "1 - 7 DESEMBER 2026" / "1 - 7 Desember 2026" |
| `forecaster`, `nip` | Forecaster on Duty |
| `periods[0..1]` | `label` ("1 - 4 Desember 2026"; p1 = H…H+3, p2 = H+4…H+6), `label_upper`, `islands[]`, `max_rain_level`, `rain_islands_count`, `petir_islands_count` |
| `periods[i].islands[j]` | 7 wilayah, urutan tetap. Berisi: `label` ("P. Timor"), `umumnya` ("Umumnya Cerah Berawan – Berawan Tebal."), `potensi` ("Berpotensi Hujan Ringan – Lebat disertai Petir" / "Tidak Berpotensi Hujan"), `rain_level` 0–4, `petir`, `angin`, `icon` |
| `dinamika_list` (`pantauan_list`) | Poin dinamika dari `pantauanData` (cadangan: kolom `pantauan`, literal array PostgreSQL) |
| `dinamika_pages` | Poin dibagi ke maksimal **5 halaman**: `{ index, total, items[{ no, text, phenomenon }], images_count, compact }` |
| `peringatan_list`, `catatan_hujan` | Poin peringatan dini; 5 kelas intensitas hujan (dari PDF) |
| `kontak` (semua form) | Dari `server/config/infographicContact.js`: website, sosmed, telepon, email, ajakan unduh InfoBMKG |

### Gambar fenomena (slide Dinamika Mingguan & Berita Atmosfer Harian)
- **Aturan bawaan** ada di konfigurasi form `phenomenonImages` (`server/config/infographicForms.js`). Harian dan Mingguan memakai daftar yang sama, `SIGNIFICANT_PHENOMENA`, dengan urutan sebagai prioritas: Siklon/Bibit Siklon (`url` kosong — upload manual; kecualikan `sirkulasi siklonik`), MJO (`asset: mjo`), Kelvin, dan Rossby. Poin rutin seperti suhu muka laut dan tekanan udara sengaja tidak diberi aturan.
- **Diatur admin** (2026-12-18, permintaan pemilik project): Admin → Produk Dashboard → Harian/Mingguan → tab **Infografis EJS** → *Deteksi Gambar Fenomena*. Per fenomena: nama, kata kunci, **Kecualikan**, sumber gambar (upload manual / kunci Atmosfer Assets / URL https), aktif, urutan prioritas; ada kotak **Uji deteksi**. Disimpan di `productSettings.<form>.phenomenonRules` (`data_dashboard_products.json`); bila tidak ada, aturan bawaan dipakai (**Kembalikan bawaan**). `id` fenomena = nama file upload (`uploads/infographics/<form>/<tgl>/<id>.<ext>`).
- **Pencocokan** (`ruleMatchesText`, `utils/infographicDataEnricher.js`): tidak peka huruf besar; kata kunci harus **kata utuh** ("siklon" tidak cocok dengan "siklonik"; spasi/tanda hubung setara); frasa pengecualian dibuang dulu dari poin, sehingga "sirkulasi siklonik dan bibit siklon 91S" tetap terdeteksi siklon. Sebelumnya dipakai `includes` biasa, sehingga "sirkulasi siklonik" terdeteksi sebagai siklon dan dashboard meminta upload gambar siklon **[FAKTA]**.
- **Urutan sumber** per fenomena, per form dan tanggal: upload manual (`server/uploads/infographics/<form>/<tgl>/<id>.<ext>`) → aset/URL konfigurasi → tanpa gambar. Sejak 2026-12-16 gambar upload **disematkan sebagai data URI (base64)** di HTML slide, bukan URL `/uploads/…`, karena di instalasi Docker lain gambar yang sudah diunggah tampil rusak di preview (rute `/uploads` tidak terjangkau dari halaman). Cadangan: URL `/uploads` bila file gagal dibaca. URL dicek dengan validasi proxy (`utils/assetProxyHelper.js`, dipindahkan dari `routes/assets.js`), lalu GET dengan timeout 8 detik (`utils/infographicPhenomena.js`).
- `render-infographic` mengembalikan `missingImages`. Modal arsip dashboard lalu menampilkan panel **"Gambar fenomena belum tersedia"** sebelum preview/unduh: unggah lalu Buat Infografis, atau Lanjut tanpa gambar. Upload lewat `POST /api/dashboard/infographic-image` (login + CSRF, PNG/JPG/WEBP maksimal 2 MB, dicatat `infographic.image_upload`).
- **Potong gambar** (2027-01-01, permintaan pengguna; `components/shared/ImageCropper.jsx`, `utils/imageCrop.js`): setelah memilih file (maks. 20 MB), petugas memilih wilayahnya dengan bentuk 2:1 (pas dengan kotak gambar di Lengkap Peta Atas dan Peta Besar), 4:3, atau bebas. Pemotongan di browser, dan hasilnya PNG atau JPEG di bawah batas server 2 MB. Server hanya menyimpan hasil potongan, bukan gambar aslinya.
  - Posisi terakhir diingat di browser per fenomena dan per bentuk gambar asli, jadi peta dari sumber yang sama langsung terpotong di tempat yang sama.
  - `render-infographic` juga mengembalikan `phenomenonImages` (gambar yang tampil di grup itu). Tombol **Gambar Fenomena** di modal memakainya untuk memotong ulang atau mengganti, termasuk gambar dari Atmosfer Assets; hasilnya menjadi unggahan untuk tanggal itu.
- **Ambil gambar** (2027-01-02, permintaan pengguna; `services/phenomenonSources.js`, `components/modals/PhenomenonSourcePicker.jsx`): gambar sumber dibuka di alat potong dan baru tersimpan setelah diunggah. **Hapus** membuang gambar unggahan tanggal itu; gambar dari Atmosfer Assets atau URL tidak bisa dihapus di sini.

  | Fenomena | Sumber |
  |---|---|
  | Siklon | Infografis siklon/bibit siklon aktif dari TCWC Jakarta (`tropicalcyclone.bmkg.go.id`, hanya yang sudah dipublikasikan), satelit Himawari-9 BMKG |
  | MJO | Peta OLR + MJO NCICS (Indonesia, dan Samudra Hindia sampai Pasifik), diagram fase BoM |
  | Kelvin, Rossby | Peta OLR + gelombang NCICS (dua wilayah yang sama) |
  | Fenomena buatan admin | Dikenali dari nama dan kata kuncinya; bila tidak dikenali: Himawari dan peta semua gelombang NCICS |

  - Alamatnya tetap di kode, jadi tidak bergantung pada `ASSET_PROXY_ALLOWED_HOSTS`. Hasil unduhan disimpan 10 menit di memori server; batas ukuran `ASSET_PROXY_MAX_BYTES`.
  - Sumber selalu memberi gambar **terbaru**. Untuk infografis tanggal lain ditampilkan peringatan.
  - Data TCWC dibaca dari API situsnya, yang tidak terdokumentasi **[ASUMSI]** bisa berubah. Bila gagal, Himawari dan unggah file tetap bisa dipakai. Peta jejak siklon TCWC hanya PDF, jadi tidak ditawarkan.
- Editor admin: tidak ada cek jaringan. Gambar uji bisa diisi lewat dummy `assets.phenomena: { mjo: "<url>" }`.

### Halaman ringkas
Bila poin melebihi 5 halaman, halaman ke-5 memuat sisanya tanpa gambar dengan `compact: true` dan `font_scale` (akar kapasitas/beban, min. 0,55). Template mengecilkan font sesuai skala itu; uji 18 poin (Harian) dan 22 poin (Mingguan) tanpa luapan.

### Slide bersyarat
Template yang menghasilkan HTML kosong **dilewati** di arsip dashboard. Di editor, slide seperti itu ditampilkan sebagai placeholder "Slide ini kosong untuk data ini".

## 4c. Template Prospek Cuaca Mingguan (background putih)
Lokasi `server/templates/infographics/mingguan/`. Ukuran 1080×1350, berdiri sendiri, varian **putih** skill `bmkg-key-visual`.

| File | Isi |
|---|---|
| `01-cover.ejs` | Forecaster on Duty + NIP, judul PROSPEK CUACA MINGGUAN NTT, pill periode, ringkasan 2 periode (jumlah wilayah berpotensi hujan, intensitas maks., petir) |
| `02-dinamika-1..5.ejs` | Dinamika Atmosfer per halaman (maks. 5). Poin yang menyebut fenomena bergambar tampil sebagai kartu bergambar |
| `03-prospek-periode-1.ejs`, `04-prospek-periode-2.ejs` | Peta NTT ilustratif (SVG; slot `assets.peta_ntt` untuk peta resmi) + 7 kartu wilayah: ikon cuaca, "Umumnya …", bar potensi berwarna per level hujan, legenda |
| `05-peringatan-dini.ejs` | Poin peringatan dini + tabel catatan intensitas hujan |
| `06-contact-person.ejs` | Slide penutup: sosmed, website/telepon/email/alamat, ajakan unduh InfoBMKG |

Uji render Puppeteer tanpa overflow dan tanpa tabrakan dengan footer, untuk lima jenis data:
- data contoh;
- data ekstrem (semua wilayah hujan sangat lebat + petir + angin, 8 poin dinamika → 4 halaman);
- data kosong;
- data tanpa gambar;
- baris asli terbaru.

Selain itu, 20 baris Mingguan asli × 10 slide dirender tanpa error.

Status (2026-12-11): di database **lokal**, 10 slide `PMG KV - …` (form `mingguan`, urutan 1–10) sudah dimasukkan dalam status **nonaktif**. Aktifkan dari Admin → Infografis. Database produksi belum.

## 4e. Prakiraan Cuaca Bandara (2026-12-12)
**Olahan** (`computeBandara`). Sumbernya `raw_json` form Bandara, berupa objek `{pagi, siang, malam, dinihari}`. Sebelumnya olahan membaca `raw_json.periods` (array), padahal form tidak pernah menyimpan bentuk itu, sehingga hasilnya selalu kosong **[FAKTA]**. Bentuk array lama tetap diteruskan apa adanya (`computed.legacy`).

| Variabel | Isi |
|---|---|
| `tgl_label` | "Sabtu, 12 Desember 2026" |
| `forecaster`, `nip` | Forecaster on Duty |
| `periods[4]` | Lihat daftar field di bawah |
| `any_rain`, `all_empty` | Ada hujan di salah satu periode; semua periode kosong |
| `peringatan_list` | Poin peringatan dini |
| `peringatan_long` / `peringatan_xlong` | Teks peringatan panjang; font dikecilkan |

Field `periods[i]`:
- `label` (PAGI/SIANG/MALAM/DINI HARI), `jam`;
- `suhu_text` ("28-32°C"), `cuaca_text` ("Cerah Berawan - Berawan");
- `hujan_text`: "Berpotensi Hujan Ringan hingga Sedang disertai Petir/Kilat", atau **NOSIG** bila tidak ada potensi hujan (keputusan pemilik project); `has_rain`;
- `angin_text` ("5-20KT (180-320°)"), `vis_text` ("8 Km" atau rentang "6-9 Km" dari `vis_val`–`vis_max`, sejak 2026-12-17);
- `awan_text` (huruf kapital), `awan_long`;
- `icon` (`cerah`/`cerah-berawan`/`berawan`/`hujan`/`petir`/`kabut`), `is_empty`.

**Template** (`server/templates/infographics/bandara/`, 1080×1350) — dirombak 2026-12-24 (permintaan pengguna) mengikuti gaya Ringkasan 1 Halaman, mode **biru & putih** (§4i):

| File | Isi |
|---|---|
| `01-prakiraan-cuaca.ejs` | Judul, pill tanggal & forecaster, 4 kartu periode (bar warna per waktu tanpa jam, suhu, cuaca, ikon Lucide duotone, strip hujan/NOSIG, angin, visibilitas, awan), Peringatan Dini. Periode kosong tampil "Prakiraan belum diisi" |
| `02-contact-person.ejs` | Slide penutup dengan gaya dan mode warna yang sama |

- **Supergrafis**: aset resmi `assets.supergrafis` (`templates/infographics/assets/supergrafis.png`, sama dengan `client/public/supergraphic.png`), proporsi asli, terpotong di tepi kanan atas dan kiri bawah. Mode biru: versi putih opacity 10%; mode putih: warna asli 11%. Tersedia untuk semua form.
- **Peringatan panjang**: font 26–17 px; bila tidak muat, kotak meninggi tanpa ikon dan font sampai 11 px (4 poin × 145 karakter = 14 px). Nama forecaster yang sangat panjang dipotong "…".
- **Uji render** (2026-12-24): 7 jenis data (contoh, ekstrem, kosong, tanpa hujan, teks panjang, satu periode kosong, baris lama) × 2 mode tanpa luapan. Isi slide 24 & 25 di DB **lokal** sudah diganti (status aktif tidak berubah). Produksi: `node scripts/import-infographics.js --form=bandara --jalankan --perbarui`.
- **Foto background** (opsional): letakkan `background.jpg` (atau .png/.webp) di `server/templates/infographics/bandara/assets/`. File dibaca sebagai `assets.foto_bandara` dan dipasang samar dengan overlay biru, sehingga biru tetap dominan. Tanpa file, slide biru polos. Rebuild image Docker ikut menyalin file ini.
- **Uji render** (Puppeteer) tanpa teks terpotong dan judul di luar pita 130 px, untuk lima jenis data:
  - data contoh;
  - data ekstrem (4 periode hujan sangat lebat + petir + angin, awan 4 lapisan, 4 poin peringatan, nama forecaster panjang);
  - data kosong;
  - baris lama `{"test":true}`;
  - data dengan foto.
- **Status** (2026-12-12): di DB **lokal** sudah ada slide `PBU KV - Prakiraan Cuaca` (id 24) dan `PBU KV - Contact Person` (id 25), form `bandara`, **nonaktif**. Aktifkan dari Admin → Infografis. Database produksi belum.

## 4f. Grup infografis & grup event (2026-12-19)
Permintaan pemilik project. Logika di `server/services/infographicGroupService.js`; tabel `infographic_groups` (migration 035) **[FAKTA]**.

| Jenis | Isi | Aktif bila |
|---|---|---|
| Grup biasa (`normal`) | Halaman slide EJS (`infographic_templates.group_id`) | Minimal 1 halamannya aktif (dihitung, tidak disimpan) |
| Grup event (`event`) | Tanpa halaman. Grup dasar (`base_group_id`) + latar belakang (`background_json`) | Sakelar event (`is_active`) menyala **dan** grup dasarnya aktif |

- Setiap produk punya satu **grup bawaan** (`is_default`, awalnya "Utama"). Slide dengan `group_id` NULL (mis. hasil `npm run infographics:import`) dianggap milik grup bawaan. Grup bawaan tidak bisa dihapus; grup biasa hanya bisa dihapus bila kosong dan tidak dipakai sebagai grup dasar event.
- **Pemilihan grup**: `GET /api/dashboard/infographic-groups?type=` memberi grup aktif. Bila lebih dari 1, modal arsip, Kirim ke Sosmed, dan Preview Infografis Bandara menampilkan tombol grup; `groupId` dikirim ke render/PNG/ZIP/publish. Tanpa `groupId` dipakai grup bawaan (bila aktif), selain itu grup aktif pertama. `groupId` yang tidak aktif ditolak (400).
- **Latar event**:
  - **Elemen Background** (sejak 2026-12-23, permintaan pengguna): setiap slide menaruh warna dasar, foto latar, dan semua ornamen di `<div class="background">`, dengan gayanya di `<style id="style-background">`. Header (logo, judul), isi, dan footer berada di luar elemen itu, di atasnya.
  - Server menyisipkan `<style data-event-bg>` sebelum `</head>` HTML hasil render: `.background` diberi gambar event (+ lapisan warna opsional) dan isinya disembunyikan. Jadi latar **diganti utuh**, bukan ditumpuk.
  - Slide lama tanpa `.background` (`Cover`, `Wilayah PD3`, Nowcasting, atau buatan admin): hanya latar `html, body` yang diganti; ornamennya tetap tampil.
  - Isi `background_json`: `default` (latar utama), `slides { <slideId>: file }` (latar khusus per halaman), `overlay { color: #1A499A|#182168|#FFFFFF|#000000, opacity 0–0,9 }`.
  - File di `uploads/infographics/groups/<id>/` (PNG/JPG/WEBP ≤ 4 MB), disematkan sebagai data URI.
  - Bukan latar, jadi tetap tampil: garis bahaya kuning-navy Lewotobi (bagian header) serta laut & pulau di slide peta (isi).
  - Uji (2026-12-23): 26 slide (+ mode putih Ringkasan, + Bandara dengan foto) identik piksel dengan sebelumnya bila tanpa event; dengan event, ornamen hilang serta logo & footer tetap. DB **lokal** sudah diperbarui (hanya isi EJS). Database lain: `import-infographics.js --jalankan --perbarui` (menimpa isi EJS & dummy slide bernama sama, §6).
- Event tidak bisa diaktifkan sebelum ada latar; menghapus latar terakhir menonaktifkan event.
- **Panduan desain**: pilih gambar yang sesuai varian slide (biru = teks putih, putih = teks gelap), dan atur lapisan warna agar teks terbaca (skill `bmkg-key-visual` §10).
- **Admin** (`/admin/infographics`, `InfographicEventPanel.jsx`): daftar grup di kiri, halaman per grup biasa (pindah grup lewat dropdown), panel event (grup dasar, latar utama, latar per halaman, lapisan, sakelar, preview dengan data dummy halaman).
- **Sebelum migration 035**, semua fungsi berperilaku seperti dulu: semua slide aktif dipakai, tanpa pemilih, dan halaman admin menampilkan pemberitahuan.
- Uji (DB lokal, 2026-12-19): grup event Bandara dirender ke PNG dengan latar + lapisan; pemilih grup di modal arsip dashboard berpindah antar grup; 18 skenario endpoint admin (buat/ubah/hapus grup, unggah/hapus latar, pindah halaman, ganti bawaan, preview) lolos. Halaman admin belum dicek di browser karena akun uji bukan admin.

## 4k. Editor visual (2026-12-24)
Permintaan pemilik project. Halaman `/admin/infographics/:slideId/visual` (admin, layar ≥ 1024 px), dibuka dari tombol **Edit Visual**; editor kode tetap ada (tombol **Kode EJS**), dan berpindah mode membawa perubahan yang belum disimpan.

- **Sumber tetap satu: kode EJS** di `infographic_templates`. Arsip, PNG/ZIP, sosmed, dan grup event tidak berubah jalurnya. Preview dirender server dari salinan kode yang tiap tagnya diberi tanda `data-ve-src`; tanda itu tidak pernah disimpan (`client/src/utils/ejsVisualSource.js`).
- **Gaya** ditulis di `<style id="style-visual">`: `:where([data-ve="e12"]) { … !important; }`, geser memakai `translate`. `:where()` menjaga latar grup event tetap menang atas editan latar.
- **Elemen baru** (teks, kotak, lingkaran, garis, ikon Lucide, gambar, data form) berada di `<div class="visual-layer">` sebelum `</body>`. Data form memakai akses aman (`data?.forecaster ?? '-'`). Teks yang diketik di-escape, jadi `<%` tidak pernah menjadi kode.
- **Gambar**: pustaka `uploads/infographics/library/`; di kode tertulis `visual-asset:<file>` dan disematkan sebagai data URI saat render. Gambar yang masih dipakai slide atau riwayatnya tidak bisa dihapus.
- **Isi tiap item pada elemen berulang** (2026-12-24, permintaan pengguna): pilih grup atau salah satu itemnya → **Isi tiap item** di panel kanan. Ikon bisa diganti dengan ikon lain, gambar sendiri, atau dikosongkan; teks data bisa ditulis ulang; ↺ mengembalikan ke asli.
  - Pengganti dikunci ke **isi aslinya**, bukan urutan item: ikon petir yang diganti tetap berada di kartu petir walau susunan kartu berubah, dan teks yang datanya berubah kembali tampil asli.
  - Isi asli yang sama persis di beberapa item (mis. ikon kalender di tiap hari) berubah bersama; panel menyebut jumlahnya.
  - Di kode: `<%- veGanti("g1", (kode asli)) %>` + tabel `VE_ISI` di awal `<body>`. Preview memakai penanda komentar `<!--vx:…-->` yang tidak pernah disimpan.
  - Uji: 418 penggantian (65 ikon) di 26 template bisa dipasang dan dikembalikan tanpa mengubah hasil render; 78 render tetap identik per piksel; PNG server memuat ikon dan gambar pengganti.
- **Elemen bawaan** hanya bisa disembunyikan (`display: none`); elemen buatan editor benar-benar dihapus. Logo, footer, dan Background terkunci sampai dibuka di tab Layer.
- **Catatan panduan BMKG** (warna/font di luar palet, zona logo 130 px & footer 80 px, kontras, isi terpotong, logo/footer hilang) hanya memberi tahu, tidak memblokir simpan. Warna, font, dan zona hanya diperiksa pada elemen yang diedit.
- **Slide baru** dimulai dari kerangka `templates/infographics/_starter/` (`biru`, `putih`, `kosong`), nonaktif sampai diaktifkan.
- **Riwayat versi** (migration 036): 20 versi terakhir per slide, bisa dilihat dan dipulihkan. Sebelum migration dijalankan, tombol Riwayat nonaktif dan fitur lain tetap berjalan.
- **Dua admin**: simpan ditolak (409) bila slide sudah diubah orang lain sejak dibuka.
- **Batasan**: **gaya** elemen berulang (mis. 3 kartu hari) berubah bersama; HTML yang dirangkai di dalam script EJS hanya bisa dipilih lewat pembungkusnya; rumus gaya otomatis menjadi nilai tetap bila diedit.
- **Uji** (2026-12-24, database sementara): 78 render (26 slide × data contoh, teks panjang, kosong) identik per piksel dengan dan tanpa tanda; 28 slide terbuka tanpa galat atau catatan palsu; kanvas sama sebelum dan sesudah simpan + muat ulang; PNG server diperiksa mata terhadap kanvas; grup event dan mode putih.

## 4l. Siaran Pers (2027-01-01)
Permintaan pengguna: versi baru desain Canva "TEMPLATE SIARAN PERS", ditambah versi putih dan versi koran. Foto dan ilustrasi Canva tidak disalin; foto berasal dari unggahan di form.

- **Grup bawaan** (`SP KV - …`, mode biru dan putih §4i): `01-cover`, `02-analisis` (maks. 2 citra dan 6 faktor), `03-peringatan-dini` (peta 22 kab/kota berwarna per tingkat), `04-informasi-lainnya` (bagian tambahan), `05-himbauan`, `06-glosarium`. Slide tanpa isi dilewati.
- **Grup "Koran"** (`SP Koran - …`): halaman depan, analisis, peringatan dini, himbauan. Font dan latar kertasnya sengaja di luar key visual sesuai permintaan; logo dan footer tetap. Foto otomatis hitam putih.
- **Olahan** `computeSiaranPers`. Ukuran huruf dihitung di EJS dari panjang teks karena preview tidak menjalankan skrip; teks yang tetap tidak muat dipotong "…".
- **Impor**: `import-infographics.js --form=siaran-pers` membuat grup "Koran" bila belum ada. Sebelum migration 035, semua slide masuk satu grup.
- **Uji render** (Puppeteer): 7 jenis data (contoh, ekstrem, kosong, kalimat manual, dengan gambar, seluruh NTT, teks pendek) tanpa luapan.
- **Status**: DB **lokal** sudah berisi 10 slide (aktif). Produksi belum.

## 4m. Lengkap 1 Halaman PD3 (2027-01-01)
Permintaan pengguna: infografis Harian satu halaman yang tetap memuat Dinamika Atmosfer dan Himbauan. Tiga desain 4:5, mode biru dan putih (§4i):

| File | Grup | Susunan |
|---|---|---|
| `12-lengkap-3-peta.ejs` | Lengkap 3 Peta | 3 kartu hari sejajar (peta + daftar wilayah), legenda, Dinamika, Himbauan |
| `13-lengkap-peta-besar.ejs` | Lengkap Peta Besar | Hari 1 besar, hari 2 dan 3 kecil, legenda, Dinamika, Himbauan |
| `14-lengkap-peta-atas.ejs` | Lengkap Peta Atas | Hari 1 selebar halaman (peta + daftar wilayah), di bawahnya kartu hari 2 dan 3 berisi nama wilayah saja, legenda, Dinamika, Himbauan |

- **Satu grup per desain** supaya hanya satu gambar yang diunduh atau dikirim ke sosmed. Ringkasan 1 Halaman (§4g) tetap ada.
- **Teks asli forecaster**, tidak diringkas. Himbauan kosong diganti kalimat `ringkas.imbauan_tiles[].text`; Dinamika kosong berarti panelnya hilang.
- **Olahan**: `peta_harian` (§4h; `lists[]` ditambah `text`, 13 kab/kota ke atas ditulis "Seluruh … kecuali …") dan `ringkas.imbauan_tiles[]` (ditambah `label` singkat untuk ikon tindakan).
- **Ukuran menyesuaikan isi**, dihitung di EJS (daftar `STEPS`): narasi 29–18 px dan nama wilayah 23–13 px (peta besar dan peta atas: lihat di bawah), lalu ikon tindakan dilepas dan peta diperkecil. Bila tetap tidak muat, teks dipotong "…" dengan catatan "Selengkapnya di dokumen PDF Peringatan Dini".
- **Peta besar dan peta atas** (aturan bersama, permintaan pengguna):
  - Label level tanpa jumlah kab/kota, sebaris dengan nama wilayah; ukuran hurufnya 0,72 × huruf nama (min. 13 px). Nama wilayah maks. 22 px di kartu hari 1 dan 20 px di kartu kecil.
  - Peta hari 1 minimal setengah kartunya (lebar di peta atas, tinggi di peta besar). Ikon tindakan cukup satu baris.
  - **Gambar fenomena** (aturan dan sumber gambar di §4b): bila gambarnya tersedia, panel Dinamika hanya memuat poin fenomena itu dan gambarnya (maks. 3), dan label samping diganti label kecil di pojok kiri atas. Tanpa gambar, semua poin tampil. Font Dinamika dan Himbauan sama, 16–20 px. Label sampingnya 116 px supaya teksnya memanjang.
  - Nama wilayah di peta tampil bila terdampak maks. 8 dan tidak bertabrakan.
- **Peta besar**: kartu hari 2 dan 3 dengan lebih dari 8 nama wilayah hanya memuat daftar nama, tanpa peta (`MAKS_NAMA`). "Seluruh Kabupaten dan Kota" tetap memakai peta.
- **Uji render** (Puppeteer): 104 baris DB lokal × 3 desain tanpa luapan dan tanpa teks terpotong. Diuji juga 4 level sekaligus, 22 kab/kota, kosong, isi ekstrem (terpotong sesuai rancangan), latar event, dan editor visual.
- **Status**: DB **lokal** sudah berisi ketiganya (aktif). Produksi belum: `node scripts/import-infographics.js --form=harian --jalankan`. Perlu migration 035; tanpa itu ketiga slide ikut terkirim bersama slide lain.

## 4d. Ekspor PNG (2026-12-11)
- Render & ekspor ada di `server/services/infographicRenderService.js` (`renderArchiveSlides`, `renderSlidesToPng`, `publishArchiveInfographics`), dipakai dashboard dan sosmed.
- **Unduh Semua**: `POST /api/dashboard/infographic-zip` merender semua slide tidak kosong dalam satu Chromium → ZIP `Infografis_<type>_<tgl>.zip` (dikemas dengan `pizzip`). Dicatat `infographic.zip_export`.
- **Sosmed**: PNG yang sama diunggah ke Cloudflare R2 / `uploads/public`, lalu URL-nya dikirim ke n8n (`infographic_images`). Lihat [BUSINESS_RULES.md](BUSINESS_RULES.md) §3.
- Tombol **Unduh PNG** di modal arsip memanggil `POST /api/dashboard/infographic-png` `{ type, tglId, recordId, slideId }`.
- Server merender ulang slide dari DB (fungsi yang sama dengan `render-infographic`), lalu memotret 1080×1350 dengan Puppeteer/Chromium. Hasilnya identik dengan preview iframe. Antrean konkurensi 1; dicatat `infographic.png_export`.
- Server **tidak** menerima HTML dari client, sehingga tidak bisa dipakai untuk merender halaman sembarang.
- Sebelumnya modal memakai `html2canvas`. Pustaka itu menggambar ulang teks sendiri, sehingga hasil unduhan berbeda dari preview: letter-spacing pecah ("P O T E N S I"), spasi ganda pada teks justify ("www .bmkg .go.id"), baseline turun, teks header terpotong, dan bayangan tab logo melenceng **[FAKTA]**. `html2canvas` masih dipakai fitur lain (preview Harian/Mingguan, Nowcasting).
- Font Poppins/Nunito dimuat dari Google Fonts oleh Chromium server. Bila container backend tidak punya akses internet, PNG memakai font cadangan **[ASUMSI]**: cek di server produksi.

## 5. Temuan audit

| # | Temuan | Status |
|---|---|---|
| 1 | Render arsip dashboard memberi konteks `{...computed, LOGO_URL}`, sedangkan editor memberi `{data, computed, assets}`. Akibatnya slide harian yang lolos preview **gagal** di dashboard ("computed is not defined") **[FAKTA]** | **Diperbaiki**: konteks disamakan, kompatibilitas lama dipertahankan |
| 2 | `tgl_id` dari PostgreSQL bertipe `Date`, sementara enricher hanya menerima string. Akibatnya tanggal infografis arsip memakai **tanggal hari ini** **[FAKTA]** | **Diperbaiki** |
| 3 | Jumlah kab/kota dihitung dengan memecah teks agregat per koma. "A, B dan C" terhitung 2, dan "Seluruh … NTT" terhitung 1 **[FAKTA]** | **Diperbaiki**: dihitung dari `raw_checkboxes`; fallback teks memahami "dan" dan "Seluruh" |
| 4 | `computeNowcasting` memanggil `formatTanggalIndo` yang tidak ada (ReferenceError) **[FAKTA]** | **Diperbaiki** (modul tetap Under Construction) |
| 5 | Olahan Mingguan hanya periode + poin narasi; cuaca per pulau (`raw_json`) belum diolah. Bandara meneruskan `raw_json.periods` apa adanya **[FAKTA]** | **Mingguan diperbaiki** (2026-12-11, §4b). **Bandara diperbaiki** (2026-12-12, §4e) |
| 6 | Slide disimpan hanya di DB (slide Cover lama ±1 MB, berisi gambar base64); tidak ada riwayat versi **[FAKTA]** | Disarankan: simpan sumber slide di `server/templates/infographics/<form>/` |
| 7 | Ilustrasi maskot Humas tidak ada di repo/DB; `assets.ilustrasi_*` saat ini hanya terisi dari dummy editor **[FAKTA]** | Perlu keputusan: tempat penyimpanan aset ilustrasi (mis. kolom/tabel aset infografis) |
| 8 | Citra eksternal dalam slide harus lewat `/api/assets/proxy` (same-origin). Sejak 2026-12-11 PNG diekspor di server, yang memasang `<base href>` ke server sendiri; URL relatif tetap wajib **[FAKTA]** | Template baru sudah memakai proxy |
| 9 | Slide Glosarium pada contoh desain masih kosong | Belum dibuat (tidak ada data/konten) |
| 10 | `computeMingguan` memecah kolom `pantauan` hanya dengan `|||`, padahal kolom itu berisi literal array PostgreSQL (`{"…","…"}`). Akibatnya semua poin keluar sebagai satu poin berkurung kurawal **[FAKTA]** | **Diperbaiki**: `pantauanData` → `parsePgOrJsonArray` |
| 11 | URL citra siklon resmi belum diketahui **[BELUM DIKETAHUI]** | **Keputusan (2026-12-11)**: Siklon, Kelvin, dan Rossby memakai **upload manual** (`url` sengaja kosong); dashboard meminta gambar setiap kali fenomena itu disebut |
| 12 | Gambar upload fenomena disimpan di `/uploads` (publik), sama seperti PDF/PNG lain **[FAKTA]** | Diterima: isinya citra cuaca, bukan data pribadi |
| 13 | Unduh PNG (html2canvas) tidak sama dengan preview **[FAKTA]** | **Diperbaiki** (2026-12-11): ekspor di server dengan Chromium, §4d |

## 6. Impor slide ke database baru (2026-12-13)
File template ikut masuk image Docker, tetapi slide baru dipakai setelah ada di tabel `infographic_templates`. Database lain (mis. server Docker) hanya berisi 2 slide Nowcasting dari migration 027 **[FAKTA]**, sehingga infografis Harian/Mingguan/Bandara kosong.

Skrip `server/scripts/import-infographics.js` (`npm run infographics:import`) memasukkan slide KV Harian (`PD3 KV - …`), Mingguan (`PMG KV - …`), Bandara (`PBU KV - …`), Lewotobi (`LWT KV - …`), dan Siaran Pers (`SP KV - …`, `SP Koran - …`) dari file, dengan dummy = `sampleData` form.

| Perintah | Efek |
|---|---|
| `node scripts/import-infographics.js` | Rencana saja, tidak menulis |
| `… --jalankan` | Tambah slide yang namanya belum ada (status aktif), urutan setelah slide yang sudah ada |
| `… --jalankan --nonaktif` | Sama, tetapi nonaktif |
| `… --jalankan --perbarui` | Slide bernama sama: isi EJS & dummy diganti dari file (aktif & urutan tetap). Slide yang punya editan visual **dilewati** (sejak 2026-12-24) |
| `… --jalankan --perbarui --timpa` | Sama, termasuk slide yang punya editan visual (editannya hilang, tetapi tersimpan di riwayat bila migration 036 sudah dijalankan) |
| `… --form=harian` | Satu form saja |

Aman dijalankan ulang; tidak menghapus slide; satu transaksi. Di Docker: `docker compose exec portal_backend node scripts/import-infographics.js --jalankan`.
