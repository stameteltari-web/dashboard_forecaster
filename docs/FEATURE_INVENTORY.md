# Feature Inventory

Label: **[FAKTA]** · **[ASUMSI]** · **[BELUM DIKETAHUI]**. Akses per role: lihat [AUTHORIZATION_MATRIX.md](AUTHORIZATION_MATRIX.md). Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md).

## 1. Status fitur (dari `client/src/App.jsx` & `navConfig.js`)

Peta lengkap menu sidebar beserta deskripsi fitur yang belum diimplementasikan: [PROJECT_OVERVIEW.md §4](PROJECT_OVERVIEW.md).

| Fitur | Route UI | Status | Halaman |
|---|---|---|---|
| Dashboard Observer/Forecaster | `/` (publik; isi papan perlu login) | Aktif | `DashboardPage.jsx` |
| Tutorial | `/tutorial`, `/tutorial/<panduan>` (publik) | Aktif (2026-12-30) | `TutorialPage.jsx` |
| Peringatan Dini Harian | `/harian` | Aktif | `HarianPage.jsx` |
| Prospek Mingguan | `/mingguan` | Aktif | `MingguanPage.jsx` |
| Peringatan Bandara (H+1) | `/bandara` | Aktif | `BandaraPage.jsx` |
| Aerodrome & WS Warning | `/aerodrome` | Aktif | `AerodromePage.jsx` |
| Info Cuaca Lewotobi | `/lewotobi` | Aktif (2026-12-18; tabel dari migration 034) | `LewotobiPage.jsx` |
| Flight Document | `/flight-doc` | Halaman & API ada; nav menandai `implemented: false` / "UNDER CONSTRUCTION" | `FlightDocPage.jsx` |
| Helper Nowcasting | `/helper-nowcasting` & modal Tools | Aktif (2026-12-23; rute sendiri sejak 2026-12-24) | `NowcastingHelperPage.jsx` |
| Nowcasting | `/nowcasting` | **Under Construction** sejak 2026-12-11 (`NowcastingHubPage.jsx`: tombol ke Helper + `UnderConstructionPage`; `NowcastingPage.jsx` & API `/api/nowcasting` dipertahankan) | — |
| Data TAF | `/database/taf` | Aktif (belum di-commit) | `DatabaseTafPage.jsx` |
| Data METAR | `/database/metar` | Aktif (belum di-commit) | `DatabaseMetarPage.jsx` |
| Data Met Report | `/database/met-report` | Aktif (2026-12-30; perlu migration 041) | `DatabaseMetReportPage.jsx` |
| TAF Verification | `/taf-verification` | Aktif (belum di-commit) | `TafVerificationPage.jsx` |
| Performa | `/performa` | Aktif (belum di-commit) | `PerformaPage.jsx` |
| BMKGSatu | `/bmkgsatu` | Aktif (2026-12-31) | `BmkgSatuPage.jsx` |
| Profil Saya | `/profile`, tab lewat `?tab=` | Aktif, semua akun (dirombak 2026-12-31) | `ProfilePage.jsx` |
| Jadwal Dinas & Tukar Dinas (petugas) | `/profile?tab=jadwal`, `/profile?tab=tukar` (`/jadwal-dinas` dialihkan ke sini) | Aktif lagi (2026-12-31) | `components/jadwal/` |
| TAF Validator | `/taf-validator` & modal Tools | Aktif (2026-12-15) | `TafValidatorPage.jsx` |
| METAR Validator | `/metar-validator` & modal Tools | Aktif (2026-12-24) | `MetarValidatorPage.jsx` |
| Met Report Generator | `/met-report` & modal Tools | Aktif (2026-12-24) | `MetReportPage.jsx` |
| Met Report Teks | `/met-report-teks` & modal Tools | Aktif (2026-12-24) | `MetReportTextPage.jsx` |
| GenME45 | `/me45-get` & modal Tools | Aktif (2026-12-24) | `Me45Page.jsx` |
| Metar Doc Generator | `/metar-doc` & modal Tools | Aktif (2026-12-24; perlu migration 037) | `MetarDocPage.jsx` |
| Get Wxrev | `/get-wxrev` & modal Tools | Aktif (2026-12-24) | `WxrevPage.jsx` |
| Prakicu Verifikator | `/prakicu-verifikator` | Aktif (2026-12-25; perlu migration 039) | `PrakicuVerifikatorPage.jsx` |
| CLIMAT | `/climat` | Aktif (2027-01-01; perlu migration 043) | `ClimatPage.jsx` |
| Siaran Pers | `/siaran-pers` | Aktif (2027-01-01; perlu migration 044) | `SiaranPersPage.jsx` |
| Kemudahan Kebakaran, ACS, METAR AUTO LOG | masing-masing | Placeholder `UnderConstructionPage` | — |
| Login admin / login forecaster | `/login`, `/forecaster-login` | Aktif | `LoginPage.jsx`, `ForecasterLoginPage.jsx` |

## 2. Produk operasional

### 2.1 Peringatan Dini Harian
- **Form**: tanggal, forecaster (NIP diambil dari daftar forecaster), checkbox kategori peringatan per hari (Waspada/Siaga/Awas/Angin untuk Day 1–3, `WarningCategoryGrid`, `BulkInputModal`), poin Dinamika Atmosfer & Himbauan (`NarrativeList` + `RichTextEditor`, template dari `/api/templates`, auto-format).
- **Validasi UI**: tanggal & forecaster wajib. **Server**: `ID_Tanggal` format `YYYY-MM-DD`, sanitasi HTML untuk narasi, status QC/sosmed harus nilai valid.
- **Input Massal** (tombol **Input Cepat** di samping pilihan tampilan Lebar Penuh / Grid, `BulkInputModal` + `utils/bulkWilayahParser.js`, 2026-12-14):
  - Ada 2 mode, dipilih per hari: **Per Tingkat** (4 kotak Waspada/Siaga/Awas/Angin) dan **Tempel Narasi** (tingkat dibaca dari kata kunci sebelum nama wilayah).
  - Kode pulau + nomor, urut sesuai grid: `PT` P. Timor (0 Kab. Kupang, 1 Kota Kupang, 2 TTS, 3 TTU, 4 Belu, 5 Malaka); `PL` (0 Rote Ndao, 1 Sabu Raijua); `PF` (0 Manggarai Barat, 1 Manggarai, 2 Manggarai Timur, 3 Ngada, 4 Nagekeo, 5 Ende, 6 Sikka, 7 Flores Timur, 8 Lembata, 9 Alor); `PS` (0 Sumba Timur, 1 Sumba Tengah, 2 Sumba Barat, 3 Sumba Barat Daya). Kode tanpa nomor berarti satu pulau, dan `semua` berarti 22 kab/kota.
  - Nama dicocokkan utuh, dengan nama terpanjang didahulukan. "Kupang" saja dibaca sebagai Kabupaten Kupang.
  - Terapkan menimpa isian hari yang diisi saja. Wilayah yang diisi di 2 tingkat hujan memakai tingkat tertinggi.
- **Fitur**: autosave (`useAutoSave`), recall data tanggal yang sama, preview PNG (Puppeteer, watermark status QC), unduh PDF.
- **Peringatan kata "waspada"** (2026-12-30, `WaspadaNotice`): kartu Dinamika Atmosfer menampilkan kalimatnya dan tombol **Pindahkan ke Himbauan**. Kalimat lain di poin yang sama tetap di Dinamika, dan kalimat yang sudah ada di Himbauan tidak digandakan. Bila belum dipindahkan, Simpan dan Preview menawarkan Pindahkan, lanjut tanpa memindahkan, atau Batal.
- **Header ringkas** (2026-12-15, sama untuk Harian, Mingguan, Bandara): satu bar yang menempel saat di-scroll berisi tanggal, forecaster, Mulai Kerja, status Terkunci/Terbuka, sakelar auto-save, tombol Preview dan Simpan. Tab Hari 1-2-3 ikut di header (baris kedua pada layar < 2xl); tombol Input Cepat tetap di area form.
- **Modal Preview & Unduh** (2026-12-15): Kirim Preview (nonaktif, segera tersedia), Unduh & Simpan, Simpan, Unduh (PNG preview), Batal.
- **API**: `POST /api/daily/save`, `GET /api/daily/recall`, `/api/pdf/*`, `/api/qc/*`, `/api/sosmed/*`.
- **Tabel**: `database_harian` (1 baris per tanggal, upsert).
- **Infografis EJS** (background biru): slide Berita Atmosfer maks. 5 halaman dengan gambar fenomena signifikan (siklon/MJO/Kelvin/Rossby); upload manual bila gambar tidak tersedia. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §3–4.

### 2.2 Prospek Mingguan
- **Form**: tanggal, forecaster, pantauan atmosfer (mode teks atau parameter: SST, tekanan, kondisi umum), pilihan cuaca per pulau/wilayah (Timor, Rote, Sabu, Flores, Adsole, Alpan, Sumba) untuk 2 periode (`IslandTabs`, `WeatherPills`, `IslandWeatherCard`, `PantauanSection`), peringatan.
- **Input Cepat** (2026-12-17, tombol di kartu Input Wilayah, `WeeklyQuickInputModal` + `utils/weeklyQuickInput.js`). Hanya mengisi form; simpan tetap lewat tombol Simpan, format `raw_json.weatherData` tidak berubah:
  - **Per Kondisi**: atur cuaca umumnya (rentang), potensi hujan (rentang) + petir/angin sekali, centang pulau × periode tujuan, Terapkan. Modal tetap terbuka untuk kondisi berikutnya; isian yang sudah diterapkan ditandai ✓. Tombol **Salin semua Periode I → II**.
  - **Sandi Singkat**: satu baris `PULAU… [1|2] UMUMNYA [+HUJAN] [P] [A]`, mis. `PT 1 CB-BT +HR-HS P`, `ROTE SABU CB-B`, `SEMUA 2 B-BT`. Pulau: `PT` Timor, `PR` Rote, `PB` Sabu, `PF` Flores, `PD` Adsole, `PA` Alpan, `PS` Sumba, `SEMUA`, atau nama (min. 3 huruf). Umumnya: `C` Cerah, `CB`, `B`, `BT`, `KAB` Kabut, `KBR` Kabur, `HR`, `HS`, `HL`, `HP` Hujan Petir. Hujan (diawali `+`): `HR`, `HS`, `HL`, `HSL`. `P` petir & `A` angin hanya bersama hujan. Tanpa 1/2 = kedua periode; rentang diurutkan otomatis; baris bawah menimpa; baris salah ditandai dan tidak diterapkan.
  - **Prospek Sebelumnya**: isian pulau dari prospek terakhir sebelum tanggal form — **Geser periode** (P II lama → P I, P II kosong) atau **Salin persis**. Pantauan & peringatan tidak ikut. Konfirmasi bila form sudah berisi.
  - Tombol **Salin ke Periode II →** di Periode I tiap kartu pulau (konfirmasi bila Periode II sudah berisi).
- **API**: `POST /api/weekly/save`, `GET /api/weekly/recall`, `GET /api/weekly/previous`, PDF Mingguan (GAS & Puppeteer).
- **Tabel**: `database_prospek`. Catatan mapping server: field `Dinamika_Atmosfer` → kolom `pantauan`, `Himbauan` → kolom `peringatan` **[FAKTA]** (`routes/weekly.js`).
- Sub-judul nav: "SEL / JUM" → **[ASUMSI]** diproduksi Selasa & Jumat.
- **Infografis EJS** (background putih, slide penutup Contact Person): diolah dari `raw_json`; gambar fenomena (siklon/MJO/Kelvin/Rossby) di slide Dinamika dengan upload manual bila gambar tidak tersedia. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §4b–4c.
- **Header & preview** (2026-12-15): header ringkas menempel seperti Harian; pilihan tampilan (Tab / Per Periode / Semua) dan tab Periode I/II (mode Per Periode) ada di header. Modal preview sama dengan Harian (Kirim Preview nonaktif, Unduh & Simpan, Simpan, Unduh, Batal).

### 2.3 Peringatan Bandara
- **Form**: periode-periode (`PeriodCard`) dengan pilihan cuaca/rentang (`RangeWarningModal`), teks peringatan; produk untuk H+1.
- **Input cepat** (2026-12-12): tombol **Muat Data Terakhir** (aktif setelah form dibuka) mengisi 4 periode + poin peringatan dari baris `database_bandara` terbaru; tanggal & forecaster tidak berubah, konfirmasi bila form sudah berisi, toast menyebut tanggal sumber. **Pembuat sandi awan** (`CloudCodeBuilder`) di bawah "Kondisi Awan": chip FEW/SCT/BKN/OVC + tinggi (ft) + CB/TCU opsional → ditambahkan ke teks, mis. `FEW 1800 FT - SCT CB 1700 FT`; teks tetap bisa diedit manual. Format simpan tidak berubah.
- **Input Cepat** (2026-12-17, tombol di samping Muat Data Terakhir, `BandaraQuickInputModal` + `utils/bandaraQuickInput.js`). Hanya mengisi form; simpan tetap lewat tombol Simpan:
  - **Sandi Singkat**: satu baris per periode, bagian ditulis bebas urutannya, mis. `SEMUA 9KM 090-150/05-15KT FEW020`, `SIANG 29-32 CB-BT SCT018CB +HR-HS P`. Periode `PAGI`/`SIANG`/`MALAM`/`DINI`/`SEMUA` (boleh beberapa). Suhu `24-28`; visibilitas `9KM`, `6-9KM`, `6000M`, `4000-8000M`; cuaca = kode Mingguan (`C`, `CB`, `B`, `BT`, `KAB`, `KBR`, `HR`, `HS`, `HL`, `HP`, rentang `CB-BT`); angin `ddd-ddd/ff-ffKT`, `ddd/ffKT`, `VRB/ff-ffKT` (VRB = arah dikosongkan); awan `FEW020 SCT018CB BKN015TCU` → `FEW 2000 FT - SCT CB 1800 FT - …` (format `CloudCodeBuilder`); hujan `+HR`/`+HR-HS`/`+HSL`, `P` petir & `A` angin kencang hanya bersama hujan, `NIL` tanpa hujan. Bagian yang tidak ditulis tetap; baris bawah menimpa bagian yang sama; rentang diurutkan otomatis; baris salah ditandai dan tidak diterapkan; konfirmasi bila periode tujuan sudah berisi.
  - **Salin ke…** di header tiap kartu periode (satu periode atau semua periode lain) dan tombol **≡ Samakan angin & arah** / **≡ Samakan awan** (ke 3 periode lain). Konfirmasi bila tujuan sudah berisi dan berbeda.
- **Visibilitas rentang** (2026-12-17): isian Visibility punya Min – Max dengan satu satuan (Km/m); Max kosong = nilai tunggal. Disimpan sebagai field baru `vis_max` di `raw_json` (tanpa migration; data lama tetap satu nilai). Tampil "6-9 Km" di preview dan infografis.
- **Preview & simpan** (2026-12-13): tombol **Preview Infografis** merender slide infografis aktif dari isian form (belum disimpan) di server, lalu **Simpan (QC PASS)** dari preview. Simpan langsung berstatus `QC PASS` (self QC).
- **Header & modal** (2026-12-15): header ringkas menempel (tanpa tab tambahan); tombol Preview Infografis & Simpan di header. Modal preview berisi **Unduh & Simpan** (simpan QC PASS lalu unduh ZIP semua slide dari data tersimpan), **Simpan (QC PASS)**, **Batal**. Tidak ada Unduh tanpa simpan.
- **API**: `POST /api/bandara/save`, `GET /api/bandara/recall`, `GET /api/bandara/latest`, `POST /api/bandara/preview-infographic` (login).
- **Tabel**: `database_bandara` (payload utuh di `raw_json`). Recall menggabungkan tiap periode dengan state kosong sehingga `raw_json` tidak lengkap/rusak tidak merusak form.
- **Infografis EJS** (background biru, 2026-12-12): 4 kartu periode (suhu, cuaca, hujan atau NOSIG, angin, visibilitas, awan) + kotak Peringatan Dini + slide Contact Person; foto background opsional. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §4e.

### 2.4 Aerodrome Warning & Wind Shear Warning
- **Form**: tipe (AD_WRNG/WS_WRNG), aksi ISSUE/CANCEL, nomor urut (saran dari `next-seq`), waktu berlaku, fenomena, pesan ICAO, narasi, remark/trend, verifikator (default dari pengaturan produk), diseminasi, catatan jam operasional.
- **Fitur**: daftar per tanggal/tipe/status, generate & unduh PDF (`aerodrome-warning.ejs`, kop surat sama dengan PDF Harian), pengakhiran (ENDED), hapus.
- **Kirim GTS** (2026-12-28): ditawarkan setelah Simpan & Terbitkan, dan lewat tombol di Peringatan Aktif serta Riwayat; hasil terakhir tampil sebagai `GTS success` / `GTS error` / `GTS belum pasti`. [BUSINESS_RULES.md](BUSINESS_RULES.md) §11e.
- **API**: `/api/aerodrome/*`. **Tabel**: `database_aerodrome_warnings`.

### 2.5 Flight Document
- **Form**: tanggal + jam UTC (termasuk jam kustom), validitas berangkat/tiba, nomor penerbangan & rute (default dari `flight_doc_settings`), TAF/METAR barat & timur, SIGMET, aset chart, shift leader, forecaster.
- **Fitur**: ambil TAF/METAR & SIGMET via webhook n8n, ambil aset chart (HTTP langsung dengan fallback n8n), upload aset manual (maks 2 MB), preview Puppeteer, PDF gabungan, DOCX.
- **Simpan otomatis saat generate/unduh** (2026-12-24): Cetak / Generate PDF, Download DOCX, serta unduhan PDF/DOCX dari Preview menyimpan isi form lebih dulu (DOCX dan unduhan Preview hanya bila isinya berubah sejak simpan terakhir). Bila simpan gagal, unduhan dibatalkan. Membuka Preview saja tidak menyimpan. Dokumen terkunci (> 1 jam) tetap bisa diunduh tanpa disimpan ulang.
- **API**: `/api/flight-doc/*`. **Tabel**: `database_flight_doc`, `flight_doc_settings`.

### 2.5b Info Cuaca Kawasan G. Lewotobi Laki-Laki (2026-12-18)
- Menggantikan dokumen Word manual (`11.00.docx` = Template 1 Normal, `PD 11.00.docx` = Template 2 Peringatan Dini). Hasil: **PDF A4 1 halaman** (`templates/lewotobi.ejs`: kop surat, judul, masa berlaku WITA, citra radar, narasi, potensi dampak & keterangan level untuk PD, rekomendasi, TTD Kepala Stasiun + cap dan Prakirawan). Kop surat memakai gambar yang sama dengan PDF Harian. Peta lalu font dikecilkan otomatis sampai tersisa minimal 20 mm ruang kosong di bawah TTD (2026-12-25).
- **Header**: tanggal, jam mulai (WITA, `HH.MM`), durasi **1 / 2 / 3 jam** → jam berakhir otomatis (boleh melewati tengah malam), forecaster, tombol **Pemutakhiran** (salin isian terbitan terakhir; jam mulai = jam berakhir terbitan itu; radar wajib baru), **Preview PDF**, **Simpan (QC PASS)**.
- **Mode** Normal / Cuaca Buruk (PD):
  - Normal: cuaca umumnya Cerah / Cerah Berawan / Berawan / Berawan Tebal / Hujan Ringan (1–2 pilihan = rentang; Hujan Ringan sejak 2026-12-23) + kecamatan (bawaan Wulanggitang & Ile Bura).
  - PD: intensitas Sedang–Lebat (Waspada) / Lebat–Sangat Lebat (Siaga) / Sangat Lebat–Ekstrem (Awas), petir, angin kencang, kecamatan terdampak, rincian lokasi (mis. desa), arah datang awan (8 arah) + pergerakan, potensi dampak (Banjir, Tanah Longsor, Jalan Licin, Pohon Tumbang, Banjir Lahar Hujan) dengan lokasi sama / kecamatan lain dan rincian lokasi dampak opsional.
  - **Intensitas: Sama untuk semua / Berbeda per kecamatan** (2026-12-23): pada pilihan kedua, pilih level lalu klik kecamatan di daftar atau peta. Klik lagi dengan level yang sama = lepas; dengan level lain = pindah level. Chip, peta, dan legenda berwarna per level; narasi menyebut wilayah per intensitas (tertinggi dulu) dan rekomendasi berbunyi "AWAS, SIAGA dan WASPADA sesuai level di wilayah masing-masing".
- **Tempel Teks** (2026-12-25, `LewotobiTextModal` + `utils/lewotobiTextParser.js`): teks dari Word/WhatsApp → isian form. Hanya mengisi form; simpan tetap lewat tombol Simpan.
  - Normal/PD dikenali otomatis. Yang dibaca: tanggal, jam, durasi, cuaca atau intensitas (juga per kecamatan), petir/angin, kecamatan, rincian lokasi, arah & kecepatan awan, dampak dan lokasinya, rekomendasi. Bagian Keterangan diabaikan. Waktu yang tidak disebut mengikuti form.
  - Nama desa dicocokkan ke kecamatannya (Wulanggitang, Ile Bura, Titehena, Demon Pagong, Talibura, Waiblama; kode wilayah Kemendagri). Beda ejaan 1–2 huruf dibetulkan dan ditampilkan. Nama yang tidak dikenal dipilih kecamatannya oleh forecaster, diingat di browser itu.
  - Kalimat dokumen: **Rangkai dari isian** (bawaan) atau **Pakai teks asli** (menjadi "Diedit manual"). Rekomendasi yang hanya beda ejaan memakai rekomendasi bawaan.
  - Bila terbitan lama sedang dibuka, bawaannya menjadi **Terbitan baru** tanpa citra dan penanda lama.
- **Kecamatan** (`KecamatanPicker`): grup Terdekat + Kab. Flores Timur (19), Sikka (21), Lembata (9), pencarian, tambah kecamatan lain. Daftar diatur admin.
- **Teks otomatis** (`utils/lewotobiNarrative.js`): narasi, potensi dampak, dan rekomendasi (kata WASPADA/SIAGA/AWAS mengikuti intensitas) dirangkai dari pilihan; bisa diedit manual (penanda "Diedit manual") dan dikembalikan ke otomatis.
- **Citra & Peta** (`LewotobiMapComposer`, SVG tanpa library, 2026-12-18 permintaan pemilik project; menggantikan `RadarCropper`):
  - **Peta interaktif** batas kab/kota sekitar Lewotobi + batas **kecamatan hanya untuk kabupaten terdekat** (bawaan Flores Timur, Sikka, Lembata; diatur admin). Klik kecamatan = pilih/lepas, tersinkron dengan chip `KecamatanPicker` mode aktif; kecamatan terpilih diwarnai level (Waspada/Siaga/Awas) atau biru (Normal). Geser, zoom (roda mouse / tombol), label kecamatan opsional, ▲ G. Lewotobi, mata angin, skala km, legenda, atribusi BPS.
  - **Layer bawah** opsional: screenshot radar atau citra satelit (tempel Ctrl+V / unggah, diperkecil ≤ 2000 px). Dicocokkan **manual** dengan geser & skala (alat *Atur layer bawah*, roda mouse, tombol ±, panah keyboard), opacity diatur. **Pakai posisi terakhir** (posisi disimpan di localStorage, dipakai otomatis untuk gambar berikutnya) dan **Paskan ke peta**.
  - Peta di atas layer bawah: **opacity isi** diatur (0–100%), **garis batas selalu 100%**.
  - **Tampilan peta** (2026-12-29, permintaan pengguna; muncul setelah gambar diunggah): **Peta Upload** (hanya gambar unggahan + penanda, dibingkai utuh, tanpa simbol gunung, skala, dan legenda portal), **Overlay** (bawaan: peta batas wilayah di atas gambar), atau **Peta Lokasi Bawaan** (hanya peta portal; gambar tetap tersimpan). Bisa diganti kapan saja tanpa unggah ulang, dan berlaku untuk PDF maupun infografis. Menggantikan centang "Tampilkan peta batas wilayah".
  - **Penanda**: panah dan kotak garis putus-putus tanpa isi (sebaran awan/asap), 4 warna, bisa dipindah & dihapus; tombol **Panah dari <arah>** (mode PD) membuat panah ke arah G. Lewotobi.
  - Tanpa layer bawah, peta itu sendiri menjadi gambar PDF. Hasil komposisi diekspor JPEG 1600×1200 di browser dan disimpan sebagai gambar PDF (`radar_path`); layer bawah disimpan terpisah (`uploads/lewotobi/base-*.jpg`) dan state peta di `input_json.map`, sehingga terbitan bisa diedit ulang. Terbitan lama (sebelum fitur ini) dibuka dengan citra radarnya sebagai layer bawah dan peta disembunyikan.
  - Data batas wilayah NTT (22 kab/kota, 307 kecamatan; BPS via HDX COD-AB, CC BY-IGO) disimpan di `server/data/geo/` dan tersedia untuk fitur lain lewat `GET /api/geo/:layer`.
- **Terbitan** per tanggal di panel samping: edit, unduh PDF, hapus. Dari Arsip dashboard: Preview/Unduh PDF, Edit (`/lewotobi?id=`), Riwayat, dan **Lihat/Unduh Infografis** (2026-12-23, 4:5 latar putih, hanya mode PD; [INFOGRAPHICS.md](INFOGRAPHICS.md) §4j).
- Self QC: simpan langsung `QC PASS`. Setelah simpan muncul pilihan **Buka Dashboard Monitoring** atau **Tetap di Form**. Terbitan PD bisa dikirim ke sosmed dari Arsip atau Papan Produksi (2026-12-25). Draf form + posisi peta & penanda (tanpa gambar layer bawah) di `useFormSession('lewotobi')`.
- **Admin → Produk Dashboard → Info Cuaca Lewotobi**: kabupaten yang batas kecamatannya tampil di peta (`mapKecamatanKab`), daftar kecamatan per kabupaten, kecamatan terdekat, kecamatan bawaan Normal, rekomendasi bawaan Normal & PD (`productSettings.lewotobi`).
- **Kartu dashboard** "Info Cuaca Lewotobi" (Prioritas & Status Produk): terbitan terakhir & masa berlakunya (PD berlaku = merah, Normal berlaku = hijau, lewat masa berlaku = kuning "Siapkan pemutakhiran"); sebelum migration: "Migration 034 belum dijalankan".
- **API**: `/api/lewotobi/*`. **Tabel**: `database_lewotobi` (migration 034); gambar peta & layer bawah di `uploads/lewotobi/`, PDF di `uploads/pdfs/`, batas wilayah di `server/data/geo/`.

### 2.6 Nowcasting (sementara tidak dipakai — Under Construction)
> Kode di bawah masih ada dan dapat diaktifkan kembali dengan mengganti isi `NowcastingHubPage.jsx` dan `implemented: true` di `navConfig.js`. Arsip dashboard yang bertipe nowcasting tetap tampil, tetapi tautannya membuka halaman Under Construction.

- **Form**: mode BARU/UPDATE, wilayah, tanggal, jam buat, zona waktu, fenomena (wajib), jam berlaku/berakhir, daftar kab/kec peringatan & meluas (pilih dari peta SVG atau manual, dengan saran), narasi WA & plain, verifikator.
- **Fitur**: peta dari shapefile/GeoJSON yang di-upload (`/upload-map`, `/map-config`), copy narasi, infografis, arsip & muat ulang.
- **API**: `/api/nowcasting/*`. **Tabel**: `database_nowcasting`; file peta di `server/uploads/maps`.

### 2.6b Helper Nowcasting (2026-12-23)
Alat bantu baca, **berbeda** dari Nowcasting: tidak menerbitkan produk, tidak ada QC/sosmed, dan tidak menyimpan ke server.
- **Input**: tempel teks peringatan dini dari WhatsApp; bila kotak kosong, teks langsung diproses. Satu tempelan boleh berisi beberapa pesan (dipisah oleh judul "Peringatan Dini Cuaca"). Teks yang sama persis ditolak. Tiap teks menampilkan waktu terbit/berlaku, jumlah wilayah, tanda "Masa berlaku lewat", dan bisa dimatikan atau dihapus.
- **Pembacaan** (`client/src/utils/nowcastingTextParser.js`): kecamatan dicocokkan di dalam kabupatennya, sehingga Kab. Kupang dan Kota Kupang tetap terpisah. Bagian setelah "meluas" menjadi status Meluas. Beda ejaan 1–2 huruf dicocokkan otomatis bila hanya ada satu kandidat terdekat, dan selalu tampil di **Perlu dicek**. Nama yang tidak cocok dipilih manual atau diabaikan. Jumlah nama = cocok + beda ejaan + tidak cocok.
- **Penggabungan**: semua teks yang dicentang digabung; peringatan mengalahkan meluas. UPDATE tidak otomatis menggantikan teks lama (disetujui pengguna 2026-12-23).
- **Peta** (`components/nowcasting-helper/`, SVG tanpa library): tab Semua / Timor & Rote / Flores & Alor / Sumba / Sabu, batas kecamatan tipis dan kabupaten tebal, nama kab/kota dan nama kecamatan yang masing-masing bisa disembunyikan (nama kecamatan yang belum muat muncul saat di-zoom), geser, zoom, layar penuh, tooltip berisi teks asal, dan sorot dari Daftar wilayah. **Unduh PNG** (lebar 3200 px) mengikuti tampilan saat itu, dengan legenda, waktu berlaku, dan atribusi BPS.
- **Data**: `GET /api/geo/ntt_kecamatan` dan `ntt_kabkota` (sudah ada). Draf di `useFormSession('nowcasting-helper')`, 24 jam.

### 2.7 Database TAF & METAR
- **TAF**: data dari webhook n8n (`POST /api/taf-db/webhook`) atau sync manual, input manual, assign forecaster, hapus.
- **METAR**: auto-sync tiap 30 menit (scheduler), sync manual, webhook n8n, input manual, assign observer (single & bulk), hapus.
- **Import CSV GTS** (khusus admin/superadmin, 2026-12-13): tombol **Import CSV GTS** di halaman Data TAF & Data METAR menerima file ekspor GTS (kolom `data_timestamp`, `type_message`, `sandi`, …). Baris header GTS (`FTID33 …`/`SAID33 …`) dibuang; METAR/SPECI disimpan per `data_timestamp`.
- **Tabel**: `database_taf`, `database_metar`, `metar_sync_logs`, `database_webhook_settings`.

### 2.8 Verifikasi TAF & Performa
- Menjalankan verifikasi TAF vs METAR/SPECI untuk 12 jam pertama, 6 parameter (lihat [BUSINESS_RULES.md](BUSINESS_RULES.md) §6), menyimpan hasil, rekap 5 tabel, laporan PDF harian.
- **Cetak PDF** (2026-12-13): sebelum mengunduh, portal memeriksa TAF tanggal itu yang verifikasinya belum genap 12 jam. Bila ada, muncul peringatan (daftar TAF + status BERJALAN) dengan pilihan Batal / Tetap Cetak. PDF diunduh lewat fetch (error tampil di halaman, tidak membuka tab JSON).
- **Ringkasan Rekapitulasi** (2026-12-13): tombol **Buat Ringkasan AI** di tab Rekapitulasi & Analitik mengirim 5 tabel rekap yang tampil ke Gemini. Bila AI gagal / kunci tidak ada, server membuat **ringkasan sistem** berbasis aturan dari angka yang sama (`services/tafRecapSummary.js`). Label sumber ditampilkan; ringkasan hilang saat filter berubah dan tidak disimpan.
- Performa: ringkasan kinerja per forecaster dari `taf_verification_results`.
- **Kualitas TAF** (2026-12-24): skor TAF Validator untuk setiap TAF, otomatis. Data TAF: kolom **Kualitas**, klik untuk melihat temuan dan **Buka di TAF Validator**. Performa: kartu Kualitas Sandi, baris tren bulanan, dan kolom di peringkat. Rumus: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6b-1.
- **Kualitas METAR/SPECI** (2026-12-24): sama untuk Data METAR (skor METAR Validator, **Buka di METAR Validator**). Performa punya pilihan **TAF | METAR**; tab METAR berisi skor, tren bulanan, dan tabel per observer. Rumus: §6c-1.

### 2.9 TAF Validator (2026-12-15)
- Memvalidasi sandi TAF **sebelum** dikirim ke GTS/BMKGsatu; sejak 2026-12-28 buletinnya bisa dikirim ke GTS dari portal (**Kirim ke GTS**, webhook n8n; [BUSINESS_RULES.md](BUSINESS_RULES.md) §11e). Acuan: SOP Penyediaan, Penyebaran, dan Verifikasi TAF BMKG 2025. Aturan lengkap: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6b.
- **Header**: bandara (WATT + 13 bandara tanggung jawab El Tari, Lampiran 22 SOP), jenis TAF/AMD/COR, slot 00/06/12/18 + tanggal UTC, jam UTC, dan jendela kirim slot (mis. 11.00–11.15 UTC untuk TAF 12Z).
- **Editor**: sandi dinormalkan ke huruf besar; heading GTS (`FTID33 …`) diabaikan. Token bersorot: merah = galat, kuning = peringatan, biru = waktu, oranye = kelompok perubahan. Tombol **Template slot** (TAF/AMD/COR, periode 24 jam), **Rapikan**, **Kosongkan**. Draf disimpan di `useFormSession` (`taf-validator`).
- **Hasil validasi**: daftar galat/peringatan/info dengan kode aturan + butir SOP, tombol **Lihat di sandi** (menyorot token), **Perbaiki otomatis** untuk pembulatan visibilitas, tanda `=`, dan spasi di dalam periode. Daftar aturan yang lolos dapat dibuka.
- **Struktur & garis waktu**: grup awal + BECMG/TEMPO/FM/PROB pada sumbu waktu validitas.
- **Cek TAF terdahulu**: mengubah **Tanggal slot** secara manual menjadikan tanggal itu acuan bulan untuk `DDHHmm` di sandi (tanpa acuan, bulan terdekat ke hari ini). Banner "Cek TAF terdahulu" tampil bila acuan > 1,5 hari dari sekarang; METAR & TAF pembanding diambil dari masa itu; jendela kirim tidak dinilai. Tombol **Kembali ke hari ini** menghapus acuan.
- **Dari dashboard**: kartu TAF Hari Ini membuka Validator dengan slot terpilih (dan sandi tersimpan bila ada); draf lama hanya dipulihkan bila untuk slot yang sama.
- **Header mengikuti sandi**: setelah sandi terbaca, pilihan bandara (bila ada di daftar), jenis TAF/AMD/COR, slot, dan tanggal slot otomatis disesuaikan dengan sandi.
- **Konteks** (WATT; METAR juga untuk WATA): METAR/SPECI terakhir pada/sebelum jam terbit (paling lama 3 jam sebelumnya) dari Data METAR dibandingkan dengan kondisi awal TAF; TAF slot yang sama dan slot sebelumnya dari Data TAF (dapat dimuat ke editor; untuk COR ditampilkan perbedaannya).
  - **Ambil METAR terbaru** (2026-12-19): bila METAR jam penuh terakhir sebelum jam terbit belum ada di Data METAR (GTS mengirim menit 00–03, sync otomatis menit 03/33), Validator otomatis mengambil METAR dari n8n ke Data METAR lalu memvalidasi ulang. Dicoba maks. 3 kali per jam METAR (langsung, lalu tiap 60 detik); ada juga tombol manual. Hanya untuk TAF yang sedang dibuat (waktu acuan ≤ 3 jam lalu), bukan cek TAF terdahulu.
  - **WATA** (2026-12-29): METAR diambil dari webhook yang sama dan dibandingkan tanpa disimpan; bila tidak ada, dilewati. **WATW** tidak memiliki METAR, jadi hanya aturan SOP lain yang diperiksa.
- **Terjemahan** bahasa Indonesia.
- **Siap kirim**: buletin `FTID33 WATT DDHHmm [BBB]` + TAF (FTID40 untuk bandara lain); BBB disarankan otomatis (AMD → AAA, COR → CCA, terlambat → RRA) dan dapat diubah. Tombol **Salin TAF**, **Salin Buletin**, **Simpan ke Data TAF** (memakai `POST /api/taf-db` yang sudah ada, slot dari periode validitas, forecaster = akun login, konfirmasi bila slot sudah terisi). Bila masih ada galat, salin/simpan meminta konfirmasi.
- Simpan hanya untuk **WATT**: `database_taf.taf_key` unik per tanggal+jam tanpa ICAO, sehingga TAF bandara lain akan menimpa slot WATT.
- **API**: `POST /api/taf-validator/validate`, `GET /api/taf-validator/aerodromes` (login, hanya baca). Logika: `server/utils/tafValidator.js` (parser TAF lengkap, terpisah dari engine verifikasi); route `server/routes/tafValidator.js`.

### 2.10 METAR Validator (2026-12-24)
- Memvalidasi sandi METAR/SPECI **sebelum** dikirim; sejak 2026-12-31 buletinnya bisa dikirim ke GTS dari portal (**Kirim ke GTS**, [BUSINESS_RULES.md](BUSINESS_RULES.md) §11e). Acuan: Perdeputi BMKG No. 1/2017. Aturan lengkap: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6c.
- **Header**: bandara, METAR/SPECI, Baru/COR, dan tanggal. Pilihan dan sandi saling mengikuti (mis. klik COR menyisipkan `COR`). Mengubah tanggal = cek METAR terdahulu.
- **Editor** sama dengan TAF Validator: sorotan token, Template (METAR: slot 30 menit terdekat; SPECI: menit sekarang), Rapikan, Kosongkan. Draf di `useFormSession` (`metar-validator`).
- **Hasil validasi**: galat/peringatan/info dengan nomor butir dan **Perbaiki otomatis** (salah ketik NOSIG, pembulatan, urutan, gust, variasi arah, posisi COR, tanda `=`).
- **Pembanding** (WATT saja): laporan sebelumnya (≤ 3 jam) dari Data METAR + kriteria SPECI yang terpenuhi, dan laporan pada jam yang sama beserta perbedaannya. Bila laporan 30 menit sebelumnya belum ada, METAR diambil dari n8n sekali otomatis (endpoint yang sama dengan TAF Validator), atau lewat tombol.
- **TREND**, **Terjemahan**, dan **Siap kirim** (Kirim ke GTS, Salin METAR, Salin Buletin; heading `SAID33 WATT DDHHmm [BBB]`, `SAID40` untuk bandara lain, `SPID..` untuk SPECI).
- **Tidak menyimpan ke Data METAR**: METAR yang terkirim masuk dari GTS lewat n8n dengan kunci berbeda, sehingga simpan manual akan tercatat dua kali.
- Uji (2026-12-24): 2.237 METAR WATT di DB lokal tanpa crash; 46 berisi galat (salah ketik, variasi arah saat < 3 kt, NCD pada METAR manual, `-TS`, TREND di luar 2 jam, dsb.).

### 2.11 Met Report Teks (2026-12-24)
- Teks MET REPORT / SPECIAL REPORT dalam format yang dikirim petugas di WhatsApp (label, spasi, dan tab sama). Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6d.
- Satu form panjang tanpa judul bagian (label di kiri, isian + tombol pilihan di kanan; di HP label di atas), muat satu layar 1366×768; **Hasil** di samping, atau di bawah form bila sempit. Dua cara input dengan form yang sama:
  - **Input manual** (bawaan): tanggal & jam terisi slot 30 menit terdekat (SPECIAL: menit sekarang), kolom lain kosong.
  - **Bantuan METAR**: baris METAR di paling atas form. METAR WATT terbaru dimuat otomatis selama isian belum diubah, 6 laporan terakhir bisa dipilih, atau tempel sandi lain. Bila METAR slot itu belum ada, diambil dari n8n sekali (endpoint yang sama dengan TAF Validator).
- **Input cepat** (`client/src/utils/metReportInput.js`): sandi singkat diubah ke penulisan laporan, mis. `32018G32 280V350`, `10`, `4500`, `+TSRA`, `TEMPO TL0730 1500 +TSRA`, QNH `1008.4` atau `1008/29.78`. Tersedia tombol pilihan untuk isian umum. Enter pindah ke kolom wajib berikutnya sampai tombol Salin; kolom opsional lewat Tab atau klik. Tab hanya menuju kolom isian (tombol pilihan dilewati), lalu ke tombol Salin.
- **Awan per lapisan**: jumlah, tinggi (`017` = 1700 FT), CB/TCU, dengan tombol tambah (atau tombol `+` di keyboard) dan hapus; menempel sandi `FEW012CB BKN015` di kolom tinggi langsung menjadi lapisan. Kosong = NSC.
- **Jarak pandang**: pilihan cepat 10–3 KM dan CAVOK, serta tombol ±1000/500/100/50 M yang hasilnya dibulatkan menurut SOP; langkah yang tidak berlaku dinonaktifkan.
- **Cuaca**: tombol yang sering dipakai, intensitas FBL/MOD/HVY, dan daftar **Cuaca lain** berisi fenomena pada tabel WX SOP AWOS (termasuk VC). Bisa lebih dari satu kelompok.
- **Pemeriksaan**: kolom kosong, salah format (merah), dan hal yang perlu dinilai (kuning). Tidak memblokir, tetapi salin dan Buat Dokumen meminta konfirmasi.
- **Tekanan**: hPa → inHg otomatis, bisa diganti manual. Nilai yang belum dari barometer ditandai perkiraan.
- Tombol **Buat Dokumen** membuka Met Report Generator dengan teks ini.
- Tombol **Kirim ke WA** (2026-12-30) mengirim teks lewat webhook n8n (Admin → Webhook Umum, nama memuat `OBSERVER`; bila belum ada, alamat bawaan `wa-observer`) dan menampilkan hasilnya. Aturan: §6d.
- Laporan lengkap tersimpan saat disalin, dikirim ke WA, atau lewat tombol **Simpan** (2026-12-30, migration 041; aturan: §6e). Draf di `useFormSession` (`met-report-teks`), hanya dilanjutkan ± 34 menit sejak jam pengamatan.
- Uji (2026-12-24): 2.244 METAR WATT di DB lokal, sandi yang diketik menghasilkan isian yang sama dengan pembacaan METAR di server, kecuali 2 METAR yang TREND-nya salah ketik; contoh petugas 06.00 UTC diketik ulang dengan Enter saja dan hasilnya sama.

### 2.12 Met Report Generator (2026-12-24)
- Teks MET REPORT / SPECIAL REPORT yang dikirim petugas → dokumen **PDF A4 1 halaman** sesuai contoh dokumen petugas (tabel berkop BMKG, *Local Routine (MET REPORT) and Local Special (SPECIAL REPORT)*). Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6e.
- **Teks laporan** ditempel dari WhatsApp apa adanya (`client/src/utils/metReportParser.js`): toleran terhadap spasi/tab, huruf kecil, tanda `*`, dan baris terpotong. Bila berisi beberapa laporan, hanya yang pertama dipakai (dengan pemberitahuan).
- **Isian dokumen** bisa dikoreksi. Diperiksa: kolom kosong, tanggal/jam tidak valid, hPa tidak cocok dengan inHg, QFE > QNH, titik embun > suhu. Tidak memblokir unduhan, tetapi meminta konfirmasi.
- **Observer**: bawaan akun login, bisa dipilih. Tanda tangan berupa tulisan "ttd" (bawaan, seperti contoh) atau gambar TTD akun.
- **Pratinjau** memakai template yang sama dengan PDF. Tidak masuk Arsip dashboard.
- **Laporan tersimpan** (2026-12-30; juga menu Database → **Data Met Report**): tab berisi laporan per tanggal UTC, saring observer, ubah, hapus, status WA, dan **Unduh PDF gabungan** (2 laporan per halaman). Draf di `useFormSession` (`met-report`).
- Uji (2026-12-24): contoh teks petugas; 2.244 METAR lokal → teks → isian tanpa beda; isian maksimum tetap 1 halaman.

### 2.13 Get Wxrev (2026-12-24)
- Mengambil WXREV 11 stasiun NTT dari webhook n8n (`POST`, bawaan `…/webhook/WXREV-NTT`, bisa diganti lewat env `N8N_WXREV_WEBHOOK_URL`) saat halaman dibuka atau tombol **Ambil terbaru**. Tidak menyimpan ke database.
- Tiap stasiun tampil dengan nomor WMO, nama, sandi, dan status. **Belum mengirim** = baris berisi "Tidak ada/Belum Mengirim", NIL, kosong, atau stasiun tidak tercantum. **Cek format** = ada kelompok yang bukan 5 angka/garis miring atau tanpa `=`; isi sandi tidak diperiksa.
- **Salin pemberitahuan** (pesan WhatsApp berisi nama stasiun yang belum mengirim) dan **Salin WXREV** (teks asli).
- Nama stasiun di `server/config/wxrevStations.js`, dicocokkan dengan WMO OSCAR; 97374 dari profil Stasiun Klimatologi Kupang BMKG. 97370 (Maritim Tenau) dikonfirmasi pengguna. Nomor di luar daftar ditampilkan tanpa nama.
- **Sudah lengkap = tidak diambil lagi** (permintaan pengguna): bila WXREV bertanggal kemarin (WITA) sudah masuk dari semua stasiun dengan format wajar, server memakai hasil itu untuk semua pengguna sampai 00.00 WITA. Halaman yang tetap terbuka mengambil lagi sendiri setelahnya. Disimpan di memori, jadi restart server = ambil sekali lagi.
- WXREV yang ditunggu tiap hari bertanggal **kemarin** **[ASUMSI]** (tinjauan 24 jam yang lalu); yang lebih lama diberi peringatan dan tidak dianggap lengkap.

### 2.14 GenME45 (2026-12-24)
- Sandi SYNOP, kelembapan, suhu bola basah, dan keadaan tanah per jam dari webhook n8n → baris formulir ME.45 untuk **satu hari (UTC)**, dengan pilihan rentang jam. Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6f. Tidak menyimpan ke database.
- Webhook: `POST` (bawaan `…/webhook/get-synop`, env `N8N_SYNOP_WEBHOOK_URL`) dengan body `{ start, end }` ISO UTC. Balasan: array `{ datetime, wetbulb, rh, landcond, encoded_synop }`. Data di luar tanggal yang diminta tidak dipakai dan tanggalnya diberitahukan. Per 2026-12-24 workflow masih memakai waktu sekarang (testing), jadi hanya hari ini yang berisi.
- **Melanjutkan dari jam kosong** (permintaan pengguna): data yang sudah diambil disimpan per tanggal dan jam di memori server, dipakai bersama semua pengguna. Pengambilan berikutnya meminta n8n mulai dari jam pertama yang kosong; bila tidak ada yang kosong, n8n tidak dipanggil. **Ambil ulang semua** dipakai bila ada koreksi sandi. Bila n8n gagal, data tersimpan tetap tampil. Restart server mengosongkan simpanan (maks. 20 tanggal).
- Tabel mengikuti urutan 51 kolom Excel ME45 stasiun. Jam tanpa data ditandai, dan nilai janggal masuk daftar **Perlu dicek**.
- **Salin untuk Excel** (baris tanpa judul, mulai kolom Year; nol di depan dipertahankan) dan **Unduh Excel** (`utils/simpleXlsx.js`, tanpa library baru; lembar kedua berisi kolom Peraturan 10/2026 yang tidak ada di Excel stasiun).
- Uji: contoh sandi SOP (halaman 82) dan 13 jam data 24-12-2026 terbaca sesuai; 1.288 sandi synop AWOS lama terbaca tanpa gagal; berkas dibuka di Microsoft Excel.

### 2.15 Metar Doc Generator (2026-12-24)
- Arsip METAR/SPECI perorangan: pilih waktu mulai–selesai (UTC, maks. 31 hari) dan observer → daftar → **PDF A4** dengan form stasiun `NO | METAR/SPECI | sandi | KIRIM VIA | PARAF` (acuan: lembar `PDF` pada `METAR_RAW.xlsx` stasiun; SOP METAR 003/2014 dan Perdeputi 1/2017 tidak memuat form arsip).
- Sumber: Data METAR, versi terakhir tiap laporan (laporan yang sudah di-COR tidak ikut, sejak 2026-12-30). n8n dihubungi bila ada jam kosong, waktu terima belum tercatat, atau rentang mencakup 24 jam terakhir (jeda 60 detik per rentang).
- Baris bisa dikecualikan. METAR milik observer lain tidak dimasukkan dan jumlahnya diberitahukan. Yang belum punya observer di-assign **saat unduh**, setelah konfirmasi. Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §7.
- Paraf = gambar TTD akun atau kosong; Kirim via bawaan `BMKGSATU`. PDF tidak disimpan di server.

### 2.16 Prakicu Verifikator (2026-12-25)
Menggantikan aplikasi Google Apps Script verifikasi prakicu. Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6g. Tiga tab memakai bulan yang sama:
- **Verifikasi Bulanan**: ringkasan (PC, Bias, Threat Score, a–d), tabel dan grafik per forecaster dan per wilayah, rincian harian (buka tanggal untuk melihat prakiraan dan curah hujan tiap wilayah), tanggal yang datanya belum ada, dan **Unduh PDF** (`templates/prakicu-verifikasi.ejs`, TTD dikosongkan untuk tanda tangan basah).
- **Input Prakicu**: satu berkas JSON, atau 1–2 gambar infografis untuk tanggal yang sama, atau isi manual 22 wilayah × 4 periode. Hasil baca selalu bisa dikoreksi dan baru tersimpan lewat tombol Simpan; gambar ditampilkan sebagai pembanding.
  - Ikon cuaca dikenali dari warna piksel di browser (`utils/prakicuIkon.js`), bergantung pada template 4:5 yang tetap. Ikon yang ragu dikosongkan. Bila desain template berubah, acuan di berkas itu perlu disesuaikan.
  - Gemini hanya membaca tanggal, forecaster, dan nama lokasi. Bila jumlah baris tidak cocok dengan jumlah ikon, ikon tidak dipakai.
- **Curah Hujan**: tabel tanggal × 22 wilayah (ketik, tempel blok dari Excel, Enter turun), impor CSV/`.xlsx` dengan pratinjau dan pemetaan kolom, dan **Unduh Template**. Hanya admin dan Ketua Tim Forecaster yang bisa mengisi.
- Draf di `useFormSession` (`prakicu`, `prakicu-ch`).
- Uji (2026-12-25, database sementara): rekap sama persis dengan kode GAS asli pada 400 bulan data acak; ikon pada dua gambar contoh dikenali 88 dari 88, dan pada versi terkompresinya 343 dari 352 tepat, 9 kosong, tidak ada yang salah. Berkas curah hujan asli dari stasiun belum dicoba.

### 2.17 CLIMAT (2027-01-01)
Sandi data iklim bulanan (FM 71), menggantikan spreadsheet petugas. Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6h.
- **Sandi**: unggah 1–4 berkas Form Sinop BMKGSoft (`.csv`/`.xlsx`; langsung tersimpan, jam yang sama diganti), kelengkapan jam, nilai bulanan (Hitungan dan Dipakai), hasil sandi dengan **Salin Sandi** / **Salin + Heading** (`CSID53 WATT DDHHmm`), daftar Perlu dicek, dan ekstrem beserta tanggalnya. Tidak ada pengiriman ke GTS.
- **Data Harian**: 10 parameter dan hari guntur per tanggal, bisa dikoreksi. Kosong = kembali ke hitungan, `/` = tidak ada data.
- **Data Normal**: periode normal, dan nilai per tahun untuk bulan yang sama. Terisi dari laporan tersimpan, diketik, atau ditempel dari Excel.
- **Petugas** (hanya admin): memilih akun pengisi. Akun lain hanya membaca dan menyalin.
- Kolom berkas dicari dari namanya. Nama pengamat di berkas tidak dibaca maupun disimpan. Draf di `useFormSession` (`climat`, `climat-normal-<bulan>`).
- Uji (2027-01-01, database sementara): November 2026 sama persis dengan spreadsheet petugas. Januari 2026 dibanding BMKGSatu: seksi 3 dan 4 sama; seksi 1 beda di Po (`1966` di BMKGSatu kurang satu angka), P (`20081` dan `20080`), dan e (`5307` dan `5290`, penyebabnya **[BELUM DIKETAHUI]**). Contoh Rd dan seksi 2 di peraturan cocok.

### 2.18 Siaran Pers (2027-01-01)
Satu isian menjadi surat (PDF dan DOCX) dan infografis. Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §6i. Susunan dokumen mengikuti siaran pers stasiun 2025–2026.
- **Form**: identitas (jenis, judul, masa berlaku, nomor, tanda tangan), analisis, tingkat hujan per kab/kota, bagian tambahan (maks. 5), himbauan (maks. 10), gambar (1 foto cover, 2 citra), dan glosarium.
- **Terisi otomatis, bisa diubah**: kalimat peringatan dini dari pilihan kab/kota; faktor infografis dan glosarium dari istilah di teks (`ISTILAH` di `server/config/siaranPers.js`, bersama himbauan bawaan).
- **Preview PDF** dan **Preview Infografis** dari isian yang belum disimpan. PDF dan DOCX selalu dibuat dari data tersimpan saat diunduh, tidak ada berkas dokumen di server.
- **Siaran Pers Terakhir**: 15 terakhir; edit, unduh, salin sebagai baru, hapus.
- Gambar diperkecil di browser (1600 px) dan disimpan di `uploads/siaran-pers/`. Draf di `useFormSession` (`siaran-pers`), tanpa gambar yang belum disimpan.
- Infografis: [INFOGRAPHICS.md](INFOGRAPHICS.md) §4l. Tidak ada kartu Papan Produksi maupun alarm karena tidak berjadwal tetap.
- Uji (2027-01-01, database sementara): endpoint, simpan sampai kirim ke webhook tiruan, tampilan 1280/768/375 px; DOCX dibuka di Word. Pengiriman ke n8n asli belum diuji.

## 3. Dashboard & statistik
- **Pilihan dashboard** (2026-12-31, `DashboardModeContext`, `DashboardModeChooser`): Observer atau Forecaster, ditanyakan di halaman Dashboard setelah login. Disimpan per akun di localStorage dan dihapus saat logout. Divisi `OBSERVASI` disarankan Observer. Bisa diganti di judul papan, menu profil, dan Profil → Pengaturan. Hanya tampilan, bukan hak akses.
- **Dashboard Observer** (`services/observerStatusService.js`, `components/dashboard/observer/`; aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §11g):
  - Papan: METAR/SPECI (48 slot hari UTC), Met Report (slot 30 menit), Metar Document (METAR sejak kemarin yang belum punya observer), dan ME.45/Synop (per jam). Tombolnya membawa jam ke halaman tujuan.
  - **Kondisi terkini WATT**: METAR terakhir yang diuraikan, TAF yang berlaku, dan AD/WS WRNG aktif.
  - **Rekap dinas saya**: jumlah METAR, galat, dan Met Report selama shift, serta tombol Metar Document dengan rentang jam shift.
  - **Log laporan**: per tanggal UTC, dengan saringan Semua, Perlu tindakan, dan Milik saya.
  - Tanpa Arsip. Produk Utama dan Produk Lainnya terlipat di bawah sidebar.
  - ME.45 dan WXREV dibaca dari data yang sudah pernah diambil; dashboard tidak memanggil n8n untuk keduanya.
- **Pembaruan langsung** (2026-12-28): Papan Produksi, Arsip, logbook, dan quick links berubah sendiri saat ada input dari komputer lain (penanda **Langsung** di judul papan). Baris papan menampilkan siapa yang **sedang mengedit** dan tanggal/jamnya. Data TAF, Data METAR, daftar Aerodrome, dan daftar Lewotobi ikut diperbarui.
- **Peringatan edit bersamaan** di 6 form produk dan TAF Validator (`EditPresenceBanner`): sedang diedit siapa, dan siapa yang baru menyimpan (**Muat data terbaru** / **Tetap pakai isian saya**). Isi yang belum disimpan tidak terlihat di komputer lain. Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §11d.
- **Alarm produk** (2026-12-30, `components/alarm/ProductAlarm.jsx`): kotak alarm berbunyi di semua halaman portal selama login, dengan tombol **Buka**, **Mute**, dan **Mute semua**. Aturan: [BUSINESS_RULES.md](BUSINESS_RULES.md) §11f. Jam diatur di Admin → Produk Dashboard → **Alarm Produk**. Bunyi (termasuk file unggahan, `uploads/alarm/<id akun>.wav`) dan volume dipilih tiap akun di menu profil → **Bunyi Alarm**. Setelah halaman dimuat ulang, browser bisa menahan suara sampai ada klik; kotak alarm memberi tahu. Tab portal harus tetap terbuka.
- **Kartu Tools** (2026-12-24, `ToolsCard` di bawah jam, perlu login): semua alat berupa kisi ikon; klik = modal (`ToolModal`, hampir selebar layar, penuh di HP), lalu **Buka halaman** = halaman penuh. Ikon alat yang belum jadi lebih redup dan modalnya berisi Under Construction.
  - Modal memakai komponen halaman yang sama (`embedded`), dan draf `useFormSession` berlanjut antara modal dan halaman.
  - Esc, klik di luar, atau ✕ menutup modal; saat peta Helper layar penuh, Esc pertama hanya menutup layar penuh.
  - Menambah alat: buat halamannya, set `implemented: true` di `TOOLS_NAV`, ganti rutenya di `App.jsx`, dan daftarkan di `TOOL_VIEWS` (`ToolsCard.jsx`).
- **Arsip Seluruh Produk** (`ArsipTable`, sejak 2026-12-15 mengambil `GET /api/dashboard/archive`; perlu login):
  - Kolom: Produk | Tanggal | Ringkasan (+ forecaster on duty) | Dibuat Oleh | Terakhir Diedit | Status (QC & dokumen terpisah) | Aksi. Tampil selebar halaman di bawah grid Dashboard. Status sosmed berupa satu pill (ikon + teks) yang sekaligus tombol kirim/kirim ulang (aktif bila QC PASS, ERROR, atau Belum Dikonfirmasi).
  - Pencarian (produk, tanggal, ringkasan/isi, petugas, pembuat, pengedit), chip kategori dengan jumlah aktual, filter lanjutan (`ArchiveFilterPanel`), sort tanggal & terakhir diedit, paginasi 10/25/50 di server, Ekspor CSV.
  - Aksi: Preview, Edit (terkunci bila QC PASS untuk Harian/Mingguan/Bandara), Riwayat, Unduh PDF (Bandara: ZIP infografis), Lainnya (Infografis, QC PASS, Kirim/Ulang Sosmed, Salin info). QC PASS & tombol sosmed juga tetap di kolom Status.
  - **Riwayat** (`ArchiveHistoryDrawer`): Revision History (Konten, QC, Sosmed, PDF, Unduhan, status warning, hapus) dan Version History (snapshot isi tiap simpan, v1..vN, Latest, penanda field berubah). Simpan beruntun oleh akun yang sama ≤ 10 menit digabung jadi satu versi.
  - "Dibuat Oleh" = akun pertama yang menyimpan; "Terakhir Diedit" = akun terakhir yang menyimpan ulang. Data lama tanpa riwayat: nama forecaster + `created_at` bertanda "data lama", dan "Belum pernah diedit".
  - File PDF/PNG lama tidak disimpan per versi (PDF Harian/Mingguan bernama tetap per tanggal; infografis dirender dari data terbaru).
- **Kirim sosmed** (2026-12-13): tombol kirim membuka preview infografis dengan tombol **Kirim ke Sosmed** (`POST /api/sosmed/publish`; caption AI → manual acak). Lihat [BUSINESS_RULES.md](BUSINESS_RULES.md) §3a.
- **Pilihan grup infografis** (2026-12-19): bila lebih dari 1 grup infografis aktif (termasuk grup event), modal infografis arsip dan preview Kirim ke Sosmed menampilkan tombol grup; slide grup terpilih yang diunduh/dikirim. Sama untuk Preview Infografis di form Bandara. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §4f.
- **Mode warna Biru/Putih** (2026-12-20): bila grup berisi slide yang mendukung (Ringkasan dan Lengkap 1 Halaman, slide Bandara, Siaran Pers), modal infografis arsip dan preview Kirim ke Sosmed menampilkan toggle **Warna: Biru | Putih**. Pilihan ikut ke Unduh PNG/ZIP dan PNG yang dikirim ke sosmed. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §4i.
- **Papan Produksi** (dulu Prioritas & Status Produk; `ProductionBoard`, sejak 2026-12-25; `GET /api/dashboard/production-status`, perlu login). Status dihitung di server (`services/productionStatusService.js`), satu kartu per produk yang dicentang di Admin → Produk Dashboard (`visibleIds`; grup baru **Database TAF & METAR** agar kartu Data TAF/METAR bisa ditampilkan):
  - **Harian** (target hari ini WITA), **Mingguan** (Selasa/Jumat; hari lain "Libur"), **Bandara** (H+1 dari hari UTC, QC otomatis): langkah Simpan → QC → Sosmed. Peringatan isi: Dinamika Atmosfer / Himbauan belum diisi (Harian), field wajib Mingguan (A. Musim, D. Suhu Muka Laut, E. Tekanan Udara, F. General Condition — sama dengan validasi form), periode Bandara yang belum diisi. "Selesai" tetap = QC PASS + sosmed Terkirim.
  - **Aerodrome**: jumlah AD/WS WRNG aktif (nomor, fenomena, berlaku s/d) dan jam operasional dari `opsConfig`.
  - **Flight Doc**: slot 00/03/06/21 UTC dengan jendela ±1 jam yang sama dengan form (`utils/flightDocSlots.js` di server & client): ✓ tersimpan/PDF, ◐ jendela ±1 jam ("Siapkan"), ○ belum waktunya, ✕ terlewat tanpa dokumen; hitung mundur ke jendela berikutnya.
  - **Pindah hari** (2026-12-31, permintaan pengguna): kartu Flight Doc dan TAF Hari Ini menampilkan slot hari UTC berikutnya sejak **22.00 UTC** (1 jam sebelum pengisian slot 00 dibuka) bila keempat slot hari ini hijau. Bila ada yang belum hijau, kartu tetap di hari itu sampai 00.00 UTC (`showNextDay`).
  - **TAF Hari Ini** (id `database-taf`, gabungan Data TAF + TAF Validator, 2026-12-15): 4 slot 00/06/12/18 UTC hari ini. Slot terisi divalidasi ulang dengan TAF Validator (✓ lolos & di-assign, ● peringatan SOP / belum di-assign, ✕ galat SOP); slot kosong: ◐ 90 menit sebelum validitas ("Siapkan"), ✕ lewat tanpa TAF, ○ belum waktunya. Info jendela kirim slot berikutnya (termasuk 00Z besok, 23.00–23.15 UTC) + jumlah TAF lolos SOP. Tombol utama: **Validasi TAF HHZ** (slot berikutnya / terlewat), **Cek TAF HHZ** (membuka Validator dengan sandi tersimpan), **Assign Forecaster**, atau **Buka Data TAF**; menu ⋯: Buka TAF Validator, Buka Data TAF. Sandi dikirim ke Validator lewat state navigasi, bukan URL. Sejak 90 menit sebelum validitas slot berikutnya sampai TAF-nya tersimpan, kartu ditandai `urgent`: tampil **paling depan** (di atas urutan severity) dengan bingkai kuning (merah bila terlambat). **Data METAR**: sync terakhir (gagal / lebih dari 1 jam), jumlah METAR hari ini, dan galat METAR/SPECI 6 jam terakhir (sejak 2026-12-30): kartu merah paling atas dengan tombol **Cek METAR** ke METAR Validator, tampil walau kartunya tidak dicentang admin.
  - Kartu `urgent` (tenggat dekat; TAF Hari Ini, dan Data METAR bila ada galat) selalu paling depan. Selebihnya urutan kartu menurut severity: merah (sosmed ERROR, slot terlewat, AD aktif, sync METAR gagal) → kuning (perlu QC, siap kirim, Belum Dikonfirmasi, isian wajib kosong, jendela Flight Doc) → biru (proses) → hijau (selesai) → abu (libur). Tanpa jam tenggat.
  - Satu tombol aksi utama (Buat / QC PASS / Kirim Sosmed / Kirim Ulang / Buat Dokumen … UTC / Assign Forecaster) + menu ⋯ (Lanjutkan edit, Preview, Unduh PDF, Kirim Ulang Sosmed, Riwayat). Tombol "Cetak via GAS" dihapus dari kartu. Kartu dimuat ulang tiap 60 detik.
  - Produk lain yang dicentang tampil sebagai kartu modul sederhana (tanpa status).
  - **Tampilan** (2026-12-25, permintaan pengguna): satu papan putih (navy di mode gelap) dengan warna status kartu lama: ubin ikon, pil status, slot, dan tombol; satu baris per produk, jam UTC & WITA di kepala papan bersama ringkasan "perlu tindakan / proses / selesai". Kolom: produk + target, tahap (Simpan-QC-Sosmed) atau slot UTC, status + peringatan, tombol aksi + menu ⋯. Susunan baris mengikuti lebar papan (container query). Tombol dan baris merah hanya untuk yang kritis; baris kuning untuk tenggat dekat; tindakan rutin biru muda.
  - **Susunan dashboard**: kiri Papan Produksi; kanan Tools, Quick Links, Performa, Dinamika Atmosfer, Logbook & SOP. Arsip di bawah papan bila lebar isi ≥ 1440 px, selain itu selebar halaman. Tamu melihat jam, ajakan login, Dinamika Atmosfer, dan Quick Links.
- Carousel citra atmosfer (`AtmosferCarousel`, via proxy aset & analisis AI), logbook 24 jam + SOP shift hari ini (`LogbookSopCard`), quick links, ticker, kartu performa forecaster (`ForecasterPerformanceCard`).

## 4. Administrasi (`/admin/*`)

| Halaman | Fungsi | Muncul di menu admin? |
|---|---|---|
| `users` | CRUD akun, multi-role, divisi, team role, NIP | Ya |
| `forecasters` | Data forecaster & upload TTD | Ya |
| `dashboard-products` | Pengaturan per produk (template EJS PDF, verifikator, webhook, sosmed, **caption sosmed (min. 3) + caption WA + AI generate** dan **jumlah Input Terakhir di Cari Template (0–3)** untuk Harian/Mingguan/Bandara, aset, flight doc defaults, **deteksi gambar fenomena infografis** Harian/Mingguan: kata kunci, pengecualian, sumber gambar di tab Infografis EJS) | Ya |
| `sop` | SOP per shift & SOP per shift code | Ya |
| `schedules` | Matriks jadwal bulanan, import (file CSV sheet Jadwal Dinas Operasional / tempel sheet / OCR Gemini), sel 2 shift per hari (popup **Shift utama / + Shift ke-2**, sel bergradasi 2 warna di matriks & PDF), publish/arsip, PDF, persetujuan tukar shift | Ya |
| `assets` | Sumber citra atmosfer | Ya |
| `auto-format` | Aturan format kata otomatis | Ya |
| `quick-links`, `ticker`, `display` | Konten dashboard & signage | Ya |
| `/admin` (Ringkasan) | Hal yang perlu ditindak, kesehatan sistem, jadwal bulan ini & depan, statistik akun, aktivitas terakhir (2026-12-23) | Ya, paling atas |
| `audit-log` | Catatan siapa melakukan apa dan kapan; cari, filter kelompok & tanggal (2026-12-23) | Ya |
| `history` | Ubah status QC/sosmed (Harian/Mingguan/Bandara); hapus riwayat produk (hanya superadmin) | Ya |
| `database-webhooks` | Webhook n8n TAF/METAR & scheduler | Ya |
| `templates`, `infographics` | Template narasi; slide infografis: **editor visual** seret-taruh & editor kode EJS ([INFOGRAPHICS.md](INFOGRAPHICS.md) §4k, 2026-12-24), riwayat versi (juga **grup** & **grup event**, lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §4f) | Ya (sejak 2026-12-23) |
| `webhooks` | Webhook umum & pengaturan Flight Document | Ya, hanya superadmin |
| `sosmed` | Konfigurasi slide untuk alur sosmed lama | **Tidak** — hanya lewat URL langsung **[FAKTA]** |

## 4b. Sesi form (6 form produk)
- Harian, Mingguan, Bandara, Aerodrome, Flight Doc, dan Info Cuaca Lewotobi (tanpa gambar layer bawah) menyimpan draf isian di **localStorage browser** per akun & per form selama **24 jam** (`useFormSession`). Pindah menu atau refresh melanjutkan draf dan membuka kunci form; banner "Sesi sebelumnya dipulihkan" menyediakan **Mulai Baru**. Logout menghapus semua draf **[FAKTA]**.
- Draf hanya di browser — **bukan** penyimpanan ke server. Simpan ke database tetap lewat tombol Simpan atau auto-save server (`useAutoSave`, default nonaktif).
- Navigasi dari dashboard dengan tanggal tertentu (autoStart) didahulukan bila tanggalnya berbeda dari draf (Harian). Aerodrome hanya menyimpan draf setelah ada isian; Flight Doc setelah tanggal & jam dipilih dan tanpa aset.

## 5. Editor & konten
- `RichTextEditor` + `NarrativeList` untuk narasi poin; HTML disanitasi di server (tag diizinkan: b, strong, i, em, u, br, p, ul, ol, li) dan di client (`utils/sanitizeHtml.js`).
- Template narasi per produk (`templates.product_id`), auto-format rules per form.
- **Tempel teks & template** (2026-12-30, `client/src/utils/narrativeText.js`): baris yang terpotong lebar halaman PDF disambung; baris kosong, simbol poin, dan akhir paragraf menjadi `<br>`. Karakter tak terlihat dan format asing dibuang, sedangkan tebal/miring/garis bawah dari Word dipertahankan. Akhir paragraf tanpa baris kosong ditebak dari baris pendek yang berakhir titik.
- **Input Terakhir di Cari Template** (2026-12-14): modal Cari Template di Harian (Dinamika, Himbauan), Mingguan (Musim, Regional, Kelembaban, Significant Weather, Peringatan), dan Bandara (Peringatan) menampilkan poin field yang sama dari 1–3 input tersimpan sebelumnya (tanggal form yang sedang dibuka dikecualikan), dikelompokkan per tanggal + forecaster. Poin yang sama hanya tampil sekali, di input paling baru. Jumlah diatur per form di Admin → Produk Dashboard → Umum (`recentInputCount` 0–3, default 3, di `data_dashboard_products.json`). API: `GET /api/{daily,weekly,bandara}/recent`.
- Editor EJS (CodeMirror) untuk infografis & template PDF produk, dengan preview. Alur olahan data & template infografis: [INFOGRAPHICS.md](INFOGRAPHICS.md).

## 5a. BMKGSatu (2026-12-31)
- `https://bmkgsatu.bmkg.go.id` di dalam iframe. Per 2026-12-31 situs itu tidak mengirim `X-Frame-Options`/CSP yang melarangnya **[FAKTA]**; bila kelak dilarang, halaman kosong dan yang tersisa tombol **Tab baru**.
- **Login** milik BMKGSatu: tokennya di localStorage browser untuk alamat itu, terpisah dari login di tab biasa. Portal tidak bisa membaca atau menyimpannya.
- **Tab submenu** (Meteorologi, Klimatologi, GTS Messages) + **Pintasan** buatan sendiri (localStorage browser). Tiap submenu punya iframe sendiri yang dirender di `App.jsx` (`components/bmkgsatu/BmkgSatuHost.jsx`, `utils/bmkgsatuFrames.js`), sehingga pindah menu portal tidak memuat ulang isinya. Logout portal menutup semuanya, tetapi tidak mengeluarkan akun BMKGSatu di browser itu.
- **Sidebar BMKGSatu** disembunyikan (bawaan) dengan menggeser iframe 260 px dan memotongnya, hanya bila bingkai ≥ 1200 px; di bawah itu BMKGSatu menyembunyikannya sendiri. Tombol **Sidebar** menampilkannya. Bila lebar sidebar BMKGSatu berubah, sesuaikan `SIDEBAR_WIDTH`.
- **Template Sinoptik** (tab Template di panel Bahan isian; migration 042): template pribadi per akun dan template bersama dari admin. Isinya cuaca (ww, W1, W2), tutupan langit, awan rendah/menengah/tinggi, dan keadaan tanah; hasil alat ukur sengaja tidak disimpan. Dibuat lewat **Dari formulir** atau **Buat baru**, diisikan dengan tombol **Isi**, bisa **Urungkan**.
  - **Editor isi** (2026-12-31, `TemplateEditor.jsx`): semua bagian bisa diubah, awan per lapisan (jenis, jumlah, dasar, arah gerak; puncak, elevasi, dan arah sebenarnya untuk CL 2/3/8/9). Pilihan jenis mengikuti aturan formulir. Kode dan artinya ada di `utils/bmkgsatuSinoptik.js`. Rincian template tampil saat disorot atau difokus (`TemplateTooltip.jsx`).
  - Penghubungnya userscript `server/userscripts/bmkgsatu.user.js` (dipasang lewat Tampermonkey dari portal). Skrip hanya bekerja di iframe, hanya menjawab alamat portal tempat ia dipasang, tidak menekan tombol kirim, dan tidak membaca akun. Naikkan `@version` **dan** `VERSI` bila isinya berubah; portal menawarkan pembaruan.
  - **Template bersama** hanya bisa dibuat, diubah, dan dihapus admin/superadmin (diperiksa di server). Tampil sebagai pil bernama kode dalam kelompok **CL, CM, CH**, dan Lainnya (mis. `Cu2`, `Cb9 Cu`; jenis tanpa angka = lapisan tambahan); klik hanya mengisi tingkat itu; admin mengubah isi atau menghapus lewat **Kelola**. 43 template (16 CL, 13 CM, 13 CH, dan N0) diisi dari `npm run bmkgsatu:templates` (rencana) → `-- --jalankan`; tiap template berisi satu kode dan jenis awannya saja. Jumlah, tinggi, arah, dan tutupan langit sengaja kosong, dan BMKGSatu menolak Preview sebelum diisi. Diuji 2026-12-31 di formulir asli dengan urutan klik berbeda-beda, tanpa mengirim.
  - Skrip menulis ke data komponen Vue formulir (`input_data`, `awan_rendah`, `awan_menengah`, `awan_tinggi`), sehingga pemeriksaan BMKGSatu tetap jalan dan pengguna tetap harus Preview sebelum Send. Bila BMKGSatu mengganti nama itu, skrip perlu disesuaikan.
  - Uji (2026-12-31): isi dan kembalikan di formulir asli untuk tutupan langit 0, 5, 7, 9, dan `/` tanpa mengirim; pesan antar-situs diuji dengan tiruan. Pemasangan lewat Tampermonkey belum diuji.
- **TAF & METAR** (tab kedua): 4 METAR/SPECI dan 2 TAF terakhir siap salin, serta slot hari ini (UTC) yang belum ada di Data METAR/Data TAF. Sumbernya database portal, bukan status di BMKGSatu.
- Tanpa skrip itu portal tidak bisa mengisi formulir: browser melarang halaman mengubah isi iframe dari alamat lain.

## 5c. Profil Saya (2026-12-31)
- **Ringkasan**: dinas berikutnya, hari dan jam dinas bulan ini, tukar dinas, performa, rekan dinas, dan SOP. Kartu di atas memberi tahu bila NIP atau tanda tangan belum diisi.
- **Performa**: skor METAR (§6c-1), akurasi dan kualitas TAF, jumlah Met Report, dan tren setahun, hanya atas nama sendiri. METAR baru terhitung setelah di-assign lewat Metar Document.
- **Jadwal Dinas**: kalender dari jadwal PUBLISHED, PDF jadwal stasiun, klik tanggal mendatang untuk tukar. **Tukar Dinas**: ajukan, jawab, batalkan; angka permintaan masuk tampil di tab dan menu profil. Alurnya tidak berubah ([BUSINESS_RULES.md](BUSINESS_RULES.md) §9).
- **Aktivitas**: aksi akun sendiri dari audit log, hanya label dan waktu.
- **Pengaturan**: edit profil, foto, tanda tangan, ganti password, dan preferensi (dashboard, bunyi alarm, ukuran huruf, mode gelap).

## 5b. Tutorial (2026-12-30)
- Panduan langkah kerja untuk petugas: 27 panduan dalam 6 kelompok, pencarian, dan tautan langsung ke satu panduan atau langkah (mis. `/tutorial/qc-sosmed#langkah-4`). Panel admin dan menu Under Construction tidak dibahas.
- Isi ditulis tetap di `client/src/data/tutorialContent.js` (tanpa database dan tanpa API). **Bila nama tombol atau alur halaman berubah, perbarui juga berkas ini.** Format penulisannya ada di komentar awal berkas.
- Ilustrasi di `components/tutorial/TutorialIllustrations.jsx` berupa tiruan komponen portal dengan data contoh ("Petugas A"), bukan tangkapan layar, sehingga ikut mode gelap dan tidak memuat data petugas.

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
