import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import ProductFormLayout from '../components/shared/ProductFormLayout';
import { useAutoSave } from '../hooks/useAutoSave';

import PeriodCard from '../components/bandara/PeriodCard';
import PreviewBandaraModal from '../components/modals/PreviewBandaraModal';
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
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { resolveDefaultForecasterName } from '../utils/forecasterDefault';

export default function BandaraPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { forecasters, setLoading } = useApp();
  const { user, isAuthenticated } = useAuth();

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
  const [previewOpen, setPreviewOpen] = useState(false);
  const [recallModal, setRecallModal] = useState({ open: false, existingData: null });
  const [statusModal, setStatusModal] = useState({ open: false, title: '', message: '', showRedirect: false });
  const [rangeWarningModal, setRangeWarningModal] = useState({ open: false, periodId: null, type: null, val: null });
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  // ─── Form Data ────────────────────────────────────────────────────
  const [periods, setPeriods] = useState(createEmptyBandaraState());
  const [points, setPoints] = useState([]);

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
    isLocked,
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

  // ─── Simpan (Save to DB) ──────────────────────────────────────────
  const handleSimpan = async () => {
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('unauthorized'));
      return;
    }
    const error = validateBandaraForm({ forecaster, periods });
    if (error) {
      setStatusModal({ open: true, title: 'Peringatan', message: error, showRedirect: false });
      return;
    }

    setLoading(true);
    const payload = buildBandaraPayload({ 
      date, 
      forecaster, 
      periods, 
      points, 
      nip: forecasters.find(f => f.name === forecaster)?.nip || ''
    });

    try {
      await api.saveBandaraData(payload);
      setPreviewOpen(false);
      setIsDirty(false);
      setStatusModal({ open: true, title: 'Berhasil!', message: 'Prakiraan cuaca bandara berhasil disimpan.', showRedirect: true });
    } catch (err) {
      if (err.status === 401 || err.isUnauthorized) return;
      console.error('Submit error:', err);
      setStatusModal({ open: true, title: 'Error', message: 'Gagal menyimpan: ' + err.message, showRedirect: false });
    } finally {
      setLoading(false);
    }
  };

  // ─── RENDER ───────────────────────────────────────────────────────
  return (
    <>
      <ProductFormLayout
        dateLabel="Tanggal Prakiraan"
        date={date}
        onDateChange={(val) => { setDate(val); setIsLocked(true); }}
        forecaster={forecaster}
        onForecasterChange={setForecaster}
        onStartWork={handleStartWork}
        isLocked={isLocked}
        startLabel={isLocked ? 'Mulai Kerja' : 'Recall Ulang'}
        autoSave={autoSave}
        onSave={handleSimpan}
        onPreview={() => {
          const error = validateBandaraForm({ forecaster, periods });
          if (error) {
            setStatusModal({ open: true, title: 'Peringatan', message: error, showRedirect: false });
            return;
          }
          setPreviewOpen(true);
        }}
        previewLabel="PREVIEW & SIMPAN"
        lockedClassName="opacity-40 pointer-events-none grayscale-[20%]"
      >
          {/* Section Title */}
          <div className="mb-4">
            <h3 className="text-[10px] font-black tracking-widest text-slate-400 uppercase flex items-center gap-2">
              <i className="fas fa-plane" /> Input Prakiraan Cuaca Per-Periode
            </h3>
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
              />
            ))}
          </div>

          {/* Warning Section / Narrative */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm mb-8 relative group">
             <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-red-50 to-transparent rounded-bl-[100px] -z-10 group-hover:from-red-100 transition-colors" />
            <h3 className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-4 flex items-center gap-2 justify-between">
              <span><i className="fas fa-exclamation-triangle text-amber-500 mr-1" /> Peringatan Dini (Berlaku 24 Jam)</span>
              <span className="bg-slate-50 border px-2 py-1 rounded text-[10px] text-slate-400">NARRATIVE FORMAT</span>
            </h3>
            
            <NarrativeList 
              points={points}
              onChange={(pts) => { setPoints(pts); setIsDirty(true); }}
              disabled={isLocked}
              accentColor="amber"
              onOpenTemplate={() => setTemplateModalOpen(true)}
            />
          </div>
      </ProductFormLayout>

      {/* ── Modals ────────────────────────────────────────── */}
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
        onSelect={(html) => {
           setPoints(prev => [...prev, { id: `pt_${Date.now()}`, html }]);
           setIsDirty(true);
        }}
      />
      
      <RecallModal
        isOpen={recallModal.open}
        onClose={() => setRecallModal({ open: false, existingData: null })}
        onAction={handleRecallProceed}
        existingData={recallModal.existingData}
      />

      <PreviewBandaraModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        onDownload={handleSimpan}
        date={date}
        forecaster={forecaster}
        periods={periods}
        warningText={points.map(p => {
          let div = document.createElement('div');
          div.innerHTML = sanitizeHtml(p.html);
          const text = div.textContent || div.innerText || '';
          return text.replace(/^[•*\s-]+/, ''); // remove leading bullet
        }).join('\n• ')} // Pre-format for preview modal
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
