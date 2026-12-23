---
name: bmkg-form-ui
description: Panduan desain & pola kode form UI Portal Forecaster (React + Tailwind) agar semua form produk konsisten — card, tipografi Poppins/Nunito, label, input, tombol, tab, badge, state terkunci, dan sesi form yang berlanjut saat pindah menu. Gunakan setiap kali membuat atau merevisi halaman form/input di client/ (Harian, Mingguan, Bandara, Aerodrome, Flight Doc, atau form baru), menambah card/section, atau memeriksa konsistensi tampilan form.
---

# BMKG Form UI — Portal Forecaster

Warna dan font **berasal dari skill `bmkg-key-visual`** (§2 Warna, §3 Tipografi). Skill ini menurunkannya menjadi aturan UI aplikasi. Jangan menyalin ulang palet; bila ragu soal warna, rujuk `bmkg-key-visual`.

## 1. Prinsip
1. **Satu gaya card, satu gaya label, satu gaya input, satu gaya tombol** — selalu lewat komponen `client/src/components/form/` (§3). Jangan menulis kelas card/tombol ad-hoc di halaman.
2. **Terbaca dulu, dekoratif belakangan.** Label ≥ 12px, isi/input ≥ 14px, kontras teks ≥ 4.5:1.
3. **Sesi form tidak boleh hilang** saat pindah menu atau refresh (§6).
4. Perubahan tampilan **tidak mengubah logika**: payload save/recall, validasi, dan alur QC tetap sama.

## 2. Token
| Token | Nilai | Catatan |
|---|---|---|
| Background halaman | `#F5F7FA` | Sub-panel di dalam card memakai `PANEL_CLASS` |
| Card | putih, `rounded-2xl`, `border-[#E6E7E8]`, `shadow-sm` | `CARD_CLASS` / `<FormCard>` |
| Teks utama | Deep Navy `#182168` | Judul, nilai input |
| Teks sekunder | `slate-600` (min. `slate-500` untuk hint) | **Jangan** `slate-400` untuk label/teks penting |
| Aksen / fokus | Royal Blue `#1A499A` | Tab aktif, fokus input, tombol primer |
| Sukses / simpan | Natural Green `#60A945` | Tombol Simpan, badge terbuka |
| Peringatan | Sunshine Yellow `#FAC016`, Orange `#F36821` | Level Waspada / Siaga |
| Bahaya | Piercing Red `#DD101A` | Hapus, error, level Awas |
| Info | Sky Blue `#4D99D3` | Banner sesi, level angin |
| Radius | card `rounded-2xl`; input & tombol `rounded-xl`; tombol kecil `rounded-lg`; chip `rounded-full` | Jangan `rounded-3xl` / `rounded-md` campur |
| Jarak | antar-section `gap-6` / `space-y-6`; padding card `p-5`; grid field `gap-4` | |
| Jarak tepi halaman | Semua halaman (form, Database, Produk Lainnya) memakai wrapper lebar penuh `w-full px-3 sm:px-4 mt-4`; `ProductFormLayout` dengan prop `fullWidth`. Jangan pakai `container mx-auto` / `max-w-*` di wrapper halaman (jarak kiri-kanan jadi berbeda) | 2026-12-13 |

Warna di luar palet BMKG (mis. `emerald-*`, `indigo-*`, `purple-*`, gradien bebas) **tidak dipakai** di form. Status level peringatan mengikuti tabel level di `bmkg-key-visual` §2.

## 3. Komponen (`client/src/components/form/`)
Import: `import { FormCard, Field, Button, Badge, SegmentedTabs, SessionBanner, fieldClass, PANEL_CLASS } from '@/components/form';`

| Komponen | Pakai untuk |
|---|---|
| `<FormCard title subtitle icon actions tone>` | Setiap section form. `tone`: `default`/`info`/`success`/`warning`/`danger` (garis aksen + ikon) |
| `<Field label hint error required htmlFor>` | Membungkus satu input; label Poppins 12px `slate-600` |
| `fieldClass({ size, mono, invalid })` | Kelas `input`/`select`/`textarea`. `mono: true` untuk sandi TAF/METAR/SIGMET/ICAO |
| `<Button variant size icon loading>` | `primary` (aksi utama), `success` (Simpan), `navy` (Mulai Kerja), `secondary` (aksi kedua), `danger` (hapus), `warning`, `ghost` |
| `<Badge tone icon>` | Status QC/sosmed/warning, penanda kecil |
| `<SegmentedTabs items value onChange>` | Tab hari, pulau, periode, mode tampilan |
| `<SessionBanner restoredAt label onReset>` | Banner "Sesi sebelumnya dipulihkan" + **Mulai Baru** |
| `ProductFormLayout` (`components/shared/`) | Kerangka form produk bertanggal: header sticky ringkas (`FormHeader`: tanggal + forecaster + Mulai Kerja + status + auto-save + slot `headerExtra` + tombol Preview/Simpan), banner sesi, isi. Tidak ada bar aksi di bawah form |

**Halaman admin** (`client/src/components/admin/ui/`): judul otomatis dari `navConfig` (jangan menulis judul sendiri), tombol halaman lewat `<AdminPageActions>`, daftar memakai `<AdminTable>` + `<SearchField>`, tombol Edit/Hapus per baris memakai `<RowActions>`, tambah/edit memakai `<AdminFormPanel>`. Contoh: `pages/admin/AdminUsers.jsx`.

Ikon: Font Awesome (`"fas fa-..."`) atau lucide (`icon={Save}`) — komponen menerima keduanya. Pertahankan ikon yang sudah dipakai halaman.

## 4. Tipografi
- `font-display` = **Poppins**: judul halaman, judul card, label, tombol, badge, tab (otomatis untuk `h1–h4`, `label`, `button`).
- `font-sans` = **Nunito** (default body): isi, input, tabel, narasi.
- `font-mono` = JetBrains Mono: sandi meteorologi & kode.
- Skala: judul halaman 20–24px semibold; judul card 16px semibold; label 12px semibold; isi/input 14px; hint 12px; angka statistik boleh besar.
- **Dilarang**: `text-[9px]`, `text-[10px]`, `font-black` untuk label, `uppercase` + `tracking-widest` untuk teks lebih dari 2–3 kata. Huruf kapital hanya untuk label sangat pendek/badge.

## 5. Pola layout form
```
<ProductFormLayout … session={{ restoredAt, label, onReset }}>   // atau <main> + header sendiri
  <div className="space-y-6">
    <FormCard title="Kategori Peringatan" icon="fas fa-layer-group" actions={<SegmentedTabs …/>}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Nomor urut" required><input className={fieldClass()} … /></Field>
      </div>
    </FormCard>
  </div>
</ProductFormLayout>
```
- **Header sticky ringkas** (2026-12-15): satu bar `sticky top-2 z-30`, semua kontrol `size="sm"`, label tanggal/forecaster berupa ikon + `aria-label`/`title`. Tab navigasi yang perlu terlihat saat scroll (Hari 1-2-3, pilihan tampilan/periode) dikirim lewat `headerExtra`, bukan bar sticky kedua; di layar < 2xl slot ini turun ke baris kedua header. Tombol Preview & Simpan hanya di header.
- **Modal preview produk**: aksi di header modal, tombol `size="sm"` (`components/modals/PreviewActions.jsx`): Kirim Preview, Unduh & Simpan, Simpan, Unduh, Batal. Bila tombol tidak muat satu baris, perlebar modal (`max-w-5xl/6xl`) dan pakai `whitespace-nowrap`, jangan perbesar tombol.
- Form terkunci: isi dibungkus `opacity-40 pointer-events-none` (sudah di `ProductFormLayout`), badge "Terkunci".
- Disabled: andalkan `disabled:` dari `fieldClass`/`Button`.
- Error validasi: `Field error="…"` + `fieldClass({ invalid: true })`.
- Loading: `Button loading`.
- Responsif: uji 1280 px dan 768 px; grid turun ke 1 kolom di bawah `md`.

## 6. Sesi form (wajib untuk form produk)
Hook `client/src/hooks/useFormSession.js` menyimpan draf di localStorage (`formSession:v1:<userId>:<formId>`, 24 jam; dihapus saat logout via `utils/formSessionStorage.js`).
```js
const session = useFormSession({
  formId: 'harian',
  enabled: !isLocked,                                  // simpan hanya saat form terbuka
  snapshot: { date, forecaster, checkboxState, … , isDirty },  // tanpa base64/preview besar
  onRestore: (d) => { setDate(d.date); …; setIsDirty(Boolean(d.isDirty)); setIsLocked(false); },
  shouldRestore: (d) => !autoStart || autoStart.tglId === d.date,  // navigasi dari dashboard menang
});
// Mulai Baru: session.clearSession(); resetForm(); setIsLocked(true);
```
- Snapshot hanya state input pengguna, bukan modal/loading/hasil fetch besar.
- Draf browser **tidak** menggantikan Simpan ke server.

## 7. Checklist review
- [ ] Semua section memakai `FormCard`; tidak ada `rounded-3xl`, `bg-slate-50` ad-hoc, atau border `slate-300/sky-200`.
- [ ] Tidak ada `text-[9px]`/`text-[10px]`; label pakai `Field`/`LABEL_CLASS`.
- [ ] Tombol pakai `Button`; varian sesuai fungsi.
- [ ] Warna hanya palet BMKG.
- [ ] `useFormSession` terpasang; pindah menu → kembali → isian & status terbuka pulih; "Mulai Baru" mengosongkan.
- [ ] `npm run lint` + `npm run build`; cek visual 1280/768; payload save sebelum/sesudah identik.
