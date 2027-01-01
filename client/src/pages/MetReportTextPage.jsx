import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquareCode, FileCode2, MessageSquareText, Copy, Clock, Send, RefreshCw, Eraser, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { FormCard, Button, SegmentedTabs, SessionBanner, fieldClass } from '@/components/form';
import GtsSendModal from '@/components/modals/GtsSendModal';
import MetReportFields, { FormRow } from '@/components/metReport/MetReportFields';
import { alignMono, buildMetReportText, parseNumber, toInch, whatsappText, wholeHpa } from '@/utils/metReportText';
import { EMPTY_FORM, checkForm, layersFromCloud, normalizeForm, windLine } from '@/utils/metReportInput';
import { parseMetReport } from '@/utils/metReportParser';
import { storeMetReport } from '@/utils/metReportStore';
import { copyText } from '@/utils/copyText';

const MINUTE = 60000;
const SLOT = 30 * MINUTE;
const GTS_DELAY = 4 * MINUTE; // METAR baru masuk GTS beberapa menit setelah jam pengamatan
const pad2 = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`; };
const dmy = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
const at = (ms) => ({ tanggal: dmy(ms), jam: hm(ms) });
/** Jam pengamatan rutin yang sedang dibuat: slot 30 menit terdekat. */
const routine = (now) => Math.round(now / SLOT) * SLOT;
const slotOf = (ms) => Math.floor((ms - GTS_DELAY) / SLOT);
const obsMs = (f) => {
  const d = f.tanggal.split('/').reverse().join('-');
  return Date.parse(`${d}T${f.jam.replace('.', ':')}:00Z`);
};

/** Selisih QNH − QFE awal untuk El Tari, dari contoh laporan petugas (1008/29.78 dan 995/29.40). */
const DEFAULT_DIFF = { WATT: 12.8 };
const DIFF_KEY = 'metReport:qnhQfeDiff';
const EMPTY_PRESSURE = { qnh: '', qfe: null, qnhInch: null, qfeInch: null }; // null = dihitung otomatis

function readDiffs() {
  try { return { ...DEFAULT_DIFF, ...JSON.parse(localStorage.getItem(DIFF_KEY) || '{}') }; } catch { return DEFAULT_DIFF; }
}

/** Isian dari server (/draft) → bentuk form. */
function formFromDraft(d) {
  const w = parseMetReport(`MET REPORT\nWIND : ${d.wind}\nVIS : -\nRMK : -`).fields;
  const [t = '', dp = ''] = d.temp.split('/');
  return {
    ...EMPTY_FORM,
    jenis: d.jenis, cor: d.cor, icao: d.icao, tanggal: d.tanggal, jam: d.jam,
    wind: w.wind, windMax: w.windMax, windMin: w.windMin, windVar: w.windVar,
    vis: d.vis, rvr: d.rvr, weather: d.weather, layers: layersFromCloud(d.cloud), t, dp, rmk: d.rmk, trend: d.trend,
  };
}

/** embedded: tampil di modal Tools dashboard (judul sudah ada di kepala modal). */
export default function MetReportTextPage({ embedded = false }) {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  // Dari dashboard Observer: { at: ISO, jenis?, sandi? } = laporan yang akan dibuat.
  const [target] = useState(() => (!embedded && location.state?.metTarget) || null);
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState(target?.sandi ? 'metar' : 'manual'); // manual | metar
  const [form, setForm] = useState(() => (target ? { ...EMPTY_FORM, ...(target.jenis && { jenis: target.jenis }), ...at(Date.parse(target.at)) } : EMPTY_FORM)); // tanggal & jam kosong = mengikuti jam sekarang
  const [pressure, setPressure] = useState(EMPTY_PRESSURE);
  const [edited, setEdited] = useState(Boolean(target));
  const [aerodromes, setAerodromes] = useState([{ icao: 'WATT', name: 'El Tari' }]);
  const [diffs, setDiffs] = useState(readDiffs);
  // Bantuan METAR
  const [recent, setRecent] = useState(null);
  const [sync, setSync] = useState({ state: 'idle' });
  const [sandi, setSandi] = useState(target?.sandi || '');
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const sentReport = useRef(undefined); // id laporan tersimpan untuk pengiriman WA; undefined = belum dicoba simpan
  const [waText, setWaText] = useState(null); // teks yang sedang dikonfirmasi untuk WhatsApp
  const reqId = useRef(0);
  const timer = useRef(null);
  const editedRef = useRef(Boolean(target));
  const restoredRef = useRef(false);
  const loadedAt = useRef('');
  const syncedSlot = useRef(null);
  const formBox = useRef(null);

  const markEdited = (v) => { editedRef.current = v; setEdited(v); };

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => { clearInterval(t); clearTimeout(timer.current); };
  }, []);
  useEffect(() => {
    api.getTafAerodromes().then((r) => { if (r?.items?.length) setAerodromes(r.items); }).catch(() => {});
  }, []);

  // Tanggal & jam mengikuti slot berjalan sampai isian pertama, lalu dikunci.
  const live = useMemo(
    () => (form.tanggal ? form : { ...form, ...at(routine(now)) }),
    [form, now]
  );

  const formSession = useFormSession({
    formId: 'met-report-teks',
    enabled: edited,
    snapshot: { v: 3, mode, form: live, pressure, sandi, draft },
    // Draf hanya dilanjutkan selama laporan itu masih yang sedang dibuat.
    shouldRestore: (d) => d?.v === 3 && Boolean(d.form) && (target
      ? obsMs(d.form) === Date.parse(target.at) && d.form.jenis === (target.jenis || EMPTY_FORM.jenis)
      : Date.now() - obsMs(d.form) < SLOT + GTS_DELAY),
    onRestore: (d) => {
      restoredRef.current = true;
      setMode(d.mode === 'metar' ? 'metar' : 'manual');
      setForm({ ...EMPTY_FORM, ...d.form });
      setPressure({ ...EMPTY_PRESSURE, ...d.pressure });
      setSandi(d.sandi || '');
      setDraft(d.draft || null);
      loadedAt.current = d.draft?.observedAt || '';
      markEdited(true);
    },
  });

  // ── Isian
  const set = (patch) => { markEdited(true); setForm({ ...live, ...patch }); };
  const norm = useMemo(() => normalizeForm(live), [live]);
  /** Selesai mengetik satu kolom: sandi singkat diganti penulisan laporan. */
  const commit = () => { if (editedRef.current) setForm((f) => (f.tanggal ? normalizeForm(f) : f)); };
  const setPress = (key, value) => {
    markEdited(true);
    setForm(live);
    setPressure((p) => {
      if (key === 'auto') return { ...p, qfe: null, qnhInch: null, qfeInch: null };
      if (key === 'qnhInch' || key === 'qfeInch') return { ...p, [key]: value || null };
      const inchKey = key === 'qnh' ? 'qnhInch' : 'qfeInch';
      const pair = value.match(/^\s*([\d.,]+)\s*\/\s*([\d.,]*)\s*$/); // "1008/29.78"
      if (pair && pair[2].length >= 5) return { ...p, [key]: pair[1], [inchKey]: pair[2].replace(',', '.') };
      return { ...p, [key]: value };
    });
  };
  const setJenis = (jenis) => {
    // SPECIAL dibuat pada menit kejadian; MET REPORT pada slot 30 menit.
    const slotJam = hm(routine(now));
    const patch = { jenis };
    if (jenis === 'SPECIAL REPORT' && live.jam === slotJam) Object.assign(patch, at(Math.floor(Date.now() / MINUTE) * MINUTE));
    if (jenis === 'MET REPORT' && !/\.(00|30)$/.test(live.jam)) Object.assign(patch, at(routine(now)));
    set(patch);
  };
  const base = routine(now);
  const slots = [
    ...(live.jenis === 'SPECIAL REPORT' ? [{ id: 'now', label: `Sekarang ${hm(now)}`, ...at(now) }] : []),
    ...[base - SLOT, base, base + SLOT].map((ms) => ({ id: ms, label: hm(ms), ...at(ms) })),
  ];

  /** Enter = kolom berikutnya (kolom opsional & otomatis dilewati, lewat Tab); terakhir ke tombol Salin. */
  const onEnter = (e) => {
    if (e.key !== 'Enter' || !['INPUT', 'SELECT'].includes(e.target.tagName)) return;
    e.preventDefault();
    const list = [...formBox.current.querySelectorAll('input:not([data-skip-enter]):not([type=date]), select[data-enter]')];
    const next = list[list.indexOf(e.target) + 1];
    if (next) next.focus();
    else document.getElementById('mr-copy')?.focus();
  };

  // ── Bantuan METAR
  const runDraft = useCallback(async (text, refIso) => {
    const id = ++reqId.current;
    if (!text.trim()) { setDraft(null); setError(''); setLoading(false); return; }
    setLoading(true);
    try {
      const res = await api.draftMetReport({ sandi: text, refIso });
      if (id !== reqId.current) return;
      setDraft(res);
      setError('');
      if (res.fields) {
        setForm(formFromDraft(res.fields));
        setPressure({ ...EMPTY_PRESSURE, qnh: res.qnh != null ? String(res.qnh) : '' });
      }
    } catch (err) {
      if (id === reqId.current) { setDraft(null); setError(err.message || 'Gagal membaca METAR.'); }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  // Laporan dari dashboard yang METAR-nya sudah ada: langsung dibaca, kecuali drafnya dilanjutkan.
  useEffect(() => {
    if (target?.sandi && !restoredRef.current) runDraft(target.sandi, target.at);
  }, [target, runDraft]);

  const loadMetar = useCallback((item) => {
    clearTimeout(timer.current);
    loadedAt.current = item.observedAt;
    editedRef.current = false;
    setEdited(false);
    setSandi(item.sandi);
    runDraft(item.sandi, item.observedAt);
  }, [runDraft]);

  /** METAR terbaru langsung dipakai selama isian belum diubah petugas. */
  const refresh = useCallback(async () => {
    const res = await api.getMetReportRecent();
    setRecent(res);
    const top = res.items[0];
    if (top && !editedRef.current && (!loadedAt.current || top.observedAt > loadedAt.current)) loadMetar(top);
    return res;
  }, [loadMetar]);

  const syncMetar = useCallback(async () => {
    setSync({ state: 'loading' });
    try {
      await api.syncTafValidatorMetar();
      await refresh();
      setSync({ state: 'done' });
    } catch (err) {
      setSync({ state: 'error', message: err.message || 'Gagal mengambil METAR terbaru.' });
    }
  }, [refresh]);

  // Hanya di mode METAR: saat dibuka dan tiap slot 30 menit, ambil dari GTS sekali bila belum ada.
  const slot = slotOf(now);
  useEffect(() => {
    if (mode !== 'metar' || syncedSlot.current === slot) return;
    syncedSlot.current = slot;
    refresh()
      .then((res) => { if (res.stale) syncMetar(); })
      .catch((err) => setError(err.message || 'Gagal memuat METAR terbaru.'));
  }, [mode, slot, refresh, syncMetar]);

  const changeSandi = (text) => {
    setSandi(text);
    markEdited(Boolean(text.trim()));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => runDraft(text), 500);
  };

  const clearForm = () => {
    formSession.clearSession();
    clearTimeout(timer.current);
    reqId.current += 1; // abaikan METAR yang masih dibaca
    markEdited(false);
    setForm(EMPTY_FORM);
    setPressure(EMPTY_PRESSURE);
    setSandi('');
    setDraft(null);
    setError('');
    setLoading(false);
    loadedAt.current = '';
  };

  const changeMode = (m) => {
    if (m === mode) return;
    setMode(m);
    // Isian METAR yang belum disentuh tidak dibawa ke input manual, supaya angka lama tidak ikut terkirim.
    if (m === 'manual' && !edited) clearForm();
    if (m === 'metar' && !edited) syncedSlot.current = null;
  };

  // ── Tekanan
  const diff = diffs[live.icao];
  const calc = useMemo(() => {
    const qnh = parseNumber(pressure.qnh);
    const qfeAuto = pressure.qfe == null;
    const qfe = qfeAuto ? (qnh != null && diff != null ? Math.round((qnh - diff) * 10) / 10 : null) : parseNumber(pressure.qfe);
    const qnhInch = pressure.qnhInch ?? (qnh != null ? toInch(qnh) : '');
    const qfeInch = pressure.qfeInch ?? (qfe != null ? toInch(qfe) : '');
    const join = (hpa, inch) => (hpa == null ? '' : [wholeHpa(hpa), inch.trim()].filter(Boolean).join('/'));
    return {
      qnh, qfe, qfeAuto, qnhInch, qfeInch,
      qnhText: join(qnh, qnhInch),
      qfeText: join(qfe, qfeInch),
      badQnh: Boolean(pressure.qnh.trim()) && qnh == null,
      badQfe: !qfeAuto && Boolean(pressure.qfe.trim()) && qfe == null,
      order: qnh != null && qfe != null && qfe > qnh,
    };
  }, [pressure, diff]);
  const whole = (v) => !/[.,]\d/.test(v);
  const estimates = [
    calc.qfeAuto && calc.qfe != null && 'QFE',
    calc.qnh != null && whole(pressure.qnh) && pressure.qnhInch == null && 'QNH inHg',
    !calc.qfeAuto && calc.qfe != null && whole(pressure.qfe) && pressure.qfeInch == null && 'QFE inHg',
  ].filter(Boolean);

  // ── Hasil
  const { missing, errors, warnings } = useMemo(() => checkForm(norm), [norm]);
  const allMissing = [...missing, ...(calc.qnh == null && !calc.badQnh ? ['QNH'] : []), ...(calc.qfe == null && !calc.badQfe ? ['QFE'] : [])];
  const inchOff = [['QNH', calc.qnh, calc.qnhInch, pressure.qnhInch], ['QFE', calc.qfe, calc.qfeInch, pressure.qfeInch]]
    .filter(([, hpa, inch, manual]) => manual != null && hpa != null && !(parseNumber(inch) >= Number(toInch(hpa)) - 0.02 && parseNumber(inch) <= Number(toInch(Math.floor(hpa) + 1)) + 0.02))
    .map(([label, hpa, inch]) => `${label} ${inch} inHg tidak cocok dengan ${wholeHpa(hpa)} hPa (sekitar ${toInch(hpa)}).`);
  const errorCount = Object.keys(errors).length + [calc.badQnh, calc.badQfe, calc.order].filter(Boolean).length;
  const allWarnings = [
    ...warnings,
    ...inchOff,
    ...(calc.qnh != null && (calc.qnh < 995 || calc.qnh > 1025) ? [`QNH ${wholeHpa(calc.qnh)} hPa tidak lazim untuk NTT.`] : []),
  ];
  const lokasi = (aerodromes.find((a) => a.icao === live.icao)?.name || '').toUpperCase();
  const text = buildMetReportText({ ...norm, lokasi, wind: windLine(norm), temp: norm.t || norm.dp ? `${norm.t}/${norm.dp}` : '' }, { qnh: calc.qnhText, qfe: calc.qfeText });
  const ready = !allMissing.length && !errorCount;
  const newest = recent?.items?.[0];
  const hasNewer = Boolean(newest && draft?.observedAt && newest.observedAt > draft.observedAt);

  const issues = [
    ...(allMissing.length ? [`Belum diisi: ${allMissing.join(', ')}`] : []),
    ...(errorCount ? [`${errorCount} kolom salah format (ditandai merah)`] : []),
    ...allWarnings,
  ];
  const confirmIssues = () => !issues.length || window.confirm(`Masih ada yang perlu dicek:\n\n- ${issues.join('\n- ')}\n\nTetap lanjut?`);

  /** Selisih dari barometer menjadi perkiraan QFE laporan berikutnya di browser ini. */
  const rememberDiff = () => {
    if (errorCount || calc.qfeAuto || calc.qnh == null || calc.qfe == null || whole(pressure.qnh) || whole(pressure.qfe)) return;
    const next = { ...diffs, [live.icao]: Math.round((calc.qnh - calc.qfe) * 10) / 10 };
    setDiffs(next);
    try { localStorage.setItem(DIFF_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
  };

  /** Simpan ke database (Met Report Generator → Laporan tersimpan). */
  const store = async () => {
    setSaving(true);
    try { return await storeMetReport({ fields: parseMetReport(text).fields }); } finally { setSaving(false); }
  };

  /** Simpan otomatis saat disalin atau dikirim: hanya laporan yang lengkap. */
  const autoStore = () => (ready ? store() : { item: null, message: 'Belum disimpan karena isiannya belum lengkap.' });

  const doCopy = async () => {
    if (!confirmIssues()) return;
    const ok = await copyText(text);
    if (ok) rememberDiff();
    const saved = await autoStore();
    showToast(`${ok ? 'Met Report disalin' : 'Gagal menyalin ke clipboard'}. ${saved.message}`, ok && saved.item ? 'success' : ok ? 'info' : 'error');
  };
  const doSave = async () => {
    if (!confirmIssues()) return;
    const saved = await store();
    if (saved.item) rememberDiff();
    showToast(saved.message, saved.item ? 'success' : saved.declined ? 'info' : 'error');
  };
  const openSend = () => { sentReport.current = undefined; setWaText(whatsappText(text)); };
  /** Disimpan sekali sebelum dikirim; gagal menyimpan tidak menghalangi pengiriman. */
  const sendWa = async (force) => {
    if (sentReport.current === undefined) {
      const saved = await autoStore();
      sentReport.current = saved.item?.id ?? null;
      if (!saved.item) showToast(saved.message, 'info');
    }
    return api.sendMetReportWa(waText, force, sentReport.current);
  };
  const toDocument = () => { if (confirmIssues()) navigate('/met-report', { state: { metReportText: text } }); };

  const modeTabs = (
    <SegmentedTabs size="sm" items={[{ id: 'manual', label: 'Input manual' }, { id: 'metar', label: 'Bantuan METAR' }]} value={mode} onChange={changeMode} />
  );

  return (
    <div className="max-w-[1600px] mx-auto @container p-4 md:px-6 md:py-4 space-y-4">
      <section className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className={embedded ? 'hidden' : 'flex items-center gap-3 min-w-0'}>
          <span className="w-11 h-11 rounded-xl bg-[#2A9DD8]/15 text-[#1A499A] flex items-center justify-center shrink-0"><MessageSquareCode size={22} /></span>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-[#182168] leading-tight">Met Report Teks</h1>
            <p className="text-[13px] text-slate-600">Isi, tekan Enter untuk kolom berikutnya, lalu salin atau kirim ke WhatsApp.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {modeTabs}
          <Button variant="ghost" size="sm" icon={Eraser} onClick={() => { if (!edited || window.confirm('Kosongkan semua isian?')) clearForm(); }}>Kosongkan</Button>
          <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#182168]"><Clock size={15} /> {hm(now)} UTC</span>
        </div>
      </section>

      <SessionBanner restoredAt={formSession.restoredAt} label="draf Met Report" onReset={clearForm} />

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] items-start">
        <div ref={formBox} onKeyDown={onEnter} className="min-w-0 @container">
          <FormCard padding="px-4 py-2" bodyClassName="divide-y divide-[#E6E7E8]">
          {mode === 'metar' && (
            <FormRow label="METAR" htmlFor="mr-sandi">
              {recent?.items?.length > 0 && (
                <div className="flex flex-wrap gap-1" role="group" aria-label="Pilih METAR">
                  {recent.items.map((m) => {
                    const active = m.sandi === sandi;
                    return (
                      <button
                        key={m.observedAt + m.sandi}
                        type="button"
                        tabIndex={-1}
                        aria-pressed={active}
                        title={m.sandi}
                        onClick={() => { if (!edited || window.confirm('Ganti isian yang sudah diubah dengan METAR ini?')) loadMetar(m); }}
                        className={`rounded-lg border px-2 py-1.5 font-mono text-xs font-bold transition ${active ? 'bg-[#1A499A] border-[#1A499A] text-white' : 'bg-white border-[#E6E7E8] text-[#182168] hover:border-[#1A499A]'}`}
                      >
                        {m.sandi.startsWith('SPECI') ? 'SPECI ' : ''}{hm(Date.parse(m.observedAt))}
                      </button>
                    );
                  })}
                </div>
              )}
              <Button tabIndex={-1} variant="secondary" size="sm" icon={RefreshCw} onClick={syncMetar} loading={sync.state === 'loading'}>Ambil terbaru</Button>
              <textarea
                id="mr-sandi"
                rows={2}
                spellCheck={false}
                value={sandi}
                onChange={(e) => changeSandi(e.target.value)}
                placeholder="METAR WATT 240600Z 32011KT 9999 SCT017 31/27 Q1008 NOSIG="
                className={fieldClass({ size: 'sm', mono: true, className: 'resize-y uppercase placeholder:normal-case' })}
              />
              <div className="w-full space-y-1 text-[12px] empty:hidden" aria-live="polite">
                {loading && <p className="text-slate-600">Membaca METAR…</p>}
                {sync.state === 'loading' && <p className="text-slate-600">Mengambil METAR terbaru dari GTS (n8n)…</p>}
                {sync.state === 'error' && <p className="text-[#DD101A]">{sync.message}</p>}
                {sync.state !== 'loading' && recent?.stale && <p className="text-[#7a5a00]">METAR {hm(Date.parse(recent.expectedIso))} UTC belum ada di Data METAR. Tempel sandinya atau ambil lagi.</p>}
                {hasNewer && edited && <p className="text-[#1A499A]">Ada METAR lebih baru: {hm(Date.parse(newest.observedAt))} UTC.</p>}
                {error && <p role="alert" className="font-semibold text-[#DD101A]">{error}</p>}
                {draft?.errorCount > 0 && <p className="text-[#DD101A]">Sandi ini berisi {draft.errorCount} galat. Periksa di METAR Validator sebelum dipakai.</p>}
                {draft?.notes?.map((n) => <p key={n} className="text-[#7a5a00]">{n}</p>)}
              </div>
            </FormRow>
          )}
          <MetReportFields
            form={live}
            norm={norm}
            errors={errors}
            set={set}
            commit={commit}
            time={{ slots, setJenis }}
            aerodromes={aerodromes}
            pressure={pressure}
            calc={calc}
            setPress={setPress}
            diff={diff}
          />
          </FormCard>
        </div>

        <div className="min-w-0 @4xl:sticky @4xl:top-4">
          <FormCard
            title="Hasil"
            padding="p-4"
            icon={MessageSquareText}
            tone={!edited && !draft ? 'default' : errorCount ? 'danger' : ready && !allWarnings.length && !estimates.length ? 'success' : 'warning'}
          >
            <div className="space-y-3">
              <pre className={`font-mono rounded-xl bg-[#E7F6DF] border border-[#8DC341]/40 px-4 py-3 text-[13.5px] leading-snug text-[#182168] whitespace-pre-wrap break-words ${loading ? 'opacity-60' : ''}`}>{alignMono(text)}</pre>
              <ul className="space-y-1 text-[12.5px]" aria-live="polite">
                {allMissing.length > 0 && <li className="text-slate-600">Belum diisi: {allMissing.join(', ')}.</li>}
                {errorCount > 0 && <li className="font-semibold text-[#DD101A]">{errorCount} kolom perlu diperbaiki (ditandai merah).</li>}
                {[...allWarnings, ...(estimates.length ? [`${estimates.join(' dan ')} masih perkiraan. Cocokkan dengan barometer.`] : [])].map((w) => (
                  <li key={w} className="flex gap-2 text-[#7a5a00]"><AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" /><span>{w}</span></li>
                ))}
                {ready && !allWarnings.length && !estimates.length && <li className="flex items-center gap-2 text-[#3f7a2c]"><CheckCircle2 size={15} aria-hidden="true" /> Lengkap dan sesuai aturan yang diperiksa.</li>}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button id="mr-copy" variant="primary" icon={Copy} onClick={doCopy} disabled={loading || saving}>Salin Met Report</Button>
                <Button variant="success" icon={Send} onClick={openSend} disabled={loading || (!edited && !draft)}>Kirim ke WA</Button>
                <Button variant="secondary" icon={Save} onClick={doSave} loading={saving} disabled={loading || (!edited && !draft)}>Simpan</Button>
                <Button variant="secondary" icon={FileCode2} onClick={toDocument} disabled={loading}>Buat Dokumen</Button>
              </div>
            </div>
          </FormCard>
        </div>
      </div>

      {waText && (
        <GtsSendModal
          title={live.jenis === 'SPECIAL REPORT' ? 'Special Report' : 'Met Report'}
          tujuan="WhatsApp"
          benda="Laporan"
          cekDi="grup WhatsApp"
          buletin={waText}
          warning={[...issues, ...(estimates.length ? [`${estimates.join(' dan ')} masih perkiraan`] : [])].map((s) => s.replace(/\.$/, '')).join('. ')}
          send={sendWa}
          onClose={() => setWaText(null)}
          onDone={(res) => { if (res.status === 'success') rememberDiff(); }}
        />
      )}
    </div>
  );
}
