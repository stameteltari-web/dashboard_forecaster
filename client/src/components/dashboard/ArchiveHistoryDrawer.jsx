import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  FilePenLine,
  FilePlus2,
  ShieldCheck,
  Send,
  FileText,
  Download,
  Flag,
  Trash2,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import api from '@/api/client';
import { sanitizeHtml } from '@/utils/sanitizeHtml';
import { SegmentedTabs } from '@/components/form';
import { Avatar, formatDateTime, formatProductDate, PRODUCT_BADGE } from './archiveUi';

const ACTIVITY_META = {
  create: { label: 'Dibuat', group: 'Konten', icon: FilePlus2, tone: 'bg-[#1A499A] text-white' },
  update: { label: 'Konten diubah', group: 'Konten', icon: FilePenLine, tone: 'bg-[#4D99D3] text-white' },
  qc: { label: 'Status QC', group: 'QC', icon: ShieldCheck, tone: 'bg-[#60A945] text-white' },
  sosmed: { label: 'Sosmed', group: 'Distribusi', icon: Send, tone: 'bg-[#182168] text-white' },
  pdf: { label: 'PDF dibuat', group: 'Dokumen', icon: FileText, tone: 'bg-slate-500 text-white' },
  download: { label: 'Diunduh', group: 'Unduhan', icon: Download, tone: 'bg-slate-400 text-white' },
  lifecycle: { label: 'Status warning', group: 'Status', icon: Flag, tone: 'bg-[#F36821] text-white' },
  delete: { label: 'Dihapus', group: 'Hapus', icon: Trash2, tone: 'bg-[#DD101A] text-white' },
};

const ACTIVITY_FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'content', label: 'Konten', match: ['create', 'update'] },
  { id: 'qc', label: 'QC', match: ['qc'] },
  { id: 'doc', label: 'Dokumen & Unduh', match: ['pdf', 'download', 'sosmed', 'lifecycle'] },
];

// Field yang ditampilkan saat melihat isi satu versi (label → kolom).
const VERSION_FIELDS = {
  harian: [
    ['Forecaster', 'forecaster'], ['NIP', 'nip'], ['Status QC', 'status_qc'],
    ['Dinamika Atmosfer', 'dinamika_atmosfer', 'html'], ['Himbauan', 'himbauan', 'html'],
    ['Hari 1 – Waspada', 'day1_waspada'], ['Hari 1 – Siaga', 'day1_siaga'], ['Hari 1 – Awas', 'day1_awas'], ['Hari 1 – Angin', 'day1_angin'],
    ['Hari 2 – Waspada', 'day2_waspada'], ['Hari 2 – Siaga', 'day2_siaga'], ['Hari 2 – Awas', 'day2_awas'], ['Hari 2 – Angin', 'day2_angin'],
    ['Hari 3 – Waspada', 'day3_waspada'], ['Hari 3 – Siaga', 'day3_siaga'], ['Hari 3 – Awas', 'day3_awas'], ['Hari 3 – Angin', 'day3_angin'],
  ],
  mingguan: [
    ['Forecaster', 'forecaster'], ['NIP', 'nip'], ['Status QC', 'status_qc'], ['Pantauan / Dinamika', 'pantauan', 'html'],
    ['P. Timor P-I', 'timor_p1'], ['P. Timor P-II', 'timor_p2'], ['P. Rote P-I', 'rote_p1'], ['P. Rote P-II', 'rote_p2'],
    ['P. Sabu P-I', 'sabu_p1'], ['P. Sabu P-II', 'sabu_p2'], ['P. Flores P-I', 'flores_p1'], ['P. Flores P-II', 'flores_p2'],
    ['Adonara–Solor P-I', 'adsole_p1'], ['Adonara–Solor P-II', 'adsole_p2'], ['Alor–Pantar P-I', 'alpan_p1'], ['Alor–Pantar P-II', 'alpan_p2'],
    ['P. Sumba P-I', 'sumba_p1'], ['P. Sumba P-II', 'sumba_p2'], ['Peringatan', 'peringatan', 'html'],
  ],
  bandara: [
    ['Forecaster', 'forecaster'], ['NIP', 'nip'], ['Status QC', 'status_qc'], ['Peringatan', 'peringatan', 'html'],
    ['Periode Pagi', 'raw_json.pagi', 'obj'], ['Periode Siang', 'raw_json.siang', 'obj'],
    ['Periode Malam', 'raw_json.malam', 'obj'], ['Periode Dini Hari', 'raw_json.dinihari', 'obj'],
  ],
  aerodrome: [
    ['Jenis', 'warning_type'], ['Aksi', 'action_type'], ['No. Urut', 'seq_no'], ['Berlaku dari', 'valid_from'], ['Berlaku sampai', 'valid_to'],
    ['Sandi ICAO', 'icao_message', 'mono'], ['Narasi', 'narrative_text'], ['Remark/Trend', 'remark_trend'],
    ['Forecaster', 'forecaster'], ['Verifikator', 'verifikator'], ['Status', 'status'],
  ],
  flight: [
    ['Jam UTC', 'jam_utc'], ['No. Penerbangan', 'flight_number'], ['Rute', 'route_from'],
    ['TAF Barat', 'taf_barat', 'mono'], ['TAF Timur', 'taf_timur', 'mono'], ['METAR Barat', 'metar_barat', 'mono'],
    ['METAR Timur', 'metar_timur', 'mono'], ['SIGMET', 'sigmet', 'mono'], ['Shift Leader', 'shift_leader'], ['Forecaster', 'forecaster'],
  ],
  nowcasting: [
    ['Mode', 'product_mode'], ['Wilayah', 'wilayah'], ['Fenomena', 'fenomena'], ['Jam berlaku', 'jam_berlaku'],
    ['Jam berakhir', 'jam_berakhir'], ['Zona waktu', 'zona_waktu'], ['Narasi', 'narrative_plain'],
    ['Forecaster', 'forecaster'], ['Verifikator', 'verifikator'],
  ],
};

const readPath = (obj, path) => path.split('.').reduce((o, k) => {
  if (o == null) return undefined;
  const v = typeof o === 'string' ? safeJson(o) : o;
  return v?.[k];
}, obj);

function safeJson(s) {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

const norm = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function ValueView({ value, kind }) {
  if (value == null || value === '' || (typeof value === 'object' && !Object.keys(value).length)) {
    return <span className="italic text-slate-400">—</span>;
  }
  if (kind === 'html') {
    const items = String(value).split('|||').map((s) => s.trim()).filter(Boolean);
    return (
      <ul className="list-disc space-y-1 pl-4">
        {items.map((h, i) => (
          <li key={i} dangerouslySetInnerHTML={{ __html: sanitizeHtml(h) }} />
        ))}
      </ul>
    );
  }
  if (kind === 'obj' && typeof value === 'object') {
    return (
      <dl className="grid grid-cols-[auto,1fr] gap-x-2 gap-y-0.5">
        {Object.entries(value)
          .filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length))
          .map(([k, v]) => (
            <React.Fragment key={k}>
              <dt className="text-slate-400">{k}</dt>
              <dd className="break-words">{Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
            </React.Fragment>
          ))}
      </dl>
    );
  }
  return <span className={`whitespace-pre-wrap break-words ${kind === 'mono' ? 'font-mono text-[11.5px]' : ''}`}>{String(value)}</span>;
}

function VersionDetail({ row, versionNo, versions, onBack }) {
  const [state, setState] = useState({ loading: true, current: null, previous: null, error: '' });

  useEffect(() => {
    let alive = true;
    const prevMeta = versions.find((v) => v.versionNo === versionNo - 1 && v.hasSnapshot);
    Promise.all([
      api.getArchiveVersion(row.type, row.recordKey, versionNo),
      prevMeta ? api.getArchiveVersion(row.type, row.recordKey, versionNo - 1).catch(() => null) : Promise.resolve(null),
    ])
      .then(([cur, prev]) => alive && setState({ loading: false, current: cur.version, previous: prev?.version || null, error: '' }))
      .catch((err) => alive && setState({ loading: false, current: null, previous: null, error: err.message }));
    return () => { alive = false; };
  }, [row.type, row.recordKey, versionNo, versions]);

  const meta = versions.find((v) => v.versionNo === versionNo);
  const fields = VERSION_FIELDS[row.type] || [];

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A499A] hover:underline">
        <ArrowLeft size={13} /> Kembali ke daftar versi
      </button>
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-[#182168] px-2 py-0.5 font-display text-xs font-semibold text-white">v{versionNo}</span>
        {meta?.isLatest && <span className="rounded-full bg-[#8DC341]/20 px-2 py-0.5 text-[10px] font-bold text-[#4f8a37]">Latest</span>}
        <span className="text-xs text-slate-500">{meta?.user} · {formatDateTime(meta?.at)}</span>
      </div>

      {state.loading && <p className="flex items-center gap-2 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" /> Memuat isi versi…</p>}
      {state.error && <p className="text-xs font-semibold text-[#DD101A]">{state.error}</p>}
      {!state.loading && state.current && !state.current.snapshot && (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
          Isi versi ini tidak tersimpan. Versi ini tercatat {state.current.source === 'audit_log' ? 'dari log audit lama' : 'sebelum fitur riwayat aktif'}.
        </p>
      )}
      {!state.loading && state.current?.snapshot && (
        <>
          {state.previous?.snapshot && (
            <p className="text-[11px] text-slate-500">
              Field bertanda <span className="rounded bg-[#FAC016]/30 px-1 font-semibold text-[#7F4924]">berubah</span> berbeda dari v{versionNo - 1}.
            </p>
          )}
          <dl className="divide-y divide-slate-100 rounded-xl border border-[#E6E7E8]">
            {fields.map(([label, path, kind]) => {
              const value = readPath(state.current.snapshot, path);
              const changed = state.previous?.snapshot && norm(value) !== norm(readPath(state.previous.snapshot, path));
              return (
                <div key={path} className={`grid grid-cols-[120px,1fr] gap-2 px-3 py-2 text-xs ${changed ? 'bg-[#FAC016]/10' : ''}`}>
                  <dt className="font-semibold text-slate-500">
                    {label}
                    {changed && <span className="ml-1 rounded bg-[#FAC016]/30 px-1 text-[9.5px] font-semibold text-[#7F4924]">berubah</span>}
                  </dt>
                  <dd className="min-w-0 text-slate-700"><ValueView value={value} kind={kind} /></dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
    </div>
  );
}

/** Drawer kanan: Revision History (timeline) + Version History untuk satu record arsip. */
export default function ArchiveHistoryDrawer({ row, onClose }) {
  const [tab, setTab] = useState('riwayat');
  const [filter, setFilter] = useState('all');
  const [data, setData] = useState({ loading: true, activities: [], versions: [], historyEnabled: true, error: '' });
  const [openVersion, setOpenVersion] = useState(null);

  useEffect(() => {
    let alive = true;
    api.getArchiveHistory(row.type, row.recordKey)
      .then((res) => alive && setData({ loading: false, activities: res.activities || [], versions: res.versions || [], historyEnabled: res.historyEnabled !== false, error: '' }))
      .catch((err) => alive && setData({ loading: false, activities: [], versions: [], historyEnabled: true, error: err.message }));
    return () => { alive = false; };
  }, [row.type, row.recordKey]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activities = useMemo(() => {
    const f = ACTIVITY_FILTERS.find((x) => x.id === filter);
    return f?.match ? data.activities.filter((a) => f.match.includes(a.activity)) : data.activities;
  }, [data.activities, filter]);

  const date = formatProductDate(row.tglId);

  // Portal ke body: <main> Dashboard memakai animasi transform sehingga `fixed` di dalamnya tidak menempel ke layar.
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex justify-end" role="dialog" aria-modal="true" aria-label="Riwayat dokumen">
      <div className="absolute inset-0 bg-[#182168]/30 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-[440px] flex-col bg-white shadow-2xl animate-fade-in-up">
        <header className="border-b border-[#E6E7E8] bg-[#182168]/[0.03] px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${PRODUCT_BADGE[row.type] || ''}`}>
                {row.subType || row.type}
              </span>
              <h2 className="mt-1 font-display text-base font-semibold text-[#182168]">
                {date.weekday ? `${date.weekday}, ` : ''}{date.label}
              </h2>
              <p className="line-clamp-2 text-xs text-slate-500" title={row.summaryFull || row.summary}>{row.summary}</p>
            </div>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Tutup riwayat">
              <X size={17} />
            </button>
          </div>
          <div className="mt-3">
            <SegmentedTabs
              size="sm"
              fullWidth
              value={tab}
              onChange={(v) => { setTab(v); setOpenVersion(null); }}
              items={[
                { id: 'riwayat', label: `Revision History (${data.activities.length})`, icon: 'fas fa-clock-rotate-left' },
                { id: 'versi', label: `Version History (${data.versions.length})`, icon: 'fas fa-layer-group' },
              ]}
            />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {data.loading && <p className="flex items-center gap-2 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" /> Memuat riwayat…</p>}
          {data.error && <p className="text-xs font-semibold text-[#DD101A]">{data.error}</p>}
          {!data.loading && !data.historyEnabled && (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
              Pencatatan riwayat belum aktif di server (migration 032 belum dijalankan).
            </p>
          )}

          {!data.loading && data.historyEnabled && tab === 'riwayat' && (
            <>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {ACTIVITY_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      filter === f.id ? 'border-[#182168] bg-[#182168] text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-[#1A499A]/40'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {activities.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                  Belum ada riwayat tercatat. Data lama dibuat sebelum fitur riwayat aktif.
                </p>
              ) : (
                <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                  {activities.map((a) => {
                    const meta = ACTIVITY_META[a.activity] || ACTIVITY_META.update;
                    const Icon = meta.icon;
                    return (
                      <li key={a.id} className="relative">
                        <span className={`absolute -left-[31px] top-0 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-white ${meta.tone}`}>
                          <Icon size={12} />
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-xs font-semibold text-[#182168]">{meta.label}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">{meta.group}</span>
                          {a.source === 'audit_log' && (
                            <span className="rounded bg-slate-50 px-1.5 py-px text-[9.5px] text-slate-400" title="Diambil dari log audit lama">dari log audit</span>
                          )}
                        </div>
                        {a.description && <p className="mt-0.5 text-xs text-slate-600">{a.description}</p>}
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                          <Avatar name={a.user} size={18} />
                          <span className="font-semibold text-slate-500">{a.user}</span>
                          <span>· {formatDateTime(a.at)}</span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </>
          )}

          {!data.loading && data.historyEnabled && tab === 'versi' && (
            openVersion ? (
              <VersionDetail row={row} versionNo={openVersion} versions={data.versions} onBack={() => setOpenVersion(null)} />
            ) : data.versions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                Belum ada versi tercatat. Versi baru dibuat setiap kali isi dokumen disimpan.
              </p>
            ) : (
              <>
                <p className="mb-3 text-[11px] text-slate-500">
                  Setiap simpan isi dokumen membuat versi baru (simpan beruntun oleh akun yang sama dalam 10 menit digabung).
                  File PDF/PNG selalu dibuat dari versi terbaru.
                </p>
                <ul className="space-y-2">
                  {data.versions.map((v) => (
                    <li key={`${v.versionNo}-${v.at}`} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${v.isLatest ? 'border-[#60A945]/40 bg-[#8DC341]/5' : 'border-[#E6E7E8]'}`}>
                      <span className="rounded-md bg-[#182168] px-2 py-0.5 font-display text-xs font-semibold text-white">v{v.versionNo ?? '?'}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          {v.activity === 'create' ? 'Dibuat' : 'Diperbarui'} oleh {v.user}
                          {v.isLatest && <span className="rounded-full bg-[#8DC341]/20 px-2 py-px text-[10px] font-bold text-[#4f8a37]">Latest</span>}
                        </div>
                        <div className="text-[11px] text-slate-400">{formatDateTime(v.at)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpenVersion(v.versionNo)}
                        disabled={!v.hasSnapshot}
                        title={v.hasSnapshot ? 'Lihat isi versi' : 'Isi versi ini tidak tersimpan'}
                        className="rounded-lg border border-[#E6E7E8] px-2.5 py-1 text-[11px] font-semibold text-[#1A499A] hover:bg-[#1A499A]/5 disabled:cursor-not-allowed disabled:text-slate-300"
                      >
                        Lihat
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
}
