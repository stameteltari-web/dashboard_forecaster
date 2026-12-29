import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { History, CheckSquare, ClipboardCheck, ListTree, Radar, Languages, Send, Copy, Save, FileText, Eraser, Sparkles, Clock } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { useEditPresence } from '@/hooks/useEditPresence';
import GtsSendModal from '@/components/modals/GtsSendModal';
import { FormCard, Field, Button, Badge, SegmentedTabs, SessionBanner, EditPresenceBanner, fieldClass, PANEL_CLASS } from '@/components/form';
import TafEditor from '@/components/tafValidator/TafEditor';
import StructureTimeline from '@/components/tafValidator/StructureTimeline';
import { SummaryBar, IssueList, ContextPanel } from '@/components/tafValidator/TafPanels';

const HOUR = 3600000;
const SLOTS = ['00', '06', '12', '18'];
const pad2 = (n) => String(n).padStart(2, '0');
const ddhh = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}`; };
const ddhhmm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`; };
const hm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`; };
const slotMsOf = (tanggal, jam) => Date.parse(`${tanggal}T${jam}:00:00Z`);
const splitSlot = (ms) => ({ tanggal: new Date(ms).toISOString().slice(0, 10), jam: pad2(new Date(ms).getUTCHours()) });
const nextSlot = (now) => splitSlot(Math.floor((now + 30 * 60000) / (6 * HOUR)) * 6 * HOUR + 6 * HOUR);
const currentSlot = (now) => splitSlot(Math.floor(now / (6 * HOUR)) * 6 * HOUR);
const BBB_OPTIONS = ['', 'AAA', 'AAB', 'AAC', 'CCA', 'CCB', 'CCC', 'RRA', 'RRB', 'RRC'];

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
export default function TafValidatorPage({ embedded = false }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  // Dari kartu "TAF Hari Ini" di dashboard: { tafSlot: {tanggal, jam}, sandi? } lewat state navigasi.
  const [navTarget] = useState(() => (location.state?.tafSlot?.tanggal ? location.state : null));
  const [now, setNow] = useState(() => Date.now());
  const [aerodromes, setAerodromes] = useState([{ icao: 'WATT', name: 'El Tari', heading: 'FTID33' }]);
  const [icao, setIcao] = useState('WATT');
  const [jenis, setJenis] = useState('TAF');
  const [slot, setSlot] = useState(() => (navTarget ? { ...navTarget.tafSlot } : nextSlot(Date.now())));
  const [sandi, setSandi] = useState(() => String(navTarget?.sandi || '').toUpperCase());
  // Acuan tanggal untuk cek TAF terdahulu: diisi saat tanggal slot diubah manual. null = bulan terdekat ke hari ini.
  const [refDate, setRefDate] = useState(() => navTarget?.refDate || null);
  const [result, setResult] = useState(null);
  const [resultFor, setResultFor] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');
  const [activeTokens, setActiveTokens] = useState([]);
  const [bbb, setBbb] = useState(null); // null = ikuti saran server
  const [saving, setSaving] = useState(false);
  const [gtsOpen, setGtsOpen] = useState(false);
  const textareaRef = useRef(null);
  const reqId = useRef(0);
  // Ambil METAR terbaru dari n8n bila METAR jam penuh terakhir belum ada (GTS mengirim menit 00–03). WATA tidak disimpan.
  const [metarSync, setMetarSync] = useState({ state: 'idle' });
  const [metarTick, setMetarTick] = useState(0);
  const autoMetar = useRef({ key: '', count: 0 });

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api.getTafAerodromes().then((r) => { if (r?.items?.length) setAerodromes(r.items); }).catch(() => {});
  }, []);

  const formSession = useFormSession({
    formId: 'taf-validator',
    enabled: Boolean(sandi.trim()),
    snapshot: { sandi, icao, jenis, slot, refDate },
    // Navigasi dari dashboard didahulukan: draf hanya dipulihkan bila untuk slot yang sama dan tanpa sandi kiriman.
    shouldRestore: (d) => !navTarget || (!navTarget.sandi && d.slot?.tanggal === navTarget.tafSlot.tanggal && d.slot?.jam === navTarget.tafSlot.jam),
    onRestore: (d) => {
      if (d.sandi) setSandi(d.sandi);
      if (d.icao) setIcao(d.icao);
      if (d.jenis) setJenis(d.jenis);
      if (d.slot?.tanggal && d.slot?.jam) setSlot(d.slot);
      if (d.refDate) setRefDate(d.refDate);
    },
  });

  // Hapus state navigasi agar refresh tidak menerapkannya lagi.
  useEffect(() => {
    if (navTarget) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Validasi (debounce 600 ms)
  const runValidate = useCallback(async (text, opts) => {
    const id = ++reqId.current;
    if (!text.trim()) { setResult(null); setResultFor(''); setError(''); return; }
    setValidating(true);
    try {
      const res = await api.validateTaf({ sandi: text, icao: opts.icao, jenis: opts.jenis, refDate: opts.refDate || undefined });
      if (id !== reqId.current) return;
      setResult(res);
      setResultFor(text);
      setError('');
    } catch (err) {
      if (id === reqId.current) setError(err.message || 'Gagal memvalidasi TAF.');
    } finally {
      if (id === reqId.current) setValidating(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => runValidate(sandi, { icao, jenis, refDate }), metarTick ? 0 : 600);
    return () => clearTimeout(t);
  }, [sandi, icao, jenis, refDate, runValidate, metarTick]);

  const syncMetar = useCallback(async (station, { auto = false } = {}) => {
    setMetarSync({ state: 'loading', auto, icao: station });
    try {
      const r = await api.syncTafValidatorMetar(station);
      setMetarSync({ state: 'done', auto, icao: station, at: r.syncedAt, inserted: r.insertedCount || 0 });
    } catch (err) {
      setMetarSync({ state: 'error', auto, icao: station, message: err.message || 'Gagal mengambil METAR terbaru.' });
    }
    setMetarTick((n) => n + 1); // validasi ulang dengan METAR terbaru
  }, []);

  // Otomatis: maksimal 3 kali per jam METAR (langsung, lalu tiap 60 detik) selama METAR jam itu belum ada.
  const metarStale = Boolean(result?.context?.metarStale);
  const metarExpected = result?.context?.metarExpectedIso || '';
  const metarIcao = result?.parsed?.icao || '';
  const metarKey = metarExpected ? `${metarIcao}_${metarExpected}` : '';
  useEffect(() => {
    if (!metarStale || !metarKey || metarSync.state === 'loading') return undefined;
    const tries = autoMetar.current;
    if (tries.key !== metarKey) { tries.key = metarKey; tries.count = 0; }
    if (tries.count >= 3) return undefined;
    const t = setTimeout(() => { tries.count += 1; syncMetar(metarIcao, { auto: true }); }, tries.count === 0 ? 0 : 60000);
    return () => clearTimeout(t);
  }, [metarStale, metarKey, metarIcao, metarSync.state, syncMetar]);

  useEffect(() => { setBbb(null); }, [result?.bulletin?.suggestedBbb]);

  // Header mengikuti sandi: bandara, jenis, dan slot/tanggal diambil dari sandi yang sudah terbaca.
  // ICAO di luar daftar tidak disalin (pilihan tetap, galat A2 tampil di hasil).
  const parsedIcao = result?.parsed?.icao;
  const parsedJenis = result?.parsed?.jenis;
  const parsedSlotKey = result?.parsed?.slot ? `${result.parsed.slot.tanggal}_${result.parsed.slot.jam}` : '';
  useEffect(() => {
    if (!result || resultFor !== sandi) return;
    if (parsedIcao && parsedIcao !== icao && aerodromes.some((a) => a.icao === parsedIcao)) setIcao(parsedIcao);
    if (parsedJenis && parsedJenis !== jenis) setJenis(parsedJenis);
    if (parsedSlotKey && parsedSlotKey !== `${slot.tanggal}_${slot.jam}`) setSlot({ ...result.parsed.slot });
    // Mode TAF terdahulu: acuan ikut tanggal slot hasil baca sandi agar tetap konsisten.
    if (refDate && result.parsed?.slot?.tanggal && result.parsed.slot.tanggal !== refDate) setRefDate(result.parsed.slot.tanggal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsedIcao, parsedJenis, parsedSlotKey, resultFor]);

  // ── Jendela kirim slot terpilih (15.c.4)
  const slotStart = slotMsOf(slot.tanggal, slot.jam);
  const sendOpen = slotStart - HOUR;
  const sendClose = slotStart - 45 * 60000;
  const sendState = jenis !== 'TAF' ? null : now < sendOpen ? 'belum' : now <= sendClose ? 'buka' : now < slotStart + 6 * HOUR ? 'lewat' : null;

  const changeJenis = (j) => {
    setJenis(j);
    setSlot(j === 'TAF' ? nextSlot(Date.now()) : currentSlot(Date.now()));
  };

  const insertTemplate = () => {
    const ad = aerodromes.find((a) => a.icao === icao);
    const validity = (ad?.validityHours || 24) * HOUR;
    const t = Date.now();
    let issue; let start;
    if (jenis === 'TAF') { issue = slotStart - HOUR; start = slotStart; }
    else {
      issue = Math.floor(t / 60000) * 60000;
      start = jenis === 'AMD' ? Math.max(slotStart, Math.ceil(t / HOUR) * HOUR) : slotStart;
    }
    const head = `TAF ${jenis === 'TAF' ? '' : `${jenis} `}${icao} ${ddhhmm(issue)}Z ${ddhh(start)}/${ddhh(slotStart + validity)} `;
    if (sandi.trim() && !window.confirm('Ganti isi editor dengan template slot?')) return;
    setSandi(head);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) { el.focus(); el.setSelectionRange(head.length, head.length); }
    });
  };

  const tokensById = useMemo(() => Object.fromEntries((result?.tokens || []).map((t) => [t.i, t])), [result]);
  const resultFresh = result && resultFor === sandi;

  const focusTokens = (ids) => {
    setActiveTokens(ids);
    const toks = ids.map((i) => tokensById[i]).filter(Boolean);
    const el = textareaRef.current;
    if (el && toks.length && resultFresh) {
      el.focus();
      el.setSelectionRange(Math.min(...toks.map((t) => t.start)), Math.max(...toks.map((t) => t.end)));
    }
    setTimeout(() => setActiveTokens([]), 2500);
  };

  const applySuggestion = (sg) => {
    if (!resultFresh) return;
    if (sg.appendEq) { setSandi((s) => `${s.replace(/\s+$/, '')}=`); return; }
    if (sg.token != null && sg.replace) {
      const t = tokensById[sg.token];
      if (t) setSandi((s) => s.slice(0, t.start) + sg.replace + s.slice(t.end));
      return;
    }
    if (sg.join) {
      const [a, b] = sg.join.map((i) => tokensById[i]);
      if (a && b) setSandi((s) => s.slice(0, a.end) + s.slice(b.start));
    }
  };

  const tidy = () => { if (result?.normalized) setSandi(result.normalized); };

  const confirmIfErrors = (action) => {
    const n = result?.summary?.error || 0;
    return n === 0 || window.confirm(`Masih ada ${n} galat pada sandi. Tetap ${action}?`);
  };

  const bulletinBbb = bbb ?? result?.bulletin?.suggestedBbb ?? '';
  const bulletinText = result?.bulletin
    ? `${result.bulletin.ttaaii} ${icaoOf(result)} ${result.bulletin.time}${bulletinBbb ? ` ${bulletinBbb}` : ''}\n${result.normalized}`
    : '';

  const doCopy = async (kind) => {
    if (!result?.normalized || !confirmIfErrors('menyalin')) return;
    const ok = await copyText(kind === 'bulletin' ? bulletinText : result.normalized);
    showToast(ok ? (kind === 'bulletin' ? 'Buletin (heading + TAF) disalin.' : 'Sandi TAF disalin.') : 'Gagal menyalin ke clipboard.', ok ? 'success' : 'error');
  };

  const canSave = resultFresh && result?.parsed?.icao === 'WATT' && result?.parsed?.slot && !result?.parsed?.nil;
  const doSave = async () => {
    if (!canSave || !confirmIfErrors('menyimpan')) return;
    const { tanggal, jam } = result.parsed.slot;
    const payload = {
      tanggal,
      jam,
      taf: result.normalized,
      stationIcao: 'WATT',
      forecasterId: user?.id || null,
      forecasterName: user?.display_name || user?.username || null,
    };
    setSaving(true);
    try {
      let res = await api.saveTafDb(payload);
      if (res?.status === 'CONFIRM') {
        const ex = res.details || {};
        const ok = window.confirm(`Slot ${tanggal} jam ${jam} UTC sudah berisi TAF (${ex.existingForecaster || '-'}):\n\n${ex.existingTaf || ''}\n\nTimpa dengan sandi ini?`);
        if (!ok) { setSaving(false); return; }
        res = await api.saveTafDb({ ...payload, forceUpdate: true });
      }
      showToast(res?.message || 'TAF disimpan ke Data TAF.', 'success');
      runValidate(sandi, { icao, jenis });
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan ke Data TAF.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const loadToEditor = (text) => {
    if (sandi.trim() && !window.confirm('Ganti isi editor dengan TAF ini?')) return;
    setSandi(String(text || '').toUpperCase());
  };

  const resetAll = () => {
    formSession.clearSession();
    setSandi('');
    setJenis('TAF');
    setSlot(nextSlot(Date.now()));
    setRefDate(null);
  };

  const backToNow = () => {
    setRefDate(null);
    setSlot(jenis === 'TAF' ? nextSlot(Date.now()) : currentSlot(Date.now()));
  };
  // Mode cek TAF terdahulu aktif bila tanggal acuan bukan bulan berjalan / lebih dari 1 hari dari sekarang.
  const archiveMode = Boolean(refDate) && Math.abs(Date.parse(`${refDate}T12:00:00Z`) - now) > 36 * HOUR;

  const presence = useEditPresence({
    form: 'taf',
    kunci: `${slot.tanggal}_${slot.jam}`,
    label: `TAF ${slot.jam}Z tanggal ${slot.tanggal.split('-').reverse().join('-')}`,
    active: Boolean(sandi.trim()) && icao === 'WATT' && !archiveMode,
  });

  const P = result?.parsed;
  const nError = result?.summary?.error || 0;
  const gtsBlocked = !resultFresh || !result?.bulletin
    ? 'Sandi belum lengkap'
    : P?.endIso && Date.parse(P.endIso) <= now ? 'Masa berlaku TAF ini sudah lewat' : '';

  return (
    <div className="max-w-[1600px] mx-auto p-4 md:p-6 space-y-5">
      {/* Header */}
      <section className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className={embedded ? 'hidden' : 'flex items-center gap-3 min-w-0'}>
            <span className="w-11 h-11 rounded-xl bg-[#60A945]/15 text-[#3f7a2c] flex items-center justify-center shrink-0"><CheckSquare size={22} /></span>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-[#182168] leading-tight">TAF Validator</h1>
              <p className="text-[13px] text-slate-600">Validasi sandi TAF sesuai SOP TAF BMKG 2025 dan kirim buletinnya ke GTS.</p>
            </div>
          </div>
          <div className={embedded ? 'flex flex-wrap items-center gap-3' : 'flex flex-col items-end gap-1 text-right'}>
            <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#182168]"><Clock size={15} /> {hm(now)} UTC</span>
            {sendState && (
              <Badge tone={sendState === 'buka' ? 'success' : sendState === 'lewat' ? 'danger' : 'info'}>
                Kirim TAF {slot.jam}Z: {hm(sendOpen)}–{hm(sendClose)} UTC{sendState === 'buka' ? ' · dibuka' : sendState === 'lewat' ? ' · lewat (RRA)' : ''}
              </Badge>
            )}
          </div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_auto_auto_minmax(0,0.8fr)] items-end">
          <Field label="Bandara" htmlFor="tv-icao">
            <select id="tv-icao" value={icao} onChange={(e) => setIcao(e.target.value)} className={fieldClass()}>
              {aerodromes.map((a) => <option key={a.icao} value={a.icao}>{a.icao} · {a.name} ({a.heading})</option>)}
            </select>
          </Field>
          <Field label="Jenis">
            <SegmentedTabs items={[{ id: 'TAF', label: 'TAF' }, { id: 'AMD', label: 'AMD' }, { id: 'COR', label: 'COR' }]} value={jenis} onChange={changeJenis} />
          </Field>
          <Field label={jenis === 'TAF' ? 'Slot validitas (UTC)' : 'Slot TAF yang diganti'}>
            <SegmentedTabs items={SLOTS.map((s) => ({ id: s, label: s }))} value={slot.jam} onChange={(j) => setSlot((p) => ({ ...p, jam: j }))} />
          </Field>
          <Field label="Tanggal slot (UTC)" htmlFor="tv-date">
            <input id="tv-date" type="date" value={slot.tanggal} onChange={(e) => { if (!e.target.value) return; setSlot((p) => ({ ...p, tanggal: e.target.value })); setRefDate(e.target.value); }} className={fieldClass()} />
          </Field>
        </div>
        {archiveMode && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A9DD8]/30 bg-[#2A9DD8]/8 px-4 py-2.5">
            <p className="flex items-center gap-2 text-[13px] text-[#182168]">
              <History size={16} className="text-[#2A9DD8] shrink-0" />
              <span><b className="font-display">Cek TAF terdahulu</b> — tanggal sandi (DDHHmm) dibaca pada bulan {fmtMonth(refDate)}; METAR & TAF pembanding diambil dari masa itu. Jendela kirim tidak dinilai.</span>
            </p>
            <Button variant="secondary" size="sm" onClick={backToNow}>Kembali ke hari ini</Button>
          </div>
        )}
      </section>

      <SessionBanner restoredAt={formSession.restoredAt} label="draf sandi TAF" onReset={resetAll} />
      <EditPresenceBanner presence={presence} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start">
        {/* Kolom kiri */}
        <div className="space-y-5 min-w-0">
          <FormCard
            title="1. Sandi TAF"
            subtitle="Tempel atau ketik sandi; baris heading GTS diabaikan."
            icon={FileText}
            actions={
              <>
                <Button variant="secondary" size="sm" icon={Sparkles} onClick={insertTemplate}>Template slot</Button>
                <Button variant="secondary" size="sm" icon="fas fa-align-left" onClick={tidy} disabled={!resultFresh || result?.normalized === sandi}>Rapikan</Button>
                <Button variant="ghost" size="sm" icon={Eraser} onClick={() => setSandi('')} disabled={!sandi}>Kosongkan</Button>
              </>
            }
          >
            <TafEditor
              value={sandi}
              onChange={setSandi}
              tokens={result?.tokens}
              tokensFor={resultFor}
              activeTokens={activeTokens}
              textareaRef={textareaRef}
              placeholder={`TAF ${icao} ${ddhhmm(slotStart - HOUR)}Z ${ddhh(slotStart)}/${ddhh(slotStart + 24 * HOUR)} 12008KT 9999 SCT020=`}
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-slate-500">
              <span><span className="underline decoration-wavy decoration-[#DD101A]">merah</span> = galat</span>
              <span><span className="underline decoration-wavy decoration-[#e5ad06]">kuning</span> = peringatan</span>
              <span className="text-[#1A499A]">biru = waktu</span>
              <span className="text-[#F36821]">oranye = kelompok perubahan</span>
            </div>
            {error && <p className="mt-2 text-xs font-semibold text-[#DD101A]">{error}</p>}
          </FormCard>

          <FormCard title="Struktur & garis waktu" subtitle={P?.startIso ? `Validitas ${ddhh(Date.parse(P.startIso))}/${ddhh(Date.parse(P.endIso))} UTC` : 'Muncul setelah sandi dibaca'} icon={ListTree}>
            {result?.groups?.length ? (
              <StructureTimeline groups={result.groups} startIso={P?.startIso} endIso={P?.endIso} />
            ) : (
              <p className="text-[13px] text-slate-500">{P?.nil ? 'TAF NIL — tidak ada isi prakiraan.' : P?.cnl ? 'TAF CNL — prakiraan dibatalkan.' : 'Belum ada struktur.'}</p>
            )}
          </FormCard>

          <FormCard title="4. Terjemahan" subtitle="Arti sandi dalam bahasa Indonesia untuk dicek ulang" icon={Languages}>
            {result?.translation ? (
              <div className="space-y-1.5 text-[13.5px] leading-relaxed text-[#182168]">
                {result.translation.split('\n').map((l, i) => <p key={i}>{l}</p>)}
              </div>
            ) : (
              <p className="text-[13px] text-slate-500">Terjemahan muncul setelah sandi dibaca.</p>
            )}
          </FormCard>
        </div>

        {/* Kolom kanan */}
        <div className="space-y-5 min-w-0">
          <FormCard
            title="2. Hasil validasi"
            icon={ClipboardCheck}
            tone={!result ? 'default' : result.summary.error ? 'danger' : result.summary.warning ? 'warning' : 'success'}
            actions={<SummaryBar summary={result?.summary} validating={validating} />}
          >
            {result ? (
              <IssueList issues={result.issues} passed={result.passed} onFocus={focusTokens} onApply={applySuggestion} />
            ) : (
              <p className="text-[13px] text-slate-500">{validating ? 'Memeriksa sandi…' : 'Tempel sandi TAF untuk mulai validasi otomatis.'}</p>
            )}
          </FormCard>

          <FormCard title="3. Konteks" subtitle="METAR terakhir & TAF di Data TAF" icon={Radar}>
            <ContextPanel
              context={result?.context}
              icao={P?.icao || icao}
              onLoad={loadToEditor}
              metarSync={metarSync.icao === metarIcao ? metarSync : null}
              autoTries={metarKey && autoMetar.current.key === metarKey ? autoMetar.current.count : 0}
              onSyncMetar={() => syncMetar(metarIcao)}
            />
          </FormCard>

          <FormCard title="5. Siap kirim" subtitle="Kirim ke GTS lewat n8n, atau salin ke BMKGsatu" icon={Send}>
            {result?.normalized ? (
              <div className="space-y-3">
                <pre className={`${PANEL_CLASS} px-3 py-2.5 font-mono text-[12.5px] font-semibold text-[#182168] whitespace-pre-wrap break-words`}>{bulletinText || result.normalized}</pre>
                {result.bulletin && (
                  <Field label="Kelompok BBB (heading)" htmlFor="tv-bbb" hint="AAx = amandemen, CCx = koreksi, RRx = terlambat (14.c). Disarankan otomatis.">
                    <select id="tv-bbb" value={bulletinBbb} onChange={(e) => setBbb(e.target.value)} className={fieldClass({ size: 'sm', mono: true, className: 'max-w-[10rem]' })}>
                      {BBB_OPTIONS.map((o) => <option key={o || 'none'} value={o}>{o || '— (tanpa)'}</option>)}
                    </select>
                  </Field>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" icon={Send} onClick={() => setGtsOpen(true)} disabled={Boolean(gtsBlocked)} title={gtsBlocked || undefined}>Kirim ke GTS</Button>
                  <Button variant="secondary" icon={Copy} onClick={() => doCopy('taf')} disabled={!resultFresh}>Salin TAF</Button>
                  <Button variant="secondary" icon={Copy} onClick={() => doCopy('bulletin')} disabled={!resultFresh || !result.bulletin}>Salin Buletin</Button>
                  <Button variant="secondary" icon={Save} onClick={doSave} loading={saving} disabled={!canSave}>Simpan ke Data TAF</Button>
                </div>
                <p className="text-[12px] text-slate-500">
                  {P?.icao && P.icao !== 'WATT'
                    ? `Simpan ke Data TAF hanya untuk WATT (Data TAF belum membedakan bandara). TAF ${P.icao} tetap bisa dikirim ke GTS atau disalin.`
                    : P?.slot
                      ? `Disimpan ke slot ${P.slot.tanggal} jam ${P.slot.jam} UTC atas nama ${user?.display_name || user?.username || 'akun login'}.`
                      : 'Slot ditentukan dari periode validitas.'}
                </p>
              </div>
            ) : (
              <p className="text-[13px] text-slate-500">Belum ada sandi.</p>
            )}
          </FormCard>
        </div>
      </div>
      {gtsOpen && bulletinText && (
        <GtsSendModal
          title={`${P?.jenis === 'TAF' ? 'TAF' : `TAF ${P?.jenis}`} ${P?.icao}`}
          buletin={bulletinText}
          warning={nError > 0 ? `Masih ada ${nError} galat pada sandi ini. Perbaiki dulu, kecuali memang harus dikirim apa adanya.` : ''}
          send={(force) => api.sendTafGts({ sandi, icao, jenis, bbb: bulletinBbb, allowErrors: nError > 0, force })}
          onClose={() => setGtsOpen(false)}
        />
      )}
    </div>
  );
}

function fmtMonth(tanggal) {
  return new Date(`${tanggal}T12:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function icaoOf(result) {
  return result?.parsed?.icao || '';
}
