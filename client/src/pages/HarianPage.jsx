import React, { useState, useCallback } from 'react';
import html2canvas from 'html2canvas';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import ProductFormLayout from '../components/shared/ProductFormLayout';
import { useAutoSave } from '../hooks/useAutoSave';

import DayTabs from '../components/harian/DayTabs';
import WarningCategoryGrid from '../components/harian/WarningCategoryGrid';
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
import { resolveDefaultForecasterName } from '../utils/forecasterDefault';

export default function HarianPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { forecasters, setLoading } = useApp();
  const { user, isAuthenticated } = useAuth();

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

  // Template modal
  const [templateModal, setTemplateModal] = useState({ open: false, category: '', target: '' });

  // Recall modal
  const [recallModal, setRecallModal] = useState({ open: false, data: null });

  // Preview modal
  const [previewOpen, setPreviewOpen] = useState(false);

  // Status modal
  const [statusModal, setStatusModal] = useState({ open: false, title: '', message: '', showRedirect: false });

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
    isLocked,
    interval: 30000,
    storageKey: 'autosave-harian',
  });

  // Bulk input modal
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  // View mode for category cards (default 4x1 row)
  const [viewMode, setViewMode] = useState('row');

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

  const handleSave = async () => {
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

    // Find forecaster NIP
    const fc = forecasters.find(f => f.name === forecaster);
    const nip = fc?.nip || '';

    const payload = buildDailySavePayload({
      date,
      forecaster,
      nip,
      checkboxState,
      dinamikaPoints,
      himbauanPoints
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

  const handleDownload = async () => {
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('unauthorized'));
      return;
    }
    // 1. Silent Save first
    const fc = forecasters.find(f => f.name === forecaster);
    const nip = fc?.nip || '';
    const payload = buildDailySavePayload({ date, forecaster, nip, checkboxState, dinamikaPoints, himbauanPoints });

    setLoading(true);
    try {
      await api.saveDailyData(payload);
      setIsDirty(false);

      // 2. Wait for UI to settle
      await new Promise(r => setTimeout(r, 600));

      const element = document.getElementById('doc_render_area');
      if (!element) throw new Error('Preview area not found!');

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const link = document.createElement('a');
      link.download = `Peringatan_Harian_${date || 'Draft'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();

      // 3. Close preview and show final redirect modal
      setPreviewOpen(false);
      setStatusModal({
        open: true,
        title: 'Berhasil!',
        message: 'Laporan berhasil disimpan dan didownload.',
        showRedirect: true
      });

    } catch (err) {
      if (err.status === 401 || err.isUnauthorized) return;
      console.error('Download error:', err);
      setStatusModal({ open: true, title: 'Error', message: 'Gagal download: ' + err.message, showRedirect: false });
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
        onPreview={() => setPreviewOpen(true)}
        onSave={handleSave}
        fullWidth
        compact
      >
          {/* Day Tabs (Sticky below header on scroll) */}
          <div className="sticky top-2 z-30 mb-3 flex items-center gap-2 bg-white/90 backdrop-blur-md p-1.5 rounded-2xl border border-slate-200/80 shadow-sm">
            <button
              type="button"
              onClick={() => setBulkModalOpen(true)}
              className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-300 hover:text-blue-500 hover:border-blue-200 hover:bg-blue-50 transition-all opacity-40 hover:opacity-100 shadow-xs active:scale-95 shrink-0"
              title="Bulk Input (Hidden)"
            >
              <i className="fas fa-keyboard text-sm" />
            </button>
            <div className="flex-1">
              <DayTabs
                activeDay={activeDay}
                onDayChange={setActiveDay}
                date={date}
                checkboxState={checkboxState}
              />
            </div>
          </div>

          {/* Layout Toggle */}
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-[10px] font-black tracking-widest text-slate-400 uppercase flex items-center gap-2">
              <i className="fas fa-layer-group" /> Pilihan Kategori Peringatan
            </h3>
            <div className="bg-slate-100 p-1 rounded-xl flex gap-1 shadow-inner border border-slate-200/50">
              <button
                type="button"
                onClick={() => setViewMode('full')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-2 ${viewMode === 'full'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
                  }`}
              >
                <i className="fas fa-bars" /> Full Width
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-2 ${viewMode === 'grid'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
                  }`}
              >
                <i className="fas fa-th-large" /> Grid 2x2
              </button>
              <button
                type="button"
                onClick={() => setViewMode('row')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-2 ${viewMode === 'row'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
                  }`}
              >
                <i className="fas fa-th" /> Grid 4x1
              </button>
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
          <div className="bg-white p-6 rounded-2xl border shadow-sm grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
            {/* Dinamika Atmosfer */}
            <div>
              <div className="flex justify-between items-center mb-3 border-b pb-2">
                <label className="font-black text-slate-500 uppercase text-[10px] tracking-widest flex items-center gap-2">
                  <i className="fas fa-cloud-sun text-blue-500" />
                  Dinamika Atmosfer
                </label>
              </div>
              <NarrativeList
                points={dinamikaPoints}
                onChange={handleDinamikaChange}
                disabled={isLocked}
                accentColor="blue"
                onOpenTemplate={() => setTemplateModal({ open: true, category: 'Dinamika Atmosfer', target: 'Dinamika Atmosfer' })}
              />
            </div>

            {/* Himbauan Waspada */}
            <div>
              <div className="flex justify-between items-center mb-3 border-b pb-2">
                <label className="font-black text-slate-500 uppercase text-[10px] tracking-widest flex items-center gap-2">
                  <i className="fas fa-exclamation-triangle text-amber-500" />
                  Himbauan Waspada
                </label>
              </div>
              <NarrativeList
                points={himbauanPoints}
                onChange={handleHimbauanChange}
                disabled={isLocked}
                accentColor="amber"
                onOpenTemplate={() => setTemplateModal({ open: true, category: 'Peringatan Dini', target: 'Himbauan' })}
              />
            </div>
          </div>
      </ProductFormLayout>

      {/* Template Picker Modal */}
      <TemplatePickerModal
        isOpen={templateModal.open}
        onClose={() => setTemplateModal({ open: false, category: '', target: '' })}
        category={templateModal.category}
        onSelect={handleAddFromTemplate}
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
        onDownload={handleDownload}
        date={date}
        forecaster={forecaster}
        checkboxState={checkboxState}
        dinamikaPoints={dinamikaPoints}
        himbauanPoints={himbauanPoints}
      />
    </>
  );
}
