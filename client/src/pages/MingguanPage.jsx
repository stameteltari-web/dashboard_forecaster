import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import api from '../api/client';
import html2canvas from 'html2canvas';

import { getWeeklyPeriods, islandGroups, weatherOptions, rainOptions, parseRecalledWeeklyData } from '../utils/wilayahHelpers';
import IslandTabs from '../components/mingguan/IslandTabs';
import IslandWeatherCard from '../components/mingguan/IslandWeatherCard';
import NarrativeList from '../components/editor/NarrativeList';
import TemplatePickerModal from '../components/modals/TemplatePickerModal';
import RecallModal from '../components/modals/RecallModal';
import RangeWarningModal from '../components/modals/RangeWarningModal';
import PreviewMingguanModal from '../components/modals/PreviewMingguanModal';
import { StatusModal } from '../components/Modals';

export default function MingguanPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { forecasters, setLoading } = useApp();

  // Form header
  const [date, setDate] = useState('');
  const [forecaster, setForecaster] = useState('');
  const [isLocked, setIsLocked] = useState(true);
  const [isDirty, setIsDirty] = useState(false);

  // Computed periods
  const [periodLabels, setPeriodLabels] = useState({
    p1: { label: '--' }, p2: { label: '--' }
  });

  useEffect(() => {
    if (date) {
      setPeriodLabels(getWeeklyPeriods(date));
    }
  }, [date]);

  // Tab state
  const [activeTab, setActiveTab] = useState(islandGroups[0].id);

  // Weather data mapping: { [islandId]: { p1: { genA, genB... }, p2: { ... } } }
  const [weatherData, setWeatherData] = useState(() => {
    const init = {};
    islandGroups.forEach(g => {
      init[g.id] = { p1: {}, p2: {} };
    });
    return init;
  });

  // Range warning modal state
  const [warningModal, setWarningModal] = useState({
    open: false,
    periodId: null,
    type: null, // 'gen' or 'rain'
    newPill: null,
  });

  // Narratives
  const [pantauanPts, setPantauanPts] = useState([]);
  const [peringatanPts, setPeringatanPts] = useState([]);

  // Common Modals
  const [templateModal, setTemplateModal] = useState({ open: false, category: '', target: '' });
  const [recallModal, setRecallModal] = useState({ open: false, data: null });
  const [statusModal, setStatusModal] = useState({ open: false, title: '', message: '', showRedirect: false });
  const [previewOpen, setPreviewOpen] = useState(false);

  const handleDownload = async () => {
    // 1. Silent Save first
    const fc = forecasters.find(f => f.name === forecaster);
    const nip = fc?.nip || '';

    // Transform to payload
    const payload = {
      ID_Tanggal: date,
      Forecaster: forecaster,
      NIP: nip,
      Dinamika_Atmosfer: pantauanPts.map(p => p.html).join('|||'),
      Himbauan: peringatanPts.map(p => p.html).join('|||'),
      StatusQC: 'NEED QC',
      StatusKirimSosmed: 'Belum Terkirim',
      RawJSON: { weatherData }
    };

    // Flatten for DB columns
    islandGroups.forEach(g => {
      ['p1', 'p2'].forEach(p => {
        const d = weatherData[g.id][p];
        const pfix = p === 'p1' ? 'P1_' : 'P2_';
        payload[`${pfix}${g.id}`] = (d.genA !== '-' && d.genA) ? (d.genB !== '-' ? `${d.genA} - ${d.genB}` : d.genA) : '';
        if (d.rainOn) {
          payload[`${pfix}Hujan_${g.id}`] = (d.rainA !== '-' && d.rainA) ? (d.rainB !== '-' ? `${d.rainA} - ${d.rainB}` : d.rainA) : '';
        } else {
          payload[`${pfix}Hujan_${g.id}`] = '';
        }
        payload[`${pfix}Petir_${g.id}`] = d.petir ? 'YA' : '';
        payload[`${pfix}Angin_${g.id}`] = d.angin ? 'YA' : '';
      });
    });

    setLoading(true);
    try {
      await api.saveWeeklyData(payload);
      setIsDirty(false);

      // 2. Wait for UI to settle for screenshot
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
      link.download = `Prospek_Mingguan_${date || 'Draft'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();

      // 3. Close preview and show success
      setPreviewOpen(false);
      setStatusModal({ open: true, title: 'Berhasil!', message: 'Data mingguan disimpan dan didownload.', showRedirect: true });
    } catch (err) {
      console.error('Download error:', err);
      setStatusModal({ open: true, title: 'Error', message: 'Gagal download: ' + err.message, showRedirect: false });
    } finally {
      setLoading(false);
    }
  };

  // ========== AUTO START LOGIC ==========
  useEffect(() => {
    const s = location.state;
    if (s && s.tglId && s.forecaster && s.autoStart) {
      setDate(s.tglId);
      setForecaster(s.forecaster);

      const triggerRecall = async () => {
        setLoading(true);
        try {
          const res = await api.recallWeekly(s.tglId);
          if (res && res.exists) {
            setRecallModal({ open: true, data: res.data });
          } else {
            resetForm();
            setIsLocked(false);
          }
        } catch (err) {
          console.error('Auto recall error (weekly):', err);
        } finally {
          setLoading(false);
          navigate(location.pathname, { replace: true, state: {} });
        }
      };
      triggerRecall();
    }
  }, [location.state]);

  // ========== INIT & RECALL ==========

  const handleStartWork = async () => {
    if (!date || !forecaster) {
      setStatusModal({ open: true, title: 'Peringatan', message: 'Isi Tanggal dan Forecaster.', showRedirect: false });
      return;
    }

    setLoading(true);
    try {
      const res = await api.recallWeekly(date);
      if (res && res.exists) {
        setRecallModal({ open: true, data: res.data });
      } else {
        resetForm();
        setIsLocked(false);
        setStatusModal({ open: true, title: 'Informasi', message: 'Mulai input data mingguan baru.', showRedirect: false });
      }
    } catch (err) {
      setStatusModal({ open: true, title: 'Error', message: 'Gagal cek data: ' + err.message, showRedirect: false });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    const init = {};
    islandGroups.forEach(g => { init[g.id] = { p1: {}, p2: {} }; });
    setWeatherData(init);
    setPantauanPts([]);
    setPeringatanPts([]);
    setActiveTab(islandGroups[0].id);
    setIsDirty(false);
  };

  const handleRecallEdit = () => {
    if (recallModal.data) {
      const parsed = parseRecalledWeeklyData(recallModal.data);
      setWeatherData(parsed.weatherData);
      setPantauanPts(parsed.pantauanPoints);
      setPeringatanPts(parsed.peringatanPoints);
    }
    setIsLocked(false);
    setIsDirty(false);
    setRecallModal({ open: false, data: null });
  };

  // ========== PILL LOGIC ==========

  const handlePillLogic = (periodId, type, clickedVal) => {
    const island = activeTab;
    const currentData = weatherData[island][periodId] || {};

    const keyA = type === 'rain' ? 'rainA' : 'genA';
    const keyB = type === 'rain' ? 'rainB' : 'genB';

    const valA = currentData[keyA] || '-';
    const valB = currentData[keyB] || '-';

    if (valA === '-' || !valA) {
      // First selection
      updateWeather(island, periodId, { [keyA]: clickedVal, [keyB]: '-' });
    } else if (valB === '-') {
      // Second selection
      if (clickedVal === valA) {
        // Deselect
        updateWeather(island, periodId, { [keyA]: '-', [keyB]: '-' });
      } else {
        // Build range logic based on weights
        const opts = type === 'rain' ? rainOptions : weatherOptions;
        const wClick = opts.find(o => o.value === clickedVal).weight;
        const wA = opts.find(o => o.value === valA).weight;

        if (wClick < wA) {
          updateWeather(island, periodId, { [keyA]: clickedVal, [keyB]: valA });
        } else {
          updateWeather(island, periodId, { [keyA]: valA, [keyB]: clickedVal });
        }
      }
    } else {
      // Third selection -> Show warning modal
      if (clickedVal === valA) {
        updateWeather(island, periodId, { [keyA]: valB, [keyB]: '-' });
      } else if (clickedVal === valB) {
        updateWeather(island, periodId, { [keyB]: '-' });
      } else {
        setWarningModal({
          open: true,
          periodId,
          type,
          newPill: clickedVal
        });
      }
    }
  };

  const handleWarningChoice = (choice) => {
    const { periodId, type, newPill } = warningModal;
    const island = activeTab;
    const keyA = type === 'rain' ? 'rainA' : 'genA';
    const keyB = type === 'rain' ? 'rainB' : 'genB';
    const valA = weatherData[island][periodId][keyA];
    const valB = weatherData[island][periodId][keyB];
    const opts = type === 'rain' ? rainOptions : weatherOptions;

    let update = {};

    if (choice === 'replaceA') {
      const wNew = opts.find(o => o.value === newPill).weight;
      const wB = opts.find(o => o.value === valB).weight;
      if (wNew > wB) {
        update = { [keyA]: valB, [keyB]: newPill };
      } else {
        update = { [keyA]: newPill, [keyB]: valB };
      }
    } else if (choice === 'replaceB') {
      const wNew = opts.find(o => o.value === newPill).weight;
      const wA = opts.find(o => o.value === valA).weight;
      if (wNew < wA) {
        update = { [keyA]: newPill, [keyB]: valA };
      } else {
        update = { [keyA]: valA, [keyB]: newPill };
      }
    } else if (choice === 'reset') {
      update = { [keyA]: newPill, [keyB]: '-' };
    }

    if (Object.keys(update).length > 0) {
      updateWeather(island, periodId, update);
    }

    setWarningModal({ open: false, periodId: null, type: null, newPill: null });
  };

  const updateWeather = (island, periodId, props) => {
    setWeatherData(prev => ({
      ...prev,
      [island]: {
        ...prev[island],
        [periodId]: { ...prev[island][periodId], ...props }
      }
    }));
    setIsDirty(true);
  };

  // ========== SAVE ==========

  const handleSave = async () => {
    if (!date || !forecaster) return;

    // Convert structured state to standard payload for GAS/Express
    const fc = forecasters.find(f => f.name === forecaster);
    const nip = fc?.nip || '';

    // Flat mapping based on old GAS convention
    const payload = {
      ID_Tanggal: date,
      Forecaster: forecaster,
      NIP: nip,
      Dinamika_Atmosfer: pantauanPts.map(p => p.html).join('|||'),
      Himbauan: peringatanPts.map(p => p.html).join('|||'),
      StatusQC: 'NEED QC',
      StatusKirimSosmed: 'Belum Terkirim',
      RawJSON: { weatherData }
    };

    // Flatten weather data for columns
    islandGroups.forEach(g => {
      ['p1', 'p2'].forEach(p => {
        const d = weatherData[g.id][p];
        const pfix = p === 'p1' ? 'P1_' : 'P2_';
        payload[`${pfix}${g.id}`] = (d.genA !== '-' && d.genA) ? (d.genB !== '-' ? `${d.genA} - ${d.genB}` : d.genA) : '';
        if (d.rainOn) {
          payload[`${pfix}Hujan_${g.id}`] = (d.rainA !== '-' && d.rainA) ? (d.rainB !== '-' ? `${d.rainA} - ${d.rainB}` : d.rainA) : '';
        } else {
          payload[`${pfix}Hujan_${g.id}`] = '';
        }
        payload[`${pfix}Petir_${g.id}`] = d.petir ? 'YA' : '';
        payload[`${pfix}Angin_${g.id}`] = d.angin ? 'YA' : '';
      });
    });

    setLoading(true);
    try {
      const res = await api.saveWeeklyData(payload);
      setIsDirty(false);
      setStatusModal({ open: true, title: 'Berhasil!', message: res.message, showRedirect: true });
    } catch (err) {
      setStatusModal({ open: true, title: 'Gagal', message: err.message, showRedirect: false });
    } finally {
      setLoading(false);
    }
  };

  // ========== RENDER ==========

  const currentTabName = islandGroups.find(g => g.id === activeTab)?.label;

  return (
    <main className="container mx-auto mt-8 px-4 pb-12 animate-fade-in-up">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border shadow-sm mb-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Pilih Hari Selasa/Jumat</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full border-2 border-slate-100 p-2.5 rounded-xl font-bold"
          />
        </div>
        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Forecaster On Duty</label>
          <select
            value={forecaster}
            onChange={(e) => setForecaster(e.target.value)}
            className="w-full border-2 border-slate-100 p-2.5 rounded-xl font-bold"
          >
            <option value="" disabled>Pilih Nama...</option>
            {forecasters.map(f => <option key={f.name} value={f.name}>{f.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <button
            onClick={handleStartWork}
            className="w-full bg-blue-600 text-white font-black py-2.5 rounded-xl uppercase text-[10px] shadow-md hover:bg-blue-700 transition"
          >
            <i className="fas fa-play mr-2" /> {isLocked ? 'MULAI KERJA' : 'GANTI DATA'}
          </button>
          <div className={`p-1.5 rounded-xl text-[9px] font-bold border flex items-center justify-center gap-2 uppercase ${isLocked ? 'bg-slate-100 text-slate-400 border-slate-200' : 'bg-emerald-50 text-emerald-600 border-emerald-200'}`}>
            <i className={`fas fa-${isLocked ? 'lock' : 'unlock'}`} />
            {isLocked ? 'FORM TERKUNCI' : 'FORM TERBUKA'}
          </div>
        </div>
      </div>

      <div className={`transition-all duration-300 ${isLocked ? 'opacity-40 pointer-events-none' : ''}`}>
        {/* Pantauan / Dinamika */}
        <div className="bg-white p-6 rounded-2xl border shadow-sm mb-8">
          <label className="font-black text-slate-500 uppercase text-[10px] tracking-widest flex items-center gap-2 mb-3 border-b pb-2">
            <i className="fas fa-satellite text-blue-500" /> Pantauan Dinamika Atmosfer
          </label>
          <NarrativeList
            points={pantauanPts}
            onChange={v => { setPantauanPts(v); setIsDirty(true); }}
            disabled={isLocked}
            onOpenTemplate={() => setTemplateModal({ open: true, category: 'Dinamika Atmosfer', target: 'pantauan' })}
          />
        </div>

        {/* Island Weather Selection */}
        <div className="bg-white rounded-2xl border shadow-sm mb-8 overflow-hidden">
          <IslandTabs activeTab={activeTab} onTabChange={setActiveTab} />
          <div className="p-6 bg-slate-50/50">
            <h2 className="text-sm font-black text-slate-700 uppercase tracking-widest mb-6 flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-blue-100 text-blue-500 flex items-center justify-center"><i className="fas fa-map-marker-alt"></i></span>
              Wilayah {currentTabName}
            </h2>
            <IslandWeatherCard
              islandId={activeTab}
              labels={periodLabels}
              data={weatherData[activeTab]}
              onChange={(period, key, val) => updateWeather(activeTab, period, { [key]: val })}
              onPillLogic={handlePillLogic}
              disabled={isLocked}
            />
          </div>
        </div>

        {/* Peringatan Dini */}
        <div className="bg-white p-6 rounded-2xl border shadow-sm mb-8">
          <label className="font-black text-slate-500 uppercase text-[10px] tracking-widest flex items-center gap-2 mb-3 border-b pb-2">
            <i className="fas fa-exclamation-triangle text-amber-500" /> Peringatan Dini Wilayah NTT
          </label>
          <NarrativeList
            points={peringatanPts}
            onChange={v => { setPeringatanPts(v); setIsDirty(true); }}
            disabled={isLocked}
            accentColor="amber"
            onOpenTemplate={() => setTemplateModal({ open: true, category: 'Peringatan Dini', target: 'peringatan' })}
          />
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-4">
          <button
            onClick={() => setPreviewOpen(true)}
            className="bg-blue-600 text-white px-8 py-3.5 rounded-2xl font-bold shadow-lg text-sm transition transform hover:scale-105 active:scale-95" disabled={isLocked}
          >
            <i className="fas fa-eye mr-2" /> PREVIEW & DOWNLOAD
          </button>
          <button onClick={handleSave} className="bg-emerald-600 text-white px-8 py-3.5 rounded-2xl font-bold shadow-lg text-sm transition transform hover:scale-105 active:scale-95" disabled={isLocked}>
            <i className="fas fa-save mr-2" /> SIMPAN
          </button>
        </div>
      </div>

      {/* Modals */}
      <TemplatePickerModal
        isOpen={templateModal.open}
        onClose={() => setTemplateModal({ open: false, category: '', target: '' })}
        category={templateModal.category}
        onSelect={(html) => {
          const pt = { id: `pt_${Date.now()}`, html };
          templateModal.target === 'pantauan' ? setPantauanPts([...pantauanPts, pt]) : setPeringatanPts([...peringatanPts, pt]);
          setIsDirty(true);
        }}
      />
      <RecallModal
        isOpen={recallModal.open}
        onEdit={handleRecallEdit}
        onDashboard={() => navigate('/')}
        onDismiss={() => { setRecallModal({ open: false, data: null }); resetForm(); setIsLocked(false); }}
      />
      <RangeWarningModal
        isOpen={warningModal.open}
        onClose={() => setWarningModal({ ...warningModal, open: false })}
        onChoice={handleWarningChoice}
        newPill={warningModal.newPill}
      />
      <StatusModal
        isOpen={statusModal.open}
        title={statusModal.title}
        message={statusModal.message}
        showRedirect={statusModal.showRedirect}
        onClose={() => setStatusModal({ ...statusModal, open: false })}
        onRedirect={() => navigate('/')}
      />
      <PreviewMingguanModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        onDownload={handleDownload}
        date={date}
        forecaster={forecaster}
        weatherData={weatherData}
        pantauanPoints={pantauanPts}
        peringatanPoints={peringatanPts}
      />
    </main>
  );
}
