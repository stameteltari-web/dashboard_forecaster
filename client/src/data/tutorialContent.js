/**
 * Isi halaman Tutorial (/tutorial). Ditulis tetap di kode: bila tombol atau alur halaman berubah, ubah juga di sini.
 *
 * Penanda di dalam teks (diolah components/tutorial/TutorialText.jsx):
 *   [[Simpan]]  nama tombol/tab persis seperti di layar
 *   **tebal**   penekanan
 *   `CB-BT`     sandi atau kode
 *   ((harian))  tautan ke panduan lain, memakai id panduan
 *
 * Panduan: { id, judul, ringkas, path?, untuk, siapkan?, hasil?, langkah[], masalah? }
 * Langkah: { judul, isi[], gambar?, tabel?, kode?, catatan? }; `gambar` = nama di TutorialIllustrations.jsx.
 * Jangan memuat nama petugas, NIP, atau tanda tangan asli.
 */

export const TUTORIAL_GROUPS = [
  {
    id: 'mulai',
    judul: 'Mulai',
    panduan: [
      {
        id: 'login',
        judul: 'Login dan profil',
        ringkas: 'Masuk, pilih dashboard, unggah TTD, dan ganti password',
        untuk: 'Masuk ke portal dan melengkapi data diri yang dipakai di dokumen.',
        siapkan: 'Akun dan password dari admin.',
        langkah: [
          {
            judul: 'Buka halaman login',
            isi: ['Klik [[Login Petugas]] di sidebar atau di Dashboard. Di HP, buka sidebar dengan tombol ☰ di kiri atas.'],
          },
          {
            judul: 'Pilih nama, isi password',
            isi: ['Pilih nama Anda di **Pilih Nama Petugas**, isi password, lalu klik [[Masuk]].'],
            gambar: 'login',
          },
          {
            judul: 'Pilih dashboard',
            isi: [
              '**Observer** berisi METAR, Met Report, Metar Document, dan ME.45. **Forecaster** berisi Harian, Mingguan, Bandara, TAF, Flight Document, dan WXREV.',
              'Pilihan tersimpan sampai Anda logout. Untuk menggantinya, klik [[Observer]] atau [[Forecaster]] di judul Papan Produksi atau di menu nama Anda.',
            ],
            catatan: { tone: 'info', teks: 'Alarm produk forecaster tidak berbunyi di dashboard Observer. Semua halaman tetap bisa dibuka dari kedua dashboard.' },
          },
          {
            judul: 'Lengkapi profil',
            isi: [
              'Klik nama Anda di kanan atas, lalu [[Profil Saya]] dan tab [[Pengaturan]].',
              'Isi NIP dan unggah gambar tanda tangan (PNG transparan, maks. 2 MB). Keduanya dipakai di dokumen. NIP disimpan dengan [[Simpan profil]]; gambar langsung tersimpan saat diunggah.',
              'Password diganti di tab yang sama, minimal 6 karakter.',
            ],
          },
          {
            judul: 'Sesuaikan tampilan',
            isi: ['Klik nama Anda di kanan atas untuk mengatur **Ukuran Font** dan **Mode Gelap**.'],
          },
        ],
        masalah: [
          { t: 'Nama saya tidak ada di daftar', j: 'Minta admin membuatkan akun atau memeriksa role akun Anda.' },
          { t: 'Lupa password', j: 'Minta admin mengganti password akun Anda. Setelah masuk, ganti sendiri di Profil Saya, tab Pengaturan.' },
          { t: 'Login ditolak terus setelah beberapa kali salah', j: 'Percobaan login dibatasi. Tunggu sekitar 15 menit, lalu coba lagi.' },
          { t: 'Tiba-tiba diminta login lagi', j: 'Sesi login berlaku 24 jam. Di jendela yang muncul nama Anda sudah terpilih, cukup isi password; isian form tidak hilang.' },
        ],
      },
      {
        id: 'profil',
        judul: 'Jadwal, tukar dinas, dan performa',
        ringkas: 'Isi halaman Profil Saya',
        path: '/profile',
        untuk: 'Melihat dinas berikutnya, mengajukan tukar dinas, dan memeriksa performa sendiri.',
        siapkan: 'Jadwal bulan itu sudah diterbitkan admin.',
        langkah: [
          {
            judul: 'Lihat jadwal',
            isi: ['Buka [[Profil Saya]] dari menu nama Anda, lalu tab [[Jadwal Dinas]]. [[PDF jadwal stasiun]] mengunduh jadwal semua petugas.'],
          },
          {
            judul: 'Ajukan tukar dinas',
            isi: [
              'Klik tanggal dinas Anda yang akan datang, atau buka tab [[Tukar Dinas]].',
              'Isi tanggal dinas rekan, pilih rekannya, lalu kirim. Rekan menyetujui dulu, kemudian admin. Jadwal baru berubah setelah admin menyetujui.',
            ],
          },
          {
            judul: 'Jawab permintaan rekan',
            isi: ['Angka di menu nama Anda berarti ada permintaan yang menunggu. Klik [[Setujui]] atau [[Tolak]] di tab [[Tukar Dinas]].'],
          },
          {
            judul: 'Periksa performa dan aktivitas',
            isi: [
              'Tab [[Performa]] berisi skor TAF dan METAR atas nama Anda per bulan. METAR menjadi atas nama Anda setelah Metar Document diunduh, lihat ((metar-doc)).',
              'Tab [[Aktivitas]] berisi catatan aksi akun Anda. Bila ada login yang bukan Anda lakukan, ganti password dan beri tahu admin.',
            ],
          },
        ],
        masalah: [
          { t: 'Jadwal tertulis belum diterbitkan', j: 'Admin belum menerbitkan jadwal bulan itu.' },
          { t: 'Pengajuan ingin dibatalkan', j: 'Klik [[Batalkan]] di Riwayat pengajuan selama admin belum memutuskan.' },
        ],
      },
      {
        id: 'dashboard-observer',
        judul: 'Dashboard Observer',
        ringkas: 'METAR, Met Report, log laporan, dan rekap dinas',
        path: '/',
        untuk: 'Melihat laporan yang belum dibuat atau perlu dikoreksi selama dinas.',
        siapkan: 'Dashboard **Observer** sudah dipilih.',
        langkah: [
          {
            judul: 'Baca kotak jam di Papan Produksi',
            isi: [
              'Satu kotak mewakili satu laporan 30 menit, atau satu jam untuk ME.45. Hijau berarti sudah ada, merah ada galat, dan kotak kosong bergaris merah berarti belum ada.',
              'Met Report dihitung dari 21.00 UTC sampai akhir jam operasional. Laporan dianggap belum dibuat 15 menit setelah jamnya.',
            ],
          },
          {
            judul: 'Klik tombol di baris itu',
            isi: ['[[Buat Met Report 06.00]] langsung membuka Met Report Teks untuk jam tersebut. Tombol ⋯ berisi halaman lain yang terkait.'],
          },
          {
            judul: 'Periksa Log laporan',
            isi: [
              'Setiap baris berisi sandi, hasil validasi, observer, dan status Met Report pada jam itu. Tanggalnya dalam **UTC**.',
              'Pilih [[Perlu tindakan]] untuk melihat yang bergalat atau yang laporannya belum dibuat.',
            ],
          },
          {
            judul: 'Di akhir dinas, buat Metar Document',
            isi: ['Klik [[Buat Metar Document]] di **Rekap dinas saya**. Rentang jamnya sudah terisi sesuai shift Anda. Lanjutkan di ((metar-doc)).'],
          },
        ],
        masalah: [
          { t: 'Rekap dinas saya kosong', j: 'Tidak ada dinas hari ini di jadwal yang diterbitkan, atau shift terakhir sudah lewat lebih dari 12 jam.' },
          { t: 'ME.45 tertulis belum diambil', j: 'Buka GenME45 sekali untuk mengambil data synop hari itu.' },
        ],
      },
      {
        id: 'dashboard',
        judul: 'Dashboard Forecaster',
        ringkas: 'Papan Produksi, Arsip, Tools, Logbook, dan SOP',
        path: '/',
        untuk: 'Melihat produk yang perlu dikerjakan sekarang dan membuka kembali dokumen yang sudah dibuat.',
        siapkan: 'Sudah login. Tanpa login, hanya jam, citra atmosfer, dan tautan cepat yang tampil.',
        langkah: [
          {
            judul: 'Baca Papan Produksi',
            isi: [
              'Tiap baris adalah satu produk. Yang paling mendesak selalu di atas.',
              'Merah berarti kritis, kuning perlu tindakan, biru sedang diproses, hijau selesai, dan abu-abu libur.',
            ],
            gambar: 'papanProduksi',
          },
          {
            judul: 'Klik tombol di ujung baris',
            isi: [
              'Tombolnya mengikuti tahap produk, misalnya [[Buat]], [[QC PASS]], [[Kirim Sosmed]], atau [[Validasi TAF 12Z]].',
              'Aksi lain seperti Preview, Unduh PDF, dan Riwayat ada di tombol ⋯.',
            ],
          },
          {
            judul: 'Cari dokumen lama di Arsip Seluruh Produk',
            isi: [
              'Ketik produk, tanggal, isi, atau nama petugas di kotak pencarian. Pilih kategori untuk mempersempit hasil; filter lengkap ada di tombol di samping pencarian.',
              'Klik ikon pada kolom Aksi untuk melihat, mengedit, membuka riwayat, atau mengunduh.',
            ],
            gambar: 'arsipAksi',
          },
          {
            judul: 'Saat alarm produk berbunyi',
            isi: [
              'Kotak alarm muncul di bagian bawah halaman mana pun. [[Buka]] membawa Anda ke tempat mengerjakannya, dan alarm berhenti sendiri setelah produknya selesai.',
              '[[Mute]] mematikan alarm itu saja, hanya di browser Anda. Alarm untuk waktu berikutnya tetap berbunyi.',
              'Untuk mengganti bunyi atau volumenya, klik nama Anda di kanan atas, lalu [[Bunyi Alarm]]. Pilihan ini hanya untuk akun Anda.',
              'Untuk memakai bunyi sendiri, klik [[Unggah]] di jendela itu. Boleh MP3, WAV, OGG, atau M4A sampai 5 MB; yang dipakai 10 detik pertama.',
            ],
            catatan: { tone: 'info', teks: 'Biarkan tab portal tetap terbuka supaya alarm bisa berbunyi.' },
          },
          {
            judul: 'Pakai kartu di sisi kanan',
            isi: [
              '**Tools** membuka alat bantu tanpa meninggalkan Dashboard. Klik [[Buka halaman]] untuk tampilan penuh.',
              '**Logbook** untuk catatan operasional 24 jam terakhir. Tab **SOP** berisi daftar tugas shift yang bisa dicentang.',
            ],
          },
        ],
        masalah: [
          { t: 'Apakah halaman perlu dimuat ulang?', j: 'Tidak. Selama ada tanda **Langsung** di judul Papan Produksi, status berubah sendiri saat rekan lain menyimpan.' },
          { t: 'Alarm muncul, tetapi tidak bersuara', j: 'Setelah halaman dimuat ulang, browser menahan suara sampai Anda mengeklik halaman. Periksa juga volume komputer dan apakah tabnya dibisukan.' },
          { t: 'Ikon pensil di Arsip berubah menjadi gembok', j: 'Dokumen itu sudah QC PASS. Lihat ((qc-sosmed)) untuk mengubahnya.' },
        ],
      },
    ],
  },
  {
    id: 'produk',
    judul: 'Produk Utama',
    panduan: [
      {
        id: 'harian',
        judul: 'Peringatan Dini Harian',
        ringkas: 'Peringatan dini 3 hari untuk 22 kab/kota NTT',
        path: '/harian',
        untuk: 'Menyusun peringatan dini cuaca 3 hari: wilayah per tingkat, dinamika atmosfer, dan himbauan.',
        siapkan: 'Analisis hari ini dan daftar wilayah per tingkat peringatan.',
        hasil: 'PDF dan infografis, setelah QC PASS.',
        langkah: [
          {
            judul: 'Pilih tanggal dan forecaster, lalu Mulai Kerja',
            isi: ['Form terkunci sampai [[Mulai Kerja]] diklik.'],
            gambar: 'headerForm',
            catatan: {
              tone: 'warning',
              teks: 'Bila muncul "Data Ditemukan!", tanggal itu sudah pernah diisi. Pilih [[Ya, Edit Data Ini]] untuk melanjutkannya. [[Abaikan]] membuka form kosong, dan menyimpannya akan menimpa data lama.',
            },
          },
          {
            judul: 'Isi wilayah per tingkat untuk Hari 1, 2, dan 3',
            isi: [
              'Pindah hari lewat tab di header. Klik kab/kota pada kartu Waspada, Siaga, Awas, atau Angin Kencang.',
              'Satu wilayah hanya boleh ada di satu tingkat hujan. Bila bentrok, portal bertanya apakah wilayahnya dipindah.',
            ],
            gambar: 'kategoriHarian',
          },
          {
            judul: 'Lebih cepat: Input Cepat',
            isi: [
              'Klik [[Input Cepat]], lalu pilih [[Per Tingkat]] untuk mengetik kode wilayah atau [[Tempel Narasi]] untuk menempel teks peringatan yang sudah jadi.',
              'Kode terdiri dari pulau dan nomor kab/kota. `PT01` berarti Kab. Kupang dan Kota Kupang, `PS` berarti seluruh Sumba, dan `semua` berarti 22 kab/kota. Daftar lengkap ada di [[Panduan Kode]].',
              'Periksa hasilnya, lalu klik [[Terapkan ke Form]].',
            ],
            kode: 'Waspada : PT01 PF0 PS3\nSiaga   : Kota Kupang, Ende',
          },
          {
            judul: 'Tulis Dinamika Atmosfer dan Himbauan Waspada',
            isi: [
              'Klik [[+ Tambah Poin]] untuk mengetik, atau [[CARI TEMPLATE]] untuk memakai template dan poin dari input terakhir.',
              'Teks dari PDF atau Word boleh langsung ditempel. Baris yang terpotong disambung otomatis.',
              'Bila ada kata "waspada" di Dinamika Atmosfer, muncul peringatan. Klik [[Pindahkan ke Himbauan]] untuk memindahkan kalimatnya.',
            ],
          },
          {
            judul: 'Periksa, lalu simpan',
            isi: ['Klik [[Preview & Unduh]] untuk melihat hasilnya, lalu [[Simpan]].'],
            catatan: { tone: 'info', teks: 'Setelah disimpan, statusnya **NEED QC**. Lanjutkan ke ((qc-sosmed)).' },
          },
        ],
        masalah: [
          { t: 'Data yang sudah QC PASS diedit lagi, apa yang terjadi?', j: 'Statusnya kembali ke NEED QC dan Belum Terkirim, jadi QC dan pengiriman sosmed perlu diulang.' },
          { t: 'Apa fungsi Auto-save?', j: 'Bila diaktifkan di header form, perubahan disimpan ke server secara berkala tanpa menekan Simpan. Bawaannya nonaktif.' },
        ],
      },
      {
        id: 'mingguan',
        judul: 'Prospek Mingguan',
        ringkas: 'Prospek cuaca 7 hari per pulau, Selasa dan Jumat',
        path: '/mingguan',
        untuk: 'Menyusun prospek cuaca 7 wilayah pulau untuk 2 periode: Periode I (4 hari) dan Periode II (3 hari).',
        siapkan: 'Data suhu muka laut, tekanan udara, dan kondisi umum.',
        hasil: 'PDF dan infografis, setelah QC PASS.',
        langkah: [
          {
            judul: 'Pilih tanggal dan forecaster, lalu Mulai Kerja',
            isi: ['Tanggal yang dipilih menjadi hari pertama Periode I.'],
            gambar: 'headerForm',
          },
          {
            judul: 'Isi cuaca tiap pulau',
            isi: [
              'Klik satu kondisi untuk nilai tunggal, atau dua kondisi untuk rentang. Nyalakan **Potensi Hujan** bila ada, lalu pilih intensitasnya.',
              '[[Salin ke Periode II]] menyalin isian Periode I pulau itu.',
            ],
            gambar: 'pilCuaca',
          },
          {
            judul: 'Lebih cepat: Input Cepat',
            isi: [
              '[[Per Kondisi]]: atur satu kondisi, centang pulau dan periodenya, lalu terapkan.',
              '[[Sandi Singkat]]: satu baris per pulau. Contoh pertama di bawah berarti Timor, Periode I, Cerah Berawan sampai Berawan Tebal, hujan ringan sampai sedang disertai petir.',
              '[[Prospek Sebelumnya]]: memuat isian pulau dari prospek terakhir. **Geser periode** memindahkan Periode II lama ke Periode I.',
            ],
            kode: 'PT 1 CB-BT +HR-HS P\nROTE SABU CB-B\nSEMUA 2 B-BT',
          },
          {
            judul: 'Isi Pantauan Dinamika Atmosfer',
            isi: ['Bagian **A. Musim**, **D. Suhu Muka Laut**, **E. Tekanan Udara**, dan **F. General Condition** wajib diisi. Tombol TEMPLATE menyediakan kalimat siap pakai.'],
          },
          {
            judul: 'Tulis peringatan dini, periksa, lalu simpan',
            isi: ['Klik [[Preview & Unduh]], lalu [[Simpan]]. Setelah itu lanjutkan ke ((qc-sosmed)).'],
          },
        ],
        masalah: [
          { t: 'Muncul "Field wajib belum terisi"', j: 'Lengkapi bagian yang disebut di pesan itu (A, D, E, atau F), lalu simpan lagi.' },
          { t: 'Papan Produksi menulis Libur', j: 'Prospek Mingguan dijadwalkan Selasa dan Jumat. Di hari lain form tetap bisa dibuka.' },
        ],
      },
      {
        id: 'bandara',
        judul: 'Peringatan Bandara',
        ringkas: 'Prakiraan Bandara El Tari untuk besok, 4 periode',
        path: '/bandara',
        untuk: 'Menyusun prakiraan cuaca Bandara El Tari untuk besok (H+1): Pagi, Siang, Malam, dan Dini Hari.',
        hasil: 'Infografis, langsung QC PASS.',
        langkah: [
          {
            judul: 'Pilih tanggal dan forecaster, lalu Mulai Kerja',
            isi: ['Yang dipilih adalah tanggal prakiraan berlaku, jadi untuk produksi rutin pilih tanggal **besok** menurut UTC. Tanggal UTC baru berganti pukul 08.00 WITA.'],
          },
          {
            judul: 'Isi 4 periode',
            isi: [
              'Isi suhu, visibilitas, cuaca, angin, arah, dan awan. Untuk nilai tunggal, kosongkan **Max** pada Visibility.',
              'Awan bisa dirangkai dengan tombol jumlah dan tinggi, lalu [[Tambah]].',
              'Nyalakan **Ada Potensi Hujan?** bila perlu. Bila tidak, infografis menulis NOSIG.',
            ],
          },
          {
            judul: 'Hindari mengetik berulang',
            isi: [
              '[[Muat Data Terakhir]] mengisi form dari prakiraan terakhir yang tersimpan.',
              '[[Salin ke…]] menyalin satu periode ke periode lain. [[Samakan angin & arah]] dan [[Samakan awan]] menyalin bagian itu saja.',
              '[[Input Cepat]] mengisi beberapa periode dengan sandi singkat.',
            ],
            kode: 'SEMUA 9KM 090-150/05-15KT FEW020\nSIANG 29-32 CB-BT SCT018CB +HR-HS P',
          },
          {
            judul: 'Tulis peringatan dini',
            isi: ['Isi **Peringatan Dini (Berlaku 24 Jam)** dengan mengetik atau memakai [[CARI TEMPLATE]].'],
          },
          {
            judul: 'Preview, lalu simpan',
            isi: ['Klik [[Preview Infografis]], periksa, lalu [[Simpan (QC PASS)]]. [[Unduh & Simpan]] sekaligus mengunduh semua slide dalam satu ZIP.'],
            catatan: { tone: 'info', teks: 'Bandara tidak perlu QC terpisah. Setelah disimpan, langsung bisa dikirim ke sosmed dari Dashboard.' },
          },
        ],
        masalah: [
          { t: 'Muncul pesan Max harus >= Min', j: 'Nilai Max suhu atau angin pada periode yang disebut lebih kecil daripada Min. Tukar atau perbaiki angkanya.' },
        ],
      },
      {
        id: 'aerodrome',
        judul: 'Aerodrome Warning',
        ringkas: 'AD WRNG dan WS WRNG: terbitkan, batalkan, akhiri, kirim GTS',
        path: '/aerodrome',
        untuk: 'Menerbitkan Aerodrome Warning (AD WRNG) dan Wind Shear Warning (WS WRNG), lalu mengirim sandinya ke GTS.',
        hasil: 'Sandi ICAO dan PDF yang langsung terunduh.',
        langkah: [
          {
            judul: 'Pilih forecaster dan jenis peringatan',
            isi: ['Pilih **Forecaster On Duty** di kanan atas, lalu kartu **AD WRNG** atau **WS WRNG**.'],
          },
          {
            judul: 'Isi nomor urut dan masa berlaku',
            isi: [
              'Nomor urut diisi otomatis. Periksa bila rekan lain baru saja menerbitkan.',
              'Semua jam dalam **UTC**. Pakai [[Gunakan Sekarang]] dan tombol durasi cepat, misalnya [[+2 Jam]].',
            ],
          },
          {
            judul: 'Pilih fenomena',
            isi: [
              'AD WRNG: pilih minimal satu fenomena, atau mulai dari [[TS + Angin]], [[Squall]], [[Angin Kuat]], atau [[Abu Vulkanik]]. Kecepatan angin wajib untuk SFC WIND.',
              'WS WRNG: isi runway, fase penerbangan, ketinggian, dan sumber informasi.',
            ],
          },
          {
            judul: 'Periksa sandi, lalu terbitkan',
            isi: ['Sandi di panel **Live Sandi ICAO Annex 3** berubah mengikuti isian. Bila sudah benar, klik [[Simpan & Terbitkan Peringatan]]. PDF langsung terunduh.'],
            kode: 'WOID42 WATT 300600\nWATT AD WRNG 1 VALID 300600/300800 TS SFC WSPD 25KT MAX 35 OBS AT 0555Z INTSF=',
          },
          {
            judul: 'Kirim ke GTS',
            isi: ['Jendela pengiriman terbuka setelah tersimpan. Periksa buletinnya, klik [[Kirim ke GTS]], lalu tunggu hasilnya. Bila ditutup, pengiriman bisa dilakukan nanti dari **Peringatan Aktif**.'],
            gambar: 'hasilGts',
          },
          {
            judul: 'Batalkan atau akhiri',
            isi: [
              'Di **Peringatan Aktif**, klik [[Batalkan (CNL)]] bila peringatan harus dicabut sebelum waktunya. Pembatalan terbit sebagai sandi baru dengan nomor sendiri, dan juga perlu dikirim ke GTS.',
              'Bila fenomenanya sudah selesai, klik [[Akhiri]]. Tindakan ini hanya mengubah status di portal.',
            ],
          },
        ],
        masalah: [
          { t: 'Tombol terbitkan tidak bisa diklik', j: 'Lihat pesan merah di atas tombol. Biasanya forecaster, fenomena, kecepatan angin, atau waktu berakhir belum benar.' },
          { t: 'Muncul catatan Pasal 17A', j: 'Waktu sekarang di luar jam operasional bandara. Bila ada perpanjangan jam operasi, tulis catatan Extend atau NOTAM pada kotak yang tersedia.' },
          { t: 'Status GTS belum pasti', j: 'Cek dulu di GTS atau BMKGsatu. Kirim ulang hanya bila buletinnya memang belum masuk.' },
        ],
      },
      {
        id: 'lewotobi',
        judul: 'Info Cuaca Lewotobi',
        ringkas: 'Info kawasan G. Lewotobi Laki-Laki, berlaku 1–3 jam',
        path: '/lewotobi',
        untuk: 'Membuat informasi cuaca kawasan G. Lewotobi Laki-Laki, normal maupun peringatan dini (PD). Satu hari bisa berisi banyak terbitan.',
        siapkan: 'Tangkapan layar radar atau satelit bila ada.',
        hasil: 'PDF 1 halaman, langsung QC PASS. Mode PD juga punya infografis.',
        langkah: [
          {
            judul: 'Atur waktu, lalu Mulai Kerja',
            isi: ['Pilih tanggal, forecaster, jam mulai (WITA, misalnya `11.00`), dan durasi 1, 2, atau 3 jam. Jam berakhir dihitung otomatis.'],
          },
          {
            judul: 'Untuk pemutakhiran, salin terbitan terakhir',
            isi: [
              '[[Pemutakhiran]] menyalin isian terbitan terakhir dan melanjutkan jamnya.',
              '[[Tempel Teks]] mengisi form dari teks Word atau WhatsApp yang sudah jadi.',
            ],
          },
          {
            judul: 'Pilih kondisi',
            isi: [
              '[[Normal]] untuk cerah sampai hujan ringan: pilih 1–2 kondisi cuaca.',
              '[[Cuaca Buruk (PD)]] untuk hujan sedang ke atas: pilih intensitas dan kecamatan terdampak. Bila tingkatnya tidak sama, pakai [[Berbeda per kecamatan]].',
            ],
          },
          {
            judul: 'Siapkan peta',
            isi: [
              'Klik kecamatan di peta untuk memilih atau melepasnya.',
              'Tempel gambar radar atau satelit dengan Ctrl+V, atau klik [[Unggah]]. Setelah itu pilih tampilan petanya.',
            ],
            gambar: 'tampilanPeta',
          },
          {
            judul: 'Periksa teks',
            isi: ['Narasi, potensi dampak, dan rekomendasi dirangkai otomatis. Bila diedit sendiri, [[Kembali ke otomatis]] mengembalikannya.'],
          },
          {
            judul: 'Preview, lalu simpan',
            isi: ['Klik [[Preview PDF]], lalu [[Simpan (QC PASS)]]. Terbitan pada tanggal itu tampil di kartu **Terbitan**, lengkap dengan tombol edit, unduh, dan hapus.'],
            catatan: { tone: 'info', teks: 'Terbitan PD bisa dikirim ke sosmed dari Dashboard. Mode Normal hanya berupa PDF.' },
          },
        ],
        masalah: [
          { t: 'Papan Produksi meminta pemutakhiran', j: 'Masa berlaku terbitan terakhir sudah lewat. Klik [[Buat Pemutakhiran]], lalu [[Pemutakhiran]] di form.' },
          { t: 'Batas wilayah tidak pas dengan gambar radar', j: 'Pilih tampilan [[Overlay]], klik [[Atur layer bawah]], lalu geser dan ubah skala gambarnya. Untuk gambar dari sumber yang sama, pakai [[Pakai posisi terakhir]].' },
        ],
      },
      {
        id: 'flight',
        judul: 'Flight Document',
        ringkas: 'TAF, METAR, SIGMET, dan peta penerbangan dalam satu dokumen',
        path: '/flight-doc',
        untuk: 'Menyusun dokumen penerbangan dari TAF, METAR, SIGMET, dan peta cuaca yang diambil otomatis.',
        hasil: 'PDF dan Word (DOCX).',
        langkah: [
          {
            judul: 'Pilih tanggal dan jam (UTC)',
            isi: ['Slot 00, 03, 06, dan 21 hanya aktif dalam rentang ±1 jam. [[Sekarang]] memilih jam terdekat, dan [[Custom]] untuk jam lain.'],
            gambar: 'slotFlight',
          },
          {
            judul: 'Lengkapi informasi dokumen',
            isi: ['Periksa Flight Number dan Route From, lalu pilih **Shift Leader On Duty** dan **Forecaster On Duty**.'],
          },
          {
            judul: 'Klik Get Data',
            isi: ['[[Get Data]] mengambil TAF, METAR, SIGMET, dan semua gambar. Kolom teksnya terkunci supaya sama dengan sumbernya.'],
          },
          {
            judul: 'Periksa gambar',
            isi: ['Tiap gambar harus berstatus **OK**. Bila **Error**, buka [[Kunjungi Situs Manual]], simpan gambarnya, lalu unggah sebagai pengganti (maks. 2 MB).'],
          },
          {
            judul: 'Simpan dan unduh',
            isi: ['Klik [[Cetak / Generate PDF]] atau [[Download DOCX]]. Dokumen disimpan otomatis sebelum diunduh.'],
            catatan: { tone: 'warning', teks: 'Dokumen hanya bisa diedit sampai **1 jam** sejak pertama disimpan. Setelah itu tinggal bisa dilihat dan diunduh.' },
          },
        ],
        masalah: [
          { t: 'Di menu tertulis Under Construction', j: 'Halamannya sudah bisa dipakai, tetapi masih dalam pengembangan. Periksa hasilnya sebelum dipakai untuk operasional.' },
          { t: 'Tombol cetak tidak aktif', j: 'Pilih tanggal dan jam, lalu klik [[Get Data]] lebih dulu.' },
        ],
      },
    ],
  },
  {
    id: 'distribusi',
    judul: 'QC & Sosmed',
    panduan: [
      {
        id: 'qc-sosmed',
        judul: 'QC dan kirim ke sosmed',
        ringkas: 'Dari NEED QC sampai Terkirim, dan bila gagal',
        path: '/',
        untuk: 'Menyetujui produk yang sudah disimpan, lalu mengirim infografisnya ke media sosial.',
        siapkan: 'Produk sudah disimpan dan isinya sudah diperiksa.',
        langkah: [
          {
            judul: 'Beri QC PASS',
            isi: [
              'Di Dashboard, klik [[QC PASS]] pada baris produk, lalu konfirmasi.',
              'Semua petugas yang login boleh memberi QC PASS, termasuk pembuatnya. Bandara dan Lewotobi otomatis QC PASS saat disimpan.',
            ],
          },
          {
            judul: 'Buka preview pengiriman',
            isi: [
              'Klik [[Kirim Sosmed]]. Periksa tiap slide. Bila tersedia, pilih grup infografis dan warna Biru atau Putih.',
              'Bila muncul **Gambar fenomena belum tersedia**, klik [[Ambil gambar]] untuk memilih dari sumber resmi (TCWC Jakarta, satelit BMKG, NCICS) atau [[Unggah file]] untuk gambar sendiri. Seret di atas gambar untuk memilih bagian yang dipakai, lalu [[Potong & Unggah]]. Bisa juga lanjut tanpa gambar.',
              'Gambar yang kurang pas bisa dipotong ulang, diganti, atau dihapus lewat [[Gambar Fenomena]] di atas preview.',
            ],
          },
          {
            judul: 'Kirim',
            isi: ['Klik [[Kirim ke Sosmed]]. Caption dibuat otomatis, dan proses berjalan di latar belakang sehingga Anda bisa lanjut bekerja.'],
          },
          {
            judul: 'Pantau statusnya',
            isi: ['Status tampil di Papan Produksi dan kolom Status di Arsip.'],
            gambar: 'statusSosmed',
            tabel: {
              kepala: ['Status', 'Artinya', 'Tindakan'],
              baris: [
                ['Belum Terkirim', 'Belum pernah dikirim', 'Kirim setelah QC PASS'],
                ['Sending', 'Sedang diproses', 'Tunggu beberapa menit'],
                ['Terkirim', 'Berhasil', 'Selesai'],
                ['ERROR', 'Pengiriman gagal', 'Klik kirim ulang; bila tetap gagal, hubungi admin'],
                ['Belum Dikonfirmasi', 'Tidak ada kepastian', 'Cek akun sosmed dulu, baru kirim ulang bila memang belum tayang'],
              ],
            },
          },
        ],
        masalah: [
          { t: 'Isi salah, padahal sudah QC PASS', j: 'Buka form produknya, pilih tanggal yang sama, klik [[Mulai Kerja]], lalu [[Ya, Edit Data Ini]]. Untuk Harian dan Mingguan, QC perlu diulang setelah disimpan.' },
          { t: 'Tombol kirim tidak aktif', j: 'Produk belum QC PASS, sedang dikirim, atau sudah Terkirim. Untuk mengirim lagi yang sudah Terkirim, pakai [[Kirim Ulang Sosmed]] di tombol ⋯ Papan Produksi.' },
          { t: 'Hanya ingin mengunduh infografis', j: 'Di Arsip, buka ⋯ lalu [[Lihat / Unduh Infografis]]. Slide bisa diunduh satu per satu atau sekaligus.' },
        ],
      },
    ],
  },
  {
    id: 'tools',
    judul: 'Tools',
    panduan: [
      {
        id: 'taf-validator',
        judul: 'TAF Validator',
        ringkas: 'Periksa sandi TAF, lalu kirim ke GTS',
        path: '/taf-validator',
        untuk: 'Memeriksa sandi TAF menurut SOP TAF BMKG 2025 sebelum dikirim.',
        langkah: [
          {
            judul: 'Pilih bandara, jenis, dan slot',
            isi: ['Setelah sandi ditempel, pilihan ini mengikuti sandinya. [[Template slot]] mengisi kerangka TAF untuk slot itu.'],
          },
          {
            judul: 'Tempel atau ketik sandi',
            isi: ['Pemeriksaan berjalan otomatis. Bagian yang salah ditandai merah, dan yang perlu dinilai ulang ditandai kuning.'],
            gambar: 'sandiTaf',
          },
          {
            judul: 'Perbaiki temuan',
            isi: ['[[Lihat di sandi]] menunjukkan letaknya, dan [[Perbaiki otomatis]] tersedia untuk kesalahan sederhana. Cocokkan juga dengan METAR di **Konteks** dan baca **Terjemahan**.'],
          },
          {
            judul: 'Kirim dan simpan',
            isi: ['Klik [[Kirim ke GTS]], atau [[Salin Buletin]] untuk mengirim lewat BMKGsatu. Untuk WATT, [[Simpan ke Data TAF]] mencatat TAF atas nama Anda.'],
            gambar: 'hasilGts',
          },
        ],
        masalah: [
          { t: 'Memeriksa TAF bulan lalu', j: 'Ubah **Tanggal slot (UTC)** ke tanggal TAF itu. Klik [[Kembali ke hari ini]] setelah selesai.' },
          { t: 'METAR pembanding belum terbaru', j: 'Portal mengambil METAR sendiri untuk WATT dan WATA. Bila gagal, ambil lagi dengan tombol di kartu Konteks. WATW tidak memiliki METAR.' },
        ],
      },
      {
        id: 'metar-validator',
        judul: 'METAR Validator',
        ringkas: 'Periksa sandi METAR/SPECI, lalu kirim ke GTS',
        path: '/metar-validator',
        untuk: 'Memeriksa sandi METAR/SPECI menurut Perdeputi BMKG No. 1/2017, lalu mengirimnya ke GTS.',
        langkah: [
          {
            judul: 'Tempel atau ketik sandi',
            isi: ['Pilih METAR atau SPECI, dan Baru atau COR. [[Template]] mengisi kerangka untuk jam terdekat.'],
          },
          {
            judul: 'Perbaiki temuan',
            isi: ['Merah berarti galat dan kuning berarti perlu dinilai observer. Kartu **Pembanding** menunjukkan perubahan yang memenuhi kriteria SPECI.'],
          },
          {
            judul: 'Kirim ke GTS',
            isi: ['Heading buletin dibuat otomatis, mis. `SAID33 WATT 310500`. Periksa **Kelompok BBB**: COR pertama memakai CCA, koreksi berikutnya CCB.', 'Klik [[Kirim ke GTS]], periksa buletinnya, lalu konfirmasi. Untuk mengirim lewat BMKGsatu, klik [[Salin METAR]] atau [[Salin Buletin]].'],
            gambar: 'hasilGts',
            catatan: { tone: 'info', teks: 'METAR tidak perlu disimpan ke Data METAR. Laporan yang sudah terkirim masuk sendiri dari GTS.' },
          },
        ],
      },
      {
        id: 'met-report-teks',
        judul: 'Met Report Teks',
        ringkas: 'Teks MET REPORT siap kirim ke WhatsApp',
        path: '/met-report-teks',
        untuk: 'Membuat teks MET REPORT atau SPECIAL REPORT untuk WhatsApp.',
        langkah: [
          {
            judul: 'Pilih cara mengisi',
            isi: ['[[Input manual]] untuk mengisi sendiri, atau [[Bantuan METAR]] untuk mengisi dari METAR WATT terbaru.'],
          },
          {
            judul: 'Isi dengan sandi singkat',
            isi: ['Tekan Enter untuk pindah ke kolom berikutnya. Sandi singkat diubah otomatis ke bentuk laporan.'],
            tabel: {
              kepala: ['Kolom', 'Ketik', 'Artinya'],
              baris: [
                ['Angin', '`32018G32`', '320 derajat, 18 KT, maksimum 32'],
                ['Jarak pandang', '`4500`', '4500 M'],
                ['Tinggi awan', '`017`', '1700 FT'],
                ['QNH', '`1008.4`', 'inHg dihitung otomatis'],
              ],
            },
          },
          {
            judul: 'Kirim atau salin',
            isi: ['Periksa catatan di kartu **Hasil**, lalu klik [[Kirim ke WA]] dan tunggu hasilnya. Bila gagal, pakai [[Salin Met Report]] dan kirim sendiri. [[Buat Dokumen]] meneruskan teks ke ((met-report)).', 'Laporan yang lengkap tersimpan sendiri saat disalin atau dikirim. [[Simpan]] dipakai bila hanya ingin menyimpannya.'],
            catatan: { tone: 'warning', teks: 'QFE awalnya berupa perkiraan. Ganti dengan pembacaan barometer sebelum dikirim.' },
          },
        ],
      },
      {
        id: 'met-report',
        judul: 'Met Report Generator',
        ringkas: 'Dokumen PDF MET REPORT, satu atau gabungan',
        path: '/met-report',
        untuk: 'Mengubah teks MET REPORT atau SPECIAL REPORT menjadi dokumen PDF, atau menggabungkan beberapa laporan tersimpan menjadi satu PDF.',
        langkah: [
          { judul: 'Tempel teks laporan', isi: ['Tempel dari WhatsApp apa adanya. Isian dokumen terbaca otomatis dan bisa dikoreksi.'] },
          { judul: 'Pilih observer', isi: ['Bawaannya akun Anda. Tanda tangan bisa berupa [[Tulisan "ttd"]] atau [[Gambar TTD]] dari profil.'] },
          { judul: 'Periksa pratinjau, lalu Unduh PDF', isi: ['Klik [[Simpan]] bila laporan ini juga ingin masuk ke PDF gabungan.'] },
          { judul: 'Gabungkan beberapa laporan', isi: ['Buka **Data Met Report** di menu Database (atau tab [[Laporan tersimpan]]), pilih tanggal (UTC), hilangkan centang yang tidak perlu, lalu klik [[Unduh PDF gabungan]]. Satu halaman berisi dua laporan.'] },
        ],
      },
      {
        id: 'metar-doc',
        judul: 'Metar Doc Generator',
        ringkas: 'Arsip PDF METAR/SPECI per observer',
        path: '/metar-doc',
        untuk: 'Membuat PDF arsip METAR/SPECI yang Anda buat selama dinas.',
        langkah: [
          { judul: 'Pilih rentang waktu dan observer', isi: ['Jam dalam **UTC**, maksimal 31 hari. Klik [[Tampilkan METAR]].'] },
          { judul: 'Periksa daftar', isi: ['Hilangkan centang pada METAR yang bukan milik Anda. METAR milik observer lain tidak ikut ditampilkan.'] },
          {
            judul: 'Unduh PDF',
            isi: ['Atur **Kirim via** dan **Paraf**, lalu klik [[Unduh PDF]].'],
            catatan: { tone: 'warning', teks: 'METAR yang belum punya observer akan tercatat atas nama observer yang dipilih. Setelah itu hanya admin yang bisa menggantinya.' },
          },
        ],
      },
      {
        id: 'get-wxrev',
        judul: 'Get Wxrev',
        ringkas: 'WXREV se-NTT dan stasiun yang belum mengirim',
        path: '/get-wxrev',
        untuk: 'Memeriksa kiriman WXREV stasiun se-NTT.',
        langkah: [
          { judul: 'Buka halaman', isi: ['WXREV diambil otomatis. Klik [[Ambil terbaru]] bila masih ada stasiun yang belum mengirim.'] },
          { judul: 'Ingatkan stasiun yang belum mengirim', isi: ['Klik [[Salin pemberitahuan]], lalu tempel di grup WhatsApp.'] },
          { judul: 'Salin WXREV', isi: ['Tombol salin di kartu **Teks WXREV** menyalin teks aslinya. Bila statusnya **Cek format**, periksa sandi stasiun itu.'] },
        ],
      },
      {
        id: 'me45-get',
        judul: 'GenME45',
        ringkas: 'Formulir ME.45 satu hari dari sandi synop',
        path: '/me45-get',
        untuk: 'Mengisi formulir ME.45 satu hari dari sandi synop.',
        langkah: [
          { judul: 'Pilih tanggal dan rentang jam', isi: ['Tanggal dan jam dalam **UTC**. Klik tombol ambil data; pengambilan berikutnya melanjutkan dari jam yang masih kosong.'] },
          { judul: 'Lihat bagian Perlu dicek', isi: ['Nilai yang janggal didaftar per jam. Cocokkan dengan sandi synop asalnya.'] },
          { judul: 'Pindahkan ke Excel', isi: ['[[Salin untuk Excel]], lalu tempel di kolom **Year** pada Excel ME45. Atau klik [[Unduh Excel]].'] },
        ],
        masalah: [
          { t: 'Sandi sudah dikoreksi, tetapi tabel masih lama', j: 'Klik [[Ambil ulang semua]].' },
        ],
      },
      {
        id: 'nowcasting-helper',
        judul: 'Helper Nowcasting',
        ringkas: 'Teks peringatan dini menjadi peta kecamatan',
        path: '/helper-nowcasting',
        untuk: 'Melihat wilayah peringatan dini di peta kecamatan NTT. Alat ini hanya membaca teks, tidak menerbitkan peringatan.',
        langkah: [
          { judul: 'Tempel teks peringatan', isi: ['Tempel dari WhatsApp, boleh beberapa teks sekaligus. Teks yang dicentang digabung di peta.'] },
          { judul: 'Selesaikan Perlu dicek', isi: ['Nama yang tidak dikenali bisa dipilih kecamatannya atau diabaikan.'] },
          { judul: 'Unduh peta', isi: ['Atur tab wilayah dan zoom, lalu klik [[Unduh PNG]]. Gambar mengikuti tampilan peta saat itu.'] },
        ],
      },
    ],
  },
  {
    id: 'data',
    judul: 'Database & Verifikasi',
    panduan: [
      {
        id: 'data-taf-metar',
        judul: 'Data TAF dan Data METAR',
        ringkas: 'Cari sandi, assign ke nama Anda, lihat skor kualitas',
        path: '/database/taf',
        untuk: 'Mencari sandi TAF dan METAR/SPECI serta mencatat siapa pembuatnya. Kedua halaman memakai cara yang sama.',
        langkah: [
          {
            judul: 'Cari datanya',
            isi: ['Saring menurut bulan, tanggal, atau sandi. Centang **Hanya Belum Di-assign** untuk melihat yang belum punya nama. Di Data METAR, pilihannya bernama **Hanya Belum Ada Observer**.'],
          },
          {
            judul: 'Assign ke nama Anda',
            isi: [
              'Klik [[Assign ke Saya]], atau pilih nama rekan yang membuatnya.',
              'Di Data METAR, beberapa baris bisa dicentang lalu di-assign sekaligus.',
            ],
            gambar: 'assignTaf',
            catatan: { tone: 'warning', teks: 'Setelah di-assign, nama pembuat hanya bisa diganti admin. Performa dihitung dari nama ini.' },
          },
          {
            judul: 'Lihat skor Kualitas',
            isi: ['Klik angka di kolom **Kualitas** untuk melihat temuan penulisan sandi. Skor mulai dari 100, berkurang 20 per galat dan 5 per peringatan.'],
          },
          {
            judul: 'Bila data belum masuk',
            isi: ['Klik [[Get Manual dari n8n]]. Bila tetap tidak ada, isi lewat [[Input TAF Manual]] atau [[Input Manual]] di Data METAR.'],
          },
        ],
        masalah: [
          { t: 'Papan Produksi menulis Koreksi METAR', j: 'METAR diambil tiap 30 menit (menit 03 dan 33) lalu diperiksa. Klik [[Cek METAR]] untuk melihat galatnya, lalu kirim COR lewat jalur pengiriman biasa. Pemberitahuan hilang sendiri setelah koreksinya masuk.' },
          { t: 'METAR yang sudah di-COR tidak ada', j: 'Hanya versi terakhir tiap jam yang disimpan. Setelah ada koreksi (COR), isi laporan lama diganti dan observernya tetap.' },
        ],
      },
      {
        id: 'bmkgsatu',
        judul: 'BMKGSatu di portal',
        ringkas: 'Buka BMKGSatu tanpa keluar portal, isi Sinoptik dari template',
        path: '/bmkgsatu',
        untuk: 'Bekerja di BMKGSatu sambil memakai template Sinoptik serta TAF dan METAR dari portal.',
        siapkan: 'Akun BMKGSatu. Untuk template, skrip penghubung harus sudah terpasang.',
        langkah: [
          { judul: 'Login BMKGSatu', isi: ['Login sekali di dalam halaman itu memakai akun BMKGSatu. Portal tidak membaca atau menyimpan akunnya. Login diingat browser sampai Anda keluar atau sesinya habis di BMKGSatu.'] },
          { judul: 'Pilih submenu', isi: ['Klik tab di atas, **Meteorologi**, **Klimatologi**, atau **GTS Messages**. Submenu yang sudah dibuka tetap terbuka saat Anda pindah tab atau pindah menu portal. Tambah halaman lain lewat [[Pintasan]].', 'Sidebar BMKGSatu disembunyikan. Klik [[Sidebar]] untuk menampilkannya; di layar sempit, pakai tombol **☰** milik BMKGSatu.'] },
          {
            judul: 'Isi Sinoptik dari template',
            isi: [
              'Sekali di awal, hubungkan dulu browser Anda: ((hubungkan-bmkgsatu)).',
              'Buka formulir Sinoptik di tab **Meteorologi**: pilih stasiun, tanggal, dan jam. Di kanan, buka **Bahan isian**, tab [[Template]].',
              '**Template bersama** dipisah per CL, CM, dan CH, mis. [[Cu2]] = CL 2. Klik satu dari tiap kelompok; yang diklik hanya mengisi bagiannya sendiri. Isinya hanya jenis awan, jadi lengkapi sendiri tutupan langit, jumlah, tinggi dasar, dan arahnya.',
              '**Template saya** diisikan dengan tombol [[Isi]].',
              'Arahkan kursor ke nama template untuk melihat rinciannya. Setelah diisi, bagian yang berubah diberi garis kuning. Bila salah, klik [[Urungkan]].',
            ],
            gambar: 'templatePil',
            catatan: { tone: 'warning', teks: 'Cocokkan dengan keadaan langit sebelum mengirim. Template tidak memuat angin, suhu, tekanan, hujan, dan jarak pandang. Tombol kirim tetap Anda tekan sendiri di BMKGSatu.' },
          },
          {
            judul: 'Buat dan ubah template sendiri',
            isi: [
              '[[Dari formulir]] mengambil isi formulir Sinoptik yang sedang terbuka. [[Buat baru]] membuka editor kosong.',
              'Centang bagian yang ingin disimpan, isi awan per lapisan, lalu klik [[Simpan]]. Kolom yang kosong ikut dikosongkan di formulir.',
              'Ikon pensil membuka editor yang sama untuk mengubah nama dan semua isinya. Template bersama hanya bisa diubah admin lewat [[Kelola]].',
            ],
            gambar: 'templateEditor',
          },
          { judul: 'Salin dari Bahan isian', isi: ['Tab [[TAF & METAR]] berisi METAR/SPECI dan TAF terakhir. Klik [[Salin]], lalu tempel di formulir BMKGSatu.'] },
        ],
        masalah: [
          { t: 'Skrip penghubung belum terdeteksi', j: 'Lihat ((hubungkan-bmkgsatu)).' },
          { t: 'Submenu lain masih meminta login', j: 'Klik [[Muat ulang semua submenu]] setelah login.' },
          { t: 'Tepi kiri halaman BMKGSatu terpotong', j: 'Terjadi bila sidebar BMKGSatu diciutkan lalu disembunyikan. Klik [[Sidebar]] dan lebarkan lagi, atau klik [[Muat ulang]].' },
          { t: 'Isian BMKGSatu hilang', j: 'Isian yang belum dikirim hilang bila tab portal ditutup, halaman dimuat ulang, atau Anda logout dari portal.' },
        ],
      },
      {
        id: 'hubungkan-bmkgsatu',
        judul: 'Hubungkan BMKGSatu ke portal',
        ringkas: 'Pasang skrip penghubung agar template bisa mengisi Sinoptik',
        path: '/bmkgsatu',
        untuk: 'Memasang skrip penghubung. Cukup sekali di tiap browser dan komputer.',
        siapkan: 'Chrome atau Edge di komputer, dan izin memasang ekstensi.',
        hasil: 'Template di portal bisa mengisi formulir Sinoptik BMKGSatu.',
        langkah: [
          {
            judul: 'Pasang Tampermonkey',
            isi: ['Buka menu **BMKGSatu**, lalu panel **Bahan isian**, tab [[Template]]. Bila belum terhubung, langkah pemasangan tampil di sana.', 'Klik [[Tampermonkey]] dan pasang ekstensinya dari situs resminya.'],
            gambar: 'skripBelum',
          },
          {
            judul: 'Izinkan skrip pengguna',
            isi: [
              'Klik kanan ikon Tampermonkey di browser, pilih [[Manage Extension]] (Kelola ekstensi), lalu nyalakan [[Allow User Scripts]] (Izinkan skrip pengguna).',
              'Bila pilihan itu tidak ada (browser versi lama), buka `chrome://extensions` atau `edge://extensions`, lalu nyalakan [[Developer mode]] (Mode pengembang).',
            ],
            gambar: 'skripIzin',
          },
          {
            judul: 'Pasang skrip penghubung',
            isi: ['Kembali ke portal dan klik [[Pasang skrip penghubung]]. Tab Tampermonkey terbuka; klik [[Install]].'],
            gambar: 'skripPasang',
            catatan: { tone: 'info', teks: 'Skrip hanya aktif di BMKGSatu yang dibuka dari portal ini. Skrip tidak membaca akun dan tidak menekan tombol kirim.' },
          },
          {
            judul: 'Muat ulang dan periksa',
            isi: ['Muat ulang halaman portal, lalu buka formulir Sinoptik. Bila sudah terhubung, langkah pemasangan hilang dan pil template bisa diklik.', 'Cara memakainya ada di ((bmkgsatu)).'],
            gambar: 'skripTerhubung',
          },
        ],
        masalah: [
          { t: 'Langkah pemasangan masih tampil', j: 'Muat ulang halaman portal. Pastikan Tampermonkey dan skripnya aktif, dan **Allow User Scripts** menyala.' },
          { t: 'Portal dibuka dari alamat lain', j: 'Skrip hanya mengenali alamat portal tempat ia dipasang. Pasang lagi dari alamat yang sedang dipakai; yang lama tergantikan.' },
          { t: 'Muncul "Skrip penghubung versi baru tersedia"', j: 'Klik [[Perbarui skrip]], pasang di tab Tampermonkey, lalu muat ulang portal.' },
          { t: 'Terhubung, tetapi pil tidak bisa diklik', j: 'Formulir Sinoptik belum terbuka. Pilih stasiun, tanggal, dan jam lebih dulu.' },
        ],
      },
      {
        id: 'verifikasi-taf',
        judul: 'Verifikasi TAF dan Performa',
        ringkas: 'Akurasi TAF terhadap METAR, rekap, dan laporan',
        path: '/taf-verification',
        untuk: 'Menghitung akurasi TAF terhadap METAR pada 12 jam pertama untuk 6 parameter.',
        langkah: [
          { judul: 'Jalankan verifikasi', isi: ['Pilih bulan atau tanggal, lalu klik [[Jalankan Verifikasi (+12 Jam)]].'] },
          {
            judul: 'Baca hasilnya',
            isi: ['Tab **Rincian Harian** menampilkan perbandingan per jam. Tab **Rekapitulasi & Analitik** berisi rekap per forecaster dan jenis kesalahan, serta [[Buat Ringkasan AI]].'],
          },
          {
            judul: 'Cetak laporan',
            isi: ['Pilih tanggal, lalu klik [[Cetak PDF]]. Bila muncul peringatan TAF masih berjalan, nilainya belum final karena belum genap 12 jam.'],
          },
          {
            judul: 'Lihat Performa',
            isi: ['Menu **Performa** merangkum akurasi dan kualitas sandi per forecaster, serta kualitas METAR per observer.'],
            catatan: { tone: 'info', teks: '**Akurasi** adalah kecocokan TAF dengan METAR. **Kualitas** adalah kebenaran penulisan sandi. Keduanya dihitung terpisah.' },
          },
        ],
        masalah: [
          { t: 'Nama saya tidak muncul di Performa', j: 'TAF Anda belum di-assign. Lihat ((data-taf-metar)).' },
        ],
      },
      {
        id: 'prakicu',
        judul: 'Prakicu Verifikator',
        ringkas: 'Prakiraan hujan harian dibandingkan curah hujan',
        path: '/prakicu-verifikator',
        untuk: 'Memverifikasi prakiraan hujan harian 22 kab/kota terhadap curah hujan.',
        langkah: [
          {
            judul: 'Input prakicu',
            isi: [
              'Di tab [[Input Prakicu]], pilih berkas JSON atau 1–2 gambar infografis untuk tanggal yang sama. Tabel juga bisa diisi langsung.',
              'Periksa hasil bacanya, lengkapi yang kosong, lalu klik [[Simpan]].',
            ],
          },
          {
            judul: 'Isi curah hujan',
            isi: ['Hanya admin dan Ketua Tim Forecaster. Ketik per sel, tempel dari Excel, atau [[Impor CSV/Excel]].'],
            tabel: {
              kepala: ['Isi sel', 'Artinya'],
              baris: [
                ['Lebih dari 0', 'Hujan'],
                ['`0` atau `-`', 'Tidak hujan'],
                ['`8888` atau `TTU`', 'Tidak terukur, dihitung hujan'],
                ['`9999` atau kosong', 'Tidak ada data, tidak diverifikasi'],
              ],
            },
          },
          { judul: 'Lihat hasil', isi: ['Tab [[Verifikasi Bulanan]] menampilkan akurasi, bias, dan threat score per forecaster dan wilayah. Laporan diunduh lewat [[Unduh PDF]].'] },
        ],
        masalah: [
          { t: 'Prakicu tidak bisa diubah', j: 'Curah hujan tanggal itu sudah diisi. Perubahan hanya bisa dilakukan admin atau Ketua Tim Forecaster.' },
        ],
      },
      {
        id: 'siaran-pers',
        judul: 'Siaran Pers',
        ringkas: 'Dokumen dan infografis siaran pers dari satu isian',
        path: '/siaran-pers',
        untuk: 'Membuat siaran pers potensi cuaca ekstrem. Satu tanggal bisa berisi beberapa siaran pers.',
        siapkan: 'Nomor surat, serta foto dan citra bila ingin dipakai di infografis.',
        hasil: 'PDF dan DOCX untuk surat, serta infografis biru, putih, dan koran.',
        langkah: [
          {
            judul: 'Mulai Kerja, lalu isi identitas',
            isi: [
              'Isi tanggal surat, judul, masa berlaku, dan nomor urut surat. Nomor boleh kosong dulu.',
              'Pilih tanda tangan: [[TTE e-office]], [[TTD + cap]], atau [[Dikosongkan]].',
              'Untuk memakai siaran pers lama, klik [[Salin]] di daftar **Siaran Pers Terakhir**. Nomor dan gambarnya tidak ikut.',
            ],
          },
          {
            judul: 'Tulis analisis',
            isi: ['Satu poin menjadi satu paragraf. Faktor untuk infografis terisi dari istilah di teks, misalnya shear line atau Gelombang Kelvin, dan bisa diubah.'],
          },
          {
            judul: 'Tentukan peringatan dini',
            isi: [
              'Klik tingkat hujan, lalu klik kab/kota atau nama pulaunya. Klik lagi untuk melepas.',
              'Kalimat dokumen dan warna peta mengikuti pilihan ini. [[Edit kalimat]] dipakai bila kalimatnya perlu diubah sendiri.',
            ],
          },
          {
            judul: 'Lengkapi bagian lain',
            isi: [
              'Tambahkan bagian seperti [[Gelombang Tinggi]] bila perlu.',
              'Periksa himbauan. Teks singkat di bawahnya dipakai di infografis.',
              'Unggah foto cover dan citra bila ada.',
            ],
          },
          {
            judul: 'Preview, lalu simpan',
            isi: ['Periksa [[Preview PDF]] dan [[Preview Infografis]], lalu klik [[Simpan]]. PDF dan DOCX diunduh dari daftar **Siaran Pers Terakhir**.'],
          },
          {
            judul: 'QC dan kirim',
            isi: ['Beri QC PASS dari Arsip di Dashboard, lalu kirim infografisnya ke sosmed. Lihat ((qc-sosmed)).'],
            catatan: { tone: 'warning', teks: 'Menyimpan ulang mengembalikan status menjadi NEED QC dan Belum Terkirim.' },
          },
        ],
        masalah: [
          { t: 'Di dokumen tertulis ${ttd}', j: 'Itu penanda letak tanda tangan elektronik untuk e-office. Pilih [[TTD + cap]] bila tidak memakai TTE.' },
          { t: 'Gambar hilang setelah halaman dimuat ulang', j: 'Draf tidak menyimpan gambar yang belum disimpan ke server. Unggah lagi.' },
        ],
      },
      {
        id: 'climat',
        judul: 'CLIMAT',
        ringkas: 'Sandi iklim bulanan dari data BMKGSoft',
        path: '/climat',
        untuk: 'Membuat sandi CLIMAT bulan yang baru selesai. Diisi petugas yang dipilih admin; akun lain bisa membaca dan menyalin.',
        siapkan: 'Ekspor Form Sinop dari BMKGSoft, dari sehari sebelum sampai sehari sesudah bulan laporan, tanpa menghilangkan kolom.',
        hasil: 'Sandi siap salin. Batas kirim tanggal 4 bulan berikutnya, 11.00 WITA.',
        langkah: [
          {
            judul: 'Unggah data',
            isi: [
              'Pilih bulannya, lalu klik [[Unggah CSV/Excel]]. Beberapa berkas bisa dipilih sekaligus, dan datanya langsung tersimpan.',
              'Pastikan ketiga kotak kelengkapan bercentang hijau.',
            ],
          },
          {
            judul: 'Selesaikan yang perlu dicek',
            isi: [
              'Kartu **Perlu dicek** berisi data yang hilang, nilai janggal, dan hari guntur yang belum pasti. Untuk guntur, pilih [[Hitung]] atau [[Abaikan]].',
              'Nilai per tanggal diperbaiki di tab [[Data Harian]], nilai bulanan di kolom **Dipakai**. Sel kuning berarti sudah dikoreksi.',
            ],
            tabel: {
              kepala: ['Isi sel', 'Artinya'],
              baris: [
                ['Angka', 'Mengganti hasil hitungan'],
                ['`/`', 'Tidak ada data'],
                ['Kosong', 'Kembali ke hasil hitungan'],
              ],
            },
          },
          {
            judul: 'Simpan dan salin',
            isi: ['Klik [[Simpan Laporan]], lalu [[Salin Sandi]] atau [[Salin + Heading]]. Portal tidak mengirim CLIMAT ke GTS.'],
          },
          {
            judul: 'Lengkapi data normal',
            isi: ['Di tab [[Data Normal]], isi nilai tahun-tahun sebelumnya dan pilih periodenya. Seksi 2 dan persen matahari baru ditulis setelah terisi minimal 10 tahun, dan golongan hujan (Rd) setelah 30 tahun.'],
          },
        ],
        masalah: [
          { t: 'Tertulis Hanya baca', j: 'Akun Anda belum dipilih. Admin memilihnya di CLIMAT, tab **Petugas**.' },
          { t: 'Berkas ditolak karena kolom tidak ada', j: 'Unduh ulang dari BMKGSoft tanpa menghilangkan parameter.' },
        ],
      },
    ],
  },
  {
    id: 'bantuan',
    judul: 'Bantuan',
    panduan: [
      {
        id: 'masalah-umum',
        judul: 'Masalah umum',
        ringkas: 'Draf, edit bersamaan, form terkunci, dan data tertimpa',
        untuk: 'Hal yang sering ditanyakan dan berlaku di semua form.',
        langkah: [
          {
            judul: 'Form tidak bisa diisi',
            isi: ['Bila tertulis **Terkunci**, pilih tanggal dan forecaster, lalu klik [[Mulai Kerja]].'],
            gambar: 'headerForm',
          },
          {
            judul: 'Isian belum disimpan, lalu pindah halaman',
            isi: [
              'Isian tersimpan sebagai draf di browser selama 24 jam dan kembali sendiri saat form dibuka lagi. [[Mulai Baru]] membuangnya.',
              'Draf hilang bila Anda logout, dan tidak terlihat di komputer lain. Klik [[Simpan]] supaya rekan lain bisa melihatnya.',
            ],
            gambar: 'bannerDraf',
          },
          {
            judul: 'Muncul peringatan sedang diedit atau baru disimpan',
            isi: [
              'Rekan lain membuka tanggal atau jam yang sama. Koordinasikan dulu, karena simpanan terakhir yang berlaku.',
              '[[Muat data terbaru]] mengambil simpanan rekan Anda dan mengganti isian di layar. [[Tetap pakai isian saya]] mempertahankan isian Anda, dan akan menimpa saat disimpan.',
            ],
            gambar: 'bannerEdit',
          },
          {
            judul: 'Data tertimpa atau salah simpan',
            isi: ['Isi versi lama bisa dibaca di Arsip: klik ikon **Riwayat & versi**, buka tab **Version History**, lalu [[Lihat]]. Salin isinya kembali ke form bila diperlukan.'],
          },
          {
            judul: 'Teks dari PDF atau Word berantakan',
            isi: ['Tempel seperti biasa. Baris yang terpotong disambung, dan paragraf menjadi baris baru. Periksa pemisah poinnya sebelum menyimpan.'],
          },
          {
            judul: 'Bingung UTC atau WITA',
            isi: ['WITA = UTC + 8 jam. Produk penerbangan (TAF, METAR, Aerodrome, Flight Document) memakai UTC. Harian, Bandara, dan Lewotobi memakai WITA. Jam keduanya tampil di bagian atas halaman.'],
          },
          {
            judul: 'Data tidak terambil atau pengiriman gagal',
            isi: ['Coba sekali lagi setelah satu menit. Bila tetap gagal, catat pesan yang muncul dan jamnya, lalu sampaikan ke admin.'],
          },
        ],
      },
    ],
  },
];

export const TUTORIALS = TUTORIAL_GROUPS.flatMap((g) => g.panduan.map((p) => ({ ...p, grup: g.judul })));

export const getTutorial = (id) => TUTORIALS.find((p) => p.id === id) || null;
