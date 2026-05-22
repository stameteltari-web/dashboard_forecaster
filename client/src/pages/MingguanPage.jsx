import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import api from '../api/client';
import html2canvas from 'html2canvas';
import ProductFormLayout from '../components/shared/ProductFormLayout';
import { useAutoSave } from '../hooks/useAutoSave';

import { getWeeklyPeriods, islandGroups, weatherOptions, rainOptions, parseRecalledWeeklyData, initPantauanData, formatDateID } from '../utils/wilayahHelpers';
import IslandTabs from '../components/mingguan/IslandTabs';
import IslandWeatherCard from '../components/mingguan/IslandWeatherCard';
import NarrativeList from '../components/editor/NarrativeList';
import PantauanSection from '../components/mingguan/PantauanSection';
import TemplatePickerModal from '../components/modals/TemplatePickerModal';
import RecallModal from '../components/modals/RecallModal';
import RangeWarningModal from '../components/modals/RangeWarningModal';
import PreviewMingguanModal from '../components/modals/PreviewMingguanModal';
import { StatusModal } from '../components/Modals';

const STICKER_MAP = {
  "Hujan Sedang": "MAG5PXjznwE",
  "Hujan Ringan": "MAG5PbX8rIo",
  "Berawan": "MAGveK7283w",
  "Berawan Tebal": "MAGveG5YNrQ",
  "Hujan Lebat": "MAGveGX_fEY",
  "Hujan Petir": "MAGveKfIuA4",
  "Cerah Berawan": "MAGveHlIg6c",
  "Cerah": "MAGveKtz2Xo",
  "Kabur": "MAGveDjkIeo",
  "Kabut": "MAGveLNGeVg"
};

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
  const [pantauanData, setPantauanData] = useState({ ...initPantauanData });
  const [peringatanPts, setPeringatanPts] = useState([]);

  // View settings
  const [viewMode, setViewMode] = useState('1'); // '1','2','3','4'
  const [activePeriod, setActivePeriod] = useState('p1'); // for view mode 2

  // Common Modals
  const [templateModal, setTemplateModal] = useState({ 
    open: false, 
    category: '', 
    target: '', 
    field: null, 
    index: null 
  });
  const [recallModal, setRecallModal] = useState({ open: false, data: null });
  const [statusModal, setStatusModal] = useState({ open: false, title: '', message: '', showRedirect: false });
  const [previewOpen, setPreviewOpen] = useState(false);

  // ========== SHARED PAYLOAD BUILDER ==========
  const buildPayload = useCallback(() => {
    const fc = forecasters.find(f => f.name === forecaster);
    const nip = fc?.nip || '';

    const periods = getWeeklyPeriods(date);
    
    // Extra fields for webhook & formatting
    const extraFields = {
      Periode_Total: `${formatDateID(periods.p1.start)} - ${formatDateID(periods.p2.end)}`,
      Periode_1: periods.p1.label,
      Periode_2: periods.p2.label
    };

    const payload = {
      ID_Tanggal: date,
      Forecaster: forecaster,
      NIP: nip,
      Dinamika_Atmosfer: formatPantauanForDB(pantauanData),
      Himbauan: peringatanPts.map(p => p.html).join('|||'),
      StatusQC: 'NEED QC',
      StatusKirimSosmed: 'Belum Terkirim'
    };

    islandGroups.forEach(g => {
      ['p1', 'p2'].forEach(p => {
        const d = weatherData[g.id][p];
        const pfix = p === 'p1' ? 'P1_' : 'P2_';
        
        // 1. Umum / General
        const genText = (d.genA && d.genA !== '-') 
          ? (d.genB && d.genB !== '-' && d.genB !== d.genA ? `${d.genA} - ${d.genB}` : d.genA)
          : '-';
        extraFields[`${pfix}${g.id}_Umum`] = genText;

        // 2. Potensi
        if (d.rainOn) {
          const rainText = (d.rainA && d.rainA !== '-')
            ? (d.rainB && d.rainB !== '-' && d.rainB !== d.rainA ? `${d.rainA} - ${d.rainB}` : d.rainA)
            : '';
          
          const extras = [];
          if (d.petir) extras.push('kilat/petir');
          if (d.angin) extras.push('angin kencang');
          const extraText = extras.length > 0 ? ` disertai ${extras.join(' dan ')}` : '';
          
          extraFields[`${pfix}${g.id}_Potensi`] = `Berpotensi ${rainText}${extraText}`;
        } else {
          extraFields[`${pfix}${g.id}_Potensi`] = "Tidak Ada Potensi";
        }

        // 3. Stickers
        extraFields[`${pfix}${g.id}_Sticker1`] = STICKER_MAP[d.genA] || '';
        extraFields[`${pfix}${g.id}_Sticker2`] = (d.genB && d.genB !== '-') ? (STICKER_MAP[d.genB] || '') : '';
        
        // 4. Compatibility with DB columns (timor_p1, etc.)
        payload[`${pfix}${g.id}`] = genText;
      });
    });

    payload.RawJSON = { ...extraFields, weatherData, pantauanData };
    Object.assign(payload, extraFields);

    return payload;
  }, [forecasters, forecaster, date, pantauanData, peringatanPts, weatherData]);

  // Auto-save (silent save without modal)
  const handleAutoSave = useCallback(async () => {
    if (!date || !forecaster) return;
    const payload = buildPayload();
    await api.saveWeeklyData(payload);
    setIsDirty(false);
  }, [date, forecaster, buildPayload]);

  const autoSave = useAutoSave({
    onSave: handleAutoSave,
    isDirty,
    isLocked,
    interval: 30000,
    storageKey: 'autosave-mingguan',
  });

  const handleDownload = async () => {
    const payload = buildPayload();

    setLoading(true);
    try {
      await api.saveWeeklyData(payload);
      setIsDirty(false);

      // Wait for UI to settle for screenshot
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
    setPantauanData({ ...initPantauanData });
    setPeringatanPts([]);
    setActiveTab(islandGroups[0].id);
    setIsDirty(false);
  };

  const handleRecallEdit = () => {
    if (recallModal.data) {
      const parsed = parseRecalledWeeklyData(recallModal.data);
      setWeatherData(parsed.weatherData);
      if (parsed.pantauanData) {
        setPantauanData(parsed.pantauanData);
      }
      setPeringatanPts(parsed.peringatanPoints);
    }
    setIsLocked(false);
    setIsDirty(false);
    setRecallModal({ open: false, data: null });
  };

  // ========== PILL LOGIC ==========

  const handlePillLogic = (island, periodId, type, clickedVal) => {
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
          newPill: clickedVal,
          islandId: island
        });
      }
    }
  };

  const handleWarningChoice = (choice) => {
    const { periodId, type, newPill, islandId } = warningModal;
    const island = islandId || activeTab;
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

    setWarningModal({ open: false, periodId: null, type: null, newPill: null, islandId: null });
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

    const payload = buildPayload();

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
    <main>
      <ProductFormLayout
        dateLabel="Pilih Hari Selasa/Jumat"
        date={date}
        onDateChange={setDate}
        forecaster={forecaster}
        onForecasterChange={setForecaster}
        onStartWork={handleStartWork}
        isLocked={isLocked}
        autoSave={autoSave}
        onPreview={() => setPreviewOpen(true)}
        onSave={handleSave}
      >
        {/* Pantauan / Dinamika */}
        <div className="bg-white p-6 rounded-2xl border shadow-sm mb-8">
          <label className="font-black text-slate-500 uppercase text-[10px] tracking-widest flex items-center gap-2 mb-3 border-b pb-2">
            <i className="fas fa-satellite text-blue-500" /> Pantauan Dinamika Atmosfer
          </label>
          <PantauanSection
            data={pantauanData}
            onChange={(newData) => { setPantauanData(newData); setIsDirty(true); }}
            disabled={isLocked}
            onOpenTemplate={(cat, field, idx = null) => {
              setTemplateModal({ open: true, category: cat, target: 'pantauanData', field, index: idx });
            }}
          />
        </div>

        {/* View Selection & Island Weather */}
        <div className="bg-white rounded-2xl border shadow-sm mb-8 overflow-hidden">
          <div className="bg-slate-50 px-6 py-4 border-b flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-sm font-black text-slate-700 uppercase tracking-widest flex items-center gap-2">
              <i className="fas fa-map-marked-alt text-blue-500" /> Input Wilayah
            </h2>
            <div className="flex bg-slate-200 p-1 rounded-xl gap-1">
              {[
                { id: '1', icon: 'list-ul', label: 'Tabs' },
                { id: '2', icon: 'calendar-alt', label: 'Period' },
                { id: '3', icon: 'columns', label: 'All' }
              ].map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setViewMode(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase flex items-center gap-1.5 transition ${viewMode === opt.id ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <i className={`fas fa-${opt.icon}`} /> {opt.label}
                </button>
              ))}
            </div>
          </div>
          
          <div className="p-0">
            {viewMode === '1' && (
              <>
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
                    onPillLogic={(period, type, val) => handlePillLogic(activeTab, period, type, val)}
                    disabled={isLocked}
                  />
                </div>
              </>
            )}

            {viewMode === '2' && (
              <div className="bg-slate-50/50 flex flex-col">
                <div className="flex border-b bg-white">
                  {['p1', 'p2'].map(p => (
                    <button
                      key={p}
                      onClick={() => setActivePeriod(p)}
                      className={`flex-1 py-4 text-[11px] font-black uppercase tracking-widest transition ${activePeriod === p ? 'text-blue-600 border-b-4 border-blue-600 bg-blue-50/30' : 'text-slate-400 border-b-4 border-transparent'}`}
                    >
                      {p === 'p1' ? 'Periode I' : 'Periode II'} ({periodLabels[p].label})
                    </button>
                  ))}
                </div>
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 max-h-[800px] overflow-y-auto custom-scrollbar">
                  {islandGroups.map(group => (
                    <div key={group.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative group">
                      <div className="absolute top-4 right-4 text-[8px] font-black text-slate-300 group-hover:text-blue-400 transition uppercase tracking-tighter">Edit Mode (P)</div>
                      <h4 className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-4 border-b pb-2 flex items-center gap-2">
                         <i className="fas fa-map-marker-alt text-blue-500" /> {group.label}
                      </h4>
                      <div className="scale-95 origin-top-left">
                        <IslandWeatherCard
                          islandId={group.id}
                          labels={periodLabels}
                          data={{ [activePeriod]: weatherData[group.id][activePeriod] }}
                          onChange={(period, key, val) => updateWeather(group.id, period, { [key]: val })}
                          onPillLogic={(period, type, val) => handlePillLogic(group.id, period, type, val)}
                          disabled={isLocked}
                          singlePeriod={activePeriod}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {viewMode === '3' && (
              <div className="p-6 bg-slate-50/50 grid grid-cols-1 lg:grid-cols-2 gap-8 max-h-[800px] overflow-y-auto custom-scrollbar">
                {islandGroups.map(group => (
                  <div key={group.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <h3 className="text-[11px] font-black text-blue-600 uppercase tracking-widest mb-4 flex items-center gap-2 border-b pb-2">
                       <i className="fas fa-map-marker-alt" /> {group.label}
                    </h3>
                    <IslandWeatherCard
                      islandId={group.id}
                      labels={periodLabels}
                      data={weatherData[group.id]}
                      onChange={(period, key, val) => updateWeather(group.id, period, { [key]: val })}
                      onPillLogic={(period, type, val) => handlePillLogic(group.id, period, type, val)}
                      disabled={isLocked}
                    />
                  </div>
                ))}
              </div>
            )}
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

      </ProductFormLayout>

      {/* Modals */}
      <TemplatePickerModal
        isOpen={templateModal.open}
        onClose={() => setTemplateModal({ open: false, category: '', target: '', field: null, index: null })}
        category={templateModal.category}
        onSelect={(html) => {
          if (templateModal.target === 'peringatan') {
            const pt = { id: `pt_${Date.now()}`, html };
            setPeringatanPts([...peringatanPts, pt]);
            setIsDirty(true);
          } else if (templateModal.target === 'pantauanData') {
            const { field, index } = templateModal;
            if (field === 'sigWeather') {
              const newList = [...(pantauanData.sigWeather || [])];
              if (index !== null && index < newList.length) {
                newList[index] = html;
              } else {
                newList.push(html);
              }
              setPantauanData({ ...pantauanData, sigWeather: newList });
            } else {
              setPantauanData({ ...pantauanData, [field]: html });
            }
            setIsDirty(true);
          }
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
        pantauanData={pantauanData}
        peringatanPoints={peringatanPts}
      />
    </main>
  );
}

function formatPantauanForDB(d) {
  if (!d) return [];
  const lines = [];
  const strip = (h) => (h || '').replace(/<[^>]*>?/gm, '').trim();

  if (d.musim) lines.push(strip(d.musim));
  if (d.regional) lines.push(strip(d.regional));
  if (d.sigWeather?.length > 0) {
    d.sigWeather.forEach(pt => lines.push(strip(pt)));
  }
  if (d.kelembaban) lines.push(strip(d.kelembaban));
  
  lines.push(`Suhu muka laut di wilayah NTT umumnya berkisar antara ${d.suhuLaut.min}°C – ${d.suhuLaut.max}°C dengan anomali suhu muka laut di wilayah NTT berkisar antara ${d.suhuLaut.anomaliMin}°C hingga ${d.suhuLaut.anomaliMax}°C.`);
  
  lines.push(`Tekanan udara di wilayah Indonesia pada umumnya berkisar antara ${d.tekanan.indoMin} – ${d.tekanan.indoMax} hPa. Tekanan udara di wilayah Asia berkisar antara ${d.tekanan.asiaMin} – ${d.tekanan.asiaMax} hPa, sedangkan di wilayah Australia berkisar antara ${d.tekanan.ausMin} hPa – ${d.tekanan.ausMax} hPa.`);

  const genCuaca = (d.general.cuacaA && d.general.cuacaA !== '-')
    ? (d.general.cuacaB && d.general.cuacaB !== '-' ? `${d.general.cuacaA} – ${d.general.cuacaB}` : d.general.cuacaA)
    : '-';
  let genPotensi = '';
  if (d.general.potensiOn) {
    const pRange = (d.general.potensiA && d.general.potensiA !== '-')
      ? (d.general.potensiB && d.general.potensiB !== '-' ? `${d.general.potensiA} – ${d.general.potensiB}` : d.general.potensiA)
      : '';
    const ex = [];
    if (d.general.petir) ex.push('petir');
    if (d.general.angin) ex.push('angin kencang');
    const ekstra = ex.length > 0 ? ` disertai ${ex.join(' dan ')}` : '';
    if (pRange) genPotensi = ` dan ada potensi ${pRange} di ${d.general.lokasi}${ekstra}`;
  }
  lines.push(`Kondisi cuaca secara umum ${genCuaca}${genPotensi}. Suhu udara berkisar dari ${d.general.suhuMin} – ${d.general.suhuMax}°C, kelembaban udara berkisar antara ${d.general.lembapMin} – ${d.general.lembapMax}%.`);

  return lines;
}

