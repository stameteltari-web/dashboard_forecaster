import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { FileCode2, ClipboardPaste, PencilLine, FileText, Download, Eraser, Save, AlertTriangle, CheckCircle2, UserRound } from 'lucide-react';
import api from '@/api/client';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { resolveDefaultForecasterName } from '@/utils/forecasterDefault';
import { checkReport, parseMetReport } from '@/utils/metReportParser';
import { saveBlob, storeMetReport } from '@/utils/metReportStore';
import SavedMetReports from '@/components/metReport/SavedMetReports';
import { FormCard, Field, Button, SegmentedTabs, SessionBanner, fieldClass } from '@/components/form';

const A4_W = 794;
const A4_H = 1123;

/** Batas panjang sama dengan server (routes/metReport.js) supaya dokumen muat 1 halaman. */
const MAX_LEN = { windVar: 80, vis: 80, rvr: 80, weather: 80, cloud: 80, suppl: 200, trend: 200 };

/** [kunci, label, contoh, lebar 2 kolom] */
const FIELDS = [
  ['icao', 'Lokasi (ICAO)', 'WATT'],
  ['tanggal', 'Tanggal (DD/MM/YYYY)', '24/12/2026'],
  ['jam', 'Jam pengamatan (UTC)', '06.12'],
  ['issue', 'Time of issue (UTC)', '06.12'],
  ['wind', 'Angin', '320/18'],
  ['windVar', 'VRB BTN', '280/ AND 350/'],
  ['windMax', 'MAX', '32'],
  ['windMin', 'MIN', ''],
  ['vis', 'Jarak pandang', '3 KM'],
  ['rvr', 'RVR', '-'],
  ['weather', 'Cuaca', 'HVY TSRA'],
  ['cloud', 'Awan', 'FEW CB 1200 FT BKN 1500 FT'],
  ['t', 'Suhu (°C)', '25'],
  ['dp', 'Titik embun (°C)', '24'],
  ['qnh', 'QNH (hPa)', '1009'],
  ['qnhInch', 'QNH (inHg)', '29.80'],
  ['qfe', 'QFE (hPa)', '996'],
  ['qfeInch', 'QFE (inHg)', '29.42'],
  ['suppl', 'Supplementary information (RMK)', 'NIL', true],
  ['trend', 'Trend forecast', 'NOSIG', true],
];

const PLACEHOLDER = `MET REPORT WATT (EL TARI)
DATE : 24/12/2026
TIME : 06.00 UTC
================
WIND : 320/11 KT
VIS : 10 KM
WEATHER : NIL
CLOUD : SCT 1700 FT
TT/TD : 31/27
QNH : 1008/29.78
QFE : 995/29.40
RMK : NIL
TREND : NOSIG`;

/** Halaman A4 dari server, diperkecil mengikuti lebar kartu. */
function DocPreview({ html }) {
  const box = useRef(null);
  const [scale, setScale] = useState(0.6);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(Math.min(1, e.contentRect.width / A4_W)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="w-full overflow-hidden" style={{ height: A4_H * scale }}>
      <iframe
        title="Pratinjau dokumen Met Report"
        sandbox=""
        srcDoc={html}
        scrolling="no"
        className="origin-top-left border border-slate-300 bg-white"
        style={{ width: A4_W, height: A4_H, transform: `scale(${scale})` }}
      />
    </div>
  );
}

/** embedded: tampil di modal Tools dashboard (judul sudah ada di kepala modal). */
export default function MetReportPage({ embedded = false }) {
  const { showToast } = useToast();
  const { forecasters } = useApp();
  const { user } = useAuth();
  const navState = useLocation().state;
  const incoming = navState?.metReportText || ''; // dari Met Report Teks → Buat Dokumen
  const saved = embedded ? null : navState?.savedReport; // dari Data Met Report → Ubah
  const [text, setText] = useState(incoming);
  const [parsed, setParsed] = useState(() => parseMetReport(incoming));
  const [fields, setFields] = useState(() => saved?.fields || parseMetReport(incoming).fields);
  const [observerPick, setObserverPick] = useState(() => (saved ? saved.observer?.id ?? '' : null)); // null = akun yang login
  const [ttdMode, setTtdMode] = useState('teks');
  const [preview, setPreview] = useState({ html: '', fileName: '' });
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState('satu');
  const reqId = useRef(0);

  const formSession = useFormSession({
    formId: 'met-report',
    enabled: Boolean(text.trim() || fields),
    snapshot: { text, fields, observerPick, ttdMode },
    shouldRestore: () => !incoming && !saved,
    onRestore: (d) => {
      setText(d.text || '');
      setParsed(parseMetReport(d.text));
      setFields(d.fields || null);
      setObserverPick(d.observerPick ?? null);
      setTtdMode(d.ttdMode === 'gambar' ? 'gambar' : 'teks');
    },
  });

  const changeText = (v) => {
    setText(v);
    const res = parseMetReport(v);
    setParsed(res);
    setFields(res.fields);
  };
  const setField = (key, value) => setFields((f) => ({ ...f, [key]: value }));

  const defaultName = resolveDefaultForecasterName(user, forecasters);
  const observerId = observerPick ?? (forecasters.find((f) => f.name === defaultName)?.id ?? '');
  const observer = forecasters.find((f) => String(f.id) === String(observerId));
  const noTtd = ttdMode === 'gambar' && observer && !observer.ttd;

  const payload = useMemo(
    () => (fields ? { fields, observerId: observerId || null, useTtd: ttdMode === 'gambar' } : null),
    [fields, observerId, ttdMode]
  );
  const problems = fields ? [...parsed.notes, ...checkReport(fields), ...(observer ? [] : ['Observer belum dipilih.'])] : [];

  // Pratinjau memakai template yang sama dengan PDF (debounce 400 ms).
  useEffect(() => {
    const id = ++reqId.current;
    if (!payload) return undefined;
    const t = setTimeout(() => {
      api.previewMetReportDoc(payload)
        .then((res) => { if (id === reqId.current) { setPreview(res); setError(''); } })
        .catch((err) => { if (id === reqId.current) setError(err.message || 'Gagal membuat pratinjau.'); });
    }, 400);
    return () => clearTimeout(t);
  }, [payload]);

  const download = async () => {
    if (problems.length && !window.confirm(`Masih ada yang perlu dicek:\n\n- ${problems.join('\n- ')}\n\nTetap unduh dokumen?`)) return;
    setDownloading(true);
    try {
      const { blob, fileName } = await api.downloadMetReportPdf(payload);
      saveBlob(blob, fileName);
      showToast(`${fileName} diunduh.`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal membuat PDF.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const save = async () => {
    if (problems.length && !window.confirm(`Masih ada yang perlu dicek:\n\n- ${problems.join('\n- ')}\n\nTetap simpan?`)) return;
    setSaving(true);
    const res = await storeMetReport({ fields, observerId: observerId || null });
    setSaving(false);
    showToast(res.message, res.item ? 'success' : res.declined ? 'info' : 'error');
  };

  /** Laporan tersimpan → isian di tab Satu laporan. */
  const editSaved = (item) => {
    setText('');
    setParsed(parseMetReport(''));
    setFields(item.fields);
    setObserverPick(item.observer?.id ?? '');
    setView('satu');
  };

  const resetAll = () => {
    formSession.clearSession();
    changeText('');
    setObserverPick(null);
    setTtdMode('teks');
  };

  return (
    <div className="max-w-[1600px] mx-auto p-4 md:p-6 space-y-5">
      <section className={embedded ? 'hidden' : 'bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5'}>
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-11 h-11 rounded-xl bg-[#2A9DD8]/15 text-[#1A499A] flex items-center justify-center shrink-0"><FileCode2 size={22} /></span>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-[#182168] leading-tight">Met Report Generator</h1>
            <p className="text-[13px] text-slate-600">Buat dokumen dari satu laporan, atau gabungkan laporan tersimpan menjadi satu PDF.</p>
          </div>
        </div>
      </section>

      <SegmentedTabs items={[{ id: 'satu', label: 'Satu laporan' }, { id: 'tersimpan', label: 'Laporan tersimpan' }]} value={view} onChange={setView} />

      {view === 'tersimpan' ? <SavedMetReports onEdit={editSaved} /> : (<>
      <SessionBanner restoredAt={formSession.restoredAt} label="draf dokumen Met Report" onReset={resetAll} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 items-start">
        <div className="space-y-5 min-w-0">
          <FormCard
            title="1. Teks laporan"
            subtitle="Tempel dari WhatsApp apa adanya"
            icon={ClipboardPaste}
            actions={<Button variant="ghost" size="sm" icon={Eraser} onClick={() => changeText('')} disabled={!text}>Kosongkan</Button>}
          >
            <label htmlFor="md-text" className="sr-only">Teks laporan</label>
            <textarea id="md-text" rows={14} spellCheck={false} value={text} onChange={(e) => changeText(e.target.value)} placeholder={PLACEHOLDER} className={fieldClass({ className: 'resize-y leading-relaxed' })} />
            {!text.trim() && fields && <p className="mt-2 text-[12.5px] text-[#1A499A]">Mengubah laporan tersimpan {fields.icao} {fields.tanggal} {fields.jam} UTC. Isian ada di bawah; klik Simpan setelah selesai.</p>}
            {text.trim() && !fields && <p role="alert" className="mt-2 text-[12.5px] font-semibold text-[#DD101A]">{parsed.notes[0]}</p>}
          </FormCard>

          <FormCard title="2. Observer" subtitle="Nama di bagian bawah dokumen" icon={UserRound}>
            <div className="grid gap-4 sm:grid-cols-2 items-start">
              <Field label="Nama observer" htmlFor="md-observer">
                <select id="md-observer" value={observerId} onChange={(e) => setObserverPick(e.target.value ? Number(e.target.value) : '')} className={fieldClass()}>
                  <option value="">Pilih observer</option>
                  {forecasters.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Tanda tangan" error={noTtd ? 'TTD akun ini belum diunggah; dokumen memakai tulisan "ttd".' : ''}>
                <SegmentedTabs items={[{ id: 'teks', label: 'Tulisan "ttd"' }, { id: 'gambar', label: 'Gambar TTD' }]} value={ttdMode} onChange={setTtdMode} />
              </Field>
            </div>
          </FormCard>

          {fields && (
            <FormCard title="3. Isian dokumen" subtitle="Terbaca dari teks; ubah bila perlu" icon={PencilLine}>
              <div className="space-y-4">
                <div className="flex flex-wrap gap-4">
                  <Field label="Jenis">
                    <SegmentedTabs items={[{ id: 'MET REPORT', label: 'MET REPORT' }, { id: 'SPECIAL REPORT', label: 'SPECIAL' }]} value={fields.jenis} onChange={(v) => setField('jenis', v)} />
                  </Field>
                  <Field label="Status">
                    <SegmentedTabs items={[{ id: 'baru', label: 'Baru' }, { id: 'cor', label: 'COR' }]} value={fields.cor ? 'cor' : 'baru'} onChange={(v) => setField('cor', v === 'cor')} />
                  </Field>
                </div>
                <div className="grid gap-4 grid-cols-2">
                  {FIELDS.map(([key, label, ph, wide]) => (
                    <Field key={key} label={label} htmlFor={`md-${key}`} className={wide ? 'col-span-2' : ''}>
                      <input id={`md-${key}`} maxLength={MAX_LEN[key] || 20} value={fields[key]} placeholder={ph} onChange={(e) => setField(key, e.target.value.toUpperCase())} className={fieldClass({ mono: true })} />
                    </Field>
                  ))}
                </div>
              </div>
            </FormCard>
          )}
        </div>

        <div className="min-w-0 xl:sticky xl:top-4">
          <FormCard
            title="Dokumen"
            subtitle={fields && preview.fileName ? preview.fileName : 'Pratinjau A4'}
            icon={FileText}
            tone={!fields ? 'default' : problems.length ? 'warning' : 'success'}
            actions={(
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={Save} onClick={save} loading={saving} disabled={!fields}>Simpan</Button>
                <Button variant="primary" size="sm" icon={Download} onClick={download} loading={downloading} disabled={!fields || Boolean(error)}>Unduh PDF</Button>
              </div>
            )}
          >
            {fields ? (
              <div className="space-y-3">
                {problems.length ? (
                  <ul className="space-y-1 text-[12.5px] text-[#7a5a00]" aria-live="polite">
                    {problems.map((p) => <li key={p} className="flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" /><span>{p}</span></li>)}
                  </ul>
                ) : (
                  <p className="flex items-center gap-2 text-[12.5px] text-[#3f7a2c]"><CheckCircle2 size={15} aria-hidden="true" /> Semua bagian terbaca.</p>
                )}
                {error && <p role="alert" className="text-[12.5px] font-semibold text-[#DD101A]">{error}</p>}
                {preview.html && <DocPreview html={preview.html} />}
              </div>
            ) : (
              <p className="text-[13px] text-slate-500">Dokumen muncul setelah teks laporan ditempel.</p>
            )}
          </FormCard>
        </div>
      </div>
      </>)}
    </div>
  );
}
