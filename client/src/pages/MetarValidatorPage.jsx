import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudRain, ClipboardCheck, TrendingUp, Radar, Languages, Send, Copy, FileText, Eraser, Sparkles, Clock, History } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { FormCard, Field, Button, SegmentedTabs, SessionBanner, fieldClass, PANEL_CLASS } from '@/components/form';
import GtsSendModal from '@/components/modals/GtsSendModal';
import TafEditor from '@/components/tafValidator/TafEditor';
import { SummaryBar, IssueList } from '@/components/tafValidator/TafPanels';
import { TrendList, MetarContextPanel } from '@/components/metarValidator/MetarPanels';

const MINUTE = 60000;
const DAY = 86400000;
const pad2 = (n) => String(n).padStart(2, '0');
const ddhhmm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`; };
const hm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`; };
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
/** Waktu METAR rutin yang sedang dibuat: slot 30 menit terdekat. */
const routineTime = (now) => Math.round(now / (30 * MINUTE)) * 30 * MINUTE;
const BBB_OPTIONS = ['', 'CCA', 'CCB', 'CCC', 'RRA', 'RRB', 'RRC'];
const HEAD_RE = /\b(METAR|SPECI)\b(\s+COR\b)?(\s+[A-Z]{4}\b)?/;

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** embedded: tampil di modal Tools dashboard (judul sudah ada di kepala modal). */
export default function MetarValidatorPage({ embedded = false }) {
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  // Dari Data METAR: { sandi, refDate } lewat state navigasi.
  const [navTarget] = useState(() => (!embedded && location.state?.sandi ? location.state : null));
  const [now, setNow] = useState(() => Date.now());
  const [aerodromes, setAerodromes] = useState([{ icao: 'WATT', name: 'El Tari' }]);
  const [head, setHead] = useState({ jenis: 'METAR', cor: false, icao: 'WATT' });
  const [sandi, setSandi] = useState(() => String(navTarget?.sandi || '').toUpperCase());
  const [refDate, setRefDate] = useState(() => navTarget?.refDate || null); // acuan bulan untuk cek METAR terdahulu; null = hari ini
  const [result, setResult] = useState(null);
  const [resultFor, setResultFor] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');
  const [activeTokens, setActiveTokens] = useState([]);
  const [sync, setSync] = useState({ state: 'idle' });
  const [tick, setTick] = useState(0);
  const [bbb, setBbb] = useState(null); // null = ikuti saran
  const [gtsOpen, setGtsOpen] = useState(false);
  const textareaRef = useRef(null);
  const reqId = useRef(0);
  const autoSynced = useRef('');

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api.getTafAerodromes().then((r) => { if (r?.items?.length) setAerodromes(r.items); }).catch(() => {});
  }, []);

  const formSession = useFormSession({
    formId: 'metar-validator',
    enabled: Boolean(sandi.trim()),
    snapshot: { sandi, head, refDate },
    shouldRestore: () => !navTarget, // sandi kiriman didahulukan dari draf
    onRestore: (d) => {
      if (d.sandi) setSandi(d.sandi);
      if (d.head?.icao) setHead(d.head);
      if (d.refDate) setRefDate(d.refDate);
    },
  });

  // Hapus state navigasi agar refresh tidak menerapkannya lagi.
  useEffect(() => {
    if (navTarget) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Validasi (debounce 500 ms)
  const runValidate = useCallback(async (text, ref) => {
    const id = ++reqId.current;
    if (!text.trim()) { setResult(null); setResultFor(''); setError(''); setValidating(false); return; }
    setValidating(true);
    try {
      const res = await api.validateMetar({ sandi: text, refDate: ref || undefined });
      if (id !== reqId.current) return;
      setResult(res);
      setResultFor(text);
      setError('');
    } catch (err) {
      if (id === reqId.current) setError(err.message || 'Gagal memvalidasi METAR.');
    } finally {
      if (id === reqId.current) setValidating(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => runValidate(sandi, refDate), 500);
    return () => clearTimeout(t);
  }, [sandi, refDate, runValidate, tick]);

  const syncMetar = useCallback(async () => {
    setSync({ state: 'loading' });
    try {
      await api.syncTafValidatorMetar();
      setSync({ state: 'done' });
    } catch (err) {
      setSync({ state: 'error', message: err.message || 'Gagal mengambil METAR terbaru.' });
    }
    setTick((n) => n + 1);
  }, []);

  // Laporan sebelumnya belum ada di Data METAR → ambil dari n8n sekali per jam pengamatan.
  const stale = Boolean(result?.context?.stale);
  const expected = result?.context?.expectedIso || '';
  useEffect(() => {
    if (!stale || !expected || autoSynced.current === expected) return;
    autoSynced.current = expected;
    syncMetar();
  }, [stale, expected, syncMetar]);

  // Pilihan di header mengikuti sandi yang diketik.
  const P = result?.parsed;
  const fresh = Boolean(result) && resultFor === sandi;
  const parsedHead = P?.icao ? `${P.jenis}|${P.cor}|${P.icao}` : '';
  useEffect(() => {
    if (!parsedHead || !fresh) return;
    const [jenis, cor, icao] = parsedHead.split('|');
    setHead((h) => ({ jenis, cor: cor === 'true', icao: aerodromes.some((a) => a.icao === icao) ? icao : h.icao }));
  }, [parsedHead, fresh, aerodromes]);

  /** Ubah jenis/COR/bandara: kepala sandi di editor ikut berubah. */
  const changeHead = (patch) => {
    const h = { ...head, ...patch };
    setHead(h);
    setSandi((s) => (HEAD_RE.test(s) ? s.replace(HEAD_RE, `${h.jenis}${h.cor ? ' COR' : ''} ${h.icao}`) : s));
  };

  const templateText = (ms) => `${head.jenis}${head.cor ? ' COR' : ''} ${head.icao} ${ddhhmm(ms)}Z `;
  const insertTemplate = () => {
    if (sandi.trim() && !window.confirm('Ganti isi editor dengan template?')) return;
    const t = Date.now();
    const text = templateText(head.jenis === 'SPECI' ? Math.floor(t / MINUTE) * MINUTE : routineTime(t));
    setRefDate(null);
    setSandi(text);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) { el.focus(); el.setSelectionRange(text.length, text.length); }
    });
  };

  const tokensById = useMemo(() => Object.fromEntries((result?.tokens || []).map((t) => [t.i, t])), [result]);
  const focusTokens = (ids) => {
    setActiveTokens(ids);
    const toks = ids.map((i) => tokensById[i]).filter(Boolean);
    const el = textareaRef.current;
    if (el && toks.length && fresh) {
      el.focus();
      el.setSelectionRange(Math.min(...toks.map((t) => t.start)), Math.max(...toks.map((t) => t.end)));
    }
    setTimeout(() => setActiveTokens([]), 2500);
  };

  const applySuggestion = (sg) => {
    if (!fresh) return;
    if (sg.appendEq) { setSandi((s) => `${s.replace(/\s+$/, '')}=`); return; }
    if (sg.edits) setSandi((s) => [...sg.edits].sort((a, b) => b.start - a.start).reduce((t, e) => t.slice(0, e.start) + e.text + t.slice(e.end), s));
  };

  // Saran BBB berlaku lagi bila laporannya berganti (jenis, COR, bandara, atau jam).
  const reportKey = `${parsedHead}|${P?.obsIso || ''}`;
  useEffect(() => { setBbb(null); }, [reportKey]);

  const nError = result?.summary?.error || 0;
  const bulletin = result?.bulletin;
  const bulletinBbb = bbb ?? bulletin?.bbb ?? '';
  const bulletinText = bulletin ? `${bulletin.ttaaii} ${P.icao} ${bulletin.time}${bulletinBbb ? ` ${bulletinBbb}` : ''}\n${result.normalized}` : '';
  const obsAge = P?.obsIso ? now - Date.parse(P.obsIso) : 0;
  const gtsBlocked = !fresh || !bulletin
    ? 'Lengkapi sandi sampai heading buletin terbentuk.'
    : refDate && Math.abs(Date.parse(`${refDate}T12:00:00Z`) - now) > 1.5 * DAY || obsAge > DAY
      ? 'Laporan ini sudah lebih dari 24 jam.'
      : obsAge < -30 * MINUTE ? 'Jam pengamatan masih lebih dari 30 menit lagi.' : '';

  const doCopy = async (kind) => {
    if (nError && !window.confirm(`Masih ada ${nError} galat pada sandi. Tetap menyalin?`)) return;
    const ok = await copyText(kind === 'bulletin' ? bulletinText : result.normalized);
    showToast(ok ? (kind === 'bulletin' ? 'Buletin (heading + sandi) disalin.' : `Sandi ${P?.jenis || 'METAR'} disalin.`) : 'Gagal menyalin ke clipboard.', ok ? 'success' : 'error');
  };

  const resetAll = () => {
    formSession.clearSession();
    setSandi('');
    setHead({ jenis: 'METAR', cor: false, icao: 'WATT' });
    setRefDate(null);
  };

  const archiveMode = Boolean(refDate) && Math.abs(Date.parse(`${refDate}T12:00:00Z`) - now) > 1.5 * DAY;

  return (
    <div className="max-w-[1600px] mx-auto p-4 md:p-6 space-y-5">
      <section className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className={embedded ? 'hidden' : 'flex items-center gap-3 min-w-0'}>
            <span className="w-11 h-11 rounded-xl bg-[#2A9DD8]/15 text-[#1A499A] flex items-center justify-center shrink-0"><CloudRain size={22} /></span>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-[#182168] leading-tight">METAR Validator</h1>
              <p className="text-[13px] text-slate-600">Validasi sandi METAR/SPECI sesuai Perdeputi BMKG No. 1/2017 dan kirim buletinnya ke GTS.</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#182168]"><Clock size={15} /> {hm(now)} UTC</span>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_auto_auto_minmax(0,0.8fr)] items-end">
          <Field label="Bandara" htmlFor="mv-icao">
            <select id="mv-icao" value={head.icao} onChange={(e) => changeHead({ icao: e.target.value })} className={fieldClass()}>
              {aerodromes.map((a) => <option key={a.icao} value={a.icao}>{a.icao} · {a.name}</option>)}
            </select>
          </Field>
          <Field label="Jenis">
            <SegmentedTabs items={[{ id: 'METAR', label: 'METAR' }, { id: 'SPECI', label: 'SPECI' }]} value={head.jenis} onChange={(jenis) => changeHead({ jenis })} />
          </Field>
          <Field label="Status">
            <SegmentedTabs items={[{ id: 'baru', label: 'Baru' }, { id: 'cor', label: 'COR' }]} value={head.cor ? 'cor' : 'baru'} onChange={(v) => changeHead({ cor: v === 'cor' })} />
          </Field>
          <Field label="Tanggal pengamatan (UTC)" htmlFor="mv-date">
            <input
              id="mv-date"
              type="date"
              value={refDate || (P?.obsIso ? P.obsIso.slice(0, 10) : ymd(now))}
              onChange={(e) => setRefDate(e.target.value || null)}
              className={fieldClass()}
            />
          </Field>
        </div>
        {archiveMode && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A9DD8]/30 bg-[#2A9DD8]/8 px-4 py-2.5">
            <p className="flex items-center gap-2 text-[13px] text-[#182168]">
              <History size={16} className="text-[#2A9DD8] shrink-0" />
              <span><b className="font-display">Cek METAR terdahulu</b> — tanggal sandi (DDHHmm) dibaca di sekitar {new Date(`${refDate}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.</span>
            </p>
            <Button variant="secondary" size="sm" onClick={() => setRefDate(null)}>Kembali ke hari ini</Button>
          </div>
        )}
      </section>

      <SessionBanner restoredAt={formSession.restoredAt} label="draf sandi METAR" onReset={resetAll} />

      {/* Layar sempit: satu kolom dengan Hasil validasi tepat di bawah editor (order), lalu dua kolom di xl */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start">
        <div className="contents xl:block xl:space-y-5 min-w-0">
          <FormCard
            title="1. Sandi METAR/SPECI" className="order-1 min-w-0"
            subtitle="Tempel atau ketik sandi; baris heading GTS diabaikan."
            icon={FileText}
            actions={
              <>
                <Button variant="secondary" size="sm" icon={Sparkles} onClick={insertTemplate}>Template</Button>
                <Button variant="secondary" size="sm" icon="fas fa-align-left" onClick={() => setSandi(result.normalized)} disabled={!fresh || !result.normalized || result.normalized === sandi}>Rapikan</Button>
                <Button variant="ghost" size="sm" icon={Eraser} onClick={() => setSandi('')} disabled={!sandi}>Kosongkan</Button>
              </>
            }
          >
            <TafEditor
              label="Sandi METAR/SPECI"
              value={sandi}
              onChange={setSandi}
              tokens={result?.tokens}
              tokensFor={resultFor}
              activeTokens={activeTokens}
              textareaRef={textareaRef}
              placeholder={`${templateText(routineTime(now))}12008KT 9999 SCT018 31/25 Q1010 NOSIG=`}
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-slate-500">
              <span><span className="underline decoration-wavy decoration-[#DD101A]">merah</span> = galat</span>
              <span><span className="underline decoration-wavy decoration-[#e5ad06]">kuning</span> = peringatan</span>
              <span className="text-[#1A499A]">biru = waktu</span>
              <span className="text-[#F36821]">oranye = TREND</span>
              <span className="text-slate-400">abu-abu = heading & RMK (teks bebas)</span>
            </div>
            {error && <p role="alert" className="mt-2 text-xs font-semibold text-[#DD101A]">{error}</p>}
          </FormCard>

          <FormCard title="TREND" className="order-4 min-w-0" subtitle="Prakiraan 2 jam sejak waktu pengamatan" icon={TrendingUp}>
            <TrendList trend={result?.trend} />
          </FormCard>

          <FormCard title="4. Terjemahan" className="order-5 min-w-0" subtitle="Arti sandi dalam bahasa Indonesia untuk dicek ulang" icon={Languages}>
            {result?.translation ? (
              <div className="space-y-1.5 text-[13.5px] leading-relaxed text-[#182168]">
                {result.translation.split('\n').map((l, i) => <p key={i}>{l}</p>)}
              </div>
            ) : (
              <p className="text-[13px] text-slate-500">Terjemahan muncul setelah sandi dibaca.</p>
            )}
          </FormCard>
        </div>

        <div className="contents xl:block xl:space-y-5 min-w-0">
          <FormCard
            title="2. Hasil validasi" className="order-2 min-w-0"
            icon={ClipboardCheck}
            tone={!result ? 'default' : result.summary.error ? 'danger' : result.summary.warning ? 'warning' : 'success'}
            actions={<SummaryBar summary={result?.summary} validating={validating} />}
          >
            {result ? (
              <>
                <IssueList issues={result.issues} passed={result.passed} onFocus={focusTokens} onApply={applySuggestion} refPrefix="" />
                <p className="mt-3 text-[11px] text-slate-500">Nomor butir merujuk Lampiran Peraturan Deputi Bidang Meteorologi BMKG No. 1 Tahun 2017.</p>
              </>
            ) : (
              <p className="text-[13px] text-slate-500">{validating ? 'Memeriksa sandi…' : 'Tempel sandi METAR/SPECI untuk mulai validasi otomatis.'}</p>
            )}
          </FormCard>

          <FormCard title="3. Pembanding" className="order-3 min-w-0" subtitle="Laporan sebelumnya di Data METAR & kriteria SPECI" icon={Radar}>
            <MetarContextPanel context={result?.context} icao={P?.icao || head.icao} jenis={P?.jenis} sync={sync} onSync={syncMetar} />
          </FormCard>

          <FormCard title="5. Siap kirim" className="order-6 min-w-0" subtitle="Kirim ke GTS lewat n8n, atau salin ke BMKGsatu" icon={Send}>
            {result?.normalized ? (
              <div className="space-y-3">
                <pre className={`${PANEL_CLASS} px-3 py-2.5 font-mono text-[12.5px] font-semibold text-[#182168] whitespace-pre-wrap break-words`}>{bulletinText || result.normalized}</pre>
                {bulletin && (
                  <Field label="Kelompok BBB (heading)" htmlFor="mv-bbb" hint="CCx = koreksi, RRx = terlambat. COR otomatis CCA; koreksi berikutnya CCB.">
                    <select id="mv-bbb" value={bulletinBbb} onChange={(e) => setBbb(e.target.value)} className={fieldClass({ size: 'sm', mono: true, className: 'max-w-[10rem]' })}>
                      {BBB_OPTIONS.map((o) => <option key={o || 'none'} value={o}>{o || '— (tanpa)'}</option>)}
                    </select>
                  </Field>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" icon={Send} onClick={() => setGtsOpen(true)} disabled={Boolean(gtsBlocked)} title={gtsBlocked || undefined}>Kirim ke GTS</Button>
                  <Button variant="secondary" icon={Copy} onClick={() => doCopy('sandi')} disabled={!fresh}>Salin {P?.jenis || 'METAR'}</Button>
                  {bulletin && <Button variant="secondary" icon={Copy} onClick={() => doCopy('bulletin')} disabled={!fresh}>Salin Buletin</Button>}
                </div>
                {gtsBlocked && fresh && <p className="text-[12px] font-semibold text-slate-600">Belum bisa dikirim ke GTS: {gtsBlocked}</p>}
                <p className="text-[12px] text-slate-500">Tidak disimpan ke Data METAR: laporan yang sudah terkirim masuk sendiri dari GTS, sehingga tidak tercatat dua kali.</p>
              </div>
            ) : (
              <p className="text-[13px] text-slate-500">Belum ada sandi.</p>
            )}
          </FormCard>
        </div>
      </div>
      {gtsOpen && bulletinText && (
        <GtsSendModal
          title={`${P.jenis}${P.cor ? ' COR' : ''} ${P.icao}`}
          buletin={bulletinText}
          warning={nError > 0 ? `Masih ada ${nError} galat pada sandi ini. Perbaiki dulu, kecuali memang harus dikirim apa adanya.` : ''}
          send={(force) => api.sendMetarGts({ sandi, bbb: bulletinBbb, allowErrors: nError > 0, force })}
          onClose={() => setGtsOpen(false)}
        />
      )}
    </div>
  );
}
