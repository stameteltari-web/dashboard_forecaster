import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api/client';
import ProductFormLayout from '../components/shared/ProductFormLayout';
import { useAutoSave } from '../hooks/useAutoSave';
import { useFormSession } from '../hooks/useFormSession';
import { useEditPresence } from '../hooks/useEditPresence';
import { FormCard, Button } from '../components/form';

import PeriodCard from '../components/bandara/PeriodCard';
import BandaraQuickInputModal from '../components/bandara/BandaraQuickInputModal';
import { PERIOD_IDS, periodLabel, periodIsFilled, copyPeriodTo, syncSection, sectionConflicts } from '../utils/bandaraQuickInput';
import ArchiveInfographicModal from '../components/modals/ArchiveInfographicModal';
import { StatusModal } from '../components/Modals';
import RecallModal from '../components/modals/RecallModal';
import RangeWarningModal from '../components/modals/RangeWarningModal';
import TemplatePickerModal from '../components/modals/TemplatePickerModal';
import NarrativeList from '../components/editor/NarrativeList';

import {
  BANDARA_PERIODS,
  createEmptyBandaraState,
  buildBandaraPayload,
  parseBandaraRecallData,
  validateBandaraForm,
} from '../utils/bandaraHelpers';
import { resolveDefaultForecasterName } from '../utils/forecasterDefault';

export default function BandaraPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { forecasters, setLoading } = useApp();
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  // ─── Form Header ──────────────────────────────────────────────────
  const [date, setDate] = useState(() => {
    const d = new Date();
    // Use UTC date then add one day
    const utcNext = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
    return utcNext.toISOString().split('T')[0];
  });
  const [forecaster, setForecaster] = useState('');
  const [isLocked, setIsLocked] = useState(true);
  const [isDirty, setIsDirty] = useState(false);

  // ─── Modals ───────────────────────────────────────────────────────
  // Preview = infografis EJS dari isian form (belum disimpan), dirender server.
  const [infoPreview, setInfoPreview] = useState({ open: false, loading: false, slides: [] });
  const [saving, setSaving] = useState(false);
  const [recallModal, setRecallModal] = useState({ open: false, existingData: null });
  const [statusModal, setStatusModal] = useState({ open: false, title: '', message: '', showRedirect: false });
  const [rangeWarningModal, setRangeWarningModal] = useState({ open: false, periodId: null, type: null, val: null });
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

  // ─── Form Data ────────────────────────────────────────────────────
  const [periods, setPeriods] = useState(createEmptyBandaraState());
  const [points, setPoints] = useState([]);

  // ─── Sesi form (draf di browser, lanjut saat pindah menu) ─────────
  const autoStartState = location.state?.autoStart ? location.state : null;
  const formSession = useFormSession({
    formId: 'bandara',
    enabled: !isLocked,
    snapshot: { date, forecaster, periods, points, isDirty },
    onRestore: (d) => {
      if (d.date) setDate(d.date);
      if (d.forecaster) setForecaster(d.forecaster);
      if (d.periods) setPeriods(d.periods);
      setPoints(Array.isArray(d.points) ? d.points : []);
      setIsDirty(Boolean(d.isDirty));
      setIsLocked(false);
    },
    shouldRestore: (d) => !autoStartState || autoStartState.tglId === d.date,
  });

  // ========== EDIT BERSAMAAN (peringatan, tidak mengunci) ==========
  const presence = useEditPresence({ form: 'bandara', kunci: date, label: date ? `Tanggal ${date.split('-').reverse().join('-')}` : '', active: !isLocked });

  // Auto-save
  const handleAutoSave = useCallback(async () => {
    if (!isAuthenticated || !date || !forecaster) return;
    const fc = forecasters.find(f => f.name === forecaster);
    const payload = buildBandaraPayload({ date, forecaster, nip: fc?.nip || '', periods, points });
    try {
      await api.saveBandaraData(payload);
      setIsDirty(false);
    } catch (_err) {
      // Silent in autosave
    }
  }, [isAuthenticated, date, forecaster, forecasters, periods, points]);

  const autoSave = useAutoSave({
    onSave: handleAutoSave,
    isDirty,
    isLocked: isLocked || Boolean(presence.saved), // dijeda agar tidak menimpa simpanan orang lain tanpa terlihat
    interval: 30000,
    storageKey: 'autosave-bandara',
  });
  
  // Dashboard hook init
  useEffect(() => {
    if (location.state?.tglId && location.state?.autoStart) {
      setDate(location.state.tglId);
      if (location.state.forecaster) setForecaster(location.state.forecaster);
      
      const doAutoRecall = async () => {
        setIsLocked(true);
        try {
          setLoading(true);
          const res = await api.recallBandara(location.state.tglId);
          if (res && res.exists) {
            const parsed = parseBandaraRecallData(res.data);
            setPeriods(parsed.periods);
            setPoints(parsed.points);
            if (parsed.forecaster) setForecaster(parsed.forecaster);
            setIsLocked(false);
            setIsDirty(false);
          } else {
             setStatusModal({ open: true, title: 'Baru', message: 'Tidak ada data untuk tanggal tersebut. Mulai baru.', showRedirect: false });
             resetForm();
             setIsLocked(false);
          }
        } catch (e) {
          console.error(e);
          setStatusModal({ open: true, title: 'Error', message: 'Gagal muat otomatis.', showRedirect: false });
        } finally {
          setLoading(false);
        }
      };
      
      // We clear state payload so it doesn't loop
      window.history.replaceState({}, document.title);
      doAutoRecall();
    } else {
      const defName = resolveDefaultForecasterName(user, forecasters);
      if (defName && !forecaster) {
         setForecaster(defName);
      }
    }
  }, [location.state, forecasters, user, setLoading]);


  // ─── Period Change Handler ────────────────────────────────────────
  const handlePeriodChange = useCallback((periodId, field, value) => {
    setPeriods(prev => ({
      ...prev,
      [periodId]: { ...prev[periodId], [field]: value },
    }));
    setIsDirty(true);
  }, []);

  // ─── Pill Logic (Validation) ──────────────────────────────────────
  const handlePillLogic = (periodId, type, val) => {
    setPeriods(prev => {
      const p = { ...prev[periodId] };
      const fieldA = type === 'gen' ? 'genA' : 'rainA';
      const fieldB = type === 'gen' ? 'genB' : 'rainB';
      const currentA = p[fieldA];
      const currentB = p[fieldB];
      
      // 1. Double click deselect (A logic)
      if (val === currentA && (currentB === '-' || !currentB)) {
        p[fieldA] = '-';
      } 
      // 2. Click A while B exists -> Shift B to A
      else if (val === currentA && currentB !== '-') {
        p[fieldA] = currentB;
        p[fieldB] = '-';
      }
      // 3. Double click on B -> Clear B
      else if (val === currentB) {
        p[fieldB] = '-';
      }
      // 4. Set A if empty
      else if (currentA === '-' || !currentA) {
        p[fieldA] = val;
      }
      // 5. Try setting B (Lenient, no jump check)
      else if (currentB === '-' || !currentB) {
        p[fieldB] = val;
      }
      // 6. 3rd pill logic -> Show Warning Modal
      else {
        setRangeWarningModal({ open: true, periodId, type, val });
        return prev;
      }
      
      return { ...prev, [periodId]: p };
    });
    setIsDirty(true);
  };
  
  const handleRangeChoice = (choice) => {
    const { periodId, type, val } = rangeWarningModal;
    setPeriods(prev => {
      const p = { ...prev[periodId] };
      if (choice === 'replaceA') {
        if (type === 'gen') p.genA = val; else p.rainA = val;
      } else if (choice === 'replaceB') {
        if (type === 'gen') p.genB = val; else p.rainB = val;
      } else if (choice === 'reset') {
        if (type === 'gen') { p.genA = val; p.genB = '-'; }
        else { p.rainA = val; p.rainB = '-'; }
      }
      return { ...prev, [periodId]: p };
    });
    setRangeWarningModal({ open: false, periodId: null, type: null, val: null });
    setIsDirty(true);
  };

  // ─── Reset ────────────────────────────────────────────────────────
  const resetForm = () => {
    setPeriods(createEmptyBandaraState());
    setPoints([]);
    setIsDirty(false);
  };

  // ─── Mulai Kerja (Start Work) ─────────────────────────────────────
  const handleStartWork = async () => {
    if (!date || !forecaster) {
      setStatusModal({ open: true, title: 'Peringatan', message: 'Pilih Tanggal dan Forecaster dulu, Master.', showRedirect: false });
      return;
    }

    if (isDirty && !isLocked) {
      if (!window.confirm("Perubahan yang belum disimpan akan hilang. Lanjutkan?")) return;
    }

    setLoading(true);
    try {
      const res = await api.recallBandara(date);
      if (res && res.exists) {
        setRecallModal({ open: true, existingData: res.data });
      } else {
        resetForm();
        setIsLocked(false);
      }
    } catch (err) {
      console.error('Recall error:', err);
      setStatusModal({ open: true, title: 'Info', message: 'Gagal komunikasi dengan server. Mulai form kosong.', showRedirect: false });
      resetForm();
      setIsLocked(false);
    } finally {
      setLoading(false);
    }
  };
  
  const handleRecallProceed = (action) => {
    setRecallModal({ open: false, existingData: null });
    if (action === 'resume' && recallModal.existingData) {
      const parsed = parseBandaraRecallData(recallModal.existingData);
      setPeriods(parsed.periods);
      setPoints(parsed.points);
      if (parsed.forecaster) setForecaster(parsed.forecaster);
      setIsDirty(false);
    } else {
      resetForm();
    }
    setIsLocked(false);
  };

  // ─── Muat Data Terakhir (isi periode + peringatan dari data tersimpan terakhir) ─
  const formHasContent = () => {
    if (points.some(p => (p.html || '').replace(/<[^>]*>/g, '').trim())) return true;
    const empty = createEmptyBandaraState();
    return BANDARA_PERIODS.some(p => JSON.stringify(periods[p.id]) !== JSON.stringify(empty[p.id]));
  };

  const handleLoadLatest = async () => {
    if (isLocked) return;
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('unauthorized'));
      return;
    }
    setLoading(true);
    try {
      const res = await api.getLatestBandara();
      if (!res || !res.exists) {
        showToast('Belum ada data Bandara tersimpan.', 'info');
        return;
      }
      const src = res.data.tglId;
      if (formHasContent() && !window.confirm(`Isian periode dan peringatan saat ini akan diganti dengan data tanggal ${src}. Lanjutkan?`)) return;
      const parsed = parseBandaraRecallData(res.data);
      setPeriods(parsed.periods);
      setPoints(parsed.points);
      setIsDirty(true);
      showToast(`Data terakhir dimuat dari tanggal ${src}. Periksa dan sesuaikan sebelum disimpan.`, 'info');
    } catch (err) {
      if (err.status === 401 || err.isUnauthorized) return;
      console.error('Load latest error:', err);
      showToast('Gagal memuat data terakhir: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ─── Input Cepat: sandi singkat, salin & samakan periode ──────────
  const applyQuick = (nextPeriods) => {
    setPeriods(nextPeriods);
    setIsDirty(true);
  };

  const handleCopyTo = (fromId, targets) => {
    if (isLocked) return;
    const list = targets || PERIOD_IDS.filter(id => id !== fromId);
    if (!periodIsFilled(periods[fromId])) {
      showToast(`${periodLabel(fromId)} masih kosong.`, 'info');
      return;
    }
    const filled = list.filter(id => periodIsFilled(periods[id]));
    if (filled.length && !window.confirm(`Isian ${filled.map(periodLabel).join(', ')} akan diganti dengan isian ${periodLabel(fromId)}. Lanjutkan?`)) return;
    applyQuick(copyPeriodTo(periods, fromId, list));
    showToast(`${periodLabel(fromId)} disalin ke ${list.map(periodLabel).join(', ')}.`, 'success');
  };

  const handleSyncSection = (fromId, section) => {
    if (isLocked) return;
    const name = section === 'angin' ? 'Angin & arah' : 'Kondisi awan';
    const src = periods[fromId] || {};
    const empty = section === 'angin'
      ? !['angin_min', 'angin_max', 'arah_min', 'arah_max'].some(k => String(src[k] ?? '').trim())
      : !String(src.awan ?? '').trim();
    if (empty) {
      showToast(`${name} ${periodLabel(fromId)} masih kosong.`, 'info');
      return;
    }
    const conflicts = sectionConflicts(periods, fromId, section);
    if (conflicts.length && !window.confirm(`${name} di ${conflicts.map(periodLabel).join(', ')} berbeda dan akan diganti. Lanjutkan?`)) return;
    applyQuick(syncSection(periods, fromId, section));
    showToast(`${name} ${periodLabel(fromId)} diterapkan ke semua periode.`, 'success');
  };

  // ─── Payload simpan/preview ───────────────────────────────────────
  // Bandara memakai QC mandiri (self QC): disimpan langsung berstatus QC PASS.
  const buildCurrentPayload = () => buildBandaraPayload({
    date,
    forecaster,
    periods,
    points,
    statusQC: 'QC PASS',
    nip: forecasters.find(f => f.name === forecaster)?.nip || ''
  });

  // ─── Simpan (Save to DB) ──────────────────────────────────────────
  // opts.download: setelah tersimpan, unduh semua slide infografis (ZIP, dirender server dari data tersimpan).
  const handleSimpan = async (opts = {}) => {
    const download = opts.download === true;
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('unauthorized'));
      return;
    }
    const error = validateBandaraForm({ forecaster, periods });
    if (error) {
      setStatusModal({ open: true, title: 'Peringatan', message: error, showRedirect: false });
      return;
    }

    if (!presence.confirmOverwrite()) return;

    setLoading(true);
    setSaving(download ? 'download' : 'save');
    try {
      await api.saveBandaraData(buildCurrentPayload());
      setIsDirty(false);
      let message = 'Prakiraan cuaca bandara berhasil disimpan.';
      if (download) {
        try {
          const { blob, fileName } = await api.downloadInfographicZip({ type: 'bandara', tglId: date, groupId: infoPreview.groupId || undefined, theme: infoPreview.theme });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName || `Infografis_bandara_${date}.zip`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          message = 'Prakiraan cuaca bandara berhasil disimpan dan infografis diunduh.';
        } catch (dlErr) {
          message = `Data tersimpan, tetapi unduh infografis gagal: ${dlErr.message}. Unduh ulang dari arsip dashboard.`;
        }
      }
      setInfoPreview({ open: false, loading: false, slides: [] });
      setStatusModal({ open: true, title: 'Berhasil!', message, showRedirect: true });
    } catch (err) {
      if (err.status === 401 || err.isUnauthorized) return;
      console.error('Submit error:', err);
      setStatusModal({ open: true, title: 'Error', message: 'Gagal menyimpan: ' + err.message, showRedirect: false });
    } finally {
      setLoading(false);
      setSaving(false);
    }
  };

  // ─── Preview infografis (tanpa menyimpan) ─────────────────────────
  // groupId: grup infografis (kosong = grup bawaan); pemilih grup tampil di modal bila > 1 grup aktif.
  // theme: mode warna ('biru' | 'putih'); toggle tampil bila slide mendukung.
  const handlePreview = async (groupId = null, theme = infoPreview.theme || 'biru') => {
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('unauthorized'));
      return;
    }
    const error = validateBandaraForm({ forecaster, periods });
    if (error) {
      setStatusModal({ open: true, title: 'Peringatan', message: error, showRedirect: false });
      return;
    }
    setInfoPreview((prev) => ({ open: true, loading: true, slides: [], groups: prev.groups || [], groupId, theme, themeSupported: prev.themeSupported }));
    try {
      const [res, groupRes] = await Promise.all([
        api.previewBandaraInfographic({ ...buildCurrentPayload(), groupId: groupId || undefined, theme }),
        api.getActiveInfographicGroups('bandara').catch(() => null),
      ]);
      setInfoPreview({
        open: true,
        loading: false,
        slides: res.slides || [],
        groups: groupRes?.groups || [],
        groupId: res.group?.id || null,
        theme: res.theme || theme,
        themeSupported: Boolean(res.themeSupported),
      });
    } catch (err) {
      setInfoPreview({ open: false, loading: false, slides: [] });
      if (err.status === 401 || err.isUnauthorized) return;
      setStatusModal({ open: true, title: 'Preview Gagal', message: err.message || 'Gagal merender infografis.', showRedirect: false });
    }
  };

  // ─── RENDER ───────────────────────────────────────────────────────
  return (
    <>
      <ProductFormLayout
        dateLabel="Tanggal Prakiraan"
        fullWidth
        date={date}
        onDateChange={(val) => { setDate(val); setIsLocked(true); }}
        forecaster={forecaster}
        onForecasterChange={setForecaster}
        onStartWork={handleStartWork}
        isLocked={isLocked}
        startLabel={isLocked ? 'Mulai Kerja' : 'Recall Ulang'}
        autoSave={autoSave}
        session={{
          restoredAt: formSession.restoredAt,
          label: date ? `Tanggal ${date}` : '',
          onReset: () => { formSession.clearSession(); resetForm(); setIsLocked(true); },
        }}
        editPresence={{ presence, onReload: handleStartWork, savedNote: 'Isian Anda belum memuat perubahan itu. Auto-save dijeda, dan menyimpan akan menimpanya.' }}
        onSave={() => handleSimpan()}
        onPreview={() => handlePreview()}
        previewLabel="Preview Infografis"
        lockedClassName="opacity-40 pointer-events-none grayscale-[20%]"
      >
          {/* Section Title */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
              <i className="fas fa-plane text-[#1A499A]" /> Input Prakiraan Cuaca per Periode
            </h3>
            <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              icon="fas fa-bolt"
              onClick={() => setQuickOpen(true)}
              disabled={isLocked}
              title="Isi beberapa periode sekaligus dengan sandi singkat"
            >
              Input Cepat
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon="fas fa-history"
              onClick={handleLoadLatest}
              disabled={isLocked}
              title="Isi periode & peringatan dari data Bandara terakhir yang tersimpan (tanggal & forecaster tetap)"
            >
              Muat Data Terakhir
            </Button>
            </div>
          </div>

          {/* 2x2 Grid of Period Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {BANDARA_PERIODS.map(p => (
              <PeriodCard
                key={p.id}
                config={p}
                data={periods[p.id]}
                onChange={handlePeriodChange}
                onPillLogic={handlePillLogic}
                disabled={isLocked}
                onCopyTo={handleCopyTo}
                onSyncSection={handleSyncSection}
              />
            ))}
          </div>

          {/* Warning Section / Narrative */}
          <FormCard
            className="mb-8"
            title="Peringatan Dini (Berlaku 24 Jam)"
            icon="fas fa-exclamation-triangle"
            tone="warning"
          >
            <NarrativeList 
              points={points}
              onChange={(pts) => { setPoints(pts); setIsDirty(true); }}
              disabled={isLocked}
              accentColor="amber"
              onOpenTemplate={() => setTemplateModalOpen(true)}
            />
          </FormCard>
      </ProductFormLayout>

      {/* ── Modals ────────────────────────────────────────── */}
      <BandaraQuickInputModal
        isOpen={quickOpen}
        onClose={() => setQuickOpen(false)}
        periods={periods}
        onApply={applyQuick}
        showToast={showToast}
      />

      <RangeWarningModal
        isOpen={rangeWarningModal.open}
        onClose={() => setRangeWarningModal({ open: false, periodId: null, type: null, val: null })}
        newPill={rangeWarningModal.val}
        onChoice={handleRangeChoice}
      />
      
      <TemplatePickerModal 
        isOpen={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        category="Peringatan Dini Bandara"
        recent={{ product: 'bandara', field: 'peringatan', excludeDate: date }}
        onSelect={(html) => {
           setPoints(prev => [...prev, { id: `pt_${Date.now()}`, html }]);
           setIsDirty(true);
        }}
      />
      
      <RecallModal
        isOpen={recallModal.open}
        onEdit={() => handleRecallProceed('resume')}
        onDashboard={() => { setRecallModal({ open: false, existingData: null }); navigate('/'); }}
        onDismiss={() => handleRecallProceed('new')}
      />

      <ArchiveInfographicModal
        isOpen={infoPreview.open}
        onClose={() => setInfoPreview({ open: false, loading: false, slides: [] })}
        title={`Prakiraan Cuaca Bandara ${date}`}
        subtitle="Preview dari isian form — belum disimpan"
        slides={infoPreview.slides}
        loading={infoPreview.loading}
        productType="bandara"
        tglId={date}
        previewOnly
        groups={infoPreview.groups || []}
        groupId={infoPreview.groupId || null}
        onGroupChange={(gid) => handlePreview(gid)}
        theme={infoPreview.theme || 'biru'}
        themeSupported={Boolean(infoPreview.themeSupported)}
        onThemeChange={(t) => handlePreview(infoPreview.groupId, t)}
        secondaryAction={{
          label: 'Unduh & Simpan',
          busyLabel: 'Menyimpan & mengunduh...',
          busy: saving === 'download',
          disabled: Boolean(saving),
          icon: <i className="fas fa-file-download" />,
          onClick: () => handleSimpan({ download: true }),
        }}
        primaryAction={{
          label: 'Simpan (QC PASS)',
          busyLabel: 'Menyimpan...',
          busy: saving === 'save',
          disabled: Boolean(saving),
          icon: <i className="fas fa-save" />,
          onClick: () => handleSimpan(),
        }}
      />

      <StatusModal
        isOpen={statusModal.open}
        title={statusModal.title}
        message={statusModal.message}
        showRedirect={statusModal.showRedirect}
        onClose={() => setStatusModal(prev => ({ ...prev, open: false }))}
        onRedirect={() => { setStatusModal(prev => ({ ...prev, open: false })); navigate('/'); }}
      />
    </>
  );
}
