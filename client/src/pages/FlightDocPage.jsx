import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api/client';
import PreviewFlightDocModal from '../components/modals/PreviewFlightDocModal';
import SupergraphicPattern from '../components/shared/SupergraphicPattern';
import { resolveDefaultForecasterName } from '../utils/forecasterDefault';
import { useFormSession } from '../hooks/useFormSession';
import { useEditPresence } from '../hooks/useEditPresence';
import { EditPresenceBanner, SessionBanner } from '../components/form';
// Slot jam & jendela ±1 jam dipakai bersama dengan kartu status dashboard.
import { UTC_HOURS, ONE_HOUR_MS, getHourSlotStatus } from '../utils/flightDocSlots';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2MB

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getTodayUtcDate() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}-${pad2(now.getUTCDate())}`;
}

function parseJamUtcParts(jamUtc) {
  const s = String(jamUtc || '').trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) {
    const [h, m] = s.split(':').map(Number);
    return { hour: h, minute: m };
  }
  const h = parseInt(s, 10);
  if (Number.isNaN(h)) return { hour: NaN, minute: 0 };
  return { hour: h, minute: 0 };
}

function resolveChartSlotHour(jamUtc) {
  if (UTC_HOURS.includes(jamUtc)) return jamUtc;
  const { hour } = parseJamUtcParts(jamUtc);
  if (Number.isNaN(hour)) return '00';
  if (hour >= 2 && hour < 5) return '03';
  if (hour >= 5 && hour < 15) return '06';
  if (hour >= 15 && hour < 23) return '21';
  return '00';
}

function computeValidity(jamUtc) {
  const { hour, minute } = parseJamUtcParts(jamUtc);
  if (Number.isNaN(hour)) return { validDeparture: '-', validArrival: '-' };
  const mm = pad2(minute);
  return {
    validDeparture: `${pad2(hour)}.${mm} UTC TO ${pad2((hour + 3) % 24)}.${mm} UTC`,
    validArrival: `${pad2((hour + 1) % 24)}.${mm} UTC TO ${pad2((hour + 4) % 24)}.${mm} UTC`,
  };
}

function addDaysCompact(dateStr, days) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}`;
}

function applyDateTokens(template, dateStr, jamUtc) {
  const [yyyy = '', mm = '', dd = ''] = String(dateStr || '').split('-');
  const yyyymmdd = `${yyyy}${mm}${dd}`;
  return String(template || '')
    .replace(/\{YYYYMMDD\}/g, yyyymmdd)
    .replace(/\{YYYY\}/g, yyyy)
    .replace(/\{MM\}/g, mm)
    .replace(/\{DD\}/g, dd)
    .replace(/\{HH\}/g, jamUtc || '');
}

const BOM_BASE_CHARTS = [
  { key: 'bom_sigwx', label: 'BOM- SIGWX FL 250-600', baseUrl: 'https://www.bom.gov.au/fwo/aviation/', prefix: 'IDY', digits: '02737', ext: '.png' },
  { key: 'bom_fl050', label: 'BOM- WINDTEMP FL050', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0506', ext: '.png' },
  { key: 'bom_fl100', label: 'FL100', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0166', ext: '.png' },
  { key: 'bom_fl180', label: 'FL180', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0162', ext: '.png' },
  { key: 'bom_fl240', label: 'FL240', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0206', ext: '.png' },
  { key: 'bom_fl300', label: 'FL300', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0202', ext: '.png' },
  { key: 'bom_fl340', label: 'FL340', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0190', ext: '.png' },
  { key: 'bom_fl390', label: 'FL390', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0198', ext: '.png' },
  { key: 'bom_fl450', label: 'FL450', baseUrl: 'https://www.bom.gov.au/fwo/aviation/', prefix: 'IDY', digits: '01409', ext: '.png' },
  { key: 'bom_fl530', label: 'FL530', baseUrl: 'https://www.bom.gov.au/fwo/aviation/', prefix: 'IDY', digits: '01414', ext: '.png' },
];

const FALLBACK_ASSET_CONFIGS = [
  { key: 'himawari_eh', label: 'HIMAWARI-9 EH', mode: 'static', urlTemplate: 'https://inderaja.bmkg.go.id/IMAGE/HIMA/H08_EH_Indonesia.png', enabled: true },
  { key: 'cloudtype_bmkg', label: 'CLOUDTYPE BMKG', mode: 'static', urlTemplate: 'https://inderaja.bmkg.go.id/IMAGE/HCAI/CLC/HCAI_CLC_Indonesia.png', enabled: true },
  { key: 'sigwx_chart', label: 'SIGWX CHART', mode: 'sigwx_bmkg', urlTemplate: 'https://web-aviation.bmkg.go.id/storage/photos/2/sigwx_{DATE}{HOUR}00.jpeg', enabled: true },
  ...BOM_BASE_CHARTS.map((c) => ({
    ...c,
    mode: 'bom_increment',
    incrementHours: ['03', '06'],
    enabled: true,
  })),
];

function buildAssetList(dateStr, jamUtc, assetConfigs = null) {
  if (!dateStr || !jamUtc) return [];
  const configs = Array.isArray(assetConfigs) && assetConfigs.length > 0
    ? assetConfigs
    : FALLBACK_ASSET_CONFIGS;

  const slotHour = resolveChartSlotHour(jamUtc);
  const { hour } = parseJamUtcParts(jamUtc);
  const rawHourStr = Number.isNaN(hour) ? slotHour : pad2(hour);

  let sigwxDate = addDaysCompact(dateStr, 0);
  let sigwxHour = slotHour;
  if (slotHour === '03') {
    sigwxHour = '06';
  } else if (slotHour === '21') {
    sigwxDate = addDaysCompact(dateStr, 1);
    sigwxHour = '00';
  }

  return configs
    .filter((cfg) => cfg && cfg.enabled !== false)
    .map((cfg) => {
      let url = '';
      if (cfg.mode === 'sigwx_bmkg') {
        const tpl = cfg.urlTemplate || 'https://web-aviation.bmkg.go.id/storage/photos/2/sigwx_{DATE}{HOUR}00.jpeg';
        url = applyDateTokens(tpl.replace(/\{DATE\}/g, sigwxDate).replace(/\{HOUR\}/g, sigwxHour), dateStr, sigwxHour);
      } else if (cfg.mode === 'bom_increment') {
        const incHours = Array.isArray(cfg.incrementHours) && cfg.incrementHours.length > 0 ? cfg.incrementHours : ['03', '06'];
        const bomOffset = incHours.includes(slotHour) ? 1 : 0;
        const digits = String(cfg.digits || '0');
        const code = `${cfg.prefix || ''}${String(parseInt(digits, 10) + bomOffset).padStart(digits.length, '0')}`;
        url = `${cfg.baseUrl || ''}${code}${cfg.ext || '.png'}`;
      } else {
        url = applyDateTokens(cfg.urlTemplate || cfg.url || '', dateStr, rawHourStr);
      }

      return {
        key: cfg.key,
        label: cfg.label,
        url,
        cachedUrl: '',
        status: 'pending',
      };
    });
}

/** Sidik isi dokumen; dipakai untuk tahu apakah isi form sudah sama dengan yang tersimpan. */
function docFingerprint(d) {
  return JSON.stringify([
    d.tglId, d.jamUtc, d.flightNumber || '', d.routeFrom || '', d.shiftLeader || '', d.forecaster || '',
    d.tafBarat || '', d.tafTimur || '', d.metarBarat || '', d.metarTimur || '', d.sigmet || '', d.assets || [],
  ]);
}

function getRemainingMinutes(createdAt) {
  if (!createdAt) return null;
  const elapsed = Date.now() - new Date(createdAt).getTime();
  const remaining = ONE_HOUR_MS - elapsed;
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / 60000);
}

export default function FlightDocPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  // Default saat form terbuka: tanggal dan jam belum terpilih
  const [tglId, setTglId] = useState('');
  const [jamUtc, setJamUtc] = useState('');
  const [isCustomJam, setIsCustomJam] = useState(false);
  const [customHour, setCustomHour] = useState(() => pad2(new Date().getUTCHours()));
  const [customMinute, setCustomMinute] = useState(() => pad2(new Date().getUTCMinutes()));
  const [hasFetchedData, setHasFetchedData] = useState(false);
  const [flightNumber, setFlightNumber] = useState('');
  const [routeFrom, setRouteFrom] = useState('');
  const [shiftLeader, setShiftLeader] = useState('');
  const [forecaster, setForecaster] = useState('');
  const [forecasters, setForecasters] = useState([]);
  const [adminDefaults, setAdminDefaults] = useState({
    default_flight_number: '',
    default_route_from: '',
    asset_configs: FALLBACK_ASSET_CONFIGS,
  });

  const [tafBarat, setTafBarat] = useState('');
  const [tafTimur, setTafTimur] = useState('');
  const [metarBarat, setMetarBarat] = useState('');
  const [metarTimur, setMetarTimur] = useState('');
  const [sigmet, setSigmet] = useState('');
  const [missingInfo, setMissingInfo] = useState({ taf: [], metar: [] });
  const [assets, setAssets] = useState([]);
  const [recentDocs, setRecentDocs] = useState([]);

  // Edit & Lock states
  const [isEditMode, setIsEditMode] = useState(false);
  const [docCreatedAt, setDocCreatedAt] = useState(null);
  const [isEditLocked, setIsEditLocked] = useState(false);

  const [loadingAllData, setLoadingAllData] = useState(false);
  const [uploadingAssetKey, setUploadingAssetKey] = useState('');
  const [dragOverAssetKey, setDragOverAssetKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [directPdfDoc, setDirectPdfDoc] = useState(null);
  const [zoomAsset, setZoomAsset] = useState(null);
  const savedFingerprintRef = useRef(''); // isi terakhir yang tersimpan di server

  const isDateTimeSelected = Boolean(tglId && jamUtc);

  // ─── Sesi form (draf di browser, lanjut saat pindah menu) ─────────
  // Aset (gambar/base64) tidak disimpan: dimuat ulang dari recall/konfigurasi.
  // Field teks dipasang lagi SETELAH recall tanggal/jam selesai agar tidak tertimpa.
  const pendingRestoreRef = useRef(null);
  const applyRestoredFields = (d) => {
    setFlightNumber(d.flightNumber || '');
    setRouteFrom(d.routeFrom || '');
    setShiftLeader(d.shiftLeader || '');
    if (d.forecaster) setForecaster(d.forecaster);
    setTafBarat(d.tafBarat || '');
    setTafTimur(d.tafTimur || '');
    setMetarBarat(d.metarBarat || '');
    setMetarTimur(d.metarTimur || '');
    setSigmet(d.sigmet || '');
    if (d.tafBarat || d.tafTimur || d.metarBarat || d.metarTimur || d.sigmet) setHasFetchedData(true);
  };
  const formSession = useFormSession({
    formId: 'flight-doc',
    enabled: isDateTimeSelected,
    snapshot: {
      tglId, jamUtc, isCustomJam, customHour, customMinute,
      flightNumber, routeFrom, shiftLeader, forecaster,
      tafBarat, tafTimur, metarBarat, metarTimur, sigmet,
    },
    onRestore: (d) => {
      setIsCustomJam(Boolean(d.isCustomJam));
      if (d.customHour) setCustomHour(d.customHour);
      if (d.customMinute) setCustomMinute(d.customMinute);
      if (d.tglId && d.jamUtc) {
        pendingRestoreRef.current = d;
        setTglId(d.tglId);
        setJamUtc(d.jamUtc);
      } else {
        applyRestoredFields(d);
      }
    },
  });
  const presence = useEditPresence({
    form: 'flight',
    kunci: isDateTimeSelected ? `${tglId}_${jamUtc}` : '',
    label: `Tanggal ${tglId.split('-').reverse().join('-')}, ${jamUtc} UTC`,
    active: isDateTimeSelected && !isEditLocked,
  });
  const isFormDisabled = !isDateTimeSelected || isEditLocked;
  const hasIncompleteAssets = assets.length === 0 || assets.some((a) => a.status !== 'ok');
  const canModifyAssets = !isEditLocked && (!isEditMode || hasIncompleteAssets);
  const validity = useMemo(() => computeValidity(jamUtc), [jamUtc]);
  const remainingMinutes = useMemo(() => getRemainingMinutes(docCreatedAt), [docCreatedAt, isEditLocked]);

  const loadDefaultsOnly = useCallback(async () => {
    try {
      const defRes = await api.getFlightDocDefaults();
      const s = defRes.settings || {};
      const configs = Array.isArray(s.asset_configs) && s.asset_configs.length > 0 ? s.asset_configs : FALLBACK_ASSET_CONFIGS;
      setAdminDefaults({ ...s, asset_configs: configs });
      setForecasters(defRes.forecasters || []);
      setRecentDocs(defRes.recent || []);
      return { settings: { ...s, asset_configs: configs }, fcList: defRes.forecasters || [] };
    } catch (err) {
      showToast(err.message || 'Gagal memuat default Flight Document', 'error');
      return null;
    }
  }, []);

  const loadRecallForDateTime = useCallback(async (targetDate, targetJam) => {
    if (!targetDate || !targetJam) return;
    try {
      const defData = await loadDefaultsOnly();
      const s = defData?.settings || adminDefaults;
      const fcList = defData?.fcList || forecasters;
      const defaultFcName = resolveDefaultForecasterName(user, fcList);

      const recallRes = await api.recallFlightDoc(targetDate, targetJam);
      if (recallRes.exists && recallRes.data) {
        const d = recallRes.data;
        savedFingerprintRef.current = docFingerprint({ ...d, tglId: targetDate, jamUtc: targetJam });
        setIsEditMode(true);
        setDocCreatedAt(d.createdAt || null);
        setIsEditLocked(Boolean(recallRes.isEditLocked));
        setFlightNumber(d.flightNumber || s.default_flight_number || '');
        setRouteFrom(d.routeFrom || s.default_route_from || '');
        setShiftLeader(d.shiftLeader || '');
        setForecaster(d.forecaster || defaultFcName);
        setTafBarat(d.tafBarat || '');
        setTafTimur(d.tafTimur || '');
        setMetarBarat(d.metarBarat || '');
        setMetarTimur(d.metarTimur || '');
        setSigmet(d.sigmet || '');
        const loadedAssets = Array.isArray(d.assets) && d.assets.length > 0
          ? d.assets
          : buildAssetList(targetDate, targetJam, s.asset_configs);
        setAssets(loadedAssets);
        const alreadyHasData = Boolean(
          d.tafBarat || d.tafTimur || d.metarBarat || d.metarTimur || d.sigmet ||
          loadedAssets.some((a) => a.status === 'ok')
        );
        setHasFetchedData(alreadyHasData);
      } else {
        setIsEditMode(false);
        setDocCreatedAt(null);
        setIsEditLocked(false);
        setHasFetchedData(false);
        setFlightNumber(s.default_flight_number || '');
        setRouteFrom(s.default_route_from || '');
        setShiftLeader('');
        setForecaster(defaultFcName || '');
        setTafBarat('');
        setTafTimur('');
        setMetarBarat('');
        setMetarTimur('');
        setSigmet('');
        setMissingInfo({ taf: [], metar: [] });
        setAssets(buildAssetList(targetDate, targetJam, s.asset_configs));
      }
    } catch (err) {
      showToast(err.message || 'Gagal memuat data Flight Document', 'error');
    }
  }, [user?.name, loadDefaultsOnly]);

  useEffect(() => {
    loadDefaultsOnly();
  }, [loadDefaultsOnly]);

  useEffect(() => {
    if (tglId && jamUtc) {
      loadRecallForDateTime(tglId, jamUtc).then(() => {
        const p = pendingRestoreRef.current;
        if (p && p.tglId === tglId && p.jamUtc === jamUtc) applyRestoredFields(p);
        pendingRestoreRef.current = null;
      });
    } else {
      setIsEditMode(false);
      setDocCreatedAt(null);
      setIsEditLocked(false);
      setHasFetchedData(false);
      setAssets([]);
    }
  }, [tglId, jamUtc]);

  const handleSetNow = () => {
    const todayUtc = getTodayUtcDate();
    setTglId(todayUtc);
    const availableSlots = UTC_HOURS
      .map((h) => ({ h, ...getHourSlotStatus(todayUtc, h) }))
      .filter((s) => s.allowed)
      .sort((a, b) => a.diffAbs - b.diffAbs);

    if (availableSlots.length > 0) {
      setIsCustomJam(false);
      setJamUtc(availableSlots[0].h);
      showToast(`Tanggal & Jam diset ke sekarang (${todayUtc} • ${availableSlots[0].h}.00 UTC)`, 'info');
    } else {
      const now = new Date();
      const hh = pad2(now.getUTCHours());
      const mm = pad2(now.getUTCMinutes());
      setIsCustomJam(true);
      setCustomHour(hh);
      setCustomMinute(mm);
      setJamUtc(`${hh}:${mm}`);
      showToast(`Tanggal diset ke hari ini (${todayUtc}), jam diset ke Jam Custom ${hh}:${mm} UTC`, 'info');
    }
  };

  const buildPayload = () => ({
    tglId,
    jamUtc,
    validDeparture: validity.validDeparture,
    validArrival: validity.validArrival,
    flightNumber,
    routeFrom,
    shiftLeader,
    forecaster,
    tafBarat,
    tafTimur,
    metarBarat,
    metarTimur,
    sigmet,
    assets,
    isEditMode,
  });

  // Tombol tunggal "Get Data": eksekusi TAF, METAR, SIGMET, dan Asset sekaligus
  const handleGetAllData = async () => {
    if (!isDateTimeSelected) {
      showToast('Pilih Tanggal dan Jam UTC terlebih dahulu', 'warning');
      return;
    }
    if (isEditLocked) {
      showToast('Dokumen terkunci (> 1 jam), tidak dapat diperbarui.', 'error');
      return;
    }

    setLoadingAllData(true);
    try {
      const tasks = [
        api.fetchFlightTafMetar(tglId, jamUtc),
        api.fetchFlightSigmet(tglId, jamUtc),
      ];
      // Jika dokumen baru ATAU masih ada asset yang belum OK, fetch asset yang belum OK
      const incompleteTargets = assets.filter((a) => a.status !== 'ok');
      const shouldFetchAssets = canModifyAssets && (assets.length === 0 || incompleteTargets.length > 0);
      if (shouldFetchAssets) {
        tasks.push(
          api.fetchFlightAssets(tglId, jamUtc, assets.length === 0 ? undefined : incompleteTargets)
        );
      }

      const results = await Promise.allSettled(tasks);
      const errors = [];

      // 1. TAF & METAR
      if (results[0].status === 'fulfilled') {
        const res = results[0].value;
        setTafBarat(res.taf_barat || '');
        setTafTimur(res.taf_timur || '');
        setMetarBarat(res.metar_barat || '');
        setMetarTimur(res.metar_timur || '');
        setMissingInfo({
          taf: Array.isArray(res.taf_tidak_ada) ? res.taf_tidak_ada : [],
          metar: Array.isArray(res.metar_tidak_ada) ? res.metar_tidak_ada : [],
        });
      } else {
        errors.push(`TAF/METAR: ${results[0].reason?.message || 'Gagal'}`);
      }

      // 2. SIGMET
      if (results[1].status === 'fulfilled') {
        setSigmet(results[1].value.sigmet || '');
      } else {
        errors.push(`SIGMET: ${results[1].reason?.message || 'Gagal'}`);
      }

      // 3. Assets (jika boleh dimodifikasi & ada yang belum OK)
      let assetSummary = '';
      if (shouldFetchAssets && results[2]) {
        if (results[2].status === 'fulfilled') {
          const res = results[2].value;
          if (Array.isArray(res.assets)) {
            let nextAssets = res.assets;
            if (assets.length > 0) {
              const fetchedMap = new Map(res.assets.map((a) => [a.key, a]));
              nextAssets = assets.map((prev) =>
                prev.status === 'ok' ? prev : (fetchedMap.get(prev.key) || prev)
              );
            }
            setAssets(nextAssets);
            const okCount = nextAssets.filter((a) => a.status === 'ok').length;
            const failedAssets = nextAssets.filter((a) => a.status === 'error');
            if (failedAssets.length > 0) {
              console.error('[FLIGHT-DOC] Asset fetch errors:', failedAssets);
            }
            assetSummary = `Asset ${okCount}/${nextAssets.length} OK`;
          }
        } else {
          console.error('[FLIGHT-DOC] fetchFlightAssets failed:', results[2].reason);
          errors.push(`Asset: ${results[2].reason?.message || 'Gagal'}`);
        }
      }

      if (results.some((r) => r.status === 'fulfilled')) {
        setHasFetchedData(true);
      }

      if (errors.length === 0) {
        showToast(
          !shouldFetchAssets
            ? 'TAF, METAR & SIGMET berhasil diambil (Semua asset sudah OK & dikunci)'
            : `Data berhasil diambil (${assetSummary})`,
          'success'
        );
      } else {
        console.error('[FLIGHT-DOC] Get Data errors:', errors);
        showToast(`Sebagian data gagal diambil: ${errors.join(' | ')}`, 'warning');
      }
    } finally {
      setLoadingAllData(false);
    }
  };

  const normalizeImageForUpload = (file) =>
    new Promise((resolve) => {
      if (!file || file.type === 'image/gif') return resolve(file);
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        try {
          const maxW = 1600;
          const maxH = 1200;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          const ratio = Math.min(maxW / w, maxH / h, 1);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(objUrl);
              if (!blob) return resolve(file);
              resolve(new File([blob], 'manual_asset.jpg', { type: 'image/jpeg' }));
            },
            'image/jpeg',
            0.85
          );
        } catch {
          URL.revokeObjectURL(objUrl);
          resolve(file);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      };
      img.src = objUrl;
    });

  // Upload pengganti manual (max 2MB) untuk asset yang error (diizinkan selama belum terkunci & asset belum OK semua)
  const handleManualAssetUpload = async (idx, file) => {
    if (!file) return;
    if (!canModifyAssets) {
      showToast('Semua asset sudah OK atau dokumen terkunci (> 1 jam).', 'error');
      return;
    }
    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (PNG, JPG, GIF, WEBP).', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('Ukuran file maksimal 2MB.', 'error');
      return;
    }

    const targetKey = assets[idx]?.key || String(idx);
    setUploadingAssetKey(targetKey);
    try {
      const normalizedFile = await normalizeImageForUpload(file);
      const res = await api.uploadFlightAsset(normalizedFile);
      if (res.status === 'success' && res.cachedUrl) {
        setAssets((prev) =>
          prev.map((item, i) =>
            i === idx ? { ...item, cachedUrl: res.cachedUrl, status: 'ok', error: '' } : item
          )
        );
        showToast(`Asset ${assets[idx]?.label || ''} berhasil diganti manual`, 'success');
      }
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah gambar pengganti', 'error');
    } finally {
      setUploadingAssetKey('');
    }
  };

  /** Simpan isi form ke server dan tandai form sebagai dokumen tersimpan (Mode Edit). */
  const saveDocument = async () => {
    if (!presence.confirmOverwrite()) throw new Error('Simpan dibatalkan.');
    const payload = buildPayload();
    try {
      const res = await api.saveFlightDoc(payload);
      savedFingerprintRef.current = docFingerprint(payload);
      if (res.createdAt) setDocCreatedAt(res.createdAt);
      setIsEditMode(true);
      return res;
    } catch (err) {
      if (err.status === 403) setIsEditLocked(true); // lewat 1 jam saat form masih terbuka
      throw err;
    }
  };

  /** Sebelum mengunduh (DOCX / PDF preview): simpan bila isi form belum sama dengan yang tersimpan. */
  const ensureSaved = async () => {
    if (isEditLocked || savedFingerprintRef.current === docFingerprint(buildPayload())) return;
    await saveDocument();
    showToast('Flight Document tersimpan', 'success');
    await loadDefaultsOnly();
  };

  const handleSave = async () => {
    if (!isDateTimeSelected) {
      showToast('Pilih Tanggal dan Jam UTC terlebih dahulu', 'warning');
      return;
    }
    if (isEditLocked) {
      showToast('Dokumen terkunci (> 1 jam sejak dibuat).', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await saveDocument();
      showToast(res.message || 'Flight Document berhasil disimpan', 'success');
      await loadDefaultsOnly();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan Flight Document', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAndPrint = async () => {
    if (!isDateTimeSelected) {
      showToast('Pilih Tanggal dan Jam UTC terlebih dahulu', 'warning');
      return;
    }
    setGeneratingPdf(true);
    try {
      const payload = buildPayload();
      if (!isEditLocked) {
        await saveDocument();
      }
      const res = await api.generateFlightDocPdf(payload);
      if (res.status === 'success' && res.pdfUrl) {
        showToast(isEditLocked ? 'PDF berhasil di-generate!' : 'Dokumen tersimpan dan PDF berhasil di-generate!', 'success');
        setDirectPdfDoc({ docKey: `${tglId}_${jamUtc}`, tglId, jamUtc });
        setIsPreviewOpen(true);
        await loadDefaultsOnly();
      } else {
        showToast(res.message || 'Gagal generate PDF', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Gagal generate PDF', 'error');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!isDateTimeSelected || !hasFetchedData) {
      showToast('Pilih tanggal/jam dan klik Get Data terlebih dahulu', 'warning');
      return;
    }
    setDownloadingDocx(true);
    try {
      await ensureSaved();
      const payload = buildPayload();
      const { blob, fileName } = await api.downloadFlightDocDocx(payload);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('File DOCX berhasil diunduh!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengunduh DOCX', 'error');
    } finally {
      setDownloadingDocx(false);
    }
  };

  const handleResetToNewForm = () => {
    formSession.clearSession();
    setTglId('');
    setJamUtc('');
    setFlightNumber('');
    setRouteFrom('');
    setShiftLeader('');
    setForecaster('');
    setTafBarat('');
    setTafTimur('');
    setMetarBarat('');
    setMetarTimur('');
    setSigmet('');
    setMissingInfo({ taf: [], metar: [] });
    setAssets([]);
    setIsEditMode(false);
    setDocCreatedAt(null);
    setIsEditLocked(false);
    setHasFetchedData(false);
    setIsCustomJam(false);
  };

  const assetOkCount = assets.filter((a) => a.status === 'ok').length;

  return (
    <main className="w-full px-3 sm:px-4 mt-4 mb-16 animate-fade-in-up">
      {/* Floating / Sticky Header Banner */}
      <div className="sticky top-2 z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-[#E6E7E8] shadow-md p-5 mb-6 overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#182168] via-[#4D99D3] to-[#60A945]"></div>
        <SupergraphicPattern position="bottom-right" size="sm" variant="light" opacity={0.04} />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#182168]/10 text-[#182168] text-xs font-display font-bold uppercase tracking-wide mb-1.5">
              <i className="fas fa-plane-departure"></i> Aviation Weather Briefing
            </div>
            <h1 className="font-display text-xl font-semibold text-[#182168]">
              Flight Document Generator
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isDateTimeSelected
                ? `${tglId} • ${jamUtc}.00 UTC ${isEditMode ? (isEditLocked ? '• TERKUNCI (>1 JAM)' : `• MODE EDIT (Sisa ${remainingMinutes ?? 0} mnt)`) : '• DOKUMEN BARU'}`
                : 'Pilih Tanggal dan Jam UTC terlebih dahulu untuk mengisi form.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || isFormDisabled}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-[#F5F7FA] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <i className={`fas ${saving ? 'fa-spinner fa-spin' : 'fa-save'} text-[#4D99D3]`}></i>
              Simpan
            </button>
            <button
              type="button"
              onClick={() => {
                setDirectPdfDoc(null);
                setIsPreviewOpen(true);
              }}
              disabled={!isDateTimeSelected || !hasFetchedData}
              title={!hasFetchedData ? 'Klik Get Data terlebih dahulu' : 'Preview Puppeteer'}
              className="px-4 py-2.5 rounded-xl bg-[#4D99D3] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm"
            >
              <i className="fas fa-eye"></i>
              Preview Puppeteer
            </button>
            <button
              type="button"
              onClick={handleGenerateAndPrint}
              disabled={generatingPdf || !isDateTimeSelected || !hasFetchedData}
              title={!hasFetchedData ? 'Klik Get Data terlebih dahulu' : isEditLocked ? 'Cetak / Generate PDF' : 'Simpan dokumen lalu generate PDF'}
              className="px-4 py-2.5 rounded-xl bg-[#60A945] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm"
            >
              <i className={`fas ${generatingPdf ? 'fa-spinner fa-spin' : 'fa-print'}`}></i>
              {generatingPdf ? 'Generating...' : 'Cetak / Generate PDF'}
            </button>
            <button
              type="button"
              onClick={handleDownloadDocx}
              disabled={downloadingDocx || !isDateTimeSelected || !hasFetchedData}
              title={!hasFetchedData ? 'Klik Get Data terlebih dahulu' : isEditLocked ? 'Download versi Word (.docx)' : 'Simpan dokumen lalu download versi Word (.docx)'}
              className="px-4 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm"
            >
              <i className={`fas ${downloadingDocx ? 'fa-spinner fa-spin' : 'fa-file-word'}`}></i>
              {downloadingDocx ? 'Generating...' : 'Download DOCX'}
            </button>
          </div>
        </div>
      </div>

      <SessionBanner
        restoredAt={formSession.restoredAt}
        label={isDateTimeSelected ? `${tglId} · ${jamUtc} UTC` : ''}
        onReset={handleResetToNewForm}
      />
      <EditPresenceBanner presence={presence} onReload={() => loadRecallForDateTime(tglId, jamUtc)} />

      {/* Status Banner: Belum pilih tanggal/jam atau Mode Edit / Lock */}
      {!isDateTimeSelected && (
        <div className="mb-6 px-5 py-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs font-bold text-[#182168] flex items-center gap-3">
          <i className="fas fa-info-circle text-[#4D99D3] text-base"></i>
          <span>Silakan pilih <strong>Tanggal</strong> dan <strong>Jam (UTC)</strong> pada bagian 1 untuk mengaktifkan dan mengisi form Flight Document.</span>
        </div>
      )}

      {isDateTimeSelected && isEditMode && (
        <div
          className={`mb-6 px-5 py-3.5 rounded-2xl border text-xs font-bold flex flex-wrap items-center justify-between gap-3 ${
            isEditLocked
              ? 'bg-[#DD101A]/10 border-[#DD101A]/30 text-[#9b0b12]'
              : 'bg-[#FAC016]/20 border-[#FAC016]/50 text-[#6b4f00]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <i className={`fas ${isEditLocked ? 'fa-lock' : 'fa-edit'} text-base`}></i>
            <span>
              {isEditLocked
                ? 'Dokumen ini sudah melewati batas waktu edit (+1 jam sejak dibuat). Semua field dikunci (hanya dapat lihat/cetak PDF).'
                : hasIncompleteAssets
                ? `Mode Edit aktif (Sisa waktu edit: ${remainingMinutes ?? 0} menit). Asset belum OK semua — Anda masih dapat klik Get Data atau upload pengganti.`
                : `Mode Edit aktif (Sisa waktu edit: ${remainingMinutes ?? 0} menit). Semua asset sudah OK dan dikunci.`}
            </span>
          </div>
          <button
            type="button"
            onClick={handleResetToNewForm}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-bold hover:bg-[#F5F7FA]"
          >
            Keluar Mode Edit
          </button>
        </div>
      )}

      {/* Section 1 & 2: Waktu, Validitas & Info Penerbangan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5">
          <h2 className="font-display text-base font-semibold text-[#182168] mb-4 flex items-center gap-2">
            <i className="fas fa-clock text-[#4D99D3]"></i> 1. Tanggal, Jam UTC & Validitas
          </h2>

          <div className="space-y-4">
            <div>
              <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Tanggal</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={tglId}
                  onChange={(e) => {
                    const newDate = e.target.value;
                    setTglId(newDate);
                    if (!isCustomJam && jamUtc && !getHourSlotStatus(newDate, jamUtc).allowed) {
                      setJamUtc('');
                    }
                  }}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
                />
                <button
                  type="button"
                  onClick={handleSetNow}
                  className="px-4 py-2.5 rounded-xl bg-[#182168] text-white text-xs font-display font-bold hover:opacity-90 shrink-0 flex items-center gap-1.5 shadow-xs"
                  title="Set tanggal hari ini (UTC) & jam terdekat (±1 jam)"
                >
                  <i className="fas fa-clock"></i>
                  Sekarang
                </button>
              </div>
            </div>

            <div>
              <label className="font-display block text-xs font-semibold text-slate-600 mb-1.5">
                Jam (UTC) <span className="font-normal text-slate-500 normal-case">• Slot preset aktif dalam rentang ±1 jam</span>
              </label>
              <div className="grid grid-cols-5 gap-2">
                {UTC_HOURS.map((h) => {
                  const slot = getHourSlotStatus(tglId, h);
                  const isSelected = !isCustomJam && jamUtc === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      disabled={!slot.allowed}
                      onClick={() => {
                        setIsCustomJam(false);
                        setJamUtc(h);
                      }}
                      title={slot.label}
                      className={`py-2 px-1 rounded-xl text-xs font-display font-bold border transition flex flex-col items-center justify-center ${
                        isSelected
                          ? 'bg-[#182168] text-white border-[#182168] shadow-sm'
                          : slot.allowed
                          ? 'bg-[#F5F7FA] text-slate-700 border-[#E6E7E8] hover:bg-slate-100'
                          : 'bg-slate-100 text-slate-500 border-[#E6E7E8] opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <span>{h}.00</span>
                      {!slot.allowed && tglId && (
                        <span className="text-[11px] font-semibold leading-tight mt-0.5">
                          {slot.reason === 'expired' ? 'Lewat' : 'Belum'}
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={!tglId}
                  onClick={() => {
                    setIsCustomJam(true);
                    setJamUtc(`${customHour}:${customMinute}`);
                  }}
                  className={`py-2 px-1 rounded-xl text-xs font-display font-bold border transition flex flex-col items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed ${
                    isCustomJam
                      ? 'bg-[#4D99D3] text-white border-[#4D99D3] shadow-sm'
                      : 'bg-[#F5F7FA] text-slate-700 border-[#E6E7E8] hover:bg-slate-100'
                  }`}
                >
                  <span>Custom</span>
                  <span className="text-[11px] font-semibold leading-tight mt-0.5">Jam:Mnt</span>
                </button>
              </div>

              {isCustomJam && (
                <div className="mt-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-[#182168] uppercase mr-1">Jam Custom (UTC):</span>
                  <select
                    value={customHour}
                    onChange={(e) => {
                      const hh = e.target.value;
                      setCustomHour(hh);
                      setJamUtc(`${hh}:${customMinute}`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800"
                  >
                    {Array.from({ length: 24 }, (_, i) => pad2(i)).map((hh) => (
                      <option key={`ch-${hh}`} value={hh}>{hh}</option>
                    ))}
                  </select>
                  <span className="font-display font-bold text-slate-500">:</span>
                  <select
                    value={customMinute}
                    onChange={(e) => {
                      const mm = e.target.value;
                      setCustomMinute(mm);
                      setJamUtc(`${customHour}:${mm}`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800"
                  >
                    {Array.from({ length: 60 }, (_, i) => pad2(i)).map((mm) => (
                      <option key={`cm-${mm}`} value={mm}>{mm}</option>
                    ))}
                  </select>
                  <span className="text-[11px] font-bold text-[#1A499A]">UTC</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="font-display block text-xs font-semibold text-slate-600 mb-1">
                  Valid For Departure (+3 Jam)
                </label>
                <input
                  type="text"
                  value={validity.validDeparture}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-[#E6E7E8] text-xs font-bold text-slate-500 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="font-display block text-xs font-semibold text-slate-600 mb-1">
                  For Arrival (+1 s/d +4 Jam)
                </label>
                <input
                  type="text"
                  value={validity.validArrival}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-[#E6E7E8] text-xs font-bold text-slate-500 cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </div>

        <div className={`lg:col-span-7 bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-6 ${isFormDisabled ? 'opacity-70' : ''}`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
              <i className="fas fa-route text-[#60A945]"></i> 2. Flight Number, Route & Petugas
            </h2>
            <button
              type="button"
              disabled={isFormDisabled}
              onClick={() => {
                setFlightNumber(adminDefaults.default_flight_number || '');
                setRouteFrom(adminDefaults.default_route_from || '');
                showToast('Dikembalikan ke default Admin', 'info');
              }}
              className="text-[11px] font-bold text-[#4D99D3] hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Reset ke Default Admin
            </button>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Flight Number</label>
              <textarea
                rows={2}
                value={flightNumber}
                disabled={isFormDisabled}
                onChange={(e) => setFlightNumber(e.target.value)}
                placeholder="JT 691, ID 6549, ..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Route From</label>
              <input
                type="text"
                value={routeFrom}
                disabled={isFormDisabled}
                onChange={(e) => setRouteFrom(e.target.value)}
                placeholder="KOE TO SUB/CGK/DPS/..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Shift Leader On Duty</label>
                <select
                  value={shiftLeader}
                  disabled={isFormDisabled}
                  onChange={(e) => setShiftLeader(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#4D99D3] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                >
                  <option value="">-- Pilih Shift Leader --</option>
                  {forecasters.map((fc) => (
                    <option key={`sl-${fc.id}`} value={fc.name}>{fc.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-display block text-xs font-semibold text-slate-600 mb-1">Forecaster On Duty</label>
                <select
                  value={forecaster}
                  disabled={isFormDisabled}
                  onChange={(e) => setForecaster(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#4D99D3] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                >
                  <option value="">-- Pilih Forecaster --</option>
                  {forecasters.map((fc) => (
                    <option key={`fc-${fc.id}`} value={fc.name}>{fc.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 3: TAF, METAR, SIGMET (Otomatis via tombol Get Data, field disabled) */}
      <div className={`bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-6 mb-6 ${!isDateTimeSelected ? 'opacity-70' : ''}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
              <i className="fas fa-cloud-sun-rain text-[#4D99D3]"></i> 3. Data TAF, METAR & SIGMET (Otomatis)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Klik <strong>Get Data</strong> untuk mengambil TAF, METAR, SIGMET, dan seluruh Asset secara otomatis. Field dikunci agar tidak diubah manual.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGetAllData}
            disabled={loadingAllData || isFormDisabled}
            className="px-5 py-2.5 rounded-xl bg-[#182168] text-white text-xs font-display font-bold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm shrink-0"
          >
            <i className={`fas ${loadingAllData ? 'fa-spinner fa-spin' : 'fa-cloud-download-alt'}`}></i>
            {loadingAllData ? 'Mengambil Semua Data...' : 'Get Data'}
          </button>
        </div>

        {(missingInfo.taf.length > 0 || missingInfo.metar.length > 0) && (
          <div className="mb-4 px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex flex-wrap gap-x-6 gap-y-1">
            {missingInfo.taf.length > 0 && (
              <span><strong>TAF Tidak Tersedia:</strong> {missingInfo.taf.join(', ')}</span>
            )}
            {missingInfo.metar.length > 0 && (
              <span><strong>METAR Tidak Tersedia:</strong> {missingInfo.metar.join(', ')}</span>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="font-display block text-xs font-semibold text-slate-600 mb-1">
              Aerodrome Forecast (TAF) Barat
            </label>
            <textarea
              rows={6}
              value={tafBarat}
              disabled
              placeholder="Otomatis terisi setelah klik Get Data..."
              className="w-full px-3 py-2 rounded-xl border border-[#E6E7E8] bg-slate-100 text-[11px] font-mono text-slate-600 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="font-display block text-xs font-semibold text-slate-600 mb-1">
              Aerodrome Forecast (TAF) Timur
            </label>
            <textarea
              rows={6}
              value={tafTimur}
              disabled
              placeholder="Otomatis terisi setelah klik Get Data..."
              className="w-full px-3 py-2 rounded-xl border border-[#E6E7E8] bg-slate-100 text-[11px] font-mono text-slate-600 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="font-display block text-xs font-semibold text-slate-600 mb-1">
              METAR Barat
            </label>
            <textarea
              rows={6}
              value={metarBarat}
              disabled
              placeholder="Otomatis terisi setelah klik Get Data..."
              className="w-full px-3 py-2 rounded-xl border border-[#E6E7E8] bg-slate-100 text-[11px] font-mono text-slate-600 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="font-display block text-xs font-semibold text-slate-600 mb-1">
              METAR Timur
            </label>
            <textarea
              rows={6}
              value={metarTimur}
              disabled
              placeholder="Otomatis terisi setelah klik Get Data..."
              className="w-full px-3 py-2 rounded-xl border border-[#E6E7E8] bg-slate-100 text-[11px] font-mono text-slate-600 cursor-not-allowed"
            />
          </div>
        </div>

        <div>
          <label className="font-display block text-xs font-semibold text-slate-600 mb-1">
            SIGMET
          </label>
          <textarea
            rows={5}
            value={sigmet}
            disabled
            placeholder="Otomatis terisi setelah klik Get Data..."
            className="w-full px-3 py-2 rounded-xl border border-[#E6E7E8] bg-slate-100 text-[11px] font-mono text-slate-600 cursor-not-allowed"
          />
        </div>
      </div>

      {/* Section 4: Asset Citra & Chart */}
      <div className={`bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-6 mb-6 ${!isDateTimeSelected ? 'opacity-70' : ''}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
              <i className="fas fa-images text-[#60A945]"></i> 4. Asset Citra & Chart ({assetOkCount}/{assets.length} Siap)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isDateTimeSelected
                ? `URL otomatis mengikuti konfigurasi Admin (${jamUtc}.00 UTC). Jika ada asset yang error, unggah gambar pengganti (maks 2MB).`
                : 'Pilih Tanggal dan Jam UTC terlebih dahulu.'}
            </p>
          </div>
        </div>

        {assets.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-[#E6E7E8] rounded-2xl">
            Pilih Tanggal & Jam UTC untuk memuat daftar Asset.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {assets.map((asset, idx) => {
              const canDropHere = asset.status === 'error' && canModifyAssets && isDateTimeSelected;
              const isDragOver = canDropHere && dragOverAssetKey === asset.key;
              return (
              <div
                key={asset.key || idx}
                onDragOver={(e) => {
                  if (!canDropHere) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (dragOverAssetKey !== asset.key) setDragOverAssetKey(asset.key);
                }}
                onDragLeave={(e) => {
                  if (!canDropHere) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (dragOverAssetKey === asset.key) setDragOverAssetKey('');
                }}
                onDrop={(e) => {
                  if (!canDropHere) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOverAssetKey('');
                  const file = e.dataTransfer?.files?.[0];
                  if (file) handleManualAssetUpload(idx, file);
                }}
                className={`rounded-2xl border p-3 flex flex-col gap-2 transition ${
                  isDragOver
                    ? 'border-2 border-dashed border-rose-500 bg-rose-50 shadow-sm'
                    : 'border-[#E6E7E8] bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-display font-bold text-[#182168] uppercase truncate">
                    {idx + 1}. {asset.label}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-display font-bold uppercase ${
                      asset.status === 'ok'
                        ? 'bg-[#8DC341]/20 text-[#3f7a2c]'
                        : asset.status === 'error'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {asset.status === 'ok' ? 'OK' : asset.status === 'error' ? 'Error' : 'Belum Fetch'}
                  </span>
                </div>

                <div
                  onClick={() => asset.cachedUrl && setZoomAsset(asset)}
                  className={`h-32 rounded-xl bg-white border flex items-center justify-center overflow-hidden ${
                    isDragOver
                      ? 'border-rose-400 bg-rose-50/60'
                      : 'border-[#E6E7E8]'
                  } ${asset.cachedUrl ? 'cursor-zoom-in hover:border-[#4D99D3]' : ''}`}
                >
                  {asset.cachedUrl ? (
                    <img src={asset.cachedUrl} alt={asset.label} className="max-h-full max-w-full object-contain" />
                  ) : (
                    <div className="text-center px-3">
                      <i className={`fas ${isDragOver ? 'fa-cloud-upload-alt text-rose-500 animate-bounce' : asset.status === 'error' ? 'fa-exclamation-circle text-rose-400' : 'fa-image text-slate-300'} text-xl mb-1`}></i>
                      <p className="text-xs text-slate-500">
                        {isDragOver
                          ? 'Lepaskan gambar di sini...'
                          : asset.status === 'error'
                          ? `${asset.error || 'Gagal memuat'}${canDropHere ? ' • Drag & drop gambar ke sini' : ''}`
                          : 'Klik "Get Data" untuk memuat'}
                      </p>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={asset.url}
                  disabled
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E7E8] bg-slate-100 text-xs font-mono text-slate-500 cursor-not-allowed"
                />

                {asset.status === 'error' && (
                  <div className="flex flex-col gap-1.5">
                    {asset.url && (
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-1.5 px-3 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-bold text-center transition flex items-center justify-center gap-1.5"
                      >
                        <i className="fas fa-external-link-alt"></i>
                        Kunjungi Situs Manual
                      </a>
                    )}
                    {canModifyAssets && isDateTimeSelected && (
                      <label className="font-display w-full py-1.5 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold text-center cursor-pointer transition flex items-center justify-center gap-1.5">
                        <i className={`fas ${uploadingAssetKey === asset.key ? 'fa-spinner fa-spin' : 'fa-upload'}`}></i>
                        {uploadingAssetKey === asset.key ? 'Mengunggah...' : 'Drop / Upload Pengganti (Max 2MB)'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/jpg,image/gif,image/webp"
                          className="hidden"
                          disabled={uploadingAssetKey === asset.key}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) handleManualAssetUpload(idx, file);
                          }}
                        />
                      </label>
                    )}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Saved Docs: Klik kartu langsung buka PDF, tombol Edit terpisah */}
      {recentDocs.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-semibold text-[#182168] flex items-center gap-2">
              <i className="fas fa-history text-slate-500"></i> Riwayat Flight Document Tersimpan
            </h2>
            <span className="text-[11px] text-slate-500">
              Klik dokumen untuk melihat PDF • Tekan Edit untuk mengubah (maks +1 jam)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentDocs.map((doc) => (
              <div
                key={doc.doc_key}
                onClick={() => {
                  setDirectPdfDoc({ docKey: doc.doc_key, tglId: doc.tgl_id, jamUtc: doc.jam_utc });
                  setIsPreviewOpen(true);
                }}
                className="px-3.5 py-3 rounded-2xl border border-[#E6E7E8] bg-[#F5F7FA] hover:bg-blue-50/70 hover:border-[#4D99D3] cursor-pointer transition flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-display font-bold text-[#182168] flex items-center gap-1.5">
                    <i className="fas fa-file-pdf text-rose-500"></i>
                    <span>{doc.tgl_id} • {String(doc.jam_utc || '').includes(':') ? doc.jam_utc : `${doc.jam_utc}.00`} UTC</span>
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {doc.forecaster || '-'} {doc.has_pdf ? '• PDF Ready' : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {doc.is_editable ? (
                    <button
                      type="button"
                      onClick={() => {
                        const isCustom = !UTC_HOURS.includes(doc.jam_utc);
                        setIsCustomJam(isCustom);
                        if (isCustom && String(doc.jam_utc).includes(':')) {
                          const [hh, mm] = String(doc.jam_utc).split(':');
                          setCustomHour(hh || '00');
                          setCustomMinute(mm || '00');
                        }
                        setTglId(doc.tgl_id);
                        setJamUtc(doc.jam_utc);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-display font-bold uppercase flex items-center gap-1"
                      title="Edit dokumen (Asset tidak dapat diubah)"
                    >
                      <i className="fas fa-edit"></i> Edit
                    </button>
                  ) : (
                    <span
                      className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-500 text-xs font-bold uppercase flex items-center gap-1 cursor-not-allowed"
                      title="Dokumen terkunci karena sudah lebih dari 1 jam"
                    >
                      <i className="fas fa-lock"></i> Terkunci
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Puppeteer / Direct PDF Modal */}
      <PreviewFlightDocModal
        isOpen={isPreviewOpen}
        onClose={() => {
          setIsPreviewOpen(false);
          setDirectPdfDoc(null);
        }}
        payload={buildPayload()}
        directPdfDoc={directPdfDoc}
        onBeforeDownload={ensureSaved}
      />

      {/* Lightbox Zoom Asset */}
      {zoomAsset && (
        <div
          onClick={() => setZoomAsset(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div className="bg-white rounded-2xl p-4 max-w-5xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-display font-bold text-[#182168] uppercase">{zoomAsset.label}</span>
              <button type="button" onClick={() => setZoomAsset(null)} className="text-slate-500 hover:text-slate-800">
                <i className="fas fa-times"></i>
              </button>
            </div>
            <img src={zoomAsset.cachedUrl} alt={zoomAsset.label} className="max-h-[78vh] object-contain" />
          </div>
        </div>
      )}
    </main>
  );
}
