import React from 'react';
import {
  AlertTriangle, CalendarDays, Check, Download, Eye, History, Lock, MoreHorizontal, Pencil, Plane, UserRound, X,
} from 'lucide-react';
import { Badge, Button } from '@/components/form';

/**
 * Ilustrasi panduan: tiruan kecil tampilan portal dengan data contoh. Tidak bisa diklik (inert) dan memakai
 * komponen serta warna yang sama dengan halaman aslinya, sehingga ikut mode gelap.
 */

const row = 'flex flex-wrap items-center gap-2';
const input = 'inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink';
const pill = 'rounded-full border px-3 py-1 font-display text-xs font-semibold';
const pillOff = 'border-line bg-surface text-ink-soft';
const label = 'text-xs font-semibold text-ink-soft';

function Login() {
  return (
    <div className="mx-auto max-w-xs space-y-3 rounded-2xl border border-line bg-surface p-4">
      <div><p className={label}>Pilih Nama Forecaster / Observer</p><p className={`${input} mt-1 w-full`}><UserRound size={14} /> Petugas A</p></div>
      <div><p className={label}>Password</p><p className={`${input} mt-1 w-full tracking-widest`}>••••••••</p></div>
      <Button className="w-full">Masuk sebagai Forecaster</Button>
    </div>
  );
}

function HeaderForm() {
  return (
    <div className={`${row} rounded-2xl border border-line bg-surface p-2.5`}>
      <span className={input}><CalendarDays size={14} /> 30/12/2026</span>
      <span className={input}><UserRound size={14} /> Petugas A</span>
      <Button variant="navy" size="sm" icon="fas fa-play text-[#FAC016]">Mulai Kerja</Button>
      <Badge icon="fas fa-lock">Terkunci</Badge>
    </div>
  );
}

const BOARD = [
  ['Peringatan Dini Harian', 'Perlu QC', 'border-amber-200 bg-amber-50 text-amber-700', 'QC PASS'],
  ['Peringatan Bandara', 'Siap kirim', 'border-amber-200 bg-amber-50 text-amber-700', 'Kirim Sosmed'],
  ['Prospek Mingguan', 'Selesai', 'border-emerald-200 bg-emerald-50 text-emerald-700', 'Preview'],
];
function PapanProduksi() {
  return (
    <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
      {BOARD.map(([nama, status, tone, aksi]) => (
        <li key={nama} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <span className="min-w-40 flex-1 font-display text-sm font-semibold text-ink">{nama}</span>
          <span className={`${pill} ${tone}`}>{status}</span>
          <span className="w-32 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-center text-xs font-semibold text-ink">{aksi}</span>
          <MoreHorizontal size={18} className="text-ink-soft" />
        </li>
      ))}
    </ul>
  );
}

const ARSIP = [[Eye, 'Preview'], [Pencil, 'Edit'], [Lock, 'Terkunci karena QC PASS'], [History, 'Riwayat & versi'], [Download, 'Unduh'], [MoreHorizontal, 'Aksi lainnya']];
function ArsipAksi() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2.5">
      {ARSIP.map(([ikon, teks]) => (
        <li key={teks} className="flex items-center gap-2 text-sm text-ink-soft">
          <span className="flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-accent">{React.createElement(ikon, { size: 15, 'aria-hidden': true })}</span>
          {teks}
        </li>
      ))}
    </ul>
  );
}

const TINGKAT = [
  ['Waspada', 'Hujan Sedang', 'bg-[#FAC016]', ['Kab. Kupang', 'Kota Kupang']],
  ['Siaga', 'Hujan Lebat', 'bg-[#F36821]', ['Manggarai Barat']],
  ['Awas', 'Hujan Sangat Lebat-Ekstrem', 'bg-[#DD101A]', []],
  ['Angin Kencang', '', 'bg-[#4D99D3]', ['Sabu Raijua']],
];
function KategoriHarian() {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {TINGKAT.map(([nama, sub, warna, wilayah]) => (
        <div key={nama} className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className={`h-1.5 ${warna}`} />
          <div className="p-3">
            <p className="font-display text-sm font-semibold text-ink">{nama} {sub && <span className="text-xs font-medium text-ink-soft">({sub})</span>}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {wilayah.map((w) => <span key={w} className={`${pill} border-line bg-tab text-ink`}>{w}</span>)}
              {!wilayah.length && <span className="py-1 text-xs text-ink-soft">Belum ada wilayah</span>}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function PilCuaca() {
  const pilih = ['Cerah Berawan', 'Berawan Tebal'];
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {['Cerah', 'Cerah Berawan', 'Berawan', 'Berawan Tebal', 'Kabur'].map((c) => (
          <span key={c} className={`${pill} ${pilih.includes(c) ? 'border-[#1A499A] bg-[#1A499A] text-white' : pillOff}`}>{c}</span>
        ))}
      </div>
      <p className="mt-2 text-sm text-ink-soft">Dua pilihan menjadi rentang: <b className="text-ink">Cerah Berawan - Berawan Tebal</b></p>
    </div>
  );
}

function HasilGts() {
  return (
    <ul className="space-y-2 text-sm text-ink-soft">
      <li className={row}><Badge tone="success">GTS success</Badge> Buletin diterima. Selesai.</li>
      <li className={row}><Badge tone="danger">GTS error</Badge> Baca pesannya, lalu kirim ulang.</li>
      <li className={row}><Badge tone="warning">GTS belum pasti</Badge> Cek GTS atau BMKGsatu sebelum mengirim ulang.</li>
    </ul>
  );
}

const PETA = [['Peta Upload', 'Hanya gambar Anda', true, false], ['Overlay', 'Batas wilayah di atas gambar', true, true], ['Peta Lokasi Bawaan', 'Hanya peta portal', false, true]];
function TampilanPeta() {
  return (
    <div className="grid grid-cols-3 gap-2">
      {PETA.map(([nama, info, gambar, batas]) => (
        <div key={nama} className="rounded-xl border border-line bg-surface p-2 text-center">
          <svg viewBox="0 0 120 70" className="w-full rounded-lg bg-tab" aria-hidden="true">
            {gambar && <g><ellipse cx="68" cy="34" rx="34" ry="20" fill="#8DC341" /><ellipse cx="72" cy="33" rx="20" ry="12" fill="#FAC016" /><ellipse cx="74" cy="32" rx="8" ry="6" fill="#DD101A" /></g>}
            {batas && <path d="M12 46 30 34l18 4 14-12 22 3 22-12M30 34l4 20 24 4 26-10V29M58 58l-10-20" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />}
          </svg>
          <p className="mt-1.5 font-display text-xs font-semibold text-ink">{nama}</p>
          <p className="text-xs text-ink-soft">{info}</p>
        </div>
      ))}
    </div>
  );
}

function SlotFlight() {
  return (
    <div className={row}>
      {[['00', 'Lewat +1 jam'], ['03', 'Tersedia'], ['06', 'Belum waktunya'], ['21', 'Belum waktunya']].map(([jam, status]) => {
        const aktif = status === 'Tersedia';
        return (
          <span key={jam} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${aktif ? 'border-[#1A499A] bg-[#1A499A] text-white' : 'border-line bg-surface text-ink-soft'}`}>
            <Plane size={14} /><b className="font-mono text-sm">{jam}.00</b><span className="text-xs">{status}</span>
          </span>
        );
      })}
    </div>
  );
}

function StatusSosmed() {
  return (
    <div className={`${row} font-display text-xs font-semibold text-ink-soft`}>
      {['Simpan', 'QC PASS', 'Kirim', 'Terkirim'].map((t, i) => (
        <React.Fragment key={t}>
          {i > 0 && <span className="h-0.5 w-5 rounded bg-emerald-500" />}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700"><Check size={13} strokeWidth={3} /> {t}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

function SandiTaf() {
  return (
    <div className="space-y-2">
      <p className="rounded-xl border border-line bg-surface p-3 font-mono text-sm leading-7 text-ink">
        TAF WATT 300500Z 3006/3106 30010KT 9999 SCT018 TEMPO 3006/3009{' '}
        <span className="rounded bg-red-100 px-1 text-red-700 underline decoration-wavy underline-offset-4">4550</span> TSRA SCT016CB=
      </p>
      <p className="flex items-start gap-2 text-sm text-ink-soft"><X size={16} className="mt-0.5 shrink-0 text-red-600" /> Visibilitas 4550 harus dibulatkan ke bawah kelipatan 100 m → 4500.</p>
    </div>
  );
}

function AssignTaf() {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-sm">
      <li className="flex flex-wrap items-center gap-3 px-3 py-2.5"><b className="font-mono text-ink">12Z</b><span className="flex-1 text-ink-soft">Belum di-assign</span><Button size="sm">Assign ke Saya</Button></li>
      <li className="flex flex-wrap items-center gap-3 px-3 py-2.5"><b className="font-mono text-ink">06Z</b><span className="flex-1 text-ink">Petugas A</span><Badge icon="fas fa-lock">Terkunci</Badge></li>
    </ul>
  );
}

function BannerDraf() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#4D99D3]/40 bg-[#4D99D3]/10 px-4 py-3 text-sm text-ink">
      <span className="flex items-center gap-2"><History size={16} /> <span><b className="font-display font-semibold">Sesi sebelumnya dipulihkan</b> · draf 30 Des, 09.15</span></span>
      <Button variant="secondary" size="sm">Mulai Baru</Button>
    </div>
  );
}

function BannerEdit() {
  return (
    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink">
      <p className="flex items-start gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" /> <span><b className="font-display font-semibold">Baru disimpan</b> oleh Petugas B, 09.40.</span></p>
      <div className={row}><Button variant="secondary" size="sm">Muat data terbaru</Button><Button variant="ghost" size="sm">Tetap pakai isian saya</Button></div>
    </div>
  );
}

const kartu = 'mx-auto max-w-sm rounded-2xl border border-line bg-surface p-4 text-sm text-ink';
const tautan = 'font-semibold text-accent underline';

function SkripBelum() {
  return (
    <div className={kartu}>
      <p className="font-semibold">Skrip penghubung belum terdeteksi</p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        <li>Pasang ekstensi <span className={`${tautan} rounded ring-2 ring-[#FAC016] ring-offset-2 ring-offset-surface`}>Tampermonkey</span></li>
        <li><span className={tautan}>Pasang skrip penghubung</span></li>
        <li>Muat ulang halaman portal ini</li>
      </ol>
    </div>
  );
}

function Sakelar({ nama, info, on, sorot }) {
  return (
    <div className={`flex items-center justify-between gap-3 rounded-lg px-2 py-2 ${sorot ? 'ring-2 ring-[#FAC016]' : ''}`}>
      <span><span className="block font-semibold">{nama}</span><span className="block text-xs text-ink-soft">{info}</span></span>
      <span className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 ${on ? 'justify-end bg-[#1A499A]' : 'bg-slate-300'}`}><span className="size-4 rounded-full bg-white" /></span>
    </div>
  );
}
function SkripIzin() {
  return (
    <div className={kartu}>
      <p className="mb-2 border-b border-line pb-2 font-semibold">Tampermonkey <span className="font-normal text-ink-soft">· detail ekstensi</span></p>
      <Sakelar nama="On" info="Ekstensi aktif" on />
      <Sakelar nama="Allow User Scripts" info="Izinkan skrip pengguna" on sorot />
    </div>
  );
}

function SkripPasang() {
  return (
    <div className={kartu}>
      <p className="border-b border-line pb-2 text-xs font-semibold text-ink-soft">Tab Tampermonkey</p>
      <p className="mt-3 font-semibold">Portal Forecaster El Tari - Penghubung BMKGSatu</p>
      <p className="mt-1 text-xs text-ink-soft">Hanya untuk https://bmkgsatu.bmkg.go.id/*</p>
      <div className="mt-3 flex gap-2">
        <span className="rounded ring-2 ring-[#FAC016] ring-offset-2 ring-offset-surface"><Button size="sm">Install</Button></span>
        <Button size="sm" variant="ghost">Cancel</Button>
      </div>
    </div>
  );
}

const PIL = [['CL', ['Cu1', 'Cu2', 'Cb9 Cu'], 'Cu2'], ['CM', ['As2', 'Ac3'], 'Ac3'], ['CH', ['CH0', 'Ci1'], 'Ci1']];
function PilAwan({ pilih }) {
  return (
    <div className="divide-y divide-line">
      {PIL.map(([kode, nama, aktif]) => (
        <div key={kode} className="py-2 first:pt-0 last:pb-0">
          <p className="mb-1.5 text-xs font-bold text-ink-soft">{kode}</p>
          <div className="flex flex-wrap gap-1.5">
            {nama.map((n) => <span key={n} className={`${pill} ${pilih && n === aktif ? 'border-[#1A499A] bg-[#1A499A] text-white' : 'border-line bg-surface text-ink'}`}>{n}</span>)}
          </div>
        </div>
      ))}
    </div>
  );
}
function SkripTerhubung() {
  return (
    <div className={kartu}>
      <p className="mb-3 flex items-center gap-2 text-emerald-700"><Check size={16} /> Langkah pemasangan hilang</p>
      <p className="mb-2 font-semibold">Template bersama</p>
      <PilAwan />
    </div>
  );
}
function TemplatePil() {
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-line bg-surface p-3 text-sm text-ink shadow-lg">
        <p className="font-display font-semibold">Cu2</p>
        <p className="mt-1.5 font-semibold text-ink-soft">Awan rendah</p>
        <p>CL 2: Cu mediocris atau congestus</p>
        <p>Cu</p>
        <p>Jumlah, dasar, atau arah yang kosong diisi petugas</p>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-ink"><PilAwan pilih /></div>
    </div>
  );
}

function TemplateEditorContoh() {
  const isian = [['Jenis', 'Cb'], ['Jumlah', '1/8'], ['Tinggi dasar (m)', '420'], ['Arah gerak', '0 - diam']];
  return (
    <div className={kartu}>
      <p className="flex items-center gap-2 font-display font-semibold"><span className="flex size-4 items-center justify-center rounded bg-[#1A499A] text-white"><Check size={12} /></span> Awan rendah</p>
      <p className={`${label} mt-3`}>CL</p>
      <p className={`${input} mt-1 w-full`}>9 - Cb berlandasan (capillatus)</p>
      <p className="mt-3 border-t border-line pt-2 text-xs font-semibold text-ink-soft">Lapisan 1</p>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {isian.map(([nama, isi]) => <div key={nama}><p className={label}>{nama}</p><p className={`${input} mt-1 w-full`}>{isi}</p></div>)}
      </div>
      <Button size="sm" variant="secondary" className="mt-3">+ Tambah lapisan</Button>
    </div>
  );
}

const ILUSTRASI = {
  login: [Login, 'Kartu login'],
  headerForm: [HeaderForm, 'Bar di bagian atas form'],
  papanProduksi: [PapanProduksi, 'Papan Produksi'],
  arsipAksi: [ArsipAksi, 'Ikon di kolom Aksi'],
  kategoriHarian: [KategoriHarian, 'Kartu tingkat peringatan'],
  pilCuaca: [PilCuaca, 'Pilihan cuaca per pulau'],
  hasilGts: [HasilGts, 'Hasil pengiriman GTS'],
  tampilanPeta: [TampilanPeta, 'Pilihan tampilan peta'],
  slotFlight: [SlotFlight, 'Slot jam, contoh pada 03.20 UTC'],
  statusSosmed: [StatusSosmed, 'Tahap produk'],
  sandiTaf: [SandiTaf, 'Sandi dengan satu galat'],
  assignTaf: [AssignTaf, 'Baris Data TAF'],
  bannerDraf: [BannerDraf, 'Pemberitahuan draf'],
  bannerEdit: [BannerEdit, 'Peringatan edit bersamaan'],
  skripBelum: [SkripBelum, 'Panel Template sebelum terhubung'],
  skripIzin: [SkripIzin, 'Detail ekstensi Tampermonkey; tampilan tiap browser bisa sedikit berbeda'],
  skripPasang: [SkripPasang, 'Halaman pemasangan skrip; tampilan Tampermonkey bisa sedikit berbeda'],
  skripTerhubung: [SkripTerhubung, 'Panel Template setelah terhubung'],
  templatePil: [TemplatePil, 'Rincian saat kursor di atas Cu2, dan satu pil dari tiap kelompok'],
  templateEditor: [TemplateEditorContoh, 'Bagian awan rendah di editor template'],
};

export default function TutorialIllustration({ name }) {
  const [Gambar, judul] = ILUSTRASI[name] || [];
  if (!Gambar) return null;
  return (
    <figure className="mt-3 rounded-2xl border border-line bg-sunken p-3 sm:p-4">
      <div inert className="select-none"><Gambar /></div>
      <figcaption className="mt-2.5 text-xs text-ink-soft">Contoh: {judul}</figcaption>
    </figure>
  );
}
