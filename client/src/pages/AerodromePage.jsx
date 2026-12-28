import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  RadioTower,
  Wind,
  AlertTriangle,
  Clock,
  Copy,
  Check,
  Send,
  XCircle,
  CheckCircle2,
  RefreshCw,
  Trash2,
  ShieldAlert,
  Plane,
  Radio,
  Sparkles,
  RotateCcw,
  Edit3,
  Power,
  FileDown,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api/client';
import SupergraphicPattern from '../components/shared/SupergraphicPattern';
import { resolveDefaultForecasterName } from '../utils/forecasterDefault';
import { useFormSession } from '../hooks/useFormSession';
import { useEditPresence } from '../hooks/useEditPresence';
import { useDataChange } from '../hooks/useRealtime';
import GtsSendModal from '../components/modals/GtsSendModal';
import { EditPresenceBanner, SessionBanner } from '../components/form';
import {
  DEFAULT_STATION,
  DEFAULT_AIRPORT_NAME,
  AD_PHENOMENA_OPTIONS,
  WS_PHENOMENA_OPTIONS,
  WS_RUNWAY_OPTIONS,
  WS_PHASE_OPTIONS,
  WS_ALTITUDE_OPTIONS,
  INTENSITY_CHANGES,
  DISSEMINATION_CHANNELS,
  pad2,
  getUtcDateString,
  toUtcInputValue,
  fromUtcInputValue,
  formatIcaoDdHhMm,
  checkAirportOperationalHours,
  formatRemainingTime,
  buildAdWrngMessage,
  buildWsWrngMessage,
  validateWarningForm,
  buildWarningNarrative,
  buildRemarkTrend,
} from '../utils/aerodromeHelpers';

function createInitialForm(warningType = 'AD_WRNG', forecaster = '') {
  const now = new Date();
  const validTo = new Date(now.getTime() + (warningType === 'AD_WRNG' ? 2 : 1) * 60 * 60 * 1000);
  return {
    warningType,
    actionType: 'ISSUE',
    stationIcao: DEFAULT_STATION,
    seqNo: 1,
    validFromUtc: toUtcInputValue(now),
    validToUtc: toUtcInputValue(validTo),
    // AD WRNG fields
    adPhenomena: ['TS'],
    windDir: '240',
    windSpd: '25',
    windGust: '35',
    basis: 'OBS',
    obsTimeHhMm: `${pad2(now.getUTCHours())}:${pad2(now.getUTCMinutes())}`,
    intensityChange: 'NC',
    // WS WRNG fields
    wsValidityMode: 'TL',
    wsPhenomenon: 'WS',
    wsRunway: 'RWY 07',
    wsPhase: 'IN APCH',
    wsAltitude: 'AT 1000FT',
    wsSource: 'REP',
    aircraftType: 'B738',
    wsSfcWind: '240/12KT',
    wsUpperWind: '110/30KT',
    wsUpperAlt: '1000FT',
    wsAirspeedEffect: '',
    wsAirspeedKt: '',
    // Cancel target
    cancelledTargetId: null,
    cancelledSeqNo: null,
    cancelledValidText: '',
    // Common
    wmoHeading: 'WOID42',
    remarks: '',
    narrativeText: '',
    remarkTrend: '',
    forecaster,
    verifikator: '',
    verifikatorNip: '',
    dissemination: {
      airnav_ats: true,
      airport_mgmt: true,
      aftn_amhs_vpn: true,
      internet_wa: true,
      phone: false,
    },
    operationalNote: '',
  };
}

/** Hasil pengiriman GTS terakhir (item.gts dari server). */
function GtsStatus({ gts }) {
  if (!gts) return null;
  const [text, cls] = {
    success: ['GTS success', 'bg-emerald-100 text-emerald-700'],
    error: ['GTS error', 'bg-red-100 text-red-700'],
  }[gts.status] || ['GTS belum pasti', 'bg-amber-100 text-amber-700'];
  const at = new Date(gts.at);
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-display font-bold ${cls}`} title={`Dikirim ${at.toLocaleString('id-ID')}`}>
      {text} {pad2(at.getUTCHours())}.{pad2(at.getUTCMinutes())} UTC
    </span>
  );
}

const canSendGts = (item, nowMs) => (item.actionType === 'CANCEL' || item.status === 'ACTIVE') && new Date(item.validTo).getTime() > nowMs;
const gtsTitle = (item) => `${item.warningType === 'WS_WRNG' ? 'WS WRNG' : 'AD WRNG'} #${item.seqNo}${item.actionType === 'CANCEL' ? ' (CNL)' : ''}`;

export default function AerodromePage() {
  const { forecasters } = useApp();
  const { user } = useAuth();
  const { showToast } = useToast();

  // Live UTC/WITA clock
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Airport operational hours config (Pasal 17A PerBMKG 1/2021)
  const [opsConfig, setOpsConfig] = useState({
    is24H: false,
    startUtc: '22:00',
    endUtc: '14:00',
  });

  // Form state
  const [form, setForm] = useState(() => createInitialForm('AD_WRNG', ''));
  const [manualOverride, setManualOverride] = useState(false);
  const [manualText, setManualText] = useState('');
  const [narrativeManual, setNarrativeManual] = useState(false);
  const [remarkManual, setRemarkManual] = useState(false);
  const [defaultVerifikator, setDefaultVerifikator] = useState({ name: 'Ni Putu Nonik Prianti, SST.,M.Si', nip: '' });
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gtsItem, setGtsItem] = useState(null); // peringatan yang akan dikirim ke GTS

  // Fetch default Verifikator (Katim Forecaster / Admin config) + Jam OPS from Admin Panel
  useEffect(() => {
    api.getDefaultAerodromeVerifikator()
      .then((res) => {
        if (res?.data?.name) {
          setDefaultVerifikator({ name: res.data.name, nip: res.data.nip || '' });
          setForm((prev) => ({
            ...prev,
            verifikator: prev.verifikator || res.data.name,
            verifikatorNip: prev.verifikatorNip || res.data.nip || '',
          }));
        }
      })
      .catch(() => {});

    api.getDashboardProducts()
      .then((res) => {
        const aeroCfg = res?.data?.productSettings?.aerodrome;
        const ops = aeroCfg?.opsConfig;
        if (ops) {
          setOpsConfig({
            is24H: !!ops.is24H,
            startUtc: ops.startUtc || '22:00',
            endUtc: ops.endUtc || '14:00',
          });
        }
        if (aeroCfg && typeof aeroCfg.wmoHeading === 'string') {
          setForm((prev) => ({ ...prev, wmoHeading: aeroCfg.wmoHeading }));
        }
      })
      .catch(() => {});
  }, []);

  // List & filter state
  const [filterDate, setFilterDate] = useState(() => getUtcDateString());
  const [warnings, setWarnings] = useState([]);
  const [loadingList, setLoadingList] = useState(false);

  // ─── Sesi form (draf di browser, lanjut saat pindah menu) ─────────
  // Disimpan setelah pengguna benar-benar mengubah form (touched), agar default otomatis tidak dianggap draf.
  const [touched, setTouched] = useState(false);
  // true selama nomor urut berasal dari draf: saran nomor otomatis saat halaman dibuka tidak menimpanya.
  const keepRestoredSeqRef = useRef(false);
  const formSession = useFormSession({
    formId: 'aerodrome',
    enabled: touched,
    snapshot: { form, manualOverride, manualText, narrativeManual, remarkManual, filterDate },
    onRestore: (d) => {
      if (d.form) setForm((prev) => ({ ...prev, ...d.form }));
      keepRestoredSeqRef.current = true;
      setManualOverride(Boolean(d.manualOverride));
      setManualText(d.manualText || '');
      setNarrativeManual(Boolean(d.narrativeManual));
      setRemarkManual(Boolean(d.remarkManual));
      if (d.filterDate) setFilterDate(d.filterDate);
      setTouched(true);
    },
  });

  const handleSessionReset = () => {
    formSession.clearSession();
    keepRestoredSeqRef.current = false;
    setTouched(false);
    setManualOverride(false);
    setManualText('');
    setNarrativeManual(false);
    setRemarkManual(false);
    setForm((prev) => ({
      ...createInitialForm(prev.warningType, prev.forecaster),
      wmoHeading: prev.wmoHeading,
      verifikator: defaultVerifikator.name,
      verifikatorNip: defaultVerifikator.nip,
      dissemination: prev.dissemination,
    }));
  };

  // Sync default forecaster when user/forecasters load (exclude superadmin & non-matrix)
  useEffect(() => {
    if (!form.forecaster && user && forecasters.length > 0) {
      const defName = resolveDefaultForecasterName(user, forecasters);
      if (defName) {
        setForm((prev) => ({ ...prev, forecaster: defName }));
      }
    }
  }, [user, forecasters, form.forecaster]);

  const currentUtcStr = useMemo(() => {
    const d = new Date(nowMs);
    return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())} UTC`;
  }, [nowMs]);

  const currentWitaStr = useMemo(() => {
    const d = new Date(nowMs + 8 * 3600 * 1000);
    return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} WITA`;
  }, [nowMs]);

  const opsCheck = useMemo(() => {
    const refDate = fromUtcInputValue(form.validFromUtc) || new Date(nowMs);
    return checkAirportOperationalHours(refDate, opsConfig);
  }, [form.validFromUtc, nowMs, opsConfig]);

  // Fetch warnings list & next sequence number
  const fetchWarnings = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await api.getAerodromeWarnings({ tglUtc: filterDate });
      setWarnings(res.items || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat riwayat peringatan', 'error');
    } finally {
      setLoadingList(false);
    }
  }, [filterDate, showToast]);

  const fetchNextSeq = useCallback(async (type, dateStr, auto = false) => {
    try {
      const res = await api.getNextAerodromeSeq(dateStr, type);
      if (auto && keepRestoredSeqRef.current) return;
      if (res?.nextSeq) {
        setForm((prev) => ({ ...prev, seqNo: res.nextSeq }));
      }
    } catch {
      // ignore silent seq fetch failure
    }
  }, []);

  useEffect(() => {
    fetchWarnings();
  }, [fetchWarnings]);

  useDataChange(['produk'], fetchWarnings); // peringatan dari komputer lain

  const formDateUtc = getUtcDateString(fromUtcInputValue(form.validFromUtc) || new Date());
  const presence = useEditPresence({
    form: 'aerodrome',
    kunci: `${formDateUtc}_${form.warningType}`,
    label: `${form.warningType === 'WS_WRNG' ? 'WS WRNG' : 'AD WRNG'} tanggal ${formDateUtc.split('-').reverse().join('-')} UTC`,
    active: touched,
  });

  useEffect(() => {
    const fromDt = fromUtcInputValue(form.validFromUtc);
    const utcDate = fromDt ? getUtcDateString(fromDt) : getUtcDateString();
    fetchNextSeq(form.warningType, utcDate, true);
  }, [form.warningType, fetchNextSeq]);

  // Live generated ICAO message & Indonesian Narrative/Remark
  const generatedMessage = useMemo(() => {
    return form.warningType === 'AD_WRNG'
      ? buildAdWrngMessage(form)
      : buildWsWrngMessage(form);
  }, [form]);

  const autoNarrative = useMemo(() => buildWarningNarrative(form), [form]);
  const autoRemark = useMemo(() => buildRemarkTrend(form), [form]);

  const activeMessage = manualOverride ? manualText : generatedMessage;
  const activeNarrative = narrativeManual ? form.narrativeText : autoNarrative;
  const activeRemark = remarkManual ? form.remarkTrend : autoRemark;

  const triggerPdfDownload = useCallback((id) => {
    const url = api.getAerodromePdfDownloadUrl(id);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', '');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const handleDownloadPdf = async (item) => {
    try {
      if (!item.pdfFilePath) {
        await api.generateAerodromePdf(item.id);
        fetchWarnings();
      }
      triggerPdfDownload(item.id);
    } catch (err) {
      showToast(err.message || 'Gagal mengunduh PDF', 'error');
    }
  };

  const validation = useMemo(() => validateWarningForm(form), [form]);

  const activeWarnings = useMemo(
    () => warnings.filter((w) => w.status === 'ACTIVE'),
    [warnings]
  );

  // Handlers
  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSwitchType = (newType) => {
    keepRestoredSeqRef.current = false;
    const now = new Date();
    const validTo = new Date(now.getTime() + (newType === 'AD_WRNG' ? 2 : 1) * 3600 * 1000);
    setManualOverride(false);
    setForm((prev) => ({
      ...prev,
      warningType: newType,
      actionType: 'ISSUE',
      validFromUtc: toUtcInputValue(now),
      validToUtc: toUtcInputValue(validTo),
      cancelledTargetId: null,
      cancelledSeqNo: null,
      cancelledValidText: '',
    }));
  };

  const handleSetNow = () => {
    const now = new Date();
    const durHours = form.warningType === 'AD_WRNG' ? 2 : 1;
    const to = new Date(now.getTime() + durHours * 3600 * 1000);
    setForm((prev) => ({
      ...prev,
      validFromUtc: toUtcInputValue(now),
      validToUtc: toUtcInputValue(to),
      obsTimeHhMm: `${pad2(now.getUTCHours())}:${pad2(now.getUTCMinutes())}`,
    }));
  };

  const handleQuickDuration = (minutes) => {
    const fromDt = fromUtcInputValue(form.validFromUtc) || new Date();
    const toDt = new Date(fromDt.getTime() + minutes * 60 * 1000);
    setForm((prev) => ({
      ...prev,
      validFromUtc: toUtcInputValue(fromDt),
      validToUtc: toUtcInputValue(toDt),
    }));
  };

  const toggleAdPhenomenon = (code) => {
    setForm((prev) => {
      const exists = prev.adPhenomena.includes(code);
      const next = exists
        ? prev.adPhenomena.filter((c) => c !== code)
        : [...prev.adPhenomena, code];
      return { ...prev, adPhenomena: next };
    });
  };

  const applyAdPreset = (preset) => {
    setManualOverride(false);
    if (preset === 'TS_WIND') {
      setForm((prev) => ({
        ...prev,
        actionType: 'ISSUE',
        adPhenomena: ['TS', 'SFC_WIND'],
        windDir: '250',
        windSpd: '25',
        windGust: '38',
        basis: 'OBS',
        intensityChange: 'INTSF',
      }));
    } else if (preset === 'SQUALL') {
      setForm((prev) => ({
        ...prev,
        actionType: 'ISSUE',
        adPhenomena: ['SQ', 'SFC_WIND'],
        windDir: '270',
        windSpd: '30',
        windGust: '45',
        basis: 'OBS',
        intensityChange: 'INTSF',
      }));
    } else if (preset === 'STRONG_WIND') {
      setForm((prev) => ({
        ...prev,
        actionType: 'ISSUE',
        adPhenomena: ['SFC_WIND'],
        windDir: '110',
        windSpd: '25',
        windGust: '35',
        basis: 'OBS',
        intensityChange: 'NC',
      }));
    } else if (preset === 'VOLCANIC_ASH') {
      setForm((prev) => ({
        ...prev,
        actionType: 'ISSUE',
        adPhenomena: ['VA'],
        basis: 'FCST',
        intensityChange: 'NC',
      }));
    }
  };

  const handleToggleChannel = (key) => {
    setForm((prev) => ({
      ...prev,
      dissemination: {
        ...prev.dissemination,
        [key]: !prev.dissemination[key],
      },
    }));
  };

  const handleSelectAllChannels = () => {
    const allChecked = DISSEMINATION_CHANNELS.every((c) => form.dissemination[c.key]);
    const next = {};
    DISSEMINATION_CHANNELS.forEach((c) => {
      next[c.key] = !allChecked;
    });
    setForm((prev) => ({ ...prev, dissemination: next }));
  };

  const handleCopyMessage = async (text = activeMessage) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast('Sandi ICAO disalin ke clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Gagal menyalin ke clipboard', 'error');
    }
  };

  const handleStartCancelFromItem = (item) => {
    const now = new Date();
    const origValidText = `${formatIcaoDdHhMm(item.validFrom)}/${formatIcaoDdHhMm(item.validTo)}`;
    setManualOverride(false);
    setForm((prev) => ({
      ...prev,
      warningType: item.warningType,
      actionType: 'CANCEL',
      stationIcao: item.stationIcao || DEFAULT_STATION,
      validFromUtc: toUtcInputValue(now),
      validToUtc: toUtcInputValue(new Date(item.validTo)),
      cancelledTargetId: item.id,
      cancelledSeqNo: item.seqNo,
      cancelledValidText: origValidText,
    }));
    fetchNextSeq(item.warningType, getUtcDateString(now));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Mode Pembatalan (CNL) disiapkan untuk #${item.seqNo}`, 'info');
  };

  const handleSave = async () => {
    if (!validation.valid) {
      showToast(validation.errors[0], 'error');
      return;
    }
    const fromDt = fromUtcInputValue(form.validFromUtc);
    const toDt = fromUtcInputValue(form.validToUtc);
    const fcObj = forecasters.find((f) => f.name === form.forecaster);

    setSaving(true);
    try {
      const payload = {
        warningType: form.warningType,
        actionType: form.actionType,
        stationIcao: form.stationIcao,
        tglUtc: getUtcDateString(fromDt),
        seqNo: Number(form.seqNo),
        validFrom: fromDt.toISOString(),
        validTo: toDt.toISOString(),
        cancelledTargetId: form.cancelledTargetId,
        cancelledSeqNo: form.cancelledSeqNo,
        cancelledValidText: form.cancelledValidText,
        phenomenaJson: {
          adPhenomena: form.adPhenomena,
          windDir: form.windDir,
          windSpd: form.windSpd,
          windGust: form.windGust,
          basis: form.basis,
          obsTimeHhMm: form.obsTimeHhMm,
          intensityChange: form.intensityChange,
          wsValidityMode: form.wsValidityMode,
          wsPhenomenon: form.wsPhenomenon,
          wsRunway: form.wsRunway,
          wsPhase: form.wsPhase,
          wsAltitude: form.wsAltitude,
          wsSource: form.wsSource,
          aircraftType: form.aircraftType,
          wsSfcWind: form.wsSfcWind,
          wsUpperWind: form.wsUpperWind,
          wsUpperAlt: form.wsUpperAlt,
          wsAirspeedEffect: form.wsAirspeedEffect,
          wsAirspeedKt: form.wsAirspeedKt,
          remarks: form.remarks,
        },
        icaoMessage: activeMessage,
        narrativeText: activeNarrative,
        remarkTrend: activeRemark,
        verifikator: form.verifikator || defaultVerifikator.name,
        verifikatorNip: form.verifikatorNip || defaultVerifikator.nip,
        disseminationJson: form.dissemination,
        operationalHoursOk: opsCheck.ok,
        operationalNote: form.operationalNote,
        forecaster: form.forecaster,
        nip: fcObj?.nip || user?.nip || '',
      };

      const res = await api.saveAerodromeWarning(payload);
      showToast(res.message || 'Peringatan berhasil disimpan', 'success');

      // Generate & auto-download PDF
      if (res?.item?.id) {
        try {
          await api.generateAerodromePdf(res.item.id);
          triggerPdfDownload(res.item.id);
          showToast('Dokumen PDF otomatis diunduh', 'success');
        } catch (pdfErr) {
          showToast(`Tersimpan, namun gagal membuat PDF: ${pdfErr.message}`, 'error');
        }
        if (canSendGts(res.item, Date.now())) setGtsItem(res.item);
      }

      setManualOverride(false);
      setNarrativeManual(false);
      setRemarkManual(false);
      setForm((prev) => ({
        ...createInitialForm(prev.warningType, prev.forecaster),
        wmoHeading: prev.wmoHeading,
        verifikator: defaultVerifikator.name,
        verifikatorNip: defaultVerifikator.nip,
        dissemination: prev.dissemination,
      }));
      await fetchWarnings();
      await fetchNextSeq(form.warningType, getUtcDateString(fromDt));
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan peringatan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEndWarning = async (id) => {
    try {
      await api.endAerodromeWarning(id);
      showToast('Peringatan ditandai berakhir (ENDED)', 'success');
      fetchWarnings();
    } catch (err) {
      showToast(err.message || 'Gagal mengakhiri peringatan', 'error');
    }
  };

  const handleDeleteWarning = async (id) => {
    try {
      await api.deleteAerodromeWarning(id);
      showToast('Data peringatan dihapus', 'success');
      fetchWarnings();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus data', 'error');
    }
  };

  return (
    <main
      className="w-full px-3 sm:px-4 mt-4 pb-16 animate-fade-in-up"
      onChangeCapture={(e) => { if (e.target.closest('[data-form-input]')) setTouched(true); }}
      onClickCapture={(e) => { if (e.target.closest('[data-form-input] button, [data-form-input] input')) setTouched(true); }}
    >
      {/* ─── Top Operational Header (Pasal 17A PerBMKG 1/2021) ─────────────────── */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5 mb-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#182168] via-[#F36821] to-[#FAC016]" />
        <SupergraphicPattern position="bottom-right" size="sm" variant="light" opacity={0.04} />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#F36821]/10 border border-[#F36821]/20 flex items-center justify-center shrink-0">
              <RadioTower className="w-6 h-6 text-[#F36821]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-semibold text-[#182168]">
                  Aerodrome & Wind Shear Warning
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-display font-bold bg-[#182168] text-white uppercase tracking-wide">
                  {form.stationIcao}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 ${
                    opsCheck.ok
                      ? 'bg-[#8DC341]/10 text-[#3f7a2c] border border-[#8DC341]/40'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  {opsCheck.label}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {DEFAULT_AIRPORT_NAME} — Sesuai Perka BMKG No. 13/2015 jo. PerBMKG No. 1/2021 & ICAO Annex 3
              </p>
            </div>
          </div>

          {/* Right Controls: Clock, Ops Hours, Forecaster */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-slate-900 text-white px-3.5 py-2 rounded-xl flex items-center gap-3">
              <div>
                <div className="text-xs text-amber-400 font-bold uppercase tracking-wide">Waktu Operasional</div>
                <div className="font-mono text-sm font-display font-bold tracking-wide">{currentUtcStr}</div>
              </div>
              <div className="h-7 w-px bg-slate-700" />
              <div className="text-xs font-mono text-slate-300">{currentWitaStr}</div>
            </div>

            <div className="flex items-center gap-2 bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl px-3 py-1.5">
              <label className="font-display text-xs font-semibold text-slate-600">Jam Ops:</label>
              <button
                type="button"
                onClick={() => setOpsConfig((p) => ({ ...p, is24H: !p.is24H }))}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                  opsConfig.is24H
                    ? 'bg-[#1A499A] text-white'
                    : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                {opsConfig.is24H ? 'H24' : `${opsConfig.startUtc}–${opsConfig.endUtc}Z`}
              </button>
            </div>

            <div className="min-w-[190px]">
              <select
                value={form.forecaster}
                onChange={(e) => updateField('forecaster', e.target.value)}
                className="w-full text-xs font-bold bg-white border border-[#E6E7E8] rounded-xl px-3 py-2.5 text-[#182168] focus:outline-none focus:ring-2 focus:ring-[#1A499A]"
              >
                <option value="">-- Forecaster On Duty --</option>
                {forecasters.map((fc) => (
                  <option key={fc.id || fc.name} value={fc.name}>
                    {fc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Pasal 17A warning note if outside operational hours */}
        {!opsCheck.ok && (
          <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
            <div className="flex items-center gap-2 text-xs text-amber-800 font-medium">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Pasal 17A PerBMKG No. 1/2021:</strong> Penerbitan/pembatalan dilakukan selama jam operasional Bandara. Jika ada perpanjangan jam operasi (Extend/NOTAM), catat di bawah:
              </span>
            </div>
            <input
              type="text"
              value={form.operationalNote}
              onChange={(e) => updateField('operationalNote', e.target.value)}
              placeholder="Catatan Extend Ops / NOTAM..."
              className="text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 w-full sm:w-64 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>
        )}
      </div>

      <SessionBanner
        restoredAt={formSession.restoredAt}
        label={`${form.warningType === 'WS_WRNG' ? 'WS WRNG' : 'AD WRNG'} No. ${form.seqNo || '-'}`}
        onReset={handleSessionReset}
      />
      <EditPresenceBanner
        presence={presence}
        onReload={() => fetchNextSeq(form.warningType, formDateUtc)}
        reloadLabel="Perbarui nomor urut"
        savedNote="Nomor urut di form mungkin sudah terpakai."
      />

      {/* ─── Unified Mode Switcher: AD WRNG vs WS WRNG ───────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6" data-form-input>
        <button
          type="button"
          onClick={() => handleSwitchType('AD_WRNG')}
          className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all text-left ${
            form.warningType === 'AD_WRNG'
              ? 'bg-white border-[#F36821] shadow-md ring-2 ring-[#F36821]/15'
              : 'bg-white/70 border-[#E6E7E8] hover:border-slate-300 opacity-80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${
              form.warningType === 'AD_WRNG' ? 'bg-[#F36821] text-white' : 'bg-slate-100 text-slate-500'
            }`}>
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-display font-bold text-[#182168]">Aerodrome Warning (AD WRNG)</div>
              <div className="text-[11px] text-slate-500">TS, Squall, Angin Permukaan, Hujan Es, Abu Vulkanik, dll.</div>
            </div>
          </div>
          <span className={`px-2.5 py-1 rounded-lg text-xs font-display font-bold uppercase ${
            form.warningType === 'AD_WRNG' ? 'bg-[#F36821]/10 text-[#F36821]' : 'bg-slate-100 text-slate-500'
          }`}>
            AD WRNG
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchType('WS_WRNG')}
          className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all text-left ${
            form.warningType === 'WS_WRNG'
              ? 'bg-white border-[#1A499A] shadow-md ring-2 ring-[#1A499A]/15'
              : 'bg-white/70 border-[#E6E7E8] hover:border-slate-300 opacity-80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${
              form.warningType === 'WS_WRNG' ? 'bg-[#1A499A] text-white' : 'bg-slate-100 text-slate-500'
            }`}>
              <Wind className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-display font-bold text-[#182168]">Wind Shear Warning (WS WRNG)</div>
              <div className="text-[11px] text-slate-500">Wind Shear & Microburst pada Approach / Climb-Out Runway</div>
            </div>
          </div>
          <span className={`px-2.5 py-1 rounded-lg text-xs font-display font-bold uppercase ${
            form.warningType === 'WS_WRNG' ? 'bg-[#1A499A]/10 text-[#1A499A]' : 'bg-slate-100 text-slate-500'
          }`}>
            WS WRNG
          </span>
        </button>
      </div>

      {/* ─── Main Split-Pane Workspace ───────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Guided Smart Form */}
        <div className="lg:col-span-7 space-y-5" data-form-input>
          {/* Card 1: Action Mode, Sequence & Validity */}
          <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#182168] text-white text-xs flex items-center justify-center">1</span>
                Nomor Urut & Masa Berlaku (UTC)
              </h2>

              {/* Issue vs Cancel Toggle */}
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => updateField('actionType', 'ISSUE')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    form.actionType === 'ISSUE'
                      ? 'bg-white text-[#182168] shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Terbitkan Baru
                </button>
                <button
                  type="button"
                  onClick={() => updateField('actionType', 'CANCEL')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    form.actionType === 'CANCEL'
                      ? 'bg-[#DD101A] text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Pembatalan (CNL)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div>
                <label className="font-display block text-xs font-semibold text-slate-600 mb-1">ICAO Bandara</label>
                <input
                  type="text"
                  maxLength={4}
                  value={form.stationIcao}
                  onChange={(e) => updateField('stationIcao', e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-sm font-display font-bold font-mono uppercase bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl text-[#182168] focus:ring-2 focus:ring-[#1A499A] focus:outline-none"
                />
              </div>
              <div>
                <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Nomor Urut</label>
                <input
                  type="number"
                  min={1}
                  value={form.seqNo}
                  onChange={(e) => updateField('seqNo', parseInt(e.target.value, 10) || 1)}
                  className="w-full px-3 py-2 text-sm font-display font-bold font-mono bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl text-[#182168] focus:ring-2 focus:ring-[#1A499A] focus:outline-none"
                />
              </div>
              {form.warningType === 'WS_WRNG' && (
                <div className="col-span-2">
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Format Validitas WS</label>
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => updateField('wsValidityMode', 'TL')}
                      className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                        form.wsValidityMode === 'TL' ? 'bg-white text-[#182168] shadow-sm' : 'text-slate-500'
                      }`}
                    >
                      VALID TL (Until)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateField('wsValidityMode', 'RANGE')}
                      className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                        form.wsValidityMode === 'RANGE' ? 'bg-white text-[#182168] shadow-sm' : 'text-slate-500'
                      }`}
                    >
                      VALID Rentang
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-display text-xs font-semibold text-slate-600">
                    {form.warningType === 'WS_WRNG' && form.wsValidityMode === 'TL' ? 'Waktu Terbit (UTC)' : 'Valid From (UTC)'}
                  </label>
                  <button
                    type="button"
                    onClick={handleSetNow}
                    className="text-xs font-bold text-[#1A499A] hover:underline"
                  >
                    Gunakan Sekarang
                  </button>
                </div>
                <input
                  type="datetime-local"
                  value={form.validFromUtc}
                  onChange={(e) => updateField('validFromUtc', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl focus:ring-2 focus:ring-[#1A499A] focus:outline-none"
                />
              </div>

              <div>
                <label className="font-display block text-xs font-semibold text-slate-600 mb-1">
                  {form.warningType === 'WS_WRNG' && form.wsValidityMode === 'TL' ? 'Valid Until / TL (UTC)' : 'Valid To (UTC)'}
                </label>
                <input
                  type="datetime-local"
                  value={form.validToUtc}
                  onChange={(e) => updateField('validToUtc', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl focus:ring-2 focus:ring-[#1A499A] focus:outline-none"
                />
              </div>
            </div>

            {/* Quick Duration Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-slate-500 uppercase mr-1">Durasi Cepat:</span>
              {[
                { label: '+30 Menit', mins: 30 },
                { label: '+1 Jam', mins: 60 },
                { label: '+2 Jam', mins: 120 },
                { label: '+3 Jam', mins: 180 },
                { label: '+4 Jam (Maks AD)', mins: 240 },
              ].map((d) => (
                <button
                  key={d.mins}
                  type="button"
                  onClick={() => handleQuickDuration(d.mins)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-[#1A499A] hover:text-white text-slate-600 transition"
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Cancel Mode Extra Fields */}
            {form.actionType === 'CANCEL' && (
              <div className="mt-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-display block text-xs font-semibold text-red-700 mb-1">
                    No. Urut yg Dibatalkan
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.cancelledSeqNo || ''}
                    onChange={(e) => updateField('cancelledSeqNo', parseInt(e.target.value, 10) || 1)}
                    placeholder="Contoh: 1"
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-red-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-display block text-xs font-semibold text-red-700 mb-1">
                    Periode Validitas Asal (DDHHMM/DDHHMM)
                  </label>
                  <input
                    type="text"
                    value={form.cancelledValidText}
                    onChange={(e) => updateField('cancelledValidText', e.target.value.toUpperCase())}
                    placeholder="050200/050600"
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-red-200 rounded-xl"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Phenomena & Technical Parameters (only in ISSUE mode) */}
          {form.actionType === 'ISSUE' && form.warningType === 'AD_WRNG' && (
            <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-[#F36821] text-white text-xs flex items-center justify-center">2</span>
                  Fenomena & Parameter Aerodrome Warning
                </h2>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#F36821]" />
                  {[
                    { id: 'TS_WIND', label: 'TS + Angin' },
                    { id: 'SQUALL', label: 'Squall' },
                    { id: 'STRONG_WIND', label: 'Angin Kuat' },
                    { id: 'VOLCANIC_ASH', label: 'Abu Vulkanik' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyAdPreset(p.id)}
                      className="px-2 py-1 rounded-lg text-xs font-bold bg-orange-50 text-[#F36821] border border-orange-200 hover:bg-[#F36821] hover:text-white transition"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Phenomena Chip Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
                {AD_PHENOMENA_OPTIONS.map((ph) => {
                  const selected = form.adPhenomena.includes(ph.code);
                  return (
                    <button
                      key={ph.code}
                      type="button"
                      onClick={() => toggleAdPhenomenon(ph.code)}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        selected
                          ? 'bg-[#182168] text-white border-[#182168] shadow-sm'
                          : 'bg-[#F5F7FA] text-slate-700 border-[#E6E7E8] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-display font-bold">{ph.code === 'SFC_WIND' ? 'SFC WIND' : ph.code}</span>
                        {selected && <Check className="w-3.5 h-3.5 text-[#FAC016]" />}
                      </div>
                      <div className={`text-xs mt-0.5 ${selected ? 'text-slate-200' : 'text-slate-500'}`}>
                        {ph.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Conditional Surface Wind Details */}
              {form.adPhenomena.includes('SFC_WIND') && (
                <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 mb-4">
                  <div className="text-[11px] font-display font-bold text-sky-900 uppercase mb-2 flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5" /> Detail Angin Permukaan (SFC WIND)
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="font-display block text-xs font-semibold text-sky-700 mb-1">Arah (°)</label>
                      <input
                        type="text"
                        maxLength={3}
                        value={form.windDir}
                        onChange={(e) => updateField('windDir', e.target.value.replace(/\D/g, ''))}
                        placeholder="240"
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="font-display block text-xs font-semibold text-sky-700 mb-1">Kecepatan (KT)</label>
                      <input
                        type="text"
                        maxLength={3}
                        value={form.windSpd}
                        onChange={(e) => updateField('windSpd', e.target.value.replace(/\D/g, ''))}
                        placeholder="25"
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="font-display block text-xs font-semibold text-sky-700 mb-1">Gust MAX (KT)</label>
                      <input
                        type="text"
                        maxLength={3}
                        value={form.windGust}
                        onChange={(e) => updateField('windGust', e.target.value.replace(/\D/g, ''))}
                        placeholder="35"
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-sky-200 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Basis & Intensity Change */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Dasar Informasi</label>
                  <select
                    value={form.basis}
                    onChange={(e) => updateField('basis', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                  >
                    <option value="OBS">OBS (Teramati)</option>
                    <option value="FCST">FCST (Prakiraan)</option>
                    <option value="OBS_FCST">OBS & FCST</option>
                  </select>
                </div>

                {form.basis !== 'FCST' && (
                  <div>
                    <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Jam Pengamatan (UTC)</label>
                    <input
                      type="time"
                      value={form.obsTimeHhMm}
                      onChange={(e) => updateField('obsTimeHhMm', e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                    />
                  </div>
                )}

                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Tren Intensitas</label>
                  <select
                    value={form.intensityChange}
                    onChange={(e) => updateField('intensityChange', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                  >
                    {INTENSITY_CHANGES.map((ic) => (
                      <option key={ic.code} value={ic.code}>
                        {ic.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Catatan Tambahan ICAO (Opsional)</label>
                <input
                  type="text"
                  value={form.remarks}
                  onChange={(e) => updateField('remarks', e.target.value)}
                  placeholder="Misal: MOV NE 15KT atau VIS 1500M..."
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                />
              </div>
            </div>
          )}

          {/* Card 2B: Wind Shear Warning Parameters */}
          {form.actionType === 'ISSUE' && form.warningType === 'WS_WRNG' && (
            <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#1A499A] text-white text-xs flex items-center justify-center">2</span>
                Parameter Wind Shear / Microburst
              </h2>

              {/* Type: WS vs MBST */}
              <div className="grid grid-cols-2 gap-2.5">
                {WS_PHENOMENA_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => updateField('wsPhenomenon', opt.code)}
                    className={`p-3 rounded-xl border text-left transition ${
                      form.wsPhenomenon === opt.code
                        ? 'bg-[#1A499A] text-white border-[#1A499A]'
                        : 'bg-[#F5F7FA] text-slate-700 border-[#E6E7E8]'
                    }`}
                  >
                    <div className="font-mono text-xs font-display font-bold">{opt.code} — {opt.label}</div>
                    <div className={`text-xs ${form.wsPhenomenon === opt.code ? 'text-blue-100' : 'text-slate-500'}`}>
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>

              {/* Runway, Phase, Altitude */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Runway</label>
                  <div className="flex flex-wrap gap-1.5">
                    {WS_RUNWAY_OPTIONS.map((rwy) => (
                      <button
                        key={rwy}
                        type="button"
                        onClick={() => updateField('wsRunway', rwy)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
                          form.wsRunway === rwy
                            ? 'bg-[#182168] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {rwy}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Fase Penerbangan</label>
                  <select
                    value={form.wsPhase}
                    onChange={(e) => updateField('wsPhase', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                  >
                    {WS_PHASE_OPTIONS.map((ph) => (
                      <option key={ph.code} value={ph.code}>{ph.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Ketinggian</label>
                  <select
                    value={form.wsAltitude}
                    onChange={(e) => updateField('wsAltitude', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                  >
                    {WS_ALTITUDE_OPTIONS.map((alt) => (
                      <option key={alt || 'none'} value={alt}>{alt || '-- Tidak spesifik --'}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Source: PIREP / OBS / FCST */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Sumber Informasi</label>
                  <select
                    value={form.wsSource}
                    onChange={(e) => updateField('wsSource', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                  >
                    <option value="REP">REP (Pilot Report / PIREP)</option>
                    <option value="OBS">OBS (Sensor / Radar / LLWAS)</option>
                    <option value="FCST">FCST (Prakiraan)</option>
                  </select>
                </div>

                {form.wsSource !== 'FCST' && (
                  <div>
                    <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Jam Laporan (UTC)</label>
                    <input
                      type="time"
                      value={form.obsTimeHhMm}
                      onChange={(e) => updateField('obsTimeHhMm', e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                    />
                  </div>
                )}

                {form.wsSource === 'REP' && (
                  <div>
                    <label className="font-display block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1">
                      <Plane className="w-3 h-3" /> Tipe Pesawat
                    </label>
                    <input
                      type="text"
                      value={form.aircraftType}
                      onChange={(e) => updateField('aircraftType', e.target.value.toUpperCase())}
                      placeholder="B738 / A320 / AT76"
                      className="w-full px-3 py-2 text-xs font-mono font-bold bg-[#F5F7FA] border border-[#E6E7E8] rounded-xl"
                    />
                  </div>
                )}
              </div>

              {/* Wind comparison & Airspeed */}
              <div className="p-3.5 rounded-2xl bg-[#F5F7FA] border border-[#E6E7E8] grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">SFC WIND</label>
                  <input
                    type="text"
                    value={form.wsSfcWind}
                    onChange={(e) => updateField('wsSfcWind', e.target.value.toUpperCase())}
                    placeholder="240/12KT"
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#E6E7E8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">WIND AT {form.wsUpperAlt || '1000FT'}</label>
                  <input
                    type="text"
                    value={form.wsUpperWind}
                    onChange={(e) => updateField('wsUpperWind', e.target.value.toUpperCase())}
                    placeholder="110/30KT"
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-[#E6E7E8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Airspeed Impact</label>
                  <div className="flex gap-1.5">
                    <select
                      value={form.wsAirspeedEffect}
                      onChange={(e) => updateField('wsAirspeedEffect', e.target.value)}
                      className="w-1/2 px-2 py-1.5 text-xs font-bold bg-white border border-[#E6E7E8] rounded-lg"
                    >
                      <option value="">--</option>
                      <option value="LOSS">LOSS</option>
                      <option value="GAIN">GAIN</option>
                    </select>
                    <input
                      type="text"
                      value={form.wsAirspeedKt}
                      onChange={(e) => updateField('wsAirspeedKt', e.target.value.replace(/\D/g, ''))}
                      placeholder="KT"
                      className="w-1/2 px-2 py-1.5 text-xs font-mono font-bold bg-white border border-[#E6E7E8] rounded-lg"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Card 3: Narasi Dokumen, Verifikator & Media Penyebaran (Pasal 12 PerBMKG No. 1/2021) */}
          <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#60A945] text-white text-xs flex items-center justify-center">3</span>
                Narasi Dokumen, Verifikator & Penyebaran
              </h2>
              <button
                type="button"
                onClick={handleSelectAllChannels}
                className="text-[11px] font-bold text-[#1A499A] hover:underline"
              >
                Pilih / Hapus Semua Media
              </button>
            </div>

            {/* Narasi & Remark/Trend untuk PDF */}
            <div className="grid grid-cols-1 gap-3 p-3.5 rounded-2xl bg-[#F5F7FA] border border-[#E6E7E8]">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-display text-xs font-semibold text-slate-600">Narasi Dokumen (Otomatis / Edit)</label>
                  {narrativeManual && (
                    <button
                      type="button"
                      onClick={() => setNarrativeManual(false)}
                      className="text-xs font-bold text-[#1A499A] hover:underline"
                    >
                      Reset ke Otomatis
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={activeNarrative}
                  onChange={(e) => {
                    setNarrativeManual(true);
                    updateField('narrativeText', e.target.value);
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E6E7E8] rounded-xl focus:ring-2 focus:ring-[#1A499A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-display text-xs font-semibold text-slate-600">Remark / Trend</label>
                    {remarkManual && (
                      <button
                        type="button"
                        onClick={() => setRemarkManual(false)}
                        className="text-xs font-bold text-[#1A499A] hover:underline"
                      >
                        Otomatis
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={activeRemark}
                    onChange={(e) => {
                      setRemarkManual(true);
                      updateField('remarkTrend', e.target.value);
                    }}
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E6E7E8] rounded-xl focus:ring-2 focus:ring-[#1A499A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-display block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1">
                    <UserCheck className="w-3 h-3 text-[#60A945]" /> Verifikator (Default Katim)
                  </label>
                  <select
                    value={form.verifikator || defaultVerifikator.name}
                    onChange={(e) => {
                      const sel = forecasters.find((f) => f.name === e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        verifikator: e.target.value,
                        verifikatorNip: sel?.nip || (e.target.value === defaultVerifikator.name ? defaultVerifikator.nip : ''),
                      }));
                    }}
                    className="w-full px-3 py-2 text-xs font-bold bg-white border border-[#E6E7E8] rounded-xl text-[#182168]"
                  >
                    {defaultVerifikator.name && !forecasters.some((f) => f.name === defaultVerifikator.name) && (
                      <option value={defaultVerifikator.name}>{defaultVerifikator.name}</option>
                    )}
                    {forecasters.map((fc) => (
                      <option key={fc.id || fc.name} value={fc.name}>
                        {fc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DISSEMINATION_CHANNELS.map((ch) => {
                const checked = !!form.dissemination[ch.key];
                return (
                  <label
                    key={ch.key}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                      checked
                        ? 'bg-[#8DC341]/10/70 border-[#8DC341]/60 text-[#24481a]'
                        : 'bg-[#F5F7FA] border-[#E6E7E8] text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleChannel(ch.key)}
                      className="mt-0.5 rounded accent-[#60A945]"
                    />
                    <div>
                      <div className="text-xs font-bold leading-tight">{ch.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{ch.group}</div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E7E8]">
              <span className="text-[11px] text-slate-500">
                Saat klik <strong>Simpan & Terbitkan</strong>, dokumen PDF resmi otomatis diunduh, lalu Anda bisa mengirim sandinya ke GTS.
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopyMessage(
                    `*${form.warningType === 'WS_WRNG' ? 'WIND SHEAR WARNING' : 'AERODROME WARNING'} ${form.stationIcao} #${form.seqNo}*\n${activeNarrative}\nRemark: ${activeRemark}\n\n${activeMessage}`
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-[#8DC341]/10 hover:bg-[#8DC341]/20 text-[#3f7a2c] border border-[#8DC341]/40 text-[11px] font-bold flex items-center gap-1.5 transition"
              >
                <Copy className="w-3.5 h-3.5" /> Salin Format Siap Kirim (WA)
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Live ICAO Sandi Terminal */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-4">
          <div className="bg-slate-950 text-white rounded-2xl p-5 shadow-xl border border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#8DC341] animate-pulse" />
                <span className="text-xs font-display font-bold uppercase tracking-wide text-slate-300">
                  Live Sandi ICAO Annex 3
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!manualOverride) setManualText(generatedMessage);
                  setManualOverride((v) => !v);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                  manualOverride
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Edit3 className="w-3 h-3" />
                {manualOverride ? 'Mode Manual Aktif' : 'Edit Manual'}
              </button>
            </div>

            {manualOverride ? (
              <textarea
                rows={4}
                value={manualText}
                onChange={(e) => setManualText(e.target.value.toUpperCase())}
                className="w-full bg-slate-900 border border-amber-500/50 rounded-2xl p-4 font-mono text-sm text-amber-300 leading-relaxed focus:outline-none"
              />
            ) : (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 font-mono text-sm text-[#8DC341]/60 leading-relaxed break-words whitespace-pre-wrap min-h-[96px]">
                {generatedMessage}
              </div>
            )}

            {/* Validation Warnings / Errors */}
            {validation.warnings.length > 0 && (
              <div className="mt-3 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{validation.warnings[0]}</span>
              </div>
            )}
            {!validation.valid && (
              <div className="mt-3 p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-[11px] text-red-200 flex items-start gap-2">
                <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{validation.errors[0]}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => handleCopyMessage()}
                className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition"
              >
                {copied ? <Check className="w-4 h-4 text-[#8DC341]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Tersalin!' : 'Salin Sandi'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setManualOverride(false);
                  setForm(createInitialForm(form.warningType, form.forecaster));
                  formSession.clearSession();
                  keepRestoredSeqRef.current = false;
                  setTouched(false);
                }}
                className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Form
              </button>
            </div>

            <button
              type="button"
              disabled={saving || !validation.valid}
              onClick={handleSave}
              className={`w-full mt-3 py-3 px-4 rounded-xl text-xs font-display font-bold uppercase tracking-wide flex items-center justify-center gap-2 transition ${
                form.actionType === 'CANCEL'
                  ? 'bg-[#DD101A] hover:bg-red-700 text-white'
                  : 'bg-[#F36821] hover:bg-orange-600 text-white'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <Send className="w-4 h-4" />
              {saving
                ? 'Menyimpan...'
                : form.actionType === 'CANCEL'
                  ? 'Simpan & Terbitkan Pembatalan (CNL)'
                  : 'Simpan & Terbitkan Peringatan'}
            </button>
          </div>
        </div>
      </div>

      {/* ─── Active Warnings Monitor & History ──────────────────────────────── */}
      <div className="mt-8 space-y-6">
        {/* Active Warnings */}
        <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DD101A] animate-ping" />
              Peringatan Aktif ({activeWarnings.length})
            </h2>
            <button
              type="button"
              onClick={fetchWarnings}
              className="text-xs font-bold text-[#1A499A] flex items-center gap-1 hover:underline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {activeWarnings.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              Tidak ada Aerodrome Warning atau Wind Shear Warning yang sedang aktif pada tanggal {filterDate}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeWarnings.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 rounded-2xl border-2 ${
                    item.warningType === 'AD_WRNG'
                      ? 'border-[#F36821]/40 bg-orange-50/40'
                      : 'border-[#1A499A]/40 bg-blue-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-display font-bold text-white ${
                          item.warningType === 'AD_WRNG' ? 'bg-[#F36821]' : 'bg-[#1A499A]'
                        }`}
                      >
                        {item.warningType === 'AD_WRNG' ? 'AD WRNG' : 'WS WRNG'} #{item.seqNo}
                      </span>
                      <span className="text-[11px] font-bold text-slate-600">
                        {formatRemainingTime(item.validTo, nowMs)}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-500">{item.forecaster}</span>
                  </div>

                  <div className="font-mono text-xs bg-slate-900 text-[#8DC341]/60 p-3 rounded-xl mb-3 break-words whitespace-pre-wrap">
                    {item.icaoMessage}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(item.icaoMessage)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E7E8] text-[11px] font-bold text-slate-700 hover:bg-[#F5F7FA] flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" /> Salin
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#1A499A] hover:bg-[#182168] text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <FileDown className="w-3 h-3" /> PDF
                    </button>
                    {canSendGts(item, nowMs) && (
                      <button
                        type="button"
                        onClick={() => setGtsItem(item)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F36821] hover:bg-orange-600 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" /> {item.gts?.status === 'success' ? 'Kirim ulang GTS' : 'Kirim GTS'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStartCancelFromItem(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <XCircle className="w-3 h-3" /> Batalkan (CNL)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEndWarning(item.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#60A945] hover:bg-[#3f7a2c] text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <Power className="w-3 h-3" /> Akhiri
                    </button>
                    <GtsStatus gts={item.gts} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* History Table */}
        <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-semibold text-[#182168]">
              Riwayat & Log Peringatan (UTC)
            </h2>
            <div className="flex items-center gap-2">
              <label className="font-display text-xs font-semibold text-slate-600">Tanggal UTC:</label>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="text-xs font-bold border border-[#E6E7E8] rounded-xl px-3 py-1.5"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E7E8] text-xs font-display font-bold text-slate-500 uppercase">
                  <th className="py-2.5 px-3">Jenis / No</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Sandi ICAO</th>
                  <th className="py-2.5 px-3">Forecaster</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {warnings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      Belum ada data pada tanggal {filterDate}.
                    </td>
                  </tr>
                ) : (
                  warnings.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-display font-bold text-[#182168]">
                          {w.warningType === 'AD_WRNG' ? 'AD WRNG' : 'WS WRNG'} #{w.seqNo}
                        </span>
                        {w.actionType === 'CANCEL' && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-xs font-bold">
                            CNL
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {w.status === 'ACTIVE' && (
                          <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#F36821] text-xs font-display font-bold">
                            ACTIVE
                          </span>
                        )}
                        {w.status === 'CANCELLED' && (
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-display font-bold">
                            CANCELLED
                          </span>
                        )}
                        {w.status === 'ENDED' && (
                          <span className="px-2 py-0.5 rounded-full bg-[#8DC341]/20 text-[#3f7a2c] text-xs font-display font-bold flex items-center gap-1 w-fit">
                            <CheckCircle2 className="w-3 h-3" /> ENDED
                          </span>
                        )}
                        {w.gts && <div className="mt-1"><GtsStatus gts={w.gts} /></div>}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 max-w-md break-words whitespace-pre-wrap">
                        {w.icaoMessage}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
                        {w.forecaster || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(w)}
                          className="p-1.5 text-[#1A499A] hover:text-[#182168]"
                          title="Unduh PDF"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(w.icaoMessage)}
                          className="p-1.5 text-slate-500 hover:text-[#1A499A] ml-1"
                          title="Salin Sandi"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {canSendGts(w, nowMs) && (
                          <button
                            type="button"
                            onClick={() => setGtsItem(w)}
                            className="p-1.5 text-slate-500 hover:text-[#F36821] ml-1"
                            title="Kirim ke GTS"
                            aria-label={`Kirim ${gtsTitle(w)} ke GTS`}
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteWarning(w.id)}
                          className="p-1.5 text-slate-500 hover:text-red-600 ml-1"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {gtsItem && (
        <GtsSendModal
          title={gtsTitle(gtsItem)}
          buletin={gtsItem.icaoMessage}
          send={(force) => api.sendAerodromeGts(gtsItem.id, force)}
          onDone={fetchWarnings}
          onClose={() => setGtsItem(null)}
        />
      )}
    </main>
  );
}
