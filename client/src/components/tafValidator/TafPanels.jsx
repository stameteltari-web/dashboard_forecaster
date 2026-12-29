import React, { useState } from 'react';
import { AlertOctagon, AlertTriangle, Info, CheckCircle2, ChevronDown, ChevronRight, Wand2, RefreshCw } from 'lucide-react';
import { Badge, PANEL_CLASS } from '@/components/form';

const LEVEL = {
  error: { icon: AlertOctagon, text: 'Galat', row: 'border-[#DD101A]/25 bg-[#DD101A]/[0.04]', ic: 'text-[#DD101A]', badge: 'danger' },
  warning: { icon: AlertTriangle, text: 'Peringatan', row: 'border-[#FAC016]/50 bg-[#FAC016]/[0.08]', ic: 'text-[#b8860b]', badge: 'warning' },
  info: { icon: Info, text: 'Info', row: 'border-[#4D99D3]/30 bg-[#4D99D3]/[0.06]', ic: 'text-[#1A499A]', badge: 'info' },
};

/** Ringkasan jumlah temuan. */
export function SummaryBar({ summary, validating }) {
  if (!summary) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone={summary.error ? 'danger' : 'neutral'}>✕ {summary.error} galat</Badge>
      <Badge tone={summary.warning ? 'warning' : 'neutral'}>⚠ {summary.warning} peringatan</Badge>
      <Badge tone="success">✓ {summary.passed} lolos</Badge>
      {validating && <span className="text-xs text-slate-500"><i className="fas fa-spinner fa-spin mr-1" aria-hidden="true" />memeriksa…</span>}
    </div>
  );
}

/** Daftar temuan; klik untuk menyorot token di editor. refPrefix: nama dokumen acuan di depan nomor butir. */
export function IssueList({ issues, passed, onFocus, onApply, refPrefix = 'SOP ' }) {
  const [showPassed, setShowPassed] = useState(false);
  return (
    <div className="space-y-2">
      {issues.length === 0 && (
        <div className="flex items-center gap-2 px-3 py-3 rounded-xl border border-[#60A945]/30 bg-[#8DC341]/10 text-sm font-semibold text-[#3f7a2c]">
          <CheckCircle2 size={18} aria-hidden="true" /> Tidak ada temuan. Sandi sesuai aturan yang diperiksa.
        </div>
      )}
      {issues.map((iss, idx) => {
        const L = LEVEL[iss.level] || LEVEL.info;
        const Ic = L.icon;
        const canFocus = iss.tokens?.length > 0;
        return (
          <div key={idx} className={`flex gap-2.5 px-3 py-2.5 rounded-xl border ${L.row}`}>
            <Ic size={17} className={`shrink-0 mt-0.5 ${L.ic}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-snug text-[#182168]">{iss.message}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                <span className="font-mono text-[11px] text-slate-500">{iss.rule} · {refPrefix}{iss.ref}</span>
                {canFocus && (
                  <button type="button" onClick={() => onFocus(iss.tokens)} className="font-display text-[11px] font-semibold text-[#1A499A] hover:underline">
                    Lihat di sandi
                  </button>
                )}
                {iss.suggestion && (
                  <button type="button" onClick={() => onApply(iss.suggestion)} className="inline-flex items-center gap-1 font-display text-[11px] font-semibold text-[#3f7a2c] hover:underline">
                    <Wand2 size={12} aria-hidden="true" /> Perbaiki otomatis
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {passed?.length > 0 && (
        <div>
          <button type="button" onClick={() => setShowPassed((v) => !v)} className="inline-flex items-center gap-1 font-display text-xs font-semibold text-slate-600 hover:text-[#182168] mt-1">
            {showPassed ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Aturan lolos ({passed.length})
          </button>
          {showPassed && (
            <ul className={`${PANEL_CLASS} mt-2 p-3 grid sm:grid-cols-2 gap-x-4 gap-y-1`}>
              {passed.map((p) => (
                <li key={p.rule} className="flex items-start gap-1.5 text-[12px] text-slate-700">
                  <CheckCircle2 size={13} className="shrink-0 mt-0.5 text-[#60A945]" aria-hidden="true" />
                  <span><span className="font-mono text-slate-500">{p.rule}</span> {p.label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const fmtObs = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}Z`;
};

function TafBox({ title, item, onLoad, loadLabel = 'Muat ke editor', extra }) {
  if (!item) return null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-xs font-semibold text-slate-600">
          {title} · {item.forecaster || 'Belum di-assign'}
        </p>
        {onLoad && (
          <button type="button" onClick={() => onLoad(item.sandi)} className="font-display text-[11px] font-semibold text-[#1A499A] hover:underline">{loadLabel}</button>
        )}
      </div>
      <p className={`${PANEL_CLASS} px-3 py-2 font-mono text-[12px] font-semibold text-[#182168] break-words`}>{item.sandi}</p>
      {extra}
    </div>
  );
}

/** Status & tombol "Ambil METAR terbaru" dari n8n (WATT → Data METAR; WATA tidak disimpan). */
function MetarSyncLine({ context, metarSync, autoTries, onSyncMetar }) {
  if (!onSyncMetar) return null;
  const loading = metarSync?.state === 'loading';
  const live = context?.metarSource === 'langsung';
  const expected = context?.metarExpectedIso;
  const hhmm = (iso) => {
    const d = new Date(iso);
    return `${String(d.getUTCHours()).padStart(2, '0')}.${String(d.getUTCMinutes()).padStart(2, '0')}`;
  };
  let msg = null;
  if (loading) {
    msg = <span className="text-slate-600">Mengambil METAR terbaru dari GTS (n8n)…</span>;
  } else if (metarSync?.state === 'error') {
    msg = <span className="text-[#DD101A]">{metarSync.message}</span>;
  } else if (context?.metarStale && expected) {
    msg = (
      <span className="text-[#7a5a00]">
        METAR {fmtObs(expected)} belum {live ? 'diterima dari GTS' : 'ada di Data METAR'} (GTS biasanya mengirim menit 00–03).
        {autoTries > 0 && autoTries < 3 ? ' Dicoba ulang otomatis tiap 60 detik.' : autoTries >= 3 ? ' Coba lagi dengan tombol di samping.' : ''}
      </span>
    );
  } else if (metarSync?.state === 'done' && metarSync.at) {
    msg = (
      <span className="text-slate-500">
        {live ? 'METAR diambil dari GTS' : 'Data METAR diperbarui'} {hhmm(metarSync.at)} UTC{live ? ', tidak disimpan ke Data METAR' : ''}{metarSync.inserted ? ` · ${metarSync.inserted} METAR baru` : ''}.
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
      <p className="min-w-0 flex-1">{msg}</p>
      <button
        type="button"
        onClick={onSyncMetar}
        disabled={loading}
        className="inline-flex items-center gap-1 font-display text-[11px] font-semibold text-[#1A499A] hover:underline disabled:opacity-50 disabled:no-underline"
      >
        <RefreshCw size={12} className={loading ? 'animate-spin' : ''} aria-hidden="true" /> Ambil METAR terbaru
      </button>
    </div>
  );
}

/** Konteks: METAR terakhir (WATT, WATA) & TAF di Data TAF (hanya WATT). */
export function ContextPanel({ context, icao, onLoad, metarSync, autoTries = 0, onSyncMetar }) {
  if (icao === 'WATW') {
    return <p className="text-[13px] text-slate-600">WATW tidak memiliki METAR, jadi pembandingan dengan METAR dilewati. Aturan SOP lainnya tetap diperiksa.</p>;
  }
  if (icao && icao !== 'WATT' && icao !== 'WATA') {
    return <p className="text-[13px] text-slate-600">METAR pembanding belum tersedia untuk {icao}; perbandingan dilewati.</p>;
  }
  if (!context) return <p className="text-[13px] text-slate-500">Konteks muncul setelah sandi divalidasi.</p>;
  const { metar, slotTaf, previousSlotTaf, metarRefIso } = context;
  const refLabel = metarRefIso ? fmtObs(metarRefIso) : '';
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <p className="font-display text-xs font-semibold text-slate-600">METAR/SPECI terakhir {metar ? `· ${fmtObs(metar.observedAt)}` : ''} {refLabel ? <span className="font-normal text-slate-500">(sampai waktu terbit {refLabel})</span> : null}</p>
        <MetarSyncLine context={context} metarSync={metarSync} autoTries={autoTries} onSyncMetar={onSyncMetar} />
        {metar ? (
          <>
            <p className={`${PANEL_CLASS} px-3 py-2 font-mono text-[12px] font-semibold text-[#182168] break-words`}>{metar.sandi}</p>
            {metar.reasons?.length ? (
              <p className="text-[12px] text-[#7a5a00]">⚠ Berbeda signifikan: {metar.reasons.join('; ')}</p>
            ) : (
              <p className="text-[12px] text-[#3f7a2c]">✓ Kondisi awal TAF tidak berbeda signifikan dari METAR.</p>
            )}
          </>
        ) : (
          <p className="text-[12px] text-slate-500">Tidak ada METAR/SPECI {icao === 'WATA' ? 'WATA' : 'di Data METAR'} dalam 3 jam sampai waktu terbit{refLabel ? ` (${refLabel})` : ''}{icao === 'WATA' ? '; pembandingan dilewati' : ''}.</p>
        )}
      </div>
      <TafBox
        title={slotTaf?.same ? 'Slot ini (sama dengan sandi)' : 'TAF tersimpan di slot ini'}
        item={slotTaf}
        onLoad={slotTaf && !slotTaf.same ? onLoad : null}
        extra={
          slotTaf && (slotTaf.removed?.length || slotTaf.added?.length) ? (
            <p className="text-[12px] text-slate-600">
              Perbedaan COR: {slotTaf.removed?.length ? <span className="text-[#DD101A] font-mono line-through mr-2">{slotTaf.removed.join(' ')}</span> : null}
              {slotTaf.added?.length ? <span className="text-[#3f7a2c] font-mono">{slotTaf.added.join(' ')}</span> : null}
            </p>
          ) : null
        }
      />
      <TafBox title="TAF slot sebelumnya" item={previousSlotTaf} onLoad={onLoad} />
      {icao !== 'WATA' && !slotTaf && !previousSlotTaf && <p className="text-[12px] text-slate-500">Belum ada TAF di Data TAF untuk slot ini maupun slot sebelumnya.</p>}
    </div>
  );
}
