import React from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge, PANEL_CLASS } from '@/components/form';

const pad2 = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`; };
const obs = (iso) => { const d = new Date(iso); return `${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}Z`; };
const CODE_CLASS = `${PANEL_CLASS} px-3 py-2 font-mono text-[12px] font-semibold text-[#182168] break-words`;

/** Isi TREND per kelompok beserta kriteria signifikan yang terpenuhi. */
export function TrendList({ trend }) {
  if (!trend?.length) return <p className="text-[13px] text-slate-500">Belum ada TREND pada sandi.</p>;
  return (
    <ul className="space-y-2.5">
      {trend.map((g, i) => (
        <li key={i} className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={g.kind === 'NOSIG' ? 'success' : 'warning'}>{g.kind}</Badge>
            <span className="text-[12px] text-slate-600">
              {g.kind === 'NOSIG'
                ? 'Tidak ada perubahan signifikan dalam 2 jam.'
                : g.startMs != null && g.endMs != null
                  ? g.times?.some((t) => t.code === 'AT') ? `pada ${hm(g.startMs)} UTC` : `${hm(g.startMs)}–${hm(g.endMs)} UTC`
                  : ''}
            </span>
          </div>
          {g.text && <p className={CODE_CLASS}>{g.text}</p>}
          {g.reasons?.length > 0 && <p className="text-[12px] text-[#3f7a2c]">✓ Signifikan: {g.reasons.join('; ')}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Laporan sebelumnya & laporan pada jam yang sama dari Data METAR (hanya WATT). */
export function MetarContextPanel({ context, icao, jenis, sync, onSync }) {
  if (icao && icao !== 'WATT') {
    return <p className="text-[13px] text-slate-600">Data METAR portal hanya berisi WATT; pembanding tidak tersedia untuk {icao}.</p>;
  }
  const loading = sync.state === 'loading';
  const { previous, sameTime, stale, expectedIso } = context || {};
  let msg = null;
  if (loading) msg = <span className="text-slate-600">Mengambil METAR terbaru dari GTS (n8n)…</span>;
  else if (sync.state === 'error') msg = <span className="text-[#DD101A]">{sync.message}</span>;
  else if (stale && expectedIso) msg = <span className="text-[#7a5a00]">METAR {obs(expectedIso)} belum ada di Data METAR.</span>;
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-xs font-semibold text-slate-600">Laporan sebelumnya {previous ? `· ${obs(previous.observedAt)}` : ''}</p>
          <button
            type="button"
            onClick={onSync}
            disabled={loading}
            className="inline-flex items-center gap-1 font-display text-[11px] font-semibold text-[#1A499A] hover:underline disabled:opacity-50 disabled:no-underline"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} aria-hidden="true" /> Ambil METAR terbaru
          </button>
        </div>
        {msg && <p className="text-[12px]">{msg}</p>}
        {previous ? (
          <>
            <p className={CODE_CLASS}>{previous.sandi}</p>
            {previous.reasons?.length ? (
              <p className="text-[12px] text-[#7a5a00]">⚠ Berubah sesuai kriteria SPECI: {previous.reasons.join('; ')}</p>
            ) : previous.reasons ? (
              <p className="text-[12px] text-[#3f7a2c]">✓ Tidak ada perubahan yang memenuhi kriteria SPECI.</p>
            ) : null}
          </>
        ) : (
          <p className="text-[12px] text-slate-500">{context ? 'Tidak ada METAR/SPECI di Data METAR dalam 3 jam sebelum pengamatan ini.' : 'Pembanding muncul setelah sandi dibaca.'}</p>
        )}
      </div>
      {sameTime && (
        <div className="space-y-1.5">
          <p className="font-display text-xs font-semibold text-slate-600">{sameTime.same ? 'Sudah ada di Data METAR (sama)' : `${jenis || 'Laporan'} jam ini di Data METAR (berbeda)`}</p>
          <p className={CODE_CLASS}>{sameTime.sandi}</p>
          {!sameTime.same && (
            <p className="text-[12px] text-slate-600">
              Perbedaan: {sameTime.removed?.length ? <span className="text-[#DD101A] font-mono line-through mr-2">{sameTime.removed.join(' ')}</span> : null}
              {sameTime.added?.length ? <span className="text-[#3f7a2c] font-mono">{sameTime.added.join(' ')}</span> : null}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
