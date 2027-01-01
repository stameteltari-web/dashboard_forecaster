# Database Schema (PostgreSQL)

Sumber: `server/migrations/*.sql` (001–044), `server/seeds/seed.sql`, `server/migrate.js`, `server/setup-db.js`.
Skema di bawah adalah hasil **rekonstruksi dari file migration**, bukan dump database live. **[BELUM DIKETAHUI]** apakah database produksi identik (ada skrip ad-hoc seperti `server/add_cols.js`, `server/scratch/run_migration_00x.js` yang mungkin pernah mengubah skema di luar migration).

## 1. Mekanisme migration — PENTING

Sejak 2026-12-11 migration memakai **tabel pencatat `schema_migrations`** (`server/utils/migrationRunner.js`, dipakai `migrate.js` dan `setup-db.js`):

| Perintah (di `server/`) | Perilaku |
|---|---|
| `npm run db:migrate:status` | Daftar file `[x]` sudah / `[ ]` belum diterapkan. Read-only |
| `npm run db:migrate` | Menjalankan file yang **belum tercatat** saja, urut alfabetis; tiap file + pencatatannya dalam satu transaksi (gagal → rollback & berhenti). Lalu `seedForecasterNips()` (isi NIP forecaster dari daftar per username di `migrate.js`, hanya bila kosong, lalu samakan ke tabel `forecasters`) dan `seedForecasterTtds()` (isi TTD base64 hanya bila belum ada) |
| `node migrate.js --baseline` | Hanya untuk **database lama** yang `schema_migrations`-nya masih kosong: tandai semua file sebagai sudah diterapkan **tanpa** menjalankannya |
| `node migrate.js --baseline=<file>` | Tandai file sampai `<file>` (inklusif), lalu jalankan sisanya |
| `npm run db:setup` | Untuk instalasi baru: migration (dengan pencatat) + `seeds/seed.sql` + upsert superadmin dari env (meng-**overwrite** password hash user tersebut bila sudah ada) |

Pengaman: bila database sudah punya tabel aplikasi (`admin_users`) tetapi `schema_migrations` kosong, migrate/setup **menolak berjalan** sampai operator memilih baseline. Kolom `schema_migrations.baseline = TRUE` menandai file yang ditandai, bukan dijalankan.

**Langkah pertama untuk database yang sudah berjalan (perlu persetujuan):** backup, lalu `node migrate.js --baseline=027_nowcasting_infographic_slides.sql`. File `028`–`031` hanya berisi `CREATE ... IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, dan insert `ON CONFLICT DO NOTHING`, sehingga aman dijalankan baik database sudah maupun belum memilikinya. File `001`–`027` (termasuk UPDATE/DELETE data di `010`, `013`, `014`, `015`, `016`, `024`) tidak akan dijalankan ulang.

Aturan untuk migration baru:
- Buat file baru bernomor berikutnya; **jangan mengedit file yang sudah tercatat** (perubahannya tidak akan pernah dijalankan di DB yang sudah menerapkannya).
- Tetap tulis idempotent (`IF NOT EXISTS`, `ON CONFLICT`) agar aman untuk baseline sebagian.
- Jangan menulis `BEGIN`/`COMMIT` di dalam file (runner sudah membungkus transaksi).

Catatan historis:
- Sebelum pencatat ada, **semua** file dijalankan ulang setiap migrate. Data migration seperti `013` (mengubah role akun tertentu → `observer`, hapus shift code `PD*`) dan `014` (semua `observer` → `forecaster`) ikut terulang dan dapat menimpa perubahan dari UI admin.
- Ada nomor ganda: `003_dashboard_observatory` & `003_fix_prospek_columns`, `021_aerodrome_warnings` & `021_flight_doc_revisions`, `026_flight_doc_asset_webhook` & `026_nowcasting`. Urutan ditentukan alfabetis nama file.
- Migration `009` dan `013` memuat hash bcrypt password untuk akun seed (nilai tidak didokumentasikan di sini).

## 2. Diagram relasi (FK eksplisit)

```mermaid
erDiagram
  admin_users ||--o{ monthly_schedules : "created_by (SET NULL)"
  admin_users ||--o{ schedule_entries : "user_id (CASCADE)"
  admin_users ||--o{ schedule_user_divisions : "user_id (CASCADE)"
  admin_users ||--o{ shift_swap_requests : "requester_id / target_id (CASCADE), admin_id (SET NULL)"
  admin_users ||--o{ shift_swap_logs : "actor_id (SET NULL)"
  admin_users ||--o{ database_taf : "forecaster_id (SET NULL)"
  admin_users ||--o{ database_metar : "observer_id (SET NULL)"
  monthly_schedules ||--o{ schedule_entries : "schedule_id (CASCADE)"
  monthly_schedules ||--o{ schedule_user_divisions : "schedule_id (CASCADE)"
  shift_codes ||--o{ schedule_entries : "shift_code (ON UPDATE CASCADE)"
  shift_codes ||--o{ shift_code_sops : "shift_code (CASCADE)"
  shift_swap_requests ||--o{ shift_swap_logs : "swap_request_id (CASCADE)"
  database_taf ||--o| taf_verification_results : "taf_id UNIQUE (CASCADE)"
  database_aerodrome_warnings ||--o| database_aerodrome_warnings : "cancelled_target_id (SET NULL)"
```

Relasi **implisit** (tanpa FK) **[FAKTA]**:
- Tabel produk menyimpan `forecaster` sebagai **nama teks** + `nip` (bukan FK ke `admin_users`).
- `forecasters` (nama, nip, ttd) disinkronkan dari `admin_users` berdasarkan nama (UPPER/TRIM) oleh `users.js`, `profile.js`, `migrate.js`.
- `audit_logs.user_id` tanpa FK.

## 3. Tabel

### 3.1 Pengguna & identitas
| Tabel | Kolom kunci | Catatan |
|---|---|---|
| `admin_users` | `id`, `username` UNIQUE, `password_hash`, `role` (default `admin`), `roles TEXT[]` (default `{forecaster}`), `division` (FORECAST/OBSERVASI/TEKNISI/MANAJEMEN), `team_role` (NONE, KETUA_TIM_FCT, KETUA_TIM_OBS, KETUA_TIM_TEKNISI, KOORBID, KEPALA_STASIUN — nilai terlihat di migration), `display_name`, `avatar_path`, `motto`, `nip`, `ttd_path`, `schedule_order`, `is_active_schedule`, `last_login`, `alarm_sound JSONB` (bunyi alarm; migration 040; DB lokal sudah, produksi belum) | Semua akun (admin & operasional) ada di tabel ini meskipun namanya `admin_users` |
| `forecasters` | `id`, `name`, `nip`, `ttd_path` | Data penanda tangan dokumen/PDF |
| `audit_logs` | `user_id`, `username`, `action`, `details JSONB`, `ip_address`, `created_at` | Index pada `action`, `created_at` |

### 3.2 Produk operasional
| Tabel | Kunci unik | Kolom penting |
|---|---|---|
| `database_harian` | `tgl_id DATE UNIQUE` | `forecaster`, `nip`, `dinamika_atmosfer`, `himbauan`, `day{1..3}_{waspada,siaga,awas,angin}`, `raw_checkboxes JSONB`, `status_qc`, `status_sosmed`, `resume_url`, `previews_json`, `pdf_file_path`, `updated_at` |
| `database_prospek` (Mingguan) | `tgl_id UNIQUE` | `pantauan`, `{timor,rote,sabu,flores,adsole,alpan,sumba}_{p1,p2}`, `peringatan`, `raw_json JSONB`, status, resume/previews/pdf, `nip`. Kolom `nip` dipakai `weekly.js` tetapi dulu hanya ditambahkan skrip ad-hoc `server/scratch/add_nip_weekly.js`; kini dicatat di migration `031_prospek_nip.sql` (idempotent, **belum dijalankan**). Tidak ada kolom `updated_at` |
| `database_bandara` | `tgl_id UNIQUE` | `peringatan`, `raw_json`, status, `nip`, resume/previews/pdf |
| `database_aerodrome_warnings` | — (PK `id`) | `warning_type` (AD_WRNG/WS_WRNG), `action_type` (ISSUE/CANCEL), `station_icao` (default WATT), `tgl_utc`, `seq_no`, `valid_from/to`, `status` (ACTIVE/CANCELLED/ENDED), `cancelled_target_id` (self-FK), `phenomena_json`, `icao_message`, `dissemination_json`, `operational_hours_ok`, `narrative_text`, `remark_trend`, `verifikator(_nip)`, `pdf_file_path`, `ended_at` |
| `database_flight_doc` | `doc_key UNIQUE` | `tgl_id`, `jam_utc VARCHAR(10)`, `valid_departure/arrival`, `flight_number`, `route_from`, `taf_/metar_{barat,timur}`, `sigmet`, `assets_json`, `shift_leader`, `forecaster`, `pdf_file_path`, `asset_pdf_base64`, `pdf_base64` |
| `flight_doc_settings` | singleton `id = 1` | default flight number/route, URL webhook n8n (TAF/METAR, SIGMET, asset), daftar ICAO barat/timur, `asset_configs` |
| `database_nowcasting` | — | `product_mode` (BARU/UPDATE), `wilayah`, `tgl_id`, `jam_buat`, `zona_waktu`, `fenomena`, `jam_berlaku/berakhir`, `peringatan_json`, `meluas_json`, `narrative_wa/plain`, `forecaster`, `nip`, `verifikator`, status |

Status standar (divalidasi di `utils/security.js`):
- `status_qc` ∈ `NEED QC`, `QC PASS`, `REJECTED`, `REVISION`
- `status_sosmed` ∈ `Belum Terkirim`, `On Process`, `Ready for QC`, `Sending`, `Terkirim`, `ERROR`, `Belum Dikonfirmasi` (kolom VARCHAR tanpa CHECK; tidak perlu migration)

### 3.3 TAF / METAR / verifikasi (migration 028–030, belum di-commit)
| Tabel | Catatan |
|---|---|
| `database_taf` | `taf_key UNIQUE` (`YYYY-MM-DD_HH`), `jam_utc` ∈ 00/06/12/18, `sandi_taf`, `source` (N8N/MANUAL), `forecaster_id`, `forecaster_name`, `assigned_by/at` |
| `database_metar` | Satu baris = versi terakhir satu laporan per jam & jenis (sejak 2026-12-30; baris versi lama dari 24–30 Desember 2026 mungkin masih ada tetapi tidak ditampilkan). Kolom waktu dari migration 037 (DB lokal sudah, produksi belum). `metar_key UNIQUE` (`GTS_<id>`, jam GTS, atau `MANUAL_…`), `jam_utc`, `sandi_metar`, `observed_at`, `slot_at` (jam data GTS), `received_at` (waktu terima GTS; NULL = data lama), `report_type` (METAR/SPECI), `source` (N8N_AUTO/N8N_MANUAL/MANUAL), `observer_id/name`, `assigned_by/at` |
| `taf_verification_results` | 1:1 dengan `database_taf`; persentase per parameter (`pct_arah`, `pct_kec`, `pct_vis`, `pct_precip`, `pct_jml_awan`, `pct_tinggi_awan`), `rata_total`, error/wx/critical/detail JSON |
| `metar_sync_logs` | `trigger_type` (AUTO_CRON/MANUAL/WEBHOOK), `status`, jumlah fetched/inserted/updated |
| `database_webhook_settings` | singleton `id = 1`: URL webhook METAR/TAF, `n8n_secret_key`, `metar_auto_sync_enabled`, `metar_sync_minute_offset`, `taf_schedule_auto_assign_enabled` |

### 3.4 Jadwal dinas
| Tabel | Catatan |
|---|---|
| `shift_codes` | `code` UNIQUE, nama, divisi, jam mulai/selesai, durasi, warna, `counts_as_workday`, `is_protected_leave` |
| `shift_code_sops` | Daftar tugas per shift code |
| `monthly_schedules` | UNIQUE (`month`,`year`), `status` DRAFT/PUBLISHED/ARCHIVED, penanda tangan (default berisi nama pejabat) |
| `schedule_entries` | UNIQUE (`schedule_id`,`user_id`,`duty_date`), `shift_code` (shift utama), `shift_code_2` (shift ke-2 opsional, FK `shift_codes`, migration 033 — mis. OP + OS pada tanggal sama; hanya kode dinas). Sebelum 033 dijalankan, server membaca kolom ini sebagai NULL (`hasShiftCode2Column`) |
| `schedule_user_divisions` | Divisi user per jadwal bulanan |
| `shift_swap_requests` / `shift_swap_logs` | Workflow tukar shift (lihat [BUSINESS_RULES.md](BUSINESS_RULES.md)) |
| `config_sop` | SOP fallback per shift `Pagi`/`Siang`/`Malam` |

### 3.5 Konten & konfigurasi
| Tabel | Catatan |
|---|---|
| `templates` | Template teks narasi; `category`, `text`, `product_id` (default `harian`) |
| `auto_format_rules` | Kata → format (bold/italic/underline), `applied_forms JSONB` |
| `infographic_templates` | Slide EJS per `form_id`, `slide_order`, `dummy_data_json`, `is_active`, `group_id` → `infographic_groups` (SET NULL; migration 035, NULL = grup bawaan) |
| `infographic_groups` (migration 035; DB lokal sudah dijalankan 2026-12-19, produksi belum) | Grup slide per `form_id`: `name` (UNIQUE per form), `kind` (`normal`/`event`, CHECK), `base_group_id` (self-FK SET NULL, grup dasar event), `is_active` (sakelar event), `is_default` (grup bawaan), `background_json` (latar event: `default`, `slides{slideId:file}`, `overlay{color,opacity}`; file di `uploads/infographics/groups/<id>/`), `sort_order`. Lihat [INFOGRAPHICS.md](INFOGRAPHICS.md) §4f |
| `infographic_template_versions` (migration 036; DB lokal sudah dijalankan 2026-12-25, produksi belum) | Riwayat isi slide: `slide_id` → `infographic_templates` (CASCADE), `version_no` (UNIQUE per slide), `slide_name`, `ejs_content`, `dummy_data_json`, `source` (`awal`/`visual`/`kode`/`pulihkan`/`impor`, CHECK), `user_id` → `admin_users` (SET NULL), `user_name`, `created_at`. Aplikasi menyimpan 20 terakhir per slide dan tetap berjalan tanpa tabel ini |
| `assets` | Sumber citra atmosfer (kolom legacy + `items JSONB`, `ai_narrative`, `allowed_hosts`) |
| `webhooks` | Nama/URL/status webhook (dipakai sosmed `ILIKE '%n8n%'`, WhatsApp, fallback flight doc) |
| `sosmed_configs` | `type` UNIQUE, `mandatory_indices`, `default_indices` (slide yang wajib/default dikirim) |
| `dashboard_logbook`, `dashboard_quick_links`, `dashboard_ticker` | Konten dashboard |
| `product_activity_logs` (migration 032; DB lokal sudah dijalankan + backfill 2026-12-15, produksi belum) | Riwayat arsip per record produk: `product_type`, `record_key` (tgl `YYYY-MM-DD` untuk Harian/Mingguan/Bandara, `id` untuk lainnya — tanpa FK karena lintas 6 tabel), `activity` (create/update/qc/sosmed/pdf/download/lifecycle/delete), `user_id` → `admin_users` (SET NULL), `user_name` (salinan nama), `description`, `details JSONB`, `snapshot JSONB` + `version_no` (hanya create/update; kolom `*_base64`/`previews_json` tidak disalin), `source` (`app`/`audit_log`), `source_audit_id` UNIQUE. Tabel produk tidak diubah; "Dibuat Oleh"/"Terakhir Diedit" diturunkan dari tabel ini. Isi awal dari `audit_logs`: `npm run activity:backfill` (rencana) → `-- --jalankan` |

Konfigurasi yang **tidak** di database **[FAKTA]**: `server/data_dashboard_products.json` (pengaturan produk: template PDF, mode verifikator, webhook, sosmed enabled, aset form, jam operasional aerodrome) dan `server/data_display_config.json`.


### 3.6 Info Cuaca Lewotobi (migration 034, 2026-12-18 — belum dijalankan)
| Tabel | Catatan |
|---|---|
| `database_lewotobi` | Satu baris per terbitan (PK `id`): `tgl_id` + `jam_mulai` (`HH.MM` WITA), `durasi_jam` (1–3, CHECK), `tgl_berakhir`, `jam_berakhir`, `mode` (`NORMAL`/`PD`, CHECK), `input_json JSONB` (pilihan form untuk edit, termasuk `dampakRincian` = rincian lokasi dampak, `kecamatanLevel` = level per kecamatan bila berbeda, dan `map`: state peta interaktif + `basePath` layer bawah), `narasi`, `dampak`, `rekomendasi_json JSONB`, `radar_path` (`/uploads/lewotobi/…`, gambar komposisi peta yang dimuat di PDF), `forecaster`, `nip`, `status_qc` (default `QC PASS`), `status_sosmed` (migration 038; DB lokal sudah, produksi belum; NULL = belum terkirim, hanya dipakai mode PD), `pdf_file_path`, `created_at`, `updated_at`. Index `(tgl_id DESC, jam_mulai DESC)`. Server memeriksa keberadaan tabel (`to_regclass`), jadi Arsip & dashboard tetap jalan sebelum migration |

### 3.7 Prakicu Verifikator (migration 039; DB lokal sudah dijalankan 2026-12-25, produksi belum)
| Tabel | Catatan |
|---|---|
| `prakicu_harian` | PK `tgl`; `forecaster_id` → `admin_users` (SET NULL) + `forecaster_name`, `data JSONB` (`{ "<wilayah>": { pagi, siang, malam, dini } }`), `source` (`json`/`gambar`/`manual`, CHECK), `updated_by`, `created_at`, `updated_at` |
| `curah_hujan_harian` | PK (`tgl`, `wilayah`); `tgl` = hari kejadian; tepat satu yang terisi: `mm` atau `kode` (`-`, `TTU`, `8888`, `9999`), CHECK; `updated_by`, `updated_at` |

Id wilayah ada di `server/config/prakicu.js`. Sebelum migration, `/api/prakicu/options` mengembalikan `ready: false` dan endpoint lain 409.

### 3.8 Met Report (migration 041; DB lokal sudah dijalankan 2026-12-30, produksi belum)
| Tabel | Catatan |
|---|---|
| `database_met_report` | UNIQUE (`report_type`, `station_icao`, `observed_at`). `report_type` `MET REPORT`/`SPECIAL REPORT` (CHECK), `is_cor`, `issue_time`; isi laporan per kolom (`wind`, `wind_max`, `wind_min`, `wind_var`, `visibility`, `rvr`, `weather`, `cloud`, `temperature`, `dew_point`, `qnh`, `qnh_inch`, `qfe`, `qfe_inch`, `supplementary`, `trend`) sebagai teks seperti di dokumen; `observer_id`, `created_by`, `updated_by` → `admin_users` (SET NULL) + nama; `wa_status`, `wa_sent_at` |

Sebelum migration, `/api/met-report/saved` mengembalikan `ready: false` dan menyimpan ditolak 409; salin, kirim WA, dan PDF satu laporan tetap berjalan.

### 3.9 Template BMKGSatu (migration 042; DB lokal sudah dijalankan 2026-12-31, produksi belum)
| Tabel | Catatan |
|---|---|
| `bmkgsatu_templates` | Template isian Sinoptik. `owner_id` → `admin_users` (CASCADE); template bersama: `is_shared` dan `owner_id` NULL (CHECK). `name` unik per pemilik (tanpa beda huruf besar), `data JSONB` (`cuaca`, `langit`, `rendah`, `menengah`, `tinggi`, `tanah`), `updated_by_name`. Maks. 100 per pemilik |

### 3.10 CLIMAT (migration 043; DB lokal sudah dijalankan 2027-01-01, produksi belum)
| Tabel | Catatan |
|---|---|
| `climat_petugas` | PK `user_id` → `admin_users` (CASCADE), `added_by` (SET NULL). Akun yang boleh mengisi CLIMAT |
| `climat_laporan` | PK `bulan` (`YYYY-MM`, CHECK). `data_jam JSONB` (nilai sinoptik per jam UTC, ± 80 KB per bulan, tanpa nama pengamat), `koreksi` per tanggal, `koreksi_bulanan`, `opsi` (`tulisSemua`, `normalAwal`, `normalAkhir`), `versi` (naik tiap simpan), `updated_by` (SET NULL) + nama. Sandi dihitung saat dibaca, tidak disimpan |
| `climat_nilai` | PK (`tahun`, `bulan`); nilai seksi 1 per tahun (`po`, `p`, `t`, `sd`, `tx`, `tn`, `e`, `r`, `nr`, `s`), `sumber` (`laporan`/`manual`, CHECK) |

Sebelum migration, `/api/climat/options` mengembalikan `ready: false` dan endpoint lain 409.

### 3.11 Siaran Pers (migration 044; DB lokal sudah dijalankan 2027-01-01, produksi belum)
| Tabel | Catatan |
|---|---|
| `database_siaran_pers` | PK `id`. `tgl_id` (tanggal surat), `jenis` (`SIARAN PERS`/`PRESS RELEASE`, CHECK), `judul`, `periode_mulai`, `periode_akhir` (CHECK ≥ mulai), `nomor`, `isi_json JSONB` (isi surat, pilihan kab/kota, dan path gambar), `forecaster`, `nip`, `status_qc` (default `NEED QC`), `status_sosmed` (NULL = belum terkirim), `created_at`, `updated_at`. Index `(tgl_id DESC, id DESC)` |

Server memeriksa keberadaan tabel, jadi arsip dan dashboard tetap jalan sebelum migration.

## 4. Seeds
- `seeds/seed.sql`: `forecasters`, `config_sop`, `templates`, `assets`.
- Data akun personel ada di migration `009`, `013`, `015`, `016` (data pribadi — jangan disalin ke dokumen/issue).
