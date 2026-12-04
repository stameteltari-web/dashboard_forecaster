import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api/client';
import PreviewFlightDocModal from '../components/modals/PreviewFlightDocModal';
import SupergraphicPattern from '../components/shared/SupergraphicPattern';

const UTC_HOURS = ['00', '03', '06', '21'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getTodayUtcDate() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}-${pad2(now.getUTCDate())}`;
}

function computeValidity(jamUtc) {
  const h = parseInt(jamUtc, 10);
  if (Number.isNaN(h)) return { validDeparture: '-', validArrival: '-' };
  return {
    validDeparture: `${pad2(h)}.00 UTC TO ${pad2((h + 3) % 24)}.00 UTC`,
    validArrival: `${pad2((h + 1) % 24)}.00 UTC TO ${pad2((h + 4) % 24)}.00 UTC`,
  };
}

function addDaysCompact(dateStr, days) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}`;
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

function buildAssetList(dateStr, jamUtc) {
  let sigwxDate = addDaysCompact(dateStr, 0);
  let sigwxHour = jamUtc;
  if (jamUtc === '03') {
    sigwxHour = '06';
  } else if (jamUtc === '21') {
    sigwxDate = addDaysCompact(dateStr, 1);
    sigwxHour = '00';
  }
  const bomOffset = (jamUtc === '03' || jamUtc === '06') ? 1 : 0;

  return [
    {
      key: 'himawari_eh',
      label: 'HIMAWARI-9 EH',
      url: 'https://inderaja.bmkg.go.id/IMAGE/HIMA/H08_EH_Indonesia.png',
      cachedUrl: '',
      status: 'pending',
    },
    {
      key: 'cloudtype_bmkg',
      label: 'CLOUDTYPE BMKG',
      url: 'https://inderaja.bmkg.go.id/IMAGE/HCAI/CLC/HCAI_CLC_Indonesia.png',
      cachedUrl: '',
      status: 'pending',
    },
    {
      key: 'sigwx_chart',
      label: 'SIGWX CHART',
      url: `https://web-aviation.bmkg.go.id/storage/photos/2/sigwx_${sigwxDate}${sigwxHour}00.jpeg`,
      cachedUrl: '',
      status: 'pending',
    },
    ...BOM_BASE_CHARTS.map((c) => {
      const code = `${c.prefix}${String(parseInt(c.digits, 10) + bomOffset).padStart(c.digits.length, '0')}`;
      return {
        key: c.key,
        label: c.label,
        url: `${c.baseUrl}${code}${c.ext}`,
        cachedUrl: '',
        status: 'pending',
      };
    }),
  ];
}

export default function FlightDocPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [tglId, setTglId] = useState(getTodayUtcDate);
  const [jamUtc, setJamUtc] = useState('00');
  const [flightNumber, setFlightNumber] = useState('');
  const [routeFrom, setRouteFrom] = useState('');
  const [shiftLeader, setShiftLeader] = useState('');
  const [forecaster, setForecaster] = useState('');
  const [forecasters, setForecasters] = useState([]);
  const [adminDefaults, setAdminDefaults] = useState({ default_flight_number: '', default_route_from: '' });

  const [tafBarat, setTafBarat] = useState('');
  const [tafTimur, setTafTimur] = useState('');
  const [metarBarat, setMetarBarat] = useState('');
  const [metarTimur, setMetarTimur] = useState('');
  const [sigmet, setSigmet] = useState('');
  const [missingInfo, setMissingInfo] = useState({ taf: [], metar: [] });
  const [assets, setAssets] = useState(() => buildAssetList(getTodayUtcDate(), '00'));
  const [recentDocs, setRecentDocs] = useState([]);

  const [loadingTafMetar, setLoadingTafMetar] = useState(false);
  const [loadingSigmet, setLoadingSigmet] = useState(false);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [zoomAsset, setZoomAsset] = useState(null);

  const validity = useMemo(() => computeValidity(jamUtc), [jamUtc]);

  const loadDefaultsAndRecall = useCallback(async (targetDate, targetJam) => {
    try {
      const defRes = await api.getFlightDocDefaults();
      const s = defRes.settings || {};
      setAdminDefaults(s);
      setForecasters(defRes.forecasters || []);
      setRecentDocs(defRes.recent || []);

      const recallRes = await api.recallFlightDoc(targetDate, targetJam);
      if (recallRes.exists && recallRes.data) {
        const d = recallRes.data;
        setFlightNumber(d.flightNumber || s.default_flight_number || '');
        setRouteFrom(d.routeFrom || s.default_route_from || '');
        setShiftLeader(d.shiftLeader || '');
        setForecaster(d.forecaster || user?.name || '');
        setTafBarat(d.tafBarat || '');
        setTafTimur(d.tafTimur || '');
        setMetarBarat(d.metarBarat || '');
        setMetarTimur(d.metarTimur || '');
        setSigmet(d.sigmet || '');
        setAssets(Array.isArray(d.assets) && d.assets.length > 0 ? d.assets : buildAssetList(targetDate, targetJam));
      } else {
        setFlightNumber(s.default_flight_number || '');
        setRouteFrom(s.default_route_from || '');
        if (!forecaster && user?.name) setForecaster(user.name);
        setTafBarat('');
        setTafTimur('');
        setMetarBarat('');
        setMetarTimur('');
        setSigmet('');
        setAssets(buildAssetList(targetDate, targetJam));
      }
    } catch (err) {
      showToast(err.message || 'Gagal memuat default Flight Document', 'error');
    }
  }, [user?.name]);

  useEffect(() => {
    loadDefaultsAndRecall(tglId, jamUtc);
  }, [tglId, jamUtc]);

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
  });

  const handleGetTafMetar = async () => {
    setLoadingTafMetar(true);
    try {
      const res = await api.fetchFlightTafMetar(tglId, jamUtc);
      setTafBarat(res.taf_barat || '');
      setTafTimur(res.taf_timur || '');
      setMetarBarat(res.metar_barat || '');
      setMetarTimur(res.metar_timur || '');
      setMissingInfo({
        taf: Array.isArray(res.taf_tidak_ada) ? res.taf_tidak_ada : [],
        metar: Array.isArray(res.metar_tidak_ada) ? res.metar_tidak_ada : [],
      });
      showToast('TAF & METAR berhasil diambil dari n8n', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengambil TAF & METAR', 'error');
    } finally {
      setLoadingTafMetar(false);
    }
  };

  const handleGetSigmet = async () => {
    setLoadingSigmet(true);
    try {
      const res = await api.fetchFlightSigmet(tglId, jamUtc);
      setSigmet(res.sigmet || '');
      showToast('SIGMET berhasil diambil dari n8n', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengambil SIGMET', 'error');
    } finally {
      setLoadingSigmet(false);
    }
  };

  const handleGetAssets = async () => {
    setLoadingAssets(true);
    try {
      const res = await api.fetchFlightAssets(tglId, jamUtc, assets);
      if (Array.isArray(res.assets)) {
        setAssets(res.assets);
        const okCount = res.assets.filter((a) => a.status === 'ok').length;
        showToast(`Asset diperiksa: ${okCount}/${res.assets.length} berhasil dimuat`, okCount === res.assets.length ? 'success' : 'warning');
      }
    } catch (err) {
      showToast(err.message || 'Gagal mengambil asset citra/chart', 'error');
    } finally {
      setLoadingAssets(false);
    }
  };

  const handleResetAssetUrls = () => {
    setAssets(buildAssetList(tglId, jamUtc));
    showToast('URL asset direset sesuai tanggal & jam UTC', 'info');
  };

  const handleAssetUrlChange = (idx, newUrl) => {
    setAssets((prev) => prev.map((item, i) => (i === idx ? { ...item, url: newUrl, cachedUrl: '', status: 'pending' } : item)));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.saveFlightDoc(buildPayload());
      showToast(res.message || 'Flight Document berhasil disimpan', 'success');
      const defRes = await api.getFlightDocDefaults();
      setRecentDocs(defRes.recent || []);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan Flight Document', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAndPrint = async () => {
    setGeneratingPdf(true);
    try {
      const payload = buildPayload();
      await api.saveFlightDoc(payload);
      const res = await api.generateFlightDocPdf(payload);
      if (res.status === 'success' && res.pdfUrl) {
        showToast('PDF berhasil di-generate!', 'success');
        window.open(res.pdfUrl, '_blank', 'noopener,noreferrer');
      } else {
        showToast(res.message || 'Gagal generate PDF', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Gagal generate PDF', 'error');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const assetOkCount = assets.filter((a) => a.status === 'ok').length;

  return (
    <main className="container mx-auto mt-6 mb-16 px-4 max-w-6xl animate-fade-in-up">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl border border-[#E6E7E8] shadow-sm p-6 mb-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#182168] via-[#4D99D3] to-[#60A945]"></div>
        <SupergraphicPattern position="bottom-right" size="sm" variant="light" opacity={0.04} />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#182168]/10 text-[#182168] text-[10px] font-black uppercase tracking-wider mb-2">
              <i className="fas fa-plane-departure"></i> Aviation Weather Briefing
            </div>
            <h1 className="text-xl font-black text-[#182168] uppercase tracking-tight">
              Flight Document Generator
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Self-QC langsung oleh Forecaster sebelum preview & cetak PDF (tanpa antrian QC Admin).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-50 flex items-center gap-2"
            >
              <i className={`fas ${saving ? 'fa-spinner fa-spin' : 'fa-save'} text-[#4D99D3]`}></i>
              Simpan
            </button>
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-[#4D99D3] text-white text-xs font-bold hover:opacity-90 flex items-center gap-2 shadow-sm"
            >
              <i className="fas fa-eye"></i>
              Preview Puppeteer
            </button>
            <button
              type="button"
              onClick={handleGenerateAndPrint}
              disabled={generatingPdf}
              className="px-4 py-2.5 rounded-xl bg-[#60A945] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-2 shadow-sm"
            >
              <i className={`fas ${generatingPdf ? 'fa-spinner fa-spin' : 'fa-print'}`}></i>
              {generatingPdf ? 'Generating...' : 'Cetak / Generate PDF'}
            </button>
          </div>
        </div>
      </div>

      {/* Section 1 & 2: Waktu, Validitas & Info Penerbangan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#E6E7E8] shadow-sm p-6">
          <h2 className="text-xs font-black text-[#182168] uppercase tracking-wider mb-4 flex items-center gap-2">
            <i className="fas fa-clock text-[#4D99D3]"></i> 1. Tanggal, Jam UTC & Validitas
          </h2>

          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Tanggal</label>
              <input
                type="date"
                value={tglId}
                onChange={(e) => setTglId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1.5">Jam (UTC)</label>
              <div className="grid grid-cols-4 gap-2">
                {UTC_HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setJamUtc(h)}
                    className={`py-2.5 rounded-xl text-xs font-black border transition ${
                      jamUtc === h
                        ? 'bg-[#182168] text-white border-[#182168] shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {h}.00 UTC
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  Valid For Departure (+3 Jam)
                </label>
                <input
                  type="text"
                  value={validity.validDeparture}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-500 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  For Arrival (+1 s/d +4 Jam)
                </label>
                <input
                  type="text"
                  value={validity.validArrival}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-500 cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#E6E7E8] shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs font-black text-[#182168] uppercase tracking-wider flex items-center gap-2">
              <i className="fas fa-route text-[#60A945]"></i> 2. Flight Number, Route & Petugas
            </h2>
            <button
              type="button"
              onClick={() => {
                setFlightNumber(adminDefaults.default_flight_number || '');
                setRouteFrom(adminDefaults.default_route_from || '');
                showToast('Dikembalikan ke default Admin', 'info');
              }}
              className="text-[11px] font-bold text-[#4D99D3] hover:underline"
            >
              Reset ke Default Admin
            </button>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Flight Number</label>
              <textarea
                rows={2}
                value={flightNumber}
                onChange={(e) => setFlightNumber(e.target.value)}
                placeholder="JT 691, ID 6549, ..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Route From</label>
              <input
                type="text"
                value={routeFrom}
                onChange={(e) => setRouteFrom(e.target.value)}
                placeholder="KOE TO SUB/CGK/DPS/..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Shift Leader On Duty</label>
                <select
                  value={shiftLeader}
                  onChange={(e) => setShiftLeader(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
                >
                  <option value="">-- Pilih Shift Leader --</option>
                  {forecasters.map((fc) => (
                    <option key={`sl-${fc.id}`} value={fc.name}>{fc.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Forecaster On Duty</label>
                <select
                  value={forecaster}
                  onChange={(e) => setForecaster(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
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

      {/* Section 3: TAF & METAR (Barat & Timur) + SIGMET dari n8n */}
      <div className="bg-white rounded-3xl border border-[#E6E7E8] shadow-sm p-6 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <h2 className="text-xs font-black text-[#182168] uppercase tracking-wider flex items-center gap-2">
            <i className="fas fa-cloud-sun-rain text-[#4D99D3]"></i> 3. Data TAF, METAR & SIGMET (n8n)
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleGetTafMetar}
              disabled={loadingTafMetar}
              className="px-4 py-2 rounded-xl bg-[#182168] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
            >
              <i className={`fas ${loadingTafMetar ? 'fa-spinner fa-spin' : 'fa-cloud-download-alt'}`}></i>
              {loadingTafMetar ? 'Mengambil...' : 'Get TAF & METAR'}
            </button>
            <button
              type="button"
              onClick={handleGetSigmet}
              disabled={loadingSigmet}
              className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
            >
              <i className={`fas ${loadingSigmet ? 'fa-spinner fa-spin' : 'fa-bolt'}`}></i>
              {loadingSigmet ? 'Mengambil...' : 'Get SIGMET'}
            </button>
          </div>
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
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Aerodrome Forecast (TAF) Barat
            </label>
            <textarea
              rows={6}
              value={tafBarat}
              onChange={(e) => setTafBarat(e.target.value)}
              placeholder="TAF WAAA ...&#10;TAF WADD ..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[11px] font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Aerodrome Forecast (TAF) Timur
            </label>
            <textarea
              rows={6}
              value={tafTimur}
              onChange={(e) => setTafTimur(e.target.value)}
              placeholder="TAF WATA ...&#10;TAF WATB ..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[11px] font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              METAR Barat
            </label>
            <textarea
              rows={6}
              value={metarBarat}
              onChange={(e) => setMetarBarat(e.target.value)}
              placeholder="METAR WAAA ...&#10;METAR WADD ..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[11px] font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              METAR Timur
            </label>
            <textarea
              rows={6}
              value={metarTimur}
              onChange={(e) => setMetarTimur(e.target.value)}
              placeholder="METAR WATA ...&#10;METAR WATB ..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[11px] font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
            SIGMET
          </label>
          <textarea
            rows={5}
            value={sigmet}
            onChange={(e) => setSigmet(e.target.value)}
            placeholder="WSID20 WIII ...&#10;WIIF SIGMET ..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[11px] font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]"
          />
        </div>
      </div>

      {/* Section 4: 13 Asset Citra & Chart */}
      <div className="bg-white rounded-3xl border border-[#E6E7E8] shadow-sm p-6 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xs font-black text-[#182168] uppercase tracking-wider flex items-center gap-2">
              <i className="fas fa-images text-[#60A945]"></i> 4. Asset Citra & Chart ({assetOkCount}/{assets.length} Siap)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              URL otomatis menyesuaikan tanggal & jam UTC ({jamUtc}.00 UTC). Klik gambar untuk memperbesar (self-QC).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleResetAssetUrls}
              className="px-3 py-2 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold hover:bg-slate-50"
            >
              Reset URL Otomatis
            </button>
            <button
              type="button"
              onClick={handleGetAssets}
              disabled={loadingAssets}
              className="px-4 py-2 rounded-xl bg-[#60A945] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
            >
              <i className={`fas ${loadingAssets ? 'fa-spinner fa-spin' : 'fa-download'}`}></i>
              {loadingAssets ? 'Mengunduh 13 Asset...' : 'Get Asset'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {assets.map((asset, idx) => (
            <div key={asset.key} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-[#182168] uppercase truncate">
                  {idx + 1}. {asset.label}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                    asset.status === 'ok'
                      ? 'bg-emerald-100 text-emerald-700'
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
                className={`h-32 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden ${
                  asset.cachedUrl ? 'cursor-zoom-in hover:border-[#4D99D3]' : ''
                }`}
              >
                {asset.cachedUrl ? (
                  <img src={asset.cachedUrl} alt={asset.label} className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-center px-3">
                    <i className={`fas ${asset.status === 'error' ? 'fa-exclamation-circle text-rose-400' : 'fa-image text-slate-300'} text-xl mb-1`}></i>
                    <p className="text-[10px] text-slate-400">
                      {asset.status === 'error' ? (asset.error || 'Gagal memuat') : 'Klik "Get Asset" untuk memuat'}
                    </p>
                  </div>
                )}
              </div>

              <input
                type="text"
                value={asset.url}
                onChange={(e) => handleAssetUrlChange(idx, e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[10px] font-mono text-slate-600 focus:outline-none focus:ring-1 focus:ring-[#4D99D3]"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Recent Saved Docs */}
      {recentDocs.length > 0 && (
        <div className="bg-white rounded-3xl border border-[#E6E7E8] shadow-sm p-6">
          <h2 className="text-xs font-black text-[#182168] uppercase tracking-wider mb-3 flex items-center gap-2">
            <i className="fas fa-history text-slate-400"></i> Riwayat Flight Document Tersimpan
          </h2>
          <div className="flex flex-wrap gap-2">
            {recentDocs.map((doc) => (
              <button
                key={doc.doc_key}
                type="button"
                onClick={() => {
                  setTglId(doc.tgl_id);
                  setJamUtc(doc.jam_utc);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-[#4D99D3] text-left transition"
              >
                <div className="text-[11px] font-black text-[#182168]">
                  {doc.tgl_id} • {doc.jam_utc}.00 UTC
                </div>
                <div className="text-[10px] text-slate-500">
                  {doc.forecaster || '-'} {doc.pdf_file_path ? '• PDF Ready' : ''}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Preview Puppeteer Modal */}
      <PreviewFlightDocModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        payload={buildPayload()}
      />

      {/* Lightbox Zoom Asset */}
      {zoomAsset && (
        <div
          onClick={() => setZoomAsset(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div className="bg-white rounded-2xl p-4 max-w-5xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-[#182168] uppercase">{zoomAsset.label}</span>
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
