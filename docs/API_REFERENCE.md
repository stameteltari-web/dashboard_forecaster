# API Reference

Base path: `/api`. Semua router di-mount di `server/index.js`. Diekstrak dari definisi `router.<method>()` di `server/routes/*.js` pada 2026-12-10.

**Legenda Auth**: `—` publik · `Auth` = `requireAuth` (cookie JWT `token`) · `Admin` = `requireRole('admin')` · `Adm/Sup` = `requireRole('superadmin','admin')` · `Super` = `requireRole('superadmin')` · `Secret` = shared secret webhook n8n. `requireRole` selalu meloloskan `superadmin`.

## Konvensi umum
- Response JSON; error berbentuk `{ status: 'error', error: '...' }` atau `{ error: '...' }` (tidak seragam).
- Method non-GET dengan cookie `token` wajib header `X-CSRF-Token` = cookie `csrfToken` (kecuali path pengecualian, lihat [AUTHORIZATION_MATRIX.md](AUTHORIZATION_MATRIX.md)).
- Rate limit: `/api/*` 1000 req/15 menit; `/api/auth/login` 10/15 menit; `/api/ai` 5/menit.
- Body limit: 1 MB default; `/api/pdf` 10 MB; `/api/flight-doc` 25 MB.
- Client wrapper: `client/src/api/client.js` (nama fungsi di kolom terakhir bila relevan).

## Auth & profil
| Method | Path | Auth | Keterangan |
|---|---|---|---|
| POST | `/auth/login` | — | Set cookie `token` (HttpOnly, 24 jam) & `csrfToken` |
| POST | `/auth/logout` | — | Hapus cookie |
| GET | `/auth/me` | cookie | Profil terbaru dari DB + csrfToken |
| GET | `/auth/forecasters` | — | Daftar akun operasional untuk dropdown login |
| GET/PUT | `/profile` | Auth | Profil sendiri; PUT hanya mengubah field yang dikirim (sejak 2026-12-31); ganti password memverifikasi password lama |
| GET | `/profile/activity?page=` | Auth | Aksi akun sendiri, 20 per halaman: `{ items[{ id, label, at }], page, hasMore }`. `api.getMyActivity` |
| POST | `/profile/avatar`, `/profile/ttd` | Auth | Upload gambar (multer) |

## Pengguna & forecaster
| Method | Path | Auth |
|---|---|---|
| GET/POST | `/users` | Adm/Sup |
| PUT/DELETE | `/users/:id` | Adm/Sup (admin hanya hapus forecaster; akun superadmin hanya oleh superadmin, 403) |
| GET | `/forecasters` | Auth (memuat NIP & TTD; sejak 2026-12-23) |
| PUT/DELETE | `/forecasters/:id` | Admin |
| POST | `/forecasters/:id/ttd` | Admin |

## Panel admin (2026-12-23)
| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/admin/summary` | Admin | `{ generatedAt, actions[{ id: swaps/sosmed/ttd, count (null = gagal dihitung) }], health[{ id, label, state: ok/warn/error, text, at? }], schedules[2]{month,year,status}, accounts{total,never,active7,admins}, activity[8] }`. Bagian yang gagal dihitung bernilai `null`. `api.getAdminSummary` |
| GET | `/admin/audit-logs` | Admin | Query `q`, `group` (akun/jadwal/produk/konten/sistem), `from`, `to` (YYYY-MM-DD, hari WITA), `page`, `pageSize` (≤ 100, default 25). Respons `{ items[{ id, name, username, action, label, details, ip, createdAt }], total, page, pageSize, groups[] }`. `api.getAuditLogs` |

## Produk
| Method | Path | Auth | Tabel |
|---|---|---|---|
| POST | `/daily/save` | Auth | `database_harian` |
| GET | `/daily/recall?tglId=` | — | 〃 |
| POST | `/weekly/save` | Auth | `database_prospek` |
| GET | `/weekly/recall?tglId=` | — | 〃 |
| GET | `/weekly/previous?before=YYYY-MM-DD` | Auth | 〃 — hanya baca. Prospek terakhir dengan `tgl_id < before`: `{ exists, data: { tglId, forecaster, weatherData|null } }` (`raw_json.weatherData`; `null` untuk data lama). Untuk Input Cepat Mingguan. `api.getPreviousWeekly` |
| GET | `/daily/recent`, `/weekly/recent`, `/bandara/recent` (`?exclude=YYYY-MM-DD`) | Auth | Hanya baca. Poin narasi dari N input terakhir (N = `productSettings.<harian/mingguan/bandara>.recentInputCount`, 0–3, default 3), tanggal `exclude` dilewati. Respons `{ count, items: [{ tglId, forecaster, fields: { <field>: [html] } }] }`; poin yang sama hanya muncul di input paling baru. Field: Harian `dinamika`, `himbauan`; Mingguan `musim`, `regional`, `kelembaban`, `sigWeather`, `peringatan`; Bandara `peringatan`. `api.getRecentInputs` |
| POST | `/bandara/save` | Auth | `database_bandara` |
| GET | `/bandara/recall?tglId=` | — | 〃 |
| POST | `/bandara/preview-infographic` | Auth | Render slide infografis aktif dari payload form (sama dengan `/save`) **tanpa menyimpan**; `groupId` & `theme` opsional; mengembalikan `{ slides, group, theme, themeSupported }`. `api.previewBandaraInfographic` |
| GET | `/bandara/latest` | Auth | 〃 — baris terbaru (`ORDER BY tgl_id DESC LIMIT 1`), bentuk respons sama dengan `/recall`; hanya baca. `api.getLatestBandara` |
| GET | `/aerodrome/default-verifikator` | Auth (memuat NIP & TTD) | `admin_users` |
| GET | `/aerodrome/list`, `/aerodrome/next-seq`, `/aerodrome/:id/pdf` (PDF dibuat ulang bila file hilang) | — | `database_aerodrome_warnings` |
| POST | `/aerodrome/save`, `/aerodrome/:id/generate-pdf`, `/aerodrome/:id/end` | Auth | 〃 |
| DELETE | `/aerodrome/:id` | Auth | 〃 |
| GET | `/flight-doc/defaults`, `/flight-doc/recall`, `/flight-doc/:docKey/pdf`, `/flight-doc/:docKey/docx` | Auth | `database_flight_doc` |
| PUT | `/flight-doc/defaults` | Admin | `flight_doc_settings` |
| POST | `/flight-doc/save`, `fetch-taf-metar`, `fetch-sigmet`, `upload-asset`, `fetch-assets`, `preview-puppeteer`, `generate-pdf`, `generate-docx` | Auth | 〃 |
| GET | `/nowcasting`, `/nowcasting/:id`, `/nowcasting/map-data` | — | `database_nowcasting` |
| POST/PUT/DELETE | `/nowcasting`, `/nowcasting/:id` | Auth | 〃 |
| POST | `/nowcasting/upload-map` | Auth + `requireRole([...])` ⚠️ | file peta |
| PUT | `/nowcasting/map-config` | Auth + `requireRole([...])` ⚠️ | file peta |

⚠️ `requireRole(['admin','superadmin','forecaster'])` dipanggil dengan **array** sebagai satu argumen, sehingga `allowedRoles.includes('admin')` selalu false → efektif **hanya superadmin** yang lolos **[FAKTA]** (`middleware/requireRole.js` memakai rest parameter).

## QC, PDF, sosmed
| Method | Path | Auth | Keterangan |
|---|---|---|---|
| POST | `/qc/approve` | Auth | Set `QC PASS` (`type`: harian/mingguan/bandara/aerodrome/flight/nowcasting) |
| POST | `/qc/update` | Auth | Set status QC bebas (nilai valid) |
| POST | `/pdf/generate`, `/pdf/generate-mingguan` | Auth | PDF via Google Apps Script |
| POST | `/pdf/generate-puppeteer`, `/pdf/generate-mingguan-puppeteer` | Auth | PDF via Puppeteer (async job) |
| POST | `/pdf/preview-harian-puppeteer`, `/pdf/preview-mingguan-puppeteer` | Auth | PNG preview + watermark QC |
| POST | `/pdf/convert-png` | Auth | PDF → PNG (poppler) |
| GET | `/pdf/job/:jobId` | — | Status job |
| POST | `/sosmed/publish` | Auth | **Alur baru** (2026-12-13). Body `{ type, tglId, groupId?, theme? }`; untuk `type: 'lewotobi'` wajib `recordId` (id terbitan PD; Normal → 400, sebelum migration 038 → 409) (`groupId` = grup infografis yang dikirim, kosong = bawaan; tidak aktif → 400; `theme` = mode warna `biru`/`putih` untuk slide yang mendukung) (harian/mingguan/bandara, harus QC PASS). Membuat caption (AI → manual acak), set `Sending`, lalu di background render PNG → R2/uploads → POST ke webhook n8n `{ produk, produk_label, tanggal, links[], caption, caption_source }`; status dari response n8n (maks. 90 detik): `Terkirim` / `ERROR` / `Belum Dikonfirmasi`. Respons: `caption`, `captionSource`. `api.publishSosmed` |
| POST | `/sosmed/publish-callback` | Token per kirim (`token`/header `x-callback-token` = `callback_token` dari payload publish; HMAC, 24 jam) | Dipanggil n8n: `{ send_id, token, status: Terkirim/ERROR, pesan }` → set `status_sosmed`. 401 token salah, 400 status tidak dikenal, 409 pengiriman lama. Dikecualikan dari CSRF. Dicatat `sosmed.callback` |
| GET | `/sosmed/caption-keys` | Admin | Key `{{...}}` per produk + caption contoh bawaan |
| POST | `/sosmed/caption-preview` | Admin | `{ type, template }` → template diisi data terbaru produk (tanpa AI) |
| POST | `/sosmed/send`, `/sosmed/status`, `/sosmed/resume`, `/sosmed/whatsapp` | Auth | Integrasi n8n. `/send` menambah `infographic_images` (URL publik R2/uploads) bila ada slide infografis aktif |
| GET | `/sosmed/config/:type` | — | |
| POST | `/sosmed/config/:type` | Admin | |
| POST | `/sosmed/callback`, `/sosmed/finalize` | Secret (`x-webhook-secret` atau body `key` = `N8N_SECRET_KEY`) | Dipanggil n8n |
| POST | `/webhook/callback` | body `key` = `N8N_SECRET_KEY` | Legacy: update `status_sosmed` harian |

## Dashboard & konten
| Method | Path | Auth |
|---|---|---|
| GET | `/dashboard` | — (arsip terpadu semua produk; dipakai tile produksi — bentuk tidak diubah) |
| GET | `/dashboard/production-status` | Auth, hanya baca. Kartu "Prioritas & Status Produk" untuk produk di `visibleIds`: `{ generatedAt, today, cards[{ id, label, type, target, targetLabel, stage, stageLabel, severity (danger/warn/info/ok/off), steps[{key,label,state}], alerts[], info[], primaryAction{key,label}, rowRef{type,tglId,recordId?}|null, meta{slots[], forecaster, statusQC, statusSosmed,…} }], others[], summary{action,progress,done} }`. Adapter: harian, mingguan, bandara, aerodrome, flight, database-taf (kartu "TAF Hari Ini": slot berisi `state` valid/warning/error/unassigned/missing/window/upcoming, `errors`, `warnings`; kartu boleh berisi `menu[{label, params}]` dan `urgent: true` — kartu urgent diurutkan paling depan), database-metar. `api.getProductionStatus` |
| GET | `/dashboard/production-status?view=observer` | Auth, hanya baca. Kartu papan Observer (`database-metar`, `database-met-report`, `metar-doc`, `me45-get`), bentuk sama ditambah `meta.timeline[{ time, state, label }]` dan `meta.unit`. Tombol membawa `params { to, state }`. Papan Forecaster mendapat kartu `get-wxrev` bila dicentang. `api.getProductionStatus('observer')` |
| GET | `/dashboard/observer/summary` | Auth, hanya baca. `{ kondisi, rekap }`; `rekap` null bila tidak ada dinas. `api.getObserverSummary` |
| GET | `/dashboard/observer/log?date=` | Auth, hanya baca. Tanggal UTC, 400 bila tidak valid. `{ metReportReady, items[] }`. `api.getObserverLog` |
| GET | `/dashboard/archive` | Auth. Arsip terpaginasi. Query: `type`, `q`, `from`, `to` (YYYY-MM-DD), `createdBy`, `editedBy` (id akun), `forecaster`, `qc`, `doc`, `sort` (`tgl_desc`/`tgl_asc`/`edited_desc`/`edited_asc`), `page`, `pageSize` (≤ 100). Respons `{ items, total, page, pageSize, counts{Semua,…}, users[{id,name}], forecasters[], historyEnabled }`. Item berbentuk sama dengan `/dashboard` + `recordKey`, `typeLabel`, `summaryFull`, `docStatus`, `canPublish` (boleh dikirim ke sosmed), `expired` (masa berlaku Lewotobi lewat), `createdBy{name,at,legacy}`, `lastEdited{name,at}|null`. `api.getArchive` |
| GET | `/dashboard/archive/export.csv` | Auth. Filter sama, maks. 5.000 baris, CSV UTF-8 BOM pemisah `;`. Dicatat `archive.export`. `api.exportArchiveCsv` |
| GET | `/dashboard/archive/:type/:key/history` | Auth. `{ activities[], versions[{versionNo,isLatest,hasSnapshot,…}], historyEnabled }`. `key` = tgl (Harian/Mingguan/Bandara) atau id. `api.getArchiveHistory` |
| GET | `/dashboard/archive/:type/:key/versions/:versionNo` | Auth. Snapshot isi satu versi (read-only). `api.getArchiveVersion` |
| POST | `/dashboard/archive/:type/:key/activity` | Auth + CSRF. `{ activity: 'download', format: pdf/png/zip/docx }` — catat unduhan yang tidak lewat endpoint ber-login (PDF Aerodrome/Flight). `api.logArchiveActivity` |
| GET | `/dashboard/infographic-groups?type=` | Auth. Grup infografis aktif untuk pemilih: `{ ready, groups[{ id, name, kind, isDefault, baseName, activeCount }], defaultId }` (`ready: false` sebelum migration 035). `api.getActiveInfographicGroups` |
| POST | `/dashboard/render-infographic` | Auth (`groupId` & `theme` (`biru`/`putih`, bawaan biru) opsional, juga untuk `infographic-png` & `infographic-zip`; mengembalikan `slides`, `missingImages`, `phenomenonImages[{ id, label, src, uploaded }]`, `tglId`, `group`, `theme`, `themeSupported`; slide kosong dilewati) |
| POST | `/dashboard/infographic-image` | Auth (multipart `type`, `tglId`, `phenomenonId`, `image` ≤2 MB PNG/JPG/WEBP; upload manual gambar fenomena) |
| DELETE | `/dashboard/infographic-image?type=&tglId=&phenomenonId=` | Auth. Hapus gambar fenomena yang diunggah; 404 bila tidak ada. Dicatat `infographic.image_delete`. `api.deletePhenomenonImage` |
| GET | `/dashboard/infographic-image/sources?type=&phenomenonId=` | Auth. Gambar dari sumber resmi: `{ items[{ id, kunci, label, sumber, waktu }], catatan }`; `catatan` menyebut sumber yang gagal. `api.getPhenomenonSources` |
| GET | `/dashboard/infographic-image/source?type=&phenomenonId=&id=` | Auth. Isi satu gambar sumber, tidak disimpan. `id` harus ada di daftar sumber (URL tidak diterima), selain itu 404. `api.getPhenomenonSourceImage` |
| POST | `/dashboard/infographic-zip` | Auth (`type`, `tglId`/`recordId`; semua slide tidak kosong → ZIP berisi `NN-<slide>.png`) |
| POST | `/dashboard/infographic-png` | Auth (`type`, `tglId`/`recordId`, `slideId`; slide dirender ulang di server lalu dipotret Puppeteer → `image/png` 1080×1350) |
| DELETE | `/dashboard/:type/:tglId` | Super (hapus record + file PDF/PNG). Aerodrome, flight, lewotobi, nowcasting: parameter = `id` record (selain angka → 400); lainnya = tanggal |
| GET | `/dashboard-products` | — |
| GET | `/dashboard-products/katim-forecaster` | Auth (memuat NIP & TTD) |
| POST | `/dashboard-products` | Admin (`productSettings.<harian/mingguan>.phenomenonRules` divalidasi server; `null` = kembali ke bawaan) |
| GET | `/dashboard-products/phenomenon-rules/:formId` | Admin. Aturan deteksi gambar fenomena infografis `{ rules, defaults, custom }`; 404 untuk form tanpa gambar fenomena. Rule: `{ id, label, keywords[], excludeKeywords[], image{asset}|{url}, enabled }`. `api.getPhenomenonRules` |
| GET/PUT | `/dashboard-products/ejs-template/:filename` | Admin |
| POST | `/dashboard-products/ejs-preview` | Admin |
| GET | `/logbook` | — (24 jam terakhir) |
| POST | `/logbook` | Auth |
| GET | `/quicklinks` | — |
| POST/PUT/DELETE | `/quicklinks[/:id]` | Admin |
| GET | `/ticker` | — |
| GET | `/ticker/personal` | Auth |
| GET | `/ticker/admin`; POST `/ticker`; PATCH `/ticker/:id/toggle`; DELETE `/ticker/:id` | Admin |
| GET | `/display/settings` | — |
| POST | `/display/settings` | Admin |
| GET | `/assets` | — |
| POST | `/assets` | Auth (komentar kode menyebut "Admin only", tetapi tidak ada `requireRole`) |
| GET | `/assets/proxy?url=` | — (host dibatasi `ASSET_PROXY_ALLOWED_HOSTS`, ukuran `ASSET_PROXY_MAX_BYTES` (default 5 MB), cache di `uploads/atmos_cache`). Unduh dengan `fetch` bawaan Node (sejak 2026-12-17; Cloudflare `dataweb.bmkg.go.id` menolak axios). Galat: 400 allowlist/bukan gambar, 413 melebihi batas ukuran, 502 sumber menolak/redirect, 504 timeout; file cache lama tetap disajikan bila unduh gagal |
| POST | `/ai/analyze` | Auth (Gemini, rate limit 5/menit) |
| GET | `/templates` | — |
| GET/POST/PUT/DELETE | `/templates/all`, `/templates[/:id]` | Auth |
| GET | `/auto-format` | — |
| POST/PUT/DELETE | `/auto-format[/:id]` | Auth |
| GET | `/sop` | — (personalisasi bila ada cookie valid) |
| GET/POST/PUT/DELETE | `/sop/all`, `/sop[/:id]` | Auth |
| * | `/infographics/*` (forms, slides CRUD + `group_id`, reorder, preview + `eventGroupId`/`slideId`) | Admin (router-level) |
| GET | `/infographics/slides/:id` | Admin. `{ data (termasuk `content_rev`), form, testData{ekstrem,kosong}, versionsReady }`. `api.getInfographicSlide` |
| PUT | `/infographics/slides/:id` | Admin. Tambahan sejak 2026-12-24: `base_rev` (nilai `content_rev` saat dibuka; beda → 409), `source` (`visual`/`kode`). Isi yang berubah dicatat di riwayat |
| POST | `/infographics/forms/:formId/slides` | Admin. `starter`: `biru`/`putih`/`kosong` = kerangka awal |
| POST | `/infographics/preview` | Admin. Menerima `theme` (`biru`/`putih`). Body `/api/infographics` maks. 5 MB |
| GET | `/infographics/slides/:id/versions[/:versionId]` | Admin. Daftar versi / isi satu versi |
| POST | `/infographics/slides/:id/versions/:versionId/restore` | Admin. Pulihkan versi (dicatat sebagai versi baru). 409 sebelum migration 036 |
| GET/POST | `/infographics/images` | Admin. Pustaka gambar / unggah (multipart `image` ≤ 4 MB PNG/JPG/WEBP) |
| GET/DELETE | `/infographics/images/:name` | Admin. Ambil / hapus (409 bila masih dipakai) |
| GET/POST | `/infographics/forms/:formId/groups` | Admin. Daftar grup (`isActive`, `activeCount`, `background`) / buat `{ name, kind: normal\|event, baseGroupId? }`. 409 sebelum migration 035 |
| PUT/DELETE | `/infographics/groups/:id` | Admin. Ubah `{ name?, isDefault?, eventEnabled?, baseGroupId?, overlay{color,opacity}? }` / hapus (bawaan & grup berisi ditolak) |
| POST/DELETE | `/infographics/groups/:id/background` | Admin. Unggah (multipart `image` ≤ 4 MB PNG/JPG/WEBP, `slideId` opsional = latar khusus halaman) / hapus (`?slideId=`) latar grup event |
| GET | `/infographics/groups/:id/background-image?slideId=` | Admin. Gambar latar (thumbnail admin) |
| GET/POST/PUT/DELETE | `/webhooks_admin[/:id]`; GET `/webhooks_admin/defaults` (alamat bawaan Kirim Met Report ke WA) | Super |

## Info Cuaca Lewotobi (2026-12-18)
Semua endpoint `Auth`. Sebelum migration 034, endpoint baca mengembalikan `ready: false`, endpoint tulis 409 dengan pesan migration. Body limit 10 MB.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/lewotobi/options` | `{ ready, settings{kecamatanGroups, nearest, normalDefault, rekomendasiNormal, rekomendasiPd}, intensitas[], keterangan[], dampak[], arah[], kecepatan[] }`. `api.getLewotobiOptions` |
| GET | `/lewotobi/list?tgl=YYYY-MM-DD` | Terbitan pada tanggal itu `{ ready, items[] }`. `api.listLewotobi` |
| GET | `/lewotobi/latest` | Terbitan terakhir (untuk Pemutakhiran) `{ ready, item|null }`. `api.getLatestLewotobi` |
| GET | `/lewotobi/:id` | `{ item{ id, tglId, jamMulai, durasiJam, tglBerakhir, jamBerakhir, mode, input, narasi, dampak, rekomendasi[], radarUrl, baseUrl, forecaster, statusQC, pdfUrl } }` (`baseUrl` = layer bawah peta, `input.map` = state peta). `api.getLewotobi` |
| POST | `/lewotobi/preview` | Payload form → `{ image }` (PNG data URL halaman PDF), tanpa simpan. `api.previewLewotobi` |
| POST | `/lewotobi/save` | `{ id?, tglId, jamMulai 'HH.MM', durasiJam 1–3, mode NORMAL/PD, forecaster, narasi, dampak, rekomendasi[], input{…, kecamatanLevel?{ "<kecamatan>": WASPADA/SIAGA/AWAS }, map{view, base, tampilan: upload/overlay/bawaan, fillOpacity, showMap, showLabels, annotations[≤20]}}, radarImage? (gambar komposisi), baseImage? (layer bawah baru, ≤ 4 MB), keepBase? }` → insert/update `QC PASS`, simpan radar & buat PDF. Respons `{ item, pdfError? }`. Dicatat `lewotobi.save` + riwayat arsip. `api.saveLewotobi` |
| GET | `/lewotobi/:id/pdf` | Unduh PDF (dibuat ulang bila hilang). `api.downloadLewotobiPdf` |
| GET | `/lewotobi/map` | Batas wilayah untuk peta: `{ bbox, volcano, kabupaten (FeatureCollection, kab/kota sekitar ± 1,5°; `detail` = ditampilkan kecamatannya), kecamatan (hanya kabupaten `mapKecamatanKab`; `formName` = ejaan di daftar form), kabupatenNtt[], attribution }`. `api.getLewotobiMap` |
| DELETE | `/lewotobi/:id` | Hapus record + PDF + gambar peta + layer bawah. Dicatat `lewotobi.delete`. `api.deleteLewotobi` |

## Data peta (2026-12-18)
| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/geo` | Auth | Daftar layer `{ layers[], source }` |
| GET | `/geo/:layer` | Auth | GeoJSON apa adanya (`application/geo+json`, cache 1 hari). Layer: `ntt_kabkota` (22), `ntt_kecamatan` (307). Atribut `adm2_pcode`, `adm2_name`, `adm3_pcode`, `adm3_name`. Sumber BPS (HDX COD-AB), CC BY-IGO. Layer lain → 404. `api.getGeoLayer` |

## Alarm produk (2026-12-30)
| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/alarms` | Auth | `{ serverNow, items[{ key, product, label, detail, startAt, endAt, link{path,state?} }] }`: alarm yang sedang berbunyi atau mulai dalam 5 menit. Hanya baca. `api.getAlarms` |
| GET/PUT | `/alarms/sound` | Auth | Bunyi alarm akun sendiri: `{ bunyi: standar/digital/bel/lembut/sirene/sendiri, volume: 30–100, nama? }`. Respons `{ ready, sound, clip }` (`clip` = versi file unggahan atau null); `ready: false` = migration 040 belum dijalankan, tidak tersimpan di server. `api.getAlarmSound`, `api.saveAlarmSound` |
| GET/PUT | `/alarms/sound/file` | Auth | File bunyi milik akun sendiri. PUT body `audio/wav` (PCM 16-bit mono 22.050 Hz, 0,5–10 detik; lebih besar → 413). `api.getAlarmClip`, `api.uploadAlarmClip` |
| GET/PUT | `/alarms/settings` | Admin | `{ harian/mingguan/bandara: { jam: 'JJ:MM' atau '' }, taf/flight: { enabled, menit 0–60 }, lewotobi: { enabled } }`, disimpan di `data_dashboard_products.json` (`alarms`). Dicatat `dashboard.alarm.update`. `api.getAlarmSettings`, `api.saveAlarmSettings` |

## Pembaruan langsung & GTS (2026-12-28)
| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/realtime/stream?cid=` | Auth | `text/event-stream`. Event `hello` `{ presence[], recent[] }`, `presence` `[{ cid, userId, name, form, kunci, label, since }]`, `change` `{ id, at, topic: produk/taf/metar/konten/jadwal, form?, kunci?, activity?, cid, by{id,name} }`. Ditutup saat sesi login habis. `utils/realtime.js` |
| POST | `/realtime/editing` | Auth | `{ cid, form, kunci, label }`, atau `form: null` bila selesai; diulang tiap 60 detik, kedaluwarsa 150 detik. `api.setEditing` |
| POST | `/taf-validator/send-gts` | Auth | `{ sandi, icao, jenis, bbb, allowErrors?, force? }`; buletin dirangkai server. `api.sendTafGts` |
| POST | `/metar-validator/send-gts` | Auth | `{ sandi, bbb? (CCx/RRx), allowErrors?, force? }`; buletin dirangkai server. 400 bila tanpa heading, pengamatan > 24 jam lalu, atau > 30 menit lagi. `api.sendMetarGts` |
| POST | `/aerodrome/:id/send-gts` | Auth | `{ force? }`; memakai sandi tersimpan. `api.sendAerodromeGts` |

Respons kirim GTS: `{ status: success/error/unknown, message, buletin, sentAt }`. 409 `code: SUDAH_DIKIRIM` (+ `last`) atau `ADA_GALAT`; 409 tanpa `code` bila webhook belum diatur. Dicatat `taf.gts_send` / `metar.gts_send` / `aerodrome.gts_send`. `GET /aerodrome/list` menambah `gts { status, at }` per item.

Payload ke n8n: `{ send_id, produk: taf/metar/aerodrome, jenis, icao, heading, ttaaii, waktu, bbb, sandi, buletin, pengirim, dikirim_pada }` (`buletin` = heading + baris baru + sandi).

Request non-GET dari client membawa header `X-Client-Id` (pengenal tab).

## Jadwal & tukar shift
| Method | Path | Auth |
|---|---|---|
| GET | `/schedules/shift-codes` | Auth |
| PUT | `/schedules/shift-codes/:code/sops` | Adm/Sup |
| GET/POST | `/schedules/monthly` | Adm/Sup |
| POST | `/schedules/monthly/:id/apply-team-defaults`, `/publish`, `/archive`, `/ocr-parse` | Adm/Sup |
| PUT | `/schedules/team-leaders`, `/monthly/:id/divisions`, `/user-division`, `/cell`, `/range`, `/bulk-import` | Adm/Sup |
| PATCH | `/schedules/monthly/:id/metadata` | Adm/Sup |
| DELETE | `/schedules/monthly/:id` | Adm/Sup |
| GET | `/schedules/archives`, `/schedules/monthly/:id/pdf`, `/schedules/my`, `/schedules/my/today-sop` | Auth |
| GET | `/shift-swaps`, `/shift-swaps/:id/logs` | Auth (admin melihat semua) |
| POST | `/shift-swaps`, `/:id/peer-respond`, `/:id/cancel` | Auth |
| POST | `/shift-swaps/:id/admin-respond` | Adm/Sup |

Catatan shift ke-2 (migration 033): `GET /schedules/monthly` → tiap row punya `cells2 { 'YYYY-MM-DD': kode }` selain `cells`. `PUT /cell` dengan `{ user_id, duty_date, shift_code_2 }` hanya mengubah shift ke-2 (`null` = hapus; 400 bila shift utama kosong/non-dinas atau sebelum migration). `PUT /bulk-import`: sel boleh string kode atau `{ code, code2 }`; respons tambah `doubleCount`. `GET /my` & `/my/today-sop` menyertakan `shift_code_2`; today-sop menambah `activeEntry.active_code` dan `shift_label` (`OP/OS`).

## TAF / METAR / verifikasi (belum di-commit)
Kualitas sandi (2026-12-24): tiap item `GET /taf-db` dan `GET /metar-db` memuat `quality { score, errors, warnings, issues[{ level, rule, ref, message }] }` (null untuk NIL/CNL; skor METAR dari METAR Validator). `GET /taf-verification/performance` menambah `qualitySummary[{ forecaster, tafCount, score, cleanCount, errors, warnings, topIssue{rule,label,count}|null }]` dan `monthlyTrend[].kualitas`.

| Method | Path | Auth |
|---|---|---|
| POST | `/taf-db/webhook`, `/metar-db/webhook` | Secret opsional (`key`/`x-n8n-key` vs `database_webhook_settings.n8n_secret_key` atau `N8N_SECRET_KEY`; **dilewati bila keduanya kosong**) |
| GET/POST | `/taf-db`, `/metar-db` | Auth |
| POST | `/taf-db/sync`, `/metar-db/sync`, `/metar-db/assign-bulk` | Auth |
| POST | `/taf-db/import-csv`, `/metar-db/import-csv` | Admin. Body `{ csv, fileName }` (isi file CSV ekspor GTS, body maks. 5 MB). `api.importTafCsv` / `api.importMetarCsv` |
| PATCH | `/taf-db/:id/assign`, `/metar-db/:id/assign` | Auth (re-assign hanya admin) |
| DELETE | `/taf-db/:id`, `/metar-db/:id` | Auth |
| GET | `/metar-db/quality` | Auth, hanya baca. Query `year`, `month` (YYYY-MM), `observer` (nama; hanya memengaruhi `trend`). Respons `{ year, month, summary[{ name, count, score, cleanCount, errors, warnings, topIssue }], trend[12]{ score, count } }`, versi terakhir saja, tanpa METAR AUTO. `api.getMetarQuality` |
| POST | `/taf-verification/run` | Auth |
| GET | `/taf-verification/results`, `/taf-verification/report-pdf?date=` | Auth |
| GET | `/taf-verification/report-check?date=` | Auth. Cek sebelum cetak: `{ total, running[{ tafKey, jam, forecaster, statusLabel }] }` (TAF < 12 jam). `api.checkTafReport` |
| POST | `/taf-verification/ai-summary` | Auth, rate limit AI 5/menit. Body `{ recap, period }` (5 tabel rekap yang tampil). Gemini → cadangan ringkasan sistem. Respons `{ summary, source: ai/system, aiError }`. Dicatat `taf.recap_summary`. `api.summarizeTafRecap` |
| GET | `/taf-verification/performance` | — |
| POST | `/taf-validator/validate` | Auth, hanya baca. Body `{ sandi, icao?, jenis?: TAF/AMD/COR, refDate?: YYYY-MM-DD (acuan bulan untuk cek TAF terdahulu) }` (sandi maks. 2.000 karakter). Respons `{ issues[{level: error/warning/info, rule, ref, message, tokens[], suggestion?}], passed[], summary, tokens[{i,text,start,end,role,level}], parsed{jenis,icao,nil,cnl,issueIso,startIso,endIso,slot{tanggal,jam},header}, groups[], normalized, translation, bulletin{heading,ttaaii,time,bbb,suggestedBbb,text}, context{metar, slotTaf, previousSlotTaf} }`. Konteks METAR/TAF dari DB hanya untuk WATT. `api.validateTaf` |
| POST | `/taf-validator/sync-metar` | Auth. Body `{ icao? }` (bawaan `WATT`). `WATA`: METAR hanya masuk memori server, tidak ke database (`insertedCount` 0); bandara tanpa sumber METAR → 400. Webhook n8n lengkap menerima POST `{ start, end, icao }`. Respons `/validate` memuat `context.metarSource` (`database`/`langsung`/`tidak_ada`/null). Untuk WATT: ambil METAR dari webhook n8n ke Data METAR (sama dengan `/metar-db/sync`, log `metar_sync_logs` MANUAL, `triggered_by` "TAF Validator · <nama>"), dibatasi sekali per 45 detik per bandara untuk semua pengguna (dalam jeda itu hasil terakhir dipakai, `reused: true`). Respons `{ status, reused, insertedCount, updatedCount, syncedAt, latest{sandi, observedAt} }`; 502 bila n8n gagal. Respons `/validate` kini menyertakan `context.metarExpectedIso` (METAR jam penuh terakhir yang seharusnya ada) dan `context.metarStale`. `api.syncTafValidatorMetar` |
| POST | `/metar-validator/validate` | Auth, hanya baca. Body `{ sandi, refDate? }` (maks. 2.000 karakter). Respons `{ issues[{level, rule, ref, message, tokens[], suggestion?{appendEq}|{edits[{start,end,text}]}}], passed[], summary, tokens[], parsed{jenis,cor,auto,nil,icao,obsIso}, trend[], normalized, translation, bulletin{heading,ttaaii,time,bbb,text}|null, context{previous{sandi,observedAt,reasons[]}, sameTime, expectedIso, stale} }`. Pembanding dari DB hanya untuk WATT. `api.validateMetar` |
| POST | `/metar-doc/list` | Auth. Body `{ start, end (YYYY-MM-DDTHH:mm UTC, maks. 31 hari), observerId }`. Melengkapi Data METAR dari n8n bila perlu. Respons `{ observer{id,name,hasTtd}, rows[{ id, type, sandi, slotIso, receivedIso|null, observer|null, owner: self/none/other }], added, missing[], warning|null }`; 409 sebelum migration 037. `api.getMetarDocList` |
| POST | `/metar-doc/pdf` | Auth. Body sama + `{ ids[], via, useTtd }` → PDF. Meng-assign baris yang belum punya observer; 409 bila daftar berubah atau ada milik observer lain. Dicatat `metar.document`. `api.downloadMetarDocPdf` |
| POST | `/me45` | Auth, tidak menyimpan. Body `{ date: YYYY-MM-DD (UTC), from?, to? (jam 0–23), refresh? }`. Data tersimpan per jam di memori; n8n hanya diminta mulai jam pertama yang kosong, atau seluruh rentang bila `refresh: true`. Respons `{ date, from, to, columns[{key,label}], extraColumns[], rows[{ gmt, status: ok/missing/pending, cells{}, notes[], sandi }], otherDates[], fetchedFrom (jam|null), added[], warning?, fetchedAt }`; jeda minimal 30 detik ke n8n; 502 bila n8n gagal dan belum ada data tersimpan. `api.getMe45` |
| POST | `/me45/excel` | Auth. Body sama → `.xlsx` dari data yang tersimpan; 404 bila tidak ada data. `api.downloadMe45Excel` |
| GET | `/wxrev` | Auth. Ambil WXREV NTT dari webhook n8n, hasil dipakai bersama selama 30 detik, atau sampai 00.00 WITA bila sudah lengkap; tidak menyimpan. Respons `{ title, date, text, fetchedAt, complete, old, resetAt, items[{ wmo, name|null, area|null, status: ok/invalid/missing, sandi|null }] }`; 502 bila n8n gagal. `api.getWxrev` |
| GET | `/met-report/recent` | Auth, hanya baca. 6 METAR/SPECI WATT terakhir: `{ items[{sandi, observedAt}], expectedIso, stale }`. `api.getMetReportRecent` |
| POST | `/met-report/draft` | Auth, tidak menyimpan. Body `{ sandi, refIso? (acuan bulan) }` (maks. 2.000 karakter). Respons `{ fields{jenis, cor, icao, lokasi, tanggal, jam, wind, vis, rvr, weather, cloud, temp, rmk, trend}|null, qnh, observedAt, notes[], errorCount }`. `api.draftMetReport` |
| GET | `/met-report/saved?from=&to=` | Auth. Tanggal UTC, maks. 31 hari. `{ ready, items[{ id, observedAt, fields, observer{id,name}, createdById, createdBy, updatedBy, updatedAt, waStatus, waSentAt }] }`; `ready: false` sebelum migration 041. `api.getSavedMetReports` |
| POST | `/met-report/saved` | Auth. Body `{ fields, observerId?, force? }` → `{ result: created/updated/unchanged, item }`. 409 `code: SUDAH_ADA` bila akan mengganti laporan petugas lain atau COR. Dicatat `met_report.save`. `api.saveMetReport` |
| POST | `/met-report/saved/pdf` | Auth. Body `{ ids[] (maks. 200), useTtd? }` → PDF A4 mendatar, 2 laporan per halaman. Dicatat `met_report.document`. `api.downloadSavedMetReportPdf` |
| DELETE | `/met-report/saved/:id` | Auth; observer, pembuat, atau admin (403). Dicatat `met_report.delete`. `api.deleteMetReport` |
| POST | `/met-report/send-wa` | Auth. Body `{ text, force?, reportId? (laporan tersimpan yang status WA-nya dicatat) }` (diawali MET REPORT/SPECIAL REPORT, maks. 2.000 karakter). Ke n8n: `{ send_id, produk: 'met-report', jenis, text, pengirim, dikirim_pada }`. Respons `{ status: success/error/unknown, message, sentAt }`; 409 `SUDAH_DIKIRIM` (+ `last`). Dicatat `met_report.wa_send`. `api.sendMetReportWa` |
| POST | `/met-report/preview` | Auth, tidak menyimpan. Body `{ fields{jenis, cor, icao, tanggal, jam, wind, windMax, windMin, windVar, vis, rvr, weather, cloud, t, dp, qnh, qnhInch, qfe, qfeInch, suppl, trend, issue}, observerId?, useTtd? }` → `{ html, fileName }`. Kolom terlalu panjang → 400. `api.previewMetReportDoc` |
| POST | `/met-report/pdf` | Auth. Body sama → `application/pdf` (berkas sementara langsung dihapus). `api.downloadMetReportPdf` |
| GET | `/taf-validator/aerodromes` | Auth. Daftar bandara Lampiran 22 SOP (ICAO, nama, heading, validitas). `api.getTafAerodromes` |
| GET/PUT | `/database-webhooks-admin` | Admin |
| POST | `/database-webhooks-admin/test-metar`, `/test-taf` | Admin |

## Prakicu Verifikator (2026-12-25)
Semua endpoint `Auth`. Sebelum migration 039, `options` mengembalikan `ready: false` dan lainnya 409. **Kelola** = admin, superadmin, atau `KETUA_TIM_FCT` (selain itu 403). `month` = `YYYY-MM`.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/prakicu/options` | `{ ready, canManage, today, wilayah[22]{id,nama,singkat,lokasi}, periode[], cuaca[] }`. `api.getPrakicuOptions` |
| GET | `/prakicu/verifikasi?month=` | `{ total, forecaster[], wilayah[], harian[{tgl,forecaster,a,b,c,d,pc,hasil{}}], tanpaPrakicu[], tanpaCh[], prakiraan{}, ch{} }`; `null` = N/A. `api.getPrakicuVerifikasi` |
| GET | `/prakicu/verifikasi/pdf?month=` | Laporan PDF; 404 bila belum ada hasil. Dicatat `prakicu.pdf`. `api.downloadPrakicuPdf` |
| GET | `/prakicu/harian?month=` | `{ items[{tgl,forecasterId,forecaster,data,source,updatedAt}], adaCh[] }`. `api.getPrakicuHarian` |
| POST | `/prakicu/harian` | `{ tgl, forecasterId, data, source, timpa? }`; 409 bila tanggal sudah ada tanpa `timpa`, 403 bila terkunci. Dicatat `prakicu.save`. `api.savePrakicuHarian` |
| DELETE | `/prakicu/harian/:tgl` | Kelola. Dicatat `prakicu.delete`. `api.deletePrakicuHarian` |
| POST | `/prakicu/baca-json` | `{ text }` → `{ tgl, forecaster, data, masalah[] }`, tidak menyimpan. `api.bacaPrakicuJson` |
| POST | `/prakicu/baca-gambar` | Multipart `images` (1–2, ≤ 5 MB) + `ikon` (JSON per gambar, per baris, 4 nama cuaca dari browser). Teks dibaca Gemini, rate limit AI 5/menit, tidak menyimpan. `api.bacaPrakicuGambar` |
| GET | `/prakicu/ch?month=` | `{ nilai{ tgl: { wilayah: isi } } }`. `api.getCurahHujan` |
| PUT | `/prakicu/ch` | Kelola. `{ items[{tgl,wilayah,isi}] }`, isi kosong = hapus; satu nilai salah menolak semuanya (400). Body maks. 2 MB. Dicatat `prakicu.ch_save`. `api.saveCurahHujan` |
| POST | `/prakicu/ch/baca` | Kelola. Multipart `file` (.csv/.xlsx ≤ 5 MB), `month`, `penakaran` (`1`), `mapping` (JSON kolom → wilayah) → pratinjau `{ nilai[], masalah[], kolomAsing[], menimpa, … }`. `api.bacaCurahHujan` |
| GET | `/prakicu/ch/template?month=` | Template `.xlsx`. `api.downloadTemplateCh` |

## CLIMAT (2027-01-01)
Semua endpoint `Auth`. Sebelum migration 043, `options` mengembalikan `ready: false` dan lainnya 409. **Isi** = petugas CLIMAT atau admin (selain itu 403). `bulan` = `YYYY-MM`, tidak boleh setelah bulan berjalan.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/climat/options` | `{ ready, isAdmin, canEdit, bulanIni, stasiun, harian[], bulanan[], petugas[{id,name}] }`. `api.getClimatOptions` |
| GET | `/climat/:bulan` | `{ bulan, koreksi, koreksiBulanan, opsi, versi, updatedBy, updatedAt, hasil }`; `hasil` = `{ hari[], bulanan{hitungan,dipakai,hilang}, normal, rd, ekstrem, kelengkapan, temuan[], sandi }`. `api.getClimat` |
| POST | `/climat/:bulan/hitung` | `{ koreksi, koreksiBulanan, opsi }` → `{ hasil }`, tidak menyimpan. `api.hitungClimat` |
| PUT | `/climat/:bulan` | Isi. Body sama + `versi`; 409 `code: VERSI` bila sudah disimpan orang lain. Dicatat `climat.save`. `api.saveClimat` |
| POST | `/climat/:bulan/unggah` | Isi. Multipart `files` (1–4, `.csv`/`.xlsx`, ≤ 10 MB) + `versi`. Langsung menyimpan; respons ditambah `unggah { masuk, diganti, diluar }`. Kolom kurang atau stasiun lain → 400. Dicatat `climat.import`. `api.unggahClimat` |
| GET | `/climat/nilai?bulan=1..12` | Nilai per tahun `{ items[] }`. `api.getClimatNilai` |
| PUT | `/climat/nilai` | Isi. `{ items[{ tahun, bulan, po, … }] }`, semua kolom kosong = hapus; nilai dari laporan ditolak 409. Dicatat `climat.nilai_save`. `api.saveClimatNilai` |
| GET/PUT | `/climat/petugas` | Admin. Daftar akun / `{ ids[] }` mengganti seluruh daftar. Dicatat `climat.petugas_update`. `api.getClimatPetugas`, `api.saveClimatPetugas` |

## Siaran Pers (2027-01-01)
Semua endpoint `Auth`. Sebelum migration 044, `options` dan `list` mengembalikan `ready: false`, preview tetap jalan, lainnya 409. Body maks. 14 MB.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/siaran-pers/options` | `{ ready, jenis[], tingkat[], ttdMode[], ikon[], istilah[], defaults, layanan, kabupaten[] }`. `api.getSiaranPersOptions` |
| GET | `/siaran-pers/list` | 15 terakhir tanpa isi `{ ready, items[] }`. `api.listSiaranPers` |
| GET | `/siaran-pers/:id` | `{ item{ id, tglId, jenis, judul, periodeMulai, periodeAkhir, nomor, forecaster, isi, periode, statusQC, statusSosmed, updatedAt } }`. `api.getSiaranPers` |
| POST | `/siaran-pers/save` | `{ id?, tglId, jenis, judul, periodeMulai, periodeAkhir, forecaster, isi, gambar{ cover, citra[≤2] } }`, gambar = `{ data }` (PNG/JPG ≤ 3 MB) atau `{ path }` milik record itu. 409 bila sedang dikirim ke sosmed. Dicatat `siaran_pers.save`. `api.saveSiaranPers` |
| POST | `/siaran-pers/preview`, `/siaran-pers/preview-infographic` | Body sama, tidak menyimpan → PDF / `{ slides, group, theme, themeSupported }`. `api.previewSiaranPers`, `api.previewSiaranPersInfographic` |
| GET | `/siaran-pers/:id/pdf`, `/siaran-pers/:id/docx` | Dicatat `siaran_pers.document`; `pdf?lihat=1` = tampil di tab, tidak dicatat. `api.downloadSiaranPers` |
| DELETE | `/siaran-pers/:id` | Hapus record dan gambarnya. Dicatat `siaran_pers.delete`. `api.deleteSiaranPers` |

`/qc/approve` dan `/qc/update` dengan `type: 'siaran-pers'` wajib memakai `recordId` (400 bila kosong). `/sosmed/publish` juga memakai `recordId`.

## BMKGSatu (2026-12-31)
| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/bmkgsatu/templates` | Auth | `{ ready, items[{ id, name, data, shared, updatedBy, updatedAt }], scriptVersion }`: milik sendiri + bersama; `ready: false` sebelum migration 042. `api.getBmkgsatuTemplates` |
| POST | `/bmkgsatu/templates` | Auth | Baru `{ name, data, shared? }`, atau ubah `{ id, name, data? }`. Template bersama hanya admin (403); nama sama 409. Dicatat `bmkgsatu.template_save`. `api.saveBmkgsatuTemplate` |
| DELETE | `/bmkgsatu/templates/:id` | Auth | Milik sendiri; template bersama hanya admin. Dicatat `bmkgsatu.template_delete`. `api.deleteBmkgsatuTemplate` |
| GET | `/bmkgsatu/skrip/:skema/bmkgsatu.user.js` | — | Userscript penghubung (`skema` = http/https). Alamat portal yang dipercaya skrip diambil dari header `Host`. Tanpa data rahasia |

## Lainnya
| Method | Path | Auth |
|---|---|---|
| GET | `/health` | — |
| GET | `/uploads/*` (static, di luar `/api`) | — (kecuali `/uploads/alarm`, selalu 404; semua file upload dapat diakses publik bila path diketahui) |
