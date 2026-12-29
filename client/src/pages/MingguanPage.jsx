import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import ProductFormLayout from '../components/shared/ProductFormLayout';
import { useAutoSave } from '../hooks/useAutoSave';
import { useFormSession } from '../hooks/useFormSession';
import { useEditPresence } from '../hooks/useEditPresence';
import { FormCard, SegmentedTabs, PANEL_CLASS, Button } from '../components/form';
import { useToast } from '../context/ToastContext';
import WeeklyQuickInputModal from '../components/mingguan/WeeklyQuickInputModal';
import { copyPeriod, isCellFilled } from '../utils/weeklyQuickInput';

import { getWeeklyPeriods, islandGroups, weatherOptions, rainOptions, parseRecalledWeeklyData, initPantauanData, formatDateID } from '../utils/wilayahHelpers';
import { resolveDefaultForecasterName } from '../utils/forecasterDefault';
import IslandTabs from '../components/mingguan/IslandTabs';
import IslandWeatherCard from '../components/mingguan/IslandWeatherCard';
import NarrativeList from '../components/editor/NarrativeList';
import PantauanSection, { getRequiredWarnings } from '../components/mingguan/PantauanSection';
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

const CUACA_UMUM_MAP = {
  "Kabut": "MAHKYRyXBWM",
  "Kabur": "MAHKYVjH03I",
  "Hujan Sedang": "MAHKYVESwTs",
  "Hujan Ringan": "MAHKYW2VIM0",
  "Hujan Petir": "MAHKYauwvRA",
  "Hujan Lebat": "MAHKYRrijTI",
  "Cerah": "MAHKYQHqHHQ",
  "Cerah Berawan": "MAHKYXP6f3Q",
  "Berawan": "MAHKYV3XS88",
  "Berawan Tebal": "MAHKYfXr-4s"
};

const LEFT_TAB_IDS = ['PTimor', 'PRote', 'PSabu', 'PSumba'];
const RIGHT_TAB_IDS = ['PFlores', 'PAdsole', 'PAlpan'];
const LEFT_TAB_GROUPS = LEFT_TAB_IDS.map(id => islandGroups.find(g => g.id === id)).filter(Boolean);
const RIGHT_TAB_GROUPS = RIGHT_TAB_IDS.map(id => islandGroups.find(g => g.id === id)).filter(Boolean);

export default function MingguanPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { forecasters, setLoading } = useApp();
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  // Form header
  const [date, setDate] = useState('');
  const [forecaster, setForecaster] = useState('');

  useEffect(() => {
    if (!forecaster && user && forecasters.length > 0) {
      const defName = resolveDefaultForecasterName(user, forecasters);
      if (defName) setForecaster(defName);
    }
  }, [user, forecasters, forecaster]);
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

  // Tab states for dual-tab viewMode '1' (4 tabs left: Timor/Rote/Sabu/Sumba, 3 tabs right: Flores/Adsole/Alpan -> 4 columns total)
  const [activeLeftTab, setActiveLeftTab] = useState(LEFT_TAB_GROUPS[0].id);
  const [activeRightTab, setActiveRightTab] = useState(RIGHT_TAB_GROUPS[0].id);

  // Weather data mapping: { [islandId]: { p1: { genA, genB... }, p2: { ... } } }
  const [weatherData, setWeatherData] = useState(() => {
    const init = {};
    islandGroups.forEach(g => {
      init[g.id] = { p1: {}, p2: {} };
    });
    return init;
  });

  const [quickOpen, setQuickOpen] = useState(false);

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
  const [viewMode, setViewMode] = useState('1'); // '1','2','3'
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

  // ========== SESI FORM (draf di browser, lanjut saat pindah menu) ==========
  const autoStartState = location.state?.autoStart ? location.state : null;
  const formSession = useFormSession({
    formId: 'mingguan',
    enabled: !isLocked,
    snapshot: { date, forecaster, weatherData, pantauanData, peringatanPts, activeLeftTab, activeRightTab, viewMode, activePeriod, isDirty },
    onRestore: (d) => {
      if (d.date) setDate(d.date);
      if (d.forecaster) setForecaster(d.forecaster);
      if (d.weatherData) setWeatherData(d.weatherData);
      if (d.pantauanData) setPantauanData({ ...initPantauanData, ...d.pantauanData });
      setPeringatanPts(Array.isArray(d.peringatanPts) ? d.peringatanPts : []);
      if (d.activeLeftTab) setActiveLeftTab(d.activeLeftTab);
      if (d.activeRightTab) setActiveRightTab(d.activeRightTab);
      if (d.viewMode) setViewMode(d.viewMode);
      if (d.activePeriod) setActivePeriod(d.activePeriod);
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

    if (pantauanData && pantauanData.suhuLaut) {
      if (pantauanData.suhuLautMode === 'text') {
        const strip = (h) => (h || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>?/gm, '').trim();
        extraFields.Kalimat_Suhu_Lautan = pantauanData.suhuLautText ? strip(pantauanData.suhuLautText) : '';
      } else {
        extraFields.Kalimat_Suhu_Lautan = `Suhu muka laut di wilayah NTT umumnya berkisar antara ${pantauanData.suhuLaut.min}°C – ${pantauanData.suhuLaut.max}°C dengan anomali suhu muka laut di wilayah NTT berkisar antara ${pantauanData.suhuLaut.anomaliMin}°C hingga ${pantauanData.suhuLaut.anomaliMax}°C.`;
      }
    }

    if (pantauanData && pantauanData.general) {
      if (pantauanData.generalMode === 'text') {
        const strip = (h) => (h || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>?/gm, '').trim();
        extraFields.Kalimat_Cuaca_Umum = pantauanData.generalText ? strip(pantauanData.generalText) : '';
      } else {
        const genCuaca = (pantauanData.general.cuacaA && pantauanData.general.cuacaA !== '-')
          ? (pantauanData.general.cuacaB && pantauanData.general.cuacaB !== '-' ? `${pantauanData.general.cuacaA} – ${pantauanData.general.cuacaB}` : pantauanData.general.cuacaA)
          : '-';
        let genPotensi = '';
        if (pantauanData.general.potensiOn) {
          const pRange = (pantauanData.general.potensiA && pantauanData.general.potensiA !== '-')
            ? (pantauanData.general.potensiB && pantauanData.general.potensiB !== '-' ? `${pantauanData.general.potensiA} – ${pantauanData.general.potensiB}` : pantauanData.general.potensiA)
            : '';
          const ex = [];
          if (pantauanData.general.petir) ex.push('petir');
          if (pantauanData.general.angin) ex.push('angin kencang');
          const ekstra = ex.length > 0 ? ` disertai ${ex.join(' dan ')}` : '';
          const lokasi = pantauanData.general.lokasi || 'seluruh wilayah NTT';
          if (pRange) genPotensi = ` dan ada potensi ${pRange} di ${lokasi}${ekstra}`;
        }
        extraFields.Kalimat_Cuaca_Umum = `Kondisi cuaca secara umum ${genCuaca}${genPotensi}.`;
      }

      extraFields.Cuaca_Umum_1 = pantauanData.general.cuacaA || '-';
      extraFields.Cuaca_Umum_2 = pantauanData.general.cuacaB || '-';
      extraFields.Cuaca_Umum_Sticker1 = CUACA_UMUM_MAP[pantauanData.general.cuacaA] || '';
      extraFields.Cuaca_Umum_Sticker2 = (pantauanData.general.cuacaB && pantauanData.general.cuacaB !== '-') 
        ? (CUACA_UMUM_MAP[pantauanData.general.cuacaB] || '') 
        : '';
    }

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

    let narasiCaption = `PROSPEK CUACA MINGGUAN PERIODE ${extraFields.Periode_Total}\n\n`;

    narasiCaption += `DINAMIKA ATMOSFER:\n`;
    const pantauanArr = formatPantauanForDB(pantauanData);
    if (pantauanArr.length > 0) {
      narasiCaption += pantauanArr.map(p => `- ${p}`).join('\n') + '\n\n';
    } else {
      narasiCaption += `- Tidak ada data.\n\n`;
    }

    narasiCaption += `PROSPEK CUACA WILAYAH:\n`;
    narasiCaption += `Periode 1 (${extraFields.Periode_1}):\n`;
    islandGroups.forEach(g => {
      const gen1 = extraFields[`P1_${g.id}_Umum`];
      const pot1 = extraFields[`P1_${g.id}_Potensi`];
      narasiCaption += `- Wilayah ${g.label}: Cuaca ${gen1}, ${pot1}.\n`;
    });
    
    narasiCaption += `\nPeriode 2 (${extraFields.Periode_2}):\n`;
    islandGroups.forEach(g => {
      const gen2 = extraFields[`P2_${g.id}_Umum`];
      const pot2 = extraFields[`P2_${g.id}_Potensi`];
      narasiCaption += `- Wilayah ${g.label}: Cuaca ${gen2}, ${pot2}.\n`;
    });

    narasiCaption += `\nPERINGATAN DINI:\n`;
    if (peringatanPts && peringatanPts.length > 0) {
      narasiCaption += peringatanPts.map(p => {
        return `- ${p.html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>?/gm, '').trim()}`;
      }).join('\n');
    } else {
      narasiCaption += `- Nil`;
    }

    extraFields.Narasi_Caption = narasiCaption;

    payload.RawJSON = { ...extraFields, weatherData, pantauanData };
    Object.assign(payload, extraFields);

    return payload;
  }, [forecasters, forecaster, date, pantauanData, peringatanPts, weatherData]);

  // ========== EDIT BERSAMAAN (peringatan, tidak mengunci) ==========
  const presence = useEditPresence({ form: 'mingguan', kunci: date, label: date ? `Tanggal ${date.split('-').reverse().join('-')}` : '', active: !isLocked });

  // Auto-save (silent save without modal)
  const handleAutoSave = useCallback(async () => {
    if (!isAuthenticated || !date || !forecaster) return;
    const payload = buildPayload();
    try {
      await api.saveWeeklyData(payload);
      setIsDirty(false);
    } catch (_err) {
      // Silent in autosave
    }
  }, [isAuthenticated, date, forecaster, buildPayload]);

  const autoSave = useAutoSave({
    onSave: handleAutoSave,
    isDirty,
    isLocked: isLocked || Boolean(presence.saved), // dijeda agar tidak menimpa simpanan orang lain tanpa terlihat
    interval: 30000,
    storageKey: 'autosave-mingguan',
  });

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
    setActiveLeftTab(LEFT_TAB_GROUPS[0].id);
    setActiveRightTab(RIGHT_TAB_GROUPS[0].id);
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
    const island = islandId || islandGroups[0].id;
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

  // Input Cepat: ganti seluruh weatherData dari modal (bentuk data sama).
  const applyQuickWeather = (next) => {
    setWeatherData(next);
    setIsDirty(true);
  };

  // Salin Periode I → II untuk satu pulau.
  const handleCopyPeriod = (island) => {
    if (!isCellFilled(weatherData[island]?.p1)) {
      showToast('Periode I pulau ini masih kosong.', 'info');
      return;
    }
    if (isCellFilled(weatherData[island]?.p2) && !window.confirm('Isian Periode II pulau ini akan diganti dengan isian Periode I. Lanjutkan?')) return;
    applyQuickWeather(copyPeriod(weatherData, 'p1', 'p2', [island]));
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
    if (!isAuthenticated) {
      window.dispatchEvent(new Event('unauthorized'));
      return;
    }
    if (!date || !forecaster) return;

    // Validate required pantauan fields
    const warnings = getRequiredWarnings(pantauanData);
    if (warnings.length > 0) {
      setStatusModal({
        open: true,
        title: 'Peringatan',
        message: `Field wajib belum terisi: ${warnings.join(', ')}. Harap lengkapi sebelum menyimpan.`,
        showRedirect: false
      });
      return;
    }

    if (!presence.confirmOverwrite()) return;
    const payload = buildPayload();

    setLoading(true);
    try {
      const res = await api.saveWeeklyData(payload);
      setIsDirty(false);
      setStatusModal({ open: true, title: 'Berhasil!', message: res.message, showRedirect: true });
    } catch (err) {
      if (err.status === 401 || err.isUnauthorized) return;
      setStatusModal({ open: true, title: 'Gagal', message: err.message, showRedirect: false });
    } finally {
      setLoading(false);
    }
  };

  // ========== RENDER HELPERS ==========

  const renderIslandCard = (group, opts = {}) => {
    const { compact = false, showLabel = true, periodFilter = null } = opts;
    return (
      <div key={group.id} className="bg-white p-3 rounded-xl border border-[#E6E7E8]">
        {showLabel && (
          <h4 className="font-display text-sm font-semibold text-[#182168] mb-2 pb-1.5 border-b border-[#E6E7E8] flex items-center gap-1.5">
            <i className="fas fa-map-marker-alt text-[#1A499A]" /> {group.short}
          </h4>
        )}
        <IslandWeatherCard
          islandId={group.id}
          labels={periodLabels}
          data={periodFilter ? { [periodFilter]: weatherData[group.id][periodFilter] } : weatherData[group.id]}
          onChange={(period, key, val) => updateWeather(group.id, period, { [key]: val })}
          onPillLogic={(period, type, val) => handlePillLogic(group.id, period, type, val)}
          disabled={isLocked}
          onCopyPeriod={() => handleCopyPeriod(group.id)}
          singlePeriod={periodFilter}
          compact={compact}
        />
      </div>
    );
  };

  const renderTabPanel = (tabId, onTabChange, groups, sideLabel) => {
    const group = groups.find(g => g.id === tabId) || groups[0];
    return (
      <div className="bg-white rounded-xl border border-[#E6E7E8] overflow-hidden">
        <IslandTabs activeTab={tabId} onTabChange={onTabChange} groups={groups} compact />
        <div className="p-3">
          <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-[#E6E7E8]">
            <h4 className="font-display text-sm font-semibold text-[#182168] flex items-center gap-1.5">
              <i className="fas fa-map-marker-alt text-[#1A499A]" /> {group.label}
            </h4>
            <span className="text-xs font-semibold text-slate-500">{sideLabel}</span>
          </div>
          <IslandWeatherCard
            islandId={group.id}
            labels={periodLabels}
            data={weatherData[group.id]}
            onChange={(period, key, val) => updateWeather(group.id, period, { [key]: val })}
            onPillLogic={(period, type, val) => handlePillLogic(group.id, period, type, val)}
            disabled={isLocked}
            onCopyPeriod={() => handleCopyPeriod(group.id)}
            compact
          />
        </div>
      </div>
    );
  };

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
        session={{ restoredAt: formSession.restoredAt, label: date ? `Tanggal ${date}` : '', onReset: handleSessionReset }}
        editPresence={{ presence, onReload: handleStartWork, savedNote: 'Isian Anda belum memuat perubahan itu. Auto-save dijeda, dan menyimpan akan menimpanya.' }}
        onPreview={() => setPreviewOpen(true)}
        onSave={handleSave}
        fullWidth
        headerExtra={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedTabs
              size="sm"
              value={viewMode}
              onChange={setViewMode}
              items={[
                { id: '1', label: 'Tab', icon: 'fas fa-list-ul' },
                { id: '2', label: 'Per Periode', icon: 'fas fa-calendar-alt' },
                { id: '3', label: 'Semua', icon: 'fas fa-columns' },
              ]}
            />
            {viewMode === '2' && (
              <SegmentedTabs
                size="sm"
                value={activePeriod}
                onChange={setActivePeriod}
                items={['p1', 'p2'].map((p) => ({ id: p, label: `${p === 'p1' ? 'Periode I' : 'Periode II'} · ${periodLabels[p].label}` }))}
              />
            )}
          </div>
        }
      >
        {/* ===== INPUT WILAYAH — FIRST ===== */}
        <FormCard
          className="mb-6 overflow-hidden"
          padding="p-0"
          title="Input Wilayah"
          subtitle={`Periode I: ${periodLabels.p1.label} · Periode II: ${periodLabels.p2.label}`}
          icon="fas fa-map-marked-alt"
          actions={
            <Button
              variant="secondary"
              size="sm"
              icon="fas fa-bolt"
              onClick={() => setQuickOpen(true)}
              disabled={isLocked}
              title="Isi cuaca beberapa pulau sekaligus, sandi singkat, atau muat prospek sebelumnya"
            >
              Input Cepat
            </Button>
          }
        >
          <div className="p-0">
            {/* VIEW 1: Tabs — kiri (Timor, Rote, Sabu, Sumba) & kanan (Flores, Adsole, Alpan), tampil 4 kolom */}
            {viewMode === '1' && (
              <div className={`p-3 m-3 ${PANEL_CLASS} grid grid-cols-1 xl:grid-cols-2 gap-3`}>
                {renderTabPanel(activeLeftTab, setActiveLeftTab, LEFT_TAB_GROUPS, 'Tab Kiri')}
                {renderTabPanel(activeRightTab, setActiveRightTab, RIGHT_TAB_GROUPS, 'Tab Kanan')}
              </div>
            )}

            {/* VIEW 2: Period — tab per period, 4 cards per row */}
            {viewMode === '2' && (
              <div className="flex flex-col">
                <div className="p-3 grid grid-cols-2 xl:grid-cols-4 gap-3 max-h-[700px] overflow-y-auto custom-scrollbar">
                  {islandGroups.map(group => renderIslandCard(group, { compact: true, periodFilter: activePeriod }))}
                </div>
              </div>
            )}

            {/* VIEW 3: All — full grid */}
            {viewMode === '3' && (
              <div className={`p-3 m-3 ${PANEL_CLASS} grid grid-cols-1 lg:grid-cols-2 gap-3 max-h-[700px] overflow-y-auto custom-scrollbar`}>
                {islandGroups.map(group => renderIslandCard(group))}
              </div>
            )}
          </div>
        </FormCard>

        {/* ===== PANTAUAN / DINAMIKA ATMOSFER — SECOND ===== */}
        <FormCard className="mb-6" title="Pantauan Dinamika Atmosfer" icon="fas fa-satellite" tone="info">
          <PantauanSection
            data={pantauanData}
            onChange={(newData) => { setPantauanData(newData); setIsDirty(true); }}
            disabled={isLocked}
            onOpenTemplate={(cat, field, idx = null) => {
              setTemplateModal({ open: true, category: cat, target: 'pantauanData', field, index: idx });
            }}
          />
        </FormCard>

        {/* ===== PERINGATAN DINI — THIRD ===== */}
        <FormCard className="mb-6" title="Peringatan Dini Wilayah NTT" icon="fas fa-exclamation-triangle" tone="warning">
          <NarrativeList
            points={peringatanPts}
            onChange={v => { setPeringatanPts(v); setIsDirty(true); }}
            disabled={isLocked}
            accentColor="amber"
            onOpenTemplate={() => setTemplateModal({ open: true, category: 'Peringatan Dini', target: 'peringatan' })}
          />
        </FormCard>

      </ProductFormLayout>

      {/* Modals */}
      <WeeklyQuickInputModal
        isOpen={quickOpen}
        onClose={() => setQuickOpen(false)}
        weatherData={weatherData}
        onApply={applyQuickWeather}
        date={date}
        periodLabels={periodLabels}
        showToast={showToast}
      />
      <TemplatePickerModal
        isOpen={templateModal.open}
        onClose={() => setTemplateModal({ open: false, category: '', target: '', field: null, index: null })}
        category={templateModal.category}
        recent={{
          product: 'weekly',
          field: templateModal.target === 'peringatan' ? 'peringatan' : templateModal.field,
          excludeDate: date,
        }}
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
        onSave={handleSave}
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
  const strip = (h) => (h || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>?/gm, '').trim();

  if (d.musim) lines.push(strip(d.musim));
  if (d.regional) lines.push(strip(d.regional));
  if (d.sigWeather?.length > 0) {
    d.sigWeather.forEach(pt => lines.push(strip(pt)));
  }
  if (d.kelembaban) lines.push(strip(d.kelembaban));
  
  // D. Suhu Muka Laut — text mode vs parameter mode
  if (d.suhuLautMode === 'text') {
    if (d.suhuLautText) lines.push(strip(d.suhuLautText));
  } else {
    lines.push(`Suhu muka laut di wilayah NTT umumnya berkisar antara ${d.suhuLaut.min}°C – ${d.suhuLaut.max}°C dengan anomali suhu muka laut di wilayah NTT berkisar antara ${d.suhuLaut.anomaliMin}°C hingga ${d.suhuLaut.anomaliMax}°C.`);
  }
  
  // E. Tekanan Udara — text mode vs parameter mode
  if (d.tekananMode === 'text') {
    if (d.tekananText) lines.push(strip(d.tekananText));
  } else {
    lines.push(`Tekanan udara di wilayah Indonesia pada umumnya berkisar antara ${d.tekanan.indoMin} – ${d.tekanan.indoMax} hPa. Tekanan udara di wilayah Asia berkisar antara ${d.tekanan.asiaMin} – ${d.tekanan.asiaMax} hPa, sedangkan di wilayah Australia berkisar antara ${d.tekanan.ausMin} hPa – ${d.tekanan.ausMax} hPa.`);
  }

  // F. General Condition — text mode vs parameter mode
  if (d.generalMode === 'text') {
    if (d.generalText) lines.push(strip(d.generalText));
  } else {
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
      // Default lokasi to "seluruh wilayah NTT" if empty
      const lokasi = d.general.lokasi || 'seluruh wilayah NTT';
      if (pRange) genPotensi = ` dan ada potensi ${pRange} di ${lokasi}${ekstra}`;
    }
    lines.push(`Kondisi cuaca secara umum ${genCuaca}${genPotensi}. Suhu udara berkisar dari ${d.general.suhuMin} – ${d.general.suhuMax}°C, kelembaban udara berkisar antara ${d.general.lembapMin} – ${d.general.lembapMax}%.`);
  }

  return lines;
}
