---
name: bmkg-key-visual
description: Panduan identitas visual media sosial BMKG (warna, logo, footer, tipografi, ornamen, rasio & zona aman) untuk membuat atau merevisi infografis/slide EJS, template PDF/PNG, atau UI yang tampil ke publik di Portal Forecaster Stamet El Tari. Gunakan setiap kali membuat desain infografis (Admin → Infografis EJS, server/templates/infographics/), memilih warna/font untuk produk visual, atau memeriksa konsistensi desain dengan key visual BMKG.
---

# BMKG Key Visual — Infografis Stamet El Tari

Sumber: *Panduan Identitas Visual Media Sosial BMKG* (30 hlm) dan contoh *Template Biru* infografis Peringatan Dini 3 Harian (Humas Stamet El Tari). Nilai di bawah disalin dari dokumen; yang ditandai **[ASUMSI]** adalah tafsiran dari gambar.

> Untuk **form/UI aplikasi** (React + Tailwind di `client/`), pakai skill `bmkg-form-ui`: token warna & font di bawah diturunkan ke komponen form di sana.

## 1. Alur kerja
1. Tentukan produk & rasio (feed 4:5 = **1080×1350 px**, reels 9:16 = 1080×1920 px).
2. Pilih **varian background** (§10) lalu mulai dari kerangkanya: [references/base-slide-blue.ejs](references/base-slide-blue.ejs) atau [references/base-slide-white.ejs](references/base-slide-white.ejs) (sudah berisi token warna, font, logo, footer, ornamen). Jangan menulis ulang dari nol. Slide penutup memakai [references/contact-slide.ejs](references/contact-slide.ejs) (§11).
3. Data hanya dari konteks EJS: `data` (baris DB mentah), `computed` (olahan server dari `utils/infographicDataEnricher.js`), `assets` (logo & citra). **Jangan mengolah data di template** (menghitung, memecah string kab/kota, memformat tanggal) — tambahkan ke enricher, lalu daftarkan variabelnya di `server/config/infographicForms.js`.
4. Escape teks dengan `<%= %>`; `<%- %>` hanya untuk data URI/HTML yang sudah dipercaya (logo, SVG statis).
5. Render & periksa visual (lihat §9), termasuk kasus kosong (0 kab/kota) dan kasus penuh (22 kab/kota).

## 2. Warna
**Primer (≥60% bidang):**
| Nama | Hex | Makna |
|---|---|---|
| Deep Navy | `#182168` | Profesionalisme, akurasi |
| Royal Blue | `#1A499A` | Kepercayaan, integritas — **background utama** |
| Sky Blue | `#4D99D3` | Langit, atmosfer |
| Lime Green | `#8DC341` | Kehidupan |
| Natural Green | `#60A945` | Kelestarian alam |
| Sunshine Yellow | `#FAC016` | Energi, kesiapsiagaan — judul |

**Sekunder (≤30%):** Light Grey `#E6E7E8`, True Black `#000000`, Piercing Red `#DD101A` (risiko tinggi), Earth Brown `#7F4924`, Orange Blossom `#F36821` (kesiapsiagaan).
**Aksen lain ≤10%.** Background hanya **putih `#FFFFFF`** atau **Royal Blue `#1A499A`**; gradasi boleh bila turunan warna primer (mis. `#1A499A → #4D99D3`, `#182168 → #1A499A`).

**Pemetaan level peringatan (dipakai Template Biru):**
| Level | Warna kuat (label/badge) | Warna isi sel |
|---|---|---|
| Waspada | `#FAC016` | `#FEF3C7` |
| Siaga | `#F36821` | `#FDDCB5` (badge `#F9A066`) **[ASUMSI]** |
| Awas | `#DD101A` | `#FBC4C8` |
| Angin kencang | `#4D99D3` | `#C9E4F7` |

## 3. Tipografi
- Wajib **Poppins** (judul, label, angka; 600–900) dan/atau **Nunito** (isi; 400–700). Font lain hanya untuk event khusus.
- Muat via `<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700;800;900&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet">` dengan fallback `'Segoe UI', Arial, sans-serif` (render offline tetap terbaca).
- Gaya judul Template Biru: Poppins 900, kuning `#FAC016`, huruf kapital, bayangan tegas Deep Navy (`text-shadow: 4px 4px 0 #182168`), tracking rapat (`letter-spacing:-1px`).
- Isi narasi: Nunito 26–30 px, `text-align: justify`, line-height 1.4–1.5.

## 4. Logo (header)
- Logo BMKG tidak boleh diubah rasio/warnanya. Pakai `assets.bmkgLogo` (data URI).
- Logo diletakkan di **bidang abu-abu `#EDEDED`** dengan sedikit shadow (opacity 60%). Template Biru: "tab" membulat di kiri atas, menempel tepi kiri.
- Logo kolaborasi: setelah logo BMKG (ke kanan), urut hierarki; 1–4 logo di kiri atas, >4 logo di tengah atas.

## 5. Footer (wajib di setiap slide)
- Isi: `www.bmkg.go.id` | ikon sosmed + `@InfoBMKGEltari` | `© Humas Stamet Eltari`.
- Di atasnya garis tipis **biru → hijau** (Sky Blue `#4D99D3` ke Natural Green `#60A945`).
- Tipe 1: teks biru `#1A499A` untuk background terang; Tipe 2: teks putih untuk background gelap.
- Copyright mengikuti unit pembuat (untuk portal ini: Humas Stamet Eltari).

## 6. Rasio & zona aman (feed 1080×1350)
Dari halaman 28 panduan **[ASUMSI tafsiran gambar]**: pita atas **130 px** dan pita bawah **80 px** bukan tempat unsur utama (judul utama, subjudul, ilustrasi utama) — atas untuk logo, bawah untuk footer; margin sisi **20 px** minimum (Template Biru memakai ±40–80 px). Reels 1080×1920: atas & bawah **285 px**, sisi **35 px**.

## 7. Ornamen & supergrafis
- **Supergrafis** (pola huruf "S" dari logo BMKG): hanya pakai aset resmi; **jangan** diubah proporsi/komposisi, tidak diberi garis tepi, bayangan, atau warna di luar skema. Jangan menggambar ulang dengan SVG buatan sendiri — gunakan `assets.supergrafis` (aset resmi, tersedia di semua form; contoh pemakaian: `bandara/01-prakiraan-cuaca.ejs`). Biru: versi putih ±10%; putih: warna asli ±11%; boleh terpotong tepi bidang.
- Ornamen yang boleh dibuat dengan CSS/SVG (lihat kerangka base-slide): **line & wave** (gelombang zig-zag kuning), **dots pattern** (titik kuning/putih), **circle & half circle** (busur hijau `#8DC341`), **sparkle** (bintang 4 sudut kuning/biru), **liquid shape** (blob biru gelap transparan). Tempatkan di tepi/sudut, opacity rendah, jangan menutupi data.
- Ilustrasi maskot (forecaster berseragam) adalah aset Humas; tampilkan hanya bila slot `assets.ilustrasi_*` diisi.

## 8. Komponen Template Biru
- **Kartu putih** isi narasi: putih, `border: 4px solid #000`, sudut cekung (inverted corner) atau radius 24 px.
- **Bubble teks** abu-abu `#E6E7E8` di samping gambar (Berita Atmosfer).
- **Tabel PD3**: header hari Deep Navy `#182168` + teks putih; kolom label level berwarna kuat dengan ikon, nama level, keterangan, dan pill ambang (`20-50 mm/hari`); sel kab/kota berwarna isi + badge `N Kab/Kota`; sel kosong: ikon ⚠ + "Tidak Ada Peringatan Dini".
- **Potensi Dampak**: bar kuning berhuruf renggang (`letter-spacing: 12px`) + 3 kartu level dengan header berwarna.
- Pill tanggal: putih/abu-abu muda, teks Royal Blue, Poppins 700.

## 9. Verifikasi
- Render HTML ke PNG (Puppeteer, viewport 1080×1350) dan periksa: teks tidak terpotong, judul di luar pita 130 px atas, tidak ada unsur utama di 80 px bawah, footer lengkap, kontras cukup.
- Uji data ekstrem: semua level kosong, satu level 22 kab/kota ("Seluruh Kabupaten dan Kota di Wilayah NTT"), narasi panjang.
- Contoh lengkap: `server/templates/infographics/harian/` (4 slide Peringatan Dini 3 Harian, **biru**) `server/templates/infographics/mingguan/` (Prospek Cuaca Mingguan, **putih**, 10 file), dan `server/templates/infographics/bandara/` (Prakiraan Cuaca Bandara, **biru & putih**, kartu periode 2×2 + Peringatan Dini + supergrafis, slot foto `assets.foto_bandara`).
- Slide bersyarat (mis. halaman Dinamika ke-N): bungkus seluruh dokumen dengan `<% if (...) { %> ... <% } %>`; HTML kosong otomatis **dilewati** di arsip dashboard, dan editor menampilkan placeholder.

## 10. Varian background (Biru vs Putih)
**Elemen Background (wajib di setiap slide):** warna dasar, foto latar, dan **semua ornamen** hanya di `<div class="background">` (z-index -1), dengan gayanya di `<style id="style-background">`. Jangan memberi `background` pada `html`/`body`. Header (logo, bar judul), isi, dan footer di luar elemen ini. Grup event mengganti elemen ini secara utuh, jadi jangan menaruh informasi di dalamnya.

Satu skill untuk keduanya: aturan warna, logo, footer, zona aman, dan alur data tetap sama; yang berbeda hanya peran warna berikut.

| Unsur | **Biru** (`#1A499A`, Template Biru) | **Putih** (`#FFFFFF`) |
|---|---|---|
| Kerangka | `references/base-slide-blue.ejs` | `references/base-slide-white.ejs` |
| Judul | Kuning `#FAC016` + bayangan Deep Navy | Royal Blue `#1A499A` + bayangan kuning, **atau** bar judul Royal Blue di kanan atas berteks putih (`.title-bar`) |
| Teks isi | Putih (di bidang biru) / gelap di kartu putih | Gelap `#1F2937`, sekunder `#4B5563` |
| Kartu | Putih, border hitam 4 px | Putih/`#F3F8FD`, border Royal/Sky Blue 3 px, bayangan tipis biru (`rgba(26,73,154,.18)`) |
| Pill tanggal | Abu-abu muda, teks Royal Blue | **Kuning** `#FAC016`, teks Deep Navy, bayangan Deep Navy |
| Footer | Tipe 2 (teks & ikon putih) | Tipe 1 (teks & ikon `#1A499A`) |
| Ornamen | Blob Deep Navy transparan, titik kuning, busur lime | Blob Sky Blue/Lime 16% opacity, titik Sky Blue, busur lime (sebagian keluar bidang) |
| Logo | Tab `#EDEDED` + shadow (sama) | Tab `#EDEDED` + shadow (sama) |

Kontras: di background putih jangan memakai kuning untuk teks (hanya bidang/aksen); di background biru jangan memakai Sky Blue untuk teks kecil.

## 11. Slide Contact Person (penutup, semua produk)
- Selalu slide **terakhir**. Isi dari `computed.kontak` (`server/config/infographicContact.js`, satu tempat untuk semua produk): judul "Tetap Terhubung", 5 kartu sosmed (Instagram, Facebook, X, TikTok, YouTube) + handle, website/telepon/email/alamat, dan blok ajakan **Unduh aplikasi InfoBMKG** (Google Play / App Store).
- Ikon sosmed: ikon garis sederhana (sama dengan footer), **bukan** logo resmi platform/toko aplikasi.
- Tersedia untuk semua form karena enricher menambahkan `computed.kontak` ke setiap olahan. Kerangka: `references/contact-slide.ejs` (varian putih). Contoh varian biru: `server/templates/infographics/harian/05-contact-person.ejs`.
- PNG diekspor di server (Chromium), jadi CSS apa pun yang tampil benar di preview juga benar di unduhan. Tidak perlu lagi menghindari letter-spacing/justify/text-shadow demi html2canvas.

## 12. Gambar fenomena (slide Dinamika / Berita Atmosfer)
- Dipakai Harian (`03-berita-atmosfer-1..5.ejs`, biru) dan Mingguan (`02-dinamika-1..5.ejs`, putih). Halaman ringkas: font dasar × `PG.font_scale`.
- Aturan kata kunci → gambar ada di konfigurasi form (`phenomenonImages` di `server/config/infographicForms.js`), bukan di template. Template cukup menampilkan `computed.dinamika_pages[n].items[i].phenomenon` (`label`, `image_url`).
- Bila gambar kosong/gagal diambil, dashboard meminta upload manual sebelum infografis dibuat; tanpa gambar, poin tampil sebagai teks biasa.
