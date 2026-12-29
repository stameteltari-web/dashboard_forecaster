import React, { useState, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api/client';
import ProductFormLayout from '../components/shared/ProductFormLayout';
import { useAutoSave } from '../hooks/useAutoSave';
import { useFormSession } from '../hooks/useFormSession';
import { useEditPresence } from '../hooks/useEditPresence';
import { FormCard, SegmentedTabs, Button } from '../components/form';

import DayTabs from '../components/harian/DayTabs';
import WarningCategoryGrid from '../components/harian/WarningCategoryGrid';
import { WaspadaBanner, WaspadaConfirmModal } from '../components/harian/WaspadaNotice';
import NarrativeList from '../components/editor/NarrativeList';
import TemplatePickerModal from '../components/modals/TemplatePickerModal';
import BulkInputModal from '../components/modals/BulkInputModal';
import RecallModal from '../components/modals/RecallModal';
import PreviewHarianModal from '../components/modals/PreviewHarianModal';
import { StatusModal } from '../components/Modals';
import { useCheckboxExclusivity } from '../hooks/useCheckboxExclusivity';
import {
  createEmptyCheckboxState,
  buildDailySavePayload,
  parseRecalledDailyData
} from '../utils/wilayahHelpers';
import { findWaspada, moveWaspada } from '../utils/waspadaNarrative';
import { resolveDefaultForecasterName } from '../utils/forecasterDefault';

export default function HarianPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { forecasters, setLoading } = useApp();
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  // Form header state
  const [date, setDate] = useState('');
  const [forecaster, setForecaster] = useState('');

  React.useEffect(() => {
    if (!forecaster && user && forecasters.length > 0) {
      const defName = resolveDefaultForecasterName(user, forecasters);
      if (defName) setForecaster(defName);
    }
  }, [user, forecasters, forecaster]);
  const [isLocked, setIsLocked] = useState(true);
  const [isDirty, setIsDirty] = useState(false);

  // Day tabs
  const [activeDay, setActiveDay] = useState(1);

  // Checkbox state for all 3 days x 4 categories
  const [checkboxState, setCheckboxStateRaw] = useState(createEmptyCheckboxState());

  // Wrap state setter to track dirty state
  const setCheckboxState = useCallback((updater) => {
    setCheckboxStateRaw(updater);
    setIsDirty(true);
  }, []);

  // Exclusivity hook
  const exclusivity = useCheckboxExclusivity(checkboxState, setCheckboxState);

  // Narrative points
  const [dinamikaPoints, setDinamikaPoints] = useState([]);
  const [himbauanPoints, setHimbauanPoints] = useState([]);

  // Kalimat "waspada" di Dinamika Atmosfer seharusnya di Himbauan
  const waspadaItems = useMemo(() => findWaspada(dinamikaPoints), [dinamikaPoints]);
  const [waspadaPending, setWaspadaPending] = useState(null); // 'save' | 'preview'

  // Template modal
  const [templateModal, setTemplateModal] = useState({ open: false, category: '', target: '' });

  // Recall modal
  const [recallModal, setRecallModal] = useState({ open: false, data: null });

  // Preview modal
  const [previewOpen, setPreviewOpen] = useState(false);

  // Status modal
  const [statusModal, setStatusModal] = useState({ open: false, title: '', message: '', showRedirect: false });

  // ========== EDIT BERSAMAAN (peringatan, tidak mengunci) ==========
  const presence = useEditPresence({ form: 'harian', kunci: date, label: date ? `Tanggal ${date.split('-').reverse().join('-')}` : '', active: !isLocked });

  // Auto-save (silent save without modal)
  const handleAutoSave = useCallback(async () => {
    if (!isAuthenticated || !date || !forecaster) return;
    const fc = forecasters.find(f => f.name === forecaster);
    const nip = fc?.nip || '';
    const payload = buildDailySavePayload({ date, forecaster, nip, checkboxState, dinamikaPoints, himbauanPoints });
    try {
      await api.saveDailyData(payload);
      setIsDirty(false);
    } catch (_err) {
      // Silent in autosave
    }
  }, [isAuthenticated, date, forecaster, forecasters, checkboxState, dinamikaPoints, himbauanPoints]);

  const autoSave = useAutoSave({
    onSave: handleAutoSave,
    isDirty,
    isLocked: isLocked || Boolean(presence.saved), // dijeda agar tidak menimpa simpanan orang lain tanpa terlihat
    interval: 30000,
    storageKey: 'autosave-harian',
  });

  // Bulk input modal
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  // View mode for category cards (default 4x1 row)
  const [viewMode, setViewMode] = useState('row');

  // ========== SESI FORM (draf di browser, lanjut saat pindah menu) ==========
  const autoStartState = location.state?.autoStart ? location.state : null;
  const formSession = useFormSession({
    formId: 'harian',
    enabled: !isLocked,
    snapshot: { date, forecaster, checkboxState, dinamikaPoints, himbauanPoints, activeDay, viewMode, isDirty },
    onRestore: (d) => {
      if (d.date) setDate(d.date);
      if (d.forecaster) setForecaster(d.forecaster);
      if (d.checkboxState) setCheckboxStateRaw(d.checkboxState);
      setDinamikaPoints(Array.isArray(d.dinamikaPoints) ? d.dinamikaPoints : []);
      setHimbauanPoints(Array.isArray(d.himbauanPoints) ? d.himbauanPoints : []);
      if (d.activeDay) setActiveDay(d.activeDay);
      if (d.viewMode) setViewMode(d.viewMode);
      setIsDirty(Boolean(d.isDirty));
      setIsLocked(false);
    },
    shouldRestore: (d) => !autoStartState || autoStartState.tglId === d.date,
  });

  const handleSessionReset = () => {
    formSession.clearSession();
    resetForm();
    setIsLocked(true);
  };

  // ========== AUTO START LOGIC ==========
  React.useEffect(() => {
    const s = location.state;
    if (s && s.tglId && s.forecaster && s.autoStart) {
      setDate(s.tglId);
      setForecaster(s.forecaster);

      const triggerRecall = async () => {
        setLoading(true);
        try {
          const res = await api.recallDaily(s.tglId);
          if (res && res.exists) {
            setRecallModal({ open: true, data: res.data });
          } else {
            resetForm();
            setIsLocked(false);
          }
        } catch (err) {
          console.error('Auto recall error:', err);
        } finally {
          setLoading(false);
          // Clear state so it doesn't re-trigger
          navigate(location.pathname, { replace: true, state: {} });
        }
      };
      triggerRecall();
    }
  }, [location.state]);

  // ========== HANDLERS ==========

  const handleStartWork = async () => {
    if (!date || !forecaster) {
      setStatusModal({
        open: true,
        title: 'Peringatan',
        message: 'Pilih Tanggal dan Forecaster dulu, Master.',
        showRedirect: false
      });
      return;
    }

    setLoading(true);
    try {
      const res = await api.recallDaily(date);

      if (res && res.exists) {
        setRecallModal({ open: true, data: res.data });
      } else {
        // Fresh form
        resetForm();
        setIsLocked(false);
        setStatusModal({
          open: true,
          title: 'Informasi',
          message: 'Silakan input draf harian baru.',
          showRedirect: false
        });
      }
    } catch (err) {
      console.error('Recall error:', err);
      setStatusModal({
        open: true,
        title: 'Error',
        message: 'Gagal memeriksa data: ' + (err.message || err),
        showRedirect: false
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRecallEdit = () => {
    if (!recallModal.data) return;
    const parsed = parseRecalledDailyData(recallModal.data);
    setCheckboxStateRaw(parsed.checkboxState);
    setDinamikaPoints(parsed.dinamikaPoints);
    setHimbauanPoints(parsed.himbauanPoints);
    setIsLocked(false);
    setIsDirty(false);
    setRecallModal({ open: false, data: null });
  };

  const handleRecallDashboard = () => {
    setRecallModal({ open: false, data: null });
    navigate('/');
  };

  const handleRecallDismiss = () => {
    setRecallModal({ open: false, data: null });
    resetForm();
    setIsLocked(false);
  };

  const resetForm = () => {
    setCheckboxStateRaw(createEmptyCheckboxState());
    setDinamikaPoints([]);
    setHimbauanPoints([]);
    setActiveDay(1);
    setIsDirty(false);
  };

  const applyWaspadaMove = () => {
    const next = moveWaspada(dinamikaPoints, himbauanPoints);
    setDinamikaPoints(next.dinamikaPoints);
    setHimbauanPoints(next.himbauanPoints);
    setIsDirty(true);
    showToast(`${waspadaItems.length} kalimat dipindahkan ke Himbauan.`, 'success');
    return next;
  };

  // Simpan/Preview menunggu keputusan bila masih ada kalimat "waspada" di Dinamika Atmosfer.
  const runOrAskWaspada = (action) => {
    if (waspadaItems.length) { setWaspadaPending(action); return; }
    if (action === 'preview') setPreviewOpen(true);
    else handleSave();
  };

  const resolveWaspada = (move) => {
    const action = waspadaPending;
    setWaspadaPending(null);
    const narasi = move ? applyWaspadaMove() : undefined;
    if (action === 'preview') setPreviewOpen(true);
    else handleSave(narasi);
  };

  const handleSave = async (narasi = { dinamikaPoints, himbauanPoints }) => {
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('unauthorized'));
      return;
    }
    if (!date || !forecaster) {
      setStatusModal({
        open: true,
        title: 'Peringatan',
        message: 'Tanggal dan Forecaster harus diisi.',
        showRedirect: false
      });
      return;
    }

    if (!presence.confirmOverwrite()) return;

    // Find forecaster NIP
    const fc = forecasters.find(f => f.name === forecaster);
    const nip = fc?.nip || '';

    const payload = buildDailySavePayload({
      date,
      forecaster,
      nip,
      checkboxState,
      dinamikaPoints: narasi.dinamikaPoints,
      himbauanPoints: narasi.himbauanPoints
    });

    setLoading(true);
    try {
      const res = await api.saveDailyData(payload);
      setIsDirty(false);
      setStatusModal({
        open: true,
        title: 'Berhasil!',
        message: res.message || 'Data berhasil disimpan.',
        showRedirect: true
      });
    } catch (err) {
      if (err.status === 401 || err.isUnauthorized) return;
      console.error('Save error:', err);
      setStatusModal({
        open: true,
        title: 'Gagal Menyimpan',
        message: 'Error: ' + (err.message || err),
        showRedirect: false
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAddFromTemplate = (html) => {
    const newPoint = {
      id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      html
    };

    if (templateModal.target === 'Dinamika Atmosfer') {
      setDinamikaPoints(prev => [...prev, newPoint]);
    } else if (templateModal.target === 'Himbauan') {
      setHimbauanPoints(prev => [...prev, newPoint]);
    }
    setIsDirty(true);
  };

  const handleDinamikaChange = (pts) => { setDinamikaPoints(pts); setIsDirty(true); };
  const handleHimbauanChange = (pts) => { setHimbauanPoints(pts); setIsDirty(true); };

  const handleApplyBulk = (bulkDataByDay) => {
    setCheckboxStateRaw(prev => {
      const newState = { ...prev };
      
      Object.entries(bulkDataByDay).forEach(([day, bulkData]) => {
        // Overwrite: First clear all categories for this day
        ['waspada', 'siaga', 'awas', 'angin'].forEach(catId => {
          newState[`h${day}_${catId}`] = [];
        });

        // Apply new data
        Object.entries(bulkData).forEach(([catId, kabs]) => {
          const key = `h${day}_${catId}`;
          newState[key] = [...new Set(kabs)];

          // Exclusivity logic still applies for rain categories within the day
          if (['waspada', 'siaga', 'awas'].includes(catId)) {
            ['waspada', 'siaga', 'awas'].forEach(rc => {
              if (rc !== catId) {
                const otherKey = `h${day}_${rc}`;
                newState[otherKey] = (newState[otherKey] || []).filter(k => !kabs.includes(k));
              }
            });
          }
        });
      });
      
      return newState;
    });
    setIsDirty(true);
  };

  // ========== RENDER ==========

  return (
    <>
      <ProductFormLayout
        dateLabel="Tanggal Peringatan"
        date={date}
        onDateChange={setDate}
        forecaster={forecaster}
        onForecasterChange={setForecaster}
        onStartWork={handleStartWork}
        isLocked={isLocked}
        autoSave={autoSave}
        session={{ restoredAt: formSession.restoredAt, label: date ? `Tanggal ${date}` : '', onReset: handleSessionReset }}
        editPresence={{ presence, onReload: handleStartWork, savedNote: 'Isian Anda belum memuat perubahan itu. Auto-save dijeda, dan menyimpan akan menimpanya.' }}
        onPreview={() => runOrAskWaspada('preview')}
        onSave={() => runOrAskWaspada('save')}
        fullWidth
        headerExtra={
          <DayTabs
            activeDay={activeDay}
            onDayChange={setActiveDay}
            date={date}
            checkboxState={checkboxState}
          />
        }
      >
          {/* Layout Toggle */}
          <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
            <h3 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
              <i className="fas fa-layer-group text-[#1A499A]" /> Pilihan Kategori Peringatan
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon="fas fa-keyboard"
                onClick={() => setBulkModalOpen(true)}
                disabled={isLocked}
                title="Input massal wilayah per tingkat atau tempel narasi"
              >
                Input Cepat
              </Button>
              <SegmentedTabs
                size="sm"
                value={viewMode}
                onChange={setViewMode}
                items={[
                  { id: 'full', label: 'Lebar Penuh', icon: 'fas fa-bars' },
                  { id: 'grid', label: 'Grid 2×2', icon: 'fas fa-th-large' },
                  { id: 'row', label: 'Grid 4×1', icon: 'fas fa-th' },
                ]}
              />
            </div>
          </div>

          {/* Warning Category Grid */}
          <div className="mb-8">
            <WarningCategoryGrid
              day={activeDay}
              checkboxState={checkboxState}
              exclusivity={exclusivity}
              disabled={isLocked}
              viewMode={viewMode}
            />
          </div>

          {/* Narrative Sections */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <FormCard title="Dinamika Atmosfer" icon="fas fa-cloud-sun" tone="info">
              <WaspadaBanner items={waspadaItems} onMove={applyWaspadaMove} disabled={isLocked} />
              <NarrativeList
                points={dinamikaPoints}
                onChange={handleDinamikaChange}
                disabled={isLocked}
                accentColor="blue"
                onOpenTemplate={() => setTemplateModal({ open: true, category: 'Dinamika Atmosfer', target: 'Dinamika Atmosfer' })}
              />
            </FormCard>

            <FormCard title="Himbauan Waspada" icon="fas fa-exclamation-triangle" tone="warning">
              <NarrativeList
                points={himbauanPoints}
                onChange={handleHimbauanChange}
                disabled={isLocked}
                accentColor="amber"
                onOpenTemplate={() => setTemplateModal({ open: true, category: 'Peringatan Dini', target: 'Himbauan' })}
              />
            </FormCard>
          </div>
      </ProductFormLayout>

      {/* Template Picker Modal */}
      <TemplatePickerModal
        isOpen={templateModal.open}
        onClose={() => setTemplateModal({ open: false, category: '', target: '' })}
        category={templateModal.category}
        onSelect={handleAddFromTemplate}
        recent={{
          product: 'daily',
          field: templateModal.target === 'Himbauan' ? 'himbauan' : 'dinamika',
          excludeDate: date,
        }}
      />

      {/* Recall Modal */}
      <RecallModal
        isOpen={recallModal.open}
        onEdit={handleRecallEdit}
        onDashboard={handleRecallDashboard}
        onDismiss={handleRecallDismiss}
      />

      {/* Bulk Input Modal */}
      <BulkInputModal
        isOpen={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        activeDay={activeDay}
        onApply={handleApplyBulk}
      />

      {waspadaPending && (
        <WaspadaConfirmModal
          items={waspadaItems}
          actionLabel={waspadaPending === 'preview' ? 'Preview' : 'Simpan'}
          onMove={() => resolveWaspada(true)}
          onSkip={() => resolveWaspada(false)}
          onClose={() => setWaspadaPending(null)}
        />
      )}

      {/* Status Modal */}
      <StatusModal
        isOpen={statusModal.open}
        title={statusModal.title}
        message={statusModal.message}
        showRedirect={statusModal.showRedirect}
        onClose={() => setStatusModal({ ...statusModal, open: false })}
        onRedirect={() => { setStatusModal({ ...statusModal, open: false }); navigate('/'); }}
      />

      {/* Preview Modal */}
      <PreviewHarianModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        onSave={() => handleSave()}
        date={date}
        forecaster={forecaster}
        checkboxState={checkboxState}
        dinamikaPoints={dinamikaPoints}
        himbauanPoints={himbauanPoints}
      />
    </>
  );
}
