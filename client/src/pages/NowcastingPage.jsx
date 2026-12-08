import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Zap,
  Save,
  Copy,
  Check,
  FileText,
  History,
  MapPin,
  Plus,
  Trash2,
  ClipboardPaste,
  Sparkles,
  Settings,
  Upload,
  Clock,
  X,
  CheckSquare,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import NowcastingMapSvg from '../components/nowcasting/NowcastingMapSvg';
import NowcastingResultModal from '../components/nowcasting/NowcastingInfographics';
import { allKabupaten } from '../utils/wilayahHelpers';
import {
  PERBAN_FENOMENA_OPTIONS,
  ZONA_WAKTU_OPTIONS,
  buildNowcastingTexts,
  groupsToSelectionSet,
  normalizeRegionName,
  parseNowcastingText,
  findAdjacentKecamatan,
} from '../utils/nowcastingHelpers';

const SAMPLE_NTT_EXAMPLE = {
  product_mode: 'UPDATE',
  wilayah: 'Nusa Tenggara Timur',
  tgl_id: '2026-12-07',
  jam_buat: '02:00',
  zona_waktu: 'WITA',
  fenomena: 'Angin Kencang',
  jam_berlaku: '02:10',
  jam_berakhir: '05:00',
  peringatan_json: [
    { kabupaten: 'Kabupaten Sumba Timur', kecamatan: ['Lewa Tidahu', 'Katala Hamu Lingu'] },
    { kabupaten: 'Kabupaten Sumba Barat', kecamatan: ['Loli', 'Wanokaka', 'Lamboya', 'Laboya Barat'] },
    { kabupaten: 'Kabupaten Manggarai Barat', kecamatan: ['Lembor Selatan'] },
    { kabupaten: 'Kabupaten Sumba Tengah', kecamatan: ['Katiku Tana Selatan'] },
    {
      kabupaten: 'Kabupaten Sumba Barat Daya',
      kecamatan: [
        'Wewewa Timur',
        'Wewewa Barat',
        'Wewewa Selatan',
        'Kodi Bangedo',
        'Kodi',
        'Kodi Utara',
        'Wewewa Tengah',
        'Kodi Balaghar',
      ],
    },
  ],
  meluas_json: [
    { kabupaten: 'Kabupaten Manggarai', kecamatan: ['Satar Mese', 'Satar Mese Barat'] },
    {
      kabupaten: 'Kabupaten Sumba Timur',
      kecamatan: [
        'Kota Waingapu',
        'Haharu',
        'Lewa',
        'Nggaha Ori Angu',
        'Tabundung',
        'Pinu Pahar',
        'Pandawai',
        'Karera',
        'Matawai La Pawu',
        'Kambera',
        'Kambata Mapambuhang',
        'Kanatang',
      ],
    },
    { kabupaten: 'Kabupaten Sumba Barat', kecamatan: ['Tana Righu', 'Kota Waikabubak'] },
    { kabupaten: 'Kabupaten Manggarai Barat', kecamatan: ['Lembor', 'Sano Nggoang'] },
    {
      kabupaten: 'Kabupaten Sumba Tengah',
      kecamatan: ['Katiku Tana', 'Umbu Ratu Nggay Barat', 'Mamboro', 'Umbu Ratu Nggay'],
    },
    { kabupaten: 'Kabupaten Sumba Barat Daya', kecamatan: ['Loura', 'Wewewa Utara', 'Kota Tambolaka'] },
  ],
  unit_organisasi: 'Prakirawan BMKG Nusa Tenggara Timur',
  laman_resmi: 'https://nowcasting.bmkg.go.id',
};

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getNowHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function addMinutesToHHMM(hhmm, minutesToAdd) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '03:00';
  const total = (h * 60 + m + minutesToAdd) % (24 * 60);
  const nh = String(Math.floor(total / 60)).padStart(2, '0');
  const nm = String(total % 60).padStart(2, '0');
  return `${nh}:${nm}`;
}

export default function NowcastingPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [viewMode, setViewMode] = useState('form'); // 'form' | 'archive'
  const [resultModalOpen, setResultModalOpen] = useState(
    searchParams.get('tab') === 'infographic'
  );
  const [editingId, setEditingId] = useState(null);
  const [productSettings, setProductSettings] = useState({});
  const [mapData, setMapData] = useState({ hasMap: false, meta: null, geojson: null, hierarchy: [] });
  const [archiveList, setArchiveList] = useState([]);
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);

  // Explicit controlled state for custom phenomenon input
  const [isCustomFenomena, setIsCustomFenomena] = useState(false);

  // Map brush & region picker state
  const [mapBrush, setMapBrush] = useState('peringatan');
  const [regionTab, setRegionTab] = useState('peringatan'); // 'peringatan' | 'meluas'
  const [selectedKab, setSelectedKab] = useState('');
  const [manualKec, setManualKec] = useState('');
  const [rejectedSuggestions, setRejectedSuggestions] = useState(() => new Set());

  // Paste modal
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const [form, setForm] = useState(() => {
    const nowTime = getNowHHMM();
    return {
      product_mode: 'BARU',
      wilayah: 'Nusa Tenggara Timur',
      tgl_id: getTodayIso(),
      jam_buat: nowTime,
      zona_waktu: 'WITA',
      fenomena: 'Hujan Lebat disertai Kilat/Petir dan Angin Kencang',
      jam_berlaku: nowTime,
      jam_berakhir: addMinutesToHHMM(nowTime, 180),
      peringatan_json: [],
      meluas_json: [],
      unit_organisasi: 'Prakirawan BMKG Nusa Tenggara Timur',
      laman_resmi: 'https://nowcasting.bmkg.go.id',
      forecaster: user?.nama || '',
      nip: user?.nip || '',
      verifikator: '',
    };
  });

  const loadInitialData = useCallback(async () => {
    try {
      const [cfgRes, mapRes, listRes] = await Promise.all([
        api.getDashboardProducts().catch(() => null),
        api.getNowcastingMapData().catch(() => ({ hasMap: false })),
        api.getNowcastingList().catch(() => ({ data: [] })),
      ]);

      const ncSettings = cfgRes?.productSettings?.nowcasting || {};
      setProductSettings(ncSettings);
      if (mapRes) {
        setMapData(mapRes);
        if (mapRes.hierarchy?.length > 0) {
          setSelectedKab((prev) => prev || mapRes.hierarchy[0].kabupaten);
        }
      }
      if (listRes?.data) setArchiveList(listRes.data);

      const idParam = searchParams.get('id');
      if (idParam) {
        const detail = await api.getNowcastingById(idParam).catch(() => null);
        if (detail?.data) {
          const d = detail.data;
          setEditingId(d.id);
          const loadedFen = d.fenomena || 'Hujan Lebat';
          setIsCustomFenomena(!PERBAN_FENOMENA_OPTIONS.includes(loadedFen));
          setForm({
            product_mode: d.product_mode || 'BARU',
            wilayah: d.wilayah || ncSettings.wilayahDefault || 'Nusa Tenggara Timur',
            tgl_id: d.tgl_id || getTodayIso(),
            jam_buat: d.jam_buat || '00:00',
            zona_waktu: d.zona_waktu || 'WITA',
            fenomena: loadedFen,
            jam_berlaku: d.jam_berlaku || '00:10',
            jam_berakhir: d.jam_berakhir || '03:00',
            peringatan_json: Array.isArray(d.peringatan_json) ? d.peringatan_json : [],
            meluas_json: Array.isArray(d.meluas_json) ? d.meluas_json : [],
            unit_organisasi: d.unit_organisasi || ncSettings.unitOrganisasi || 'Prakirawan BMKG Nusa Tenggara Timur',
            laman_resmi: d.laman_resmi || ncSettings.lamanResmi || 'https://nowcasting.bmkg.go.id',
            forecaster: d.forecaster || user?.nama || '',
            nip: d.nip || user?.nip || '',
            verifikator: d.verifikator || '',
          });
          if (searchParams.get('tab') === 'infographic') {
            setResultModalOpen(true);
          }
          return;
        }
      }

      setForm((prev) => ({
        ...prev,
        wilayah: ncSettings.wilayahDefault || prev.wilayah,
        unit_organisasi: ncSettings.unitOrganisasi || prev.unitOrganisasi,
        laman_resmi: ncSettings.lamanResmi || prev.lamanResmi,
        forecaster: prev.forecaster || user?.nama || '',
        nip: prev.nip || user?.nip || '',
      }));
    } catch {
      // ignore
    }
  }, [searchParams, user]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const { narrative_wa, narrative_plain } = useMemo(() => buildNowcastingTexts(form), [form]);
  const peringatanSet = useMemo(() => groupsToSelectionSet(form.peringatan_json), [form.peringatan_json]);
  const meluasSet = useMemo(() => groupsToSelectionSet(form.meluas_json), [form.meluas_json]);

  // Suggestions for Potensi Meluas based on spatial adjacency in SHP/GeoJSON
  const meluasSuggestions = useMemo(
    () =>
      findAdjacentKecamatan(
        mapData?.geojson,
        mapData?.meta,
        form.peringatan_json,
        form.meluas_json,
        rejectedSuggestions
      ),
    [mapData?.geojson, mapData?.meta, form.peringatan_json, form.meluas_json, rejectedSuggestions]
  );

  // Available Kabupaten list: from SHP if loaded, else fallback to NTT Kabupaten list
  const kabupatenOptions = useMemo(() => {
    if (mapData?.hierarchy?.length > 0) {
      return mapData.hierarchy;
    }
    return allKabupaten.map((k) => ({
      kabupaten: k.startsWith('Kabupaten') || k.startsWith('Kota') ? k : `Kabupaten ${k}`,
      kecamatan: [],
    }));
  }, [mapData?.hierarchy]);

  const activeKabEntry = useMemo(
    () => kabupatenOptions.find((k) => k.kabupaten === selectedKab) || kabupatenOptions[0] || null,
    [kabupatenOptions, selectedKab]
  );

  useEffect(() => {
    if (!selectedKab && kabupatenOptions.length > 0) {
      setSelectedKab(kabupatenOptions[0].kabupaten);
    }
  }, [selectedKab, kabupatenOptions]);

  const toggleKecamatan = useCallback((targetField, kabName, kecName, forceAdd = false) => {
    const otherField = targetField === 'peringatan_json' ? 'meluas_json' : 'peringatan_json';
    const normKab = normalizeRegionName(kabName);
    const normKec = normalizeRegionName(kecName);

    setForm((prev) => {
      const removeFrom = (groups) =>
        (groups || [])
          .map((g) => {
            if (normalizeRegionName(g.kabupaten) !== normKab) return g;
            return {
              ...g,
              kecamatan: g.kecamatan.filter((k) => normalizeRegionName(k) !== normKec),
            };
          })
          .filter((g) => g.kecamatan.length > 0);

      const currentGroups = prev[targetField] || [];
      const existingKab = currentGroups.find((g) => normalizeRegionName(g.kabupaten) === normKab);
      const alreadyExists = existingKab?.kecamatan.some((k) => normalizeRegionName(k) === normKec);

      if (forceAdd && alreadyExists) return prev;

      let nextTarget;
      if (alreadyExists && !forceAdd) {
        nextTarget = removeFrom(currentGroups);
      } else if (existingKab) {
        nextTarget = currentGroups.map((g) =>
          normalizeRegionName(g.kabupaten) === normKab
            ? { ...g, kecamatan: [...g.kecamatan, kecName] }
            : g
        );
      } else {
        nextTarget = [...currentGroups, { kabupaten: kabName, kecamatan: [kecName] }];
      }

      return {
        ...prev,
        [targetField]: nextTarget,
        [otherField]: alreadyExists && !forceAdd ? prev[otherField] : removeFrom(prev[otherField]),
      };
    });
  }, []);

  const handleToggleAllKabKec = (targetField, kabEntry) => {
    if (!kabEntry || !kabEntry.kecamatan?.length) return;
    const setToCheck = targetField === 'peringatan_json' ? peringatanSet : meluasSet;
    const normKab = normalizeRegionName(kabEntry.kabupaten);
    const allChecked = kabEntry.kecamatan.every((kec) =>
      setToCheck.has(`${normKab}||${normalizeRegionName(kec)}`)
    );

    if (allChecked) {
      setForm((prev) => ({
        ...prev,
        [targetField]: (prev[targetField] || []).filter(
          (g) => normalizeRegionName(g.kabupaten) !== normKab
        ),
      }));
    } else {
      for (const kec of kabEntry.kecamatan) {
        toggleKecamatan(targetField, kabEntry.kabupaten, kec, true);
      }
    }
  };

  const handleMapFeatureClick = useCallback(
    (kab, kec) => {
      if (!kab || !kec) return;
      const targetField = mapBrush === 'peringatan' ? 'peringatan_json' : 'meluas_json';
      toggleKecamatan(targetField, kab, kec);
    },
    [mapBrush, toggleKecamatan]
  );

  const handleAddManualKec = (e) => {
    e.preventDefault();
    const kabName = activeKabEntry?.kabupaten || selectedKab;
    if (!kabName || !manualKec.trim()) return;
    const targetField = regionTab === 'peringatan' ? 'peringatan_json' : 'meluas_json';
    const kecs = manualKec
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const k of kecs) {
      toggleKecamatan(targetField, kabName, k, true);
    }
    setManualKec('');
  };

  const handleAcceptSuggestion = (sug) => {
    toggleKecamatan('meluas_json', sug.kabupaten, sug.kecamatan, true);
  };

  const handleAcceptAllSuggestions = () => {
    for (const sug of meluasSuggestions) {
      toggleKecamatan('meluas_json', sug.kabupaten, sug.kecamatan, true);
    }
    showToast(`${meluasSuggestions.length} kecamatan ditambahkan ke Potensi Meluas`, 'success');
  };

  const handleRejectSuggestion = (sugKey) => {
    setRejectedSuggestions((prev) => {
      const next = new Set(prev);
      next.add(sugKey);
      return next;
    });
  };

  const handleSetNowTime = () => {
    const nowTime = getNowHHMM();
    setForm((p) => ({
      ...p,
      jam_buat: nowTime,
      jam_berlaku: nowTime,
    }));
  };

  const handleQuickDuration = (minutes) => {
    const base = form.jam_berlaku || form.jam_buat || getNowHHMM();
    setForm((p) => ({
      ...p,
      jam_berakhir: addMinutesToHHMM(base, minutes),
    }));
  };

  const handleUploadMapInline = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await api.uploadNowcastingMap(file);
      const mapRes = await api.getNowcastingMapData();
      setMapData(mapRes);
      if (mapRes.hierarchy?.length > 0) {
        setSelectedKab(mapRes.hierarchy[0].kabupaten);
      }
      showToast('Peta SHP/GeoJSON berhasil dimuat!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah peta', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleCopy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast('Teks berhasil disalin ke clipboard!', 'success');
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast('Gagal menyalin teks', 'error');
    }
  };

  const handleSaveAndShowInfographic = async () => {
    if (!form.fenomena?.trim()) {
      showToast('Kondisi cuaca ekstrem wajib diisi', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        narrative_wa,
        narrative_plain,
      };
      let res;
      if (editingId) {
        res = await api.updateNowcasting(editingId, payload);
        showToast('Data Nowcasting diperbarui & disimpan ke Arsip!', 'success');
      } else {
        res = await api.saveNowcasting(payload);
        setEditingId(res.data?.id || null);
        showToast('Data Nowcasting disimpan ke Arsip!', 'success');
      }
      const listRes = await api.getNowcastingList().catch(() => ({ data: [] }));
      if (listRes?.data) setArchiveList(listRes.data);
      setResultModalOpen(true);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan data Nowcasting', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSample = () => {
    setEditingId(null);
    setIsCustomFenomena(!PERBAN_FENOMENA_OPTIONS.includes(SAMPLE_NTT_EXAMPLE.fenomena));
    setRejectedSuggestions(new Set());
    setForm((prev) => ({
      ...prev,
      ...SAMPLE_NTT_EXAMPLE,
    }));
    showToast('Contoh data Nowcasting NTT dimuat!', 'info');
  };

  const handleApplyPaste = () => {
    const parsed = parseNowcastingText(pasteText);
    if (parsed.fenomena) {
      setIsCustomFenomena(!PERBAN_FENOMENA_OPTIONS.includes(parsed.fenomena));
    }
    setForm((prev) => ({
      ...prev,
      ...parsed,
    }));
    setPasteModalOpen(false);
    setPasteText('');
    showToast('Teks Nowcasting berhasil di-parse ke dalam form!', 'success');
  };

  const handleLoadFromArchive = (row, openModal = false) => {
    setEditingId(row.id);
    const fen = row.fenomena || 'Hujan Lebat';
    setIsCustomFenomena(!PERBAN_FENOMENA_OPTIONS.includes(fen));
    setRejectedSuggestions(new Set());
    setForm({
      product_mode: row.product_mode || 'BARU',
      wilayah: row.wilayah || 'Nusa Tenggara Timur',
      tgl_id: row.tgl_id || getTodayIso(),
      jam_buat: row.jam_buat || '00:00',
      zona_waktu: row.zona_waktu || 'WITA',
      fenomena: fen,
      jam_berlaku: row.jam_berlaku || '00:10',
      jam_berakhir: row.jam_berakhir || '03:00',
      peringatan_json: Array.isArray(row.peringatan_json) ? row.peringatan_json : [],
      meluas_json: Array.isArray(row.meluas_json) ? row.meluas_json : [],
      unit_organisasi: row.unit_organisasi || 'Prakirawan BMKG Nusa Tenggara Timur',
      laman_resmi: row.laman_resmi || 'https://nowcasting.bmkg.go.id',
      forecaster: row.forecaster || '',
      nip: row.nip || '',
      verifikator: row.verifikator || '',
    });
    setViewMode('form');
    if (openModal) {
      setResultModalOpen(true);
    } else {
      showToast(`Data arsip #${row.id} dimuat ke form`, 'info');
    }
  };

  const handleDeleteArchive = async (id) => {
    try {
      await api.deleteNowcasting(id);
      setArchiveList((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) setEditingId(null);
      showToast('Arsip Nowcasting dihapus', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menghapus arsip', 'error');
    }
  };

  const activeGroups = regionTab === 'peringatan' ? form.peringatan_json : form.meluas_json;
  const activeFieldKey = regionTab === 'peringatan' ? 'peringatan_json' : 'meluas_json';
  const activeSet = regionTab === 'peringatan' ? peringatanSet : meluasSet;

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-4 space-y-4 max-w-[1600px] mx-auto">
      {/* Top Header & Actions */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F36821] to-[#FAC016] text-white flex items-center justify-center shadow-sm shrink-0">
            <Zap size={22} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-black text-[#182168] tracking-tight">
                Form Nowcasting
              </h1>
              <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                PERBAN BMKG NO. 9 / 2022
              </span>
              {editingId && (
                <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-blue-100 text-blue-800">
                  Editing #{editingId}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Selesaikan form untuk menyimpan ke Arsip dan menghasilkan Infografis 2 Slide + Teks Siap Copy
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'form' ? 'archive' : 'form')}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
              viewMode === 'archive'
                ? 'bg-[#182168] text-white border-[#182168]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {viewMode === 'archive' ? <FileText size={14} /> : <History size={14} />}
            {viewMode === 'archive' ? 'Kembali ke Form' : `Arsip (${archiveList.length})`}
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Sparkles size={14} className="text-[#F36821]" /> Contoh NTT
          </button>
          <button
            type="button"
            onClick={() => setPasteModalOpen(true)}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <ClipboardPaste size={14} className="text-[#1A499A]" /> Paste Teks WA
          </button>
          <Link
            to="/admin/dashboard-products"
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
            title="Pengaturan Wilayah, Unit, Laman Resmi & Peta SHP"
          >
            <Settings size={14} /> Setting
          </Link>
          <button
            type="button"
            onClick={handleSaveAndShowInfographic}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
          >
            <Save size={14} />
            {saving ? 'Menyimpan...' : editingId ? 'Update & Buat Infografis' : 'Simpan & Buat Infografis'}
          </button>
        </div>
      </div>

      {/* MAIN VIEW: FORM NOWCASTING */}
      {viewMode === 'form' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEFT: FORM INPUTS */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-xs font-black text-[#182168] uppercase tracking-wider">
                  Parameter Produk
                </h2>
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  {['BARU', 'UPDATE'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, product_mode: mode }))}
                      className={`px-3 py-1 rounded-lg text-[11px] font-black transition ${
                        form.product_mode === mode
                          ? mode === 'UPDATE'
                            ? 'bg-[#F36821] text-white shadow-xs'
                            : 'bg-[#1A499A] text-white shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Info Wilayah, Unit & Laman dari Setting */}
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="space-y-0.5 text-slate-600">
                  <div>
                    <span className="font-bold text-[#182168]">Wilayah:</span> {form.wilayah} &bull;{' '}
                    <span className="font-bold text-[#182168]">Unit:</span> {form.unit_organisasi}
                  </div>
                  <div className="text-[10px] text-slate-400">{form.laman_resmi}</div>
                </div>
                <Link
                  to="/admin/dashboard-products"
                  className="text-[10px] font-bold text-[#1A499A] hover:underline flex items-center gap-1"
                >
                  <Settings size={11} /> Ubah di Setting
                </Link>
              </div>

              {/* Tanggal & Zona Waktu & Jam Buat (with Sekarang button) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    (*2) Tanggal Kejadian
                  </label>
                  <input
                    type="date"
                    value={form.tgl_id || ''}
                    onChange={(e) => setForm((p) => ({ ...p, tgl_id: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:border-[#1A499A] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    (*3) Jam Buat
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="time"
                      value={form.jam_buat || ''}
                      onChange={(e) => setForm((p) => ({ ...p, jam_buat: e.target.value }))}
                      className="flex-1 px-2.5 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={handleSetNowTime}
                      className="px-2.5 py-2 rounded-xl bg-[#1A499A]/10 hover:bg-[#1A499A]/20 text-[#1A499A] text-[10px] font-black flex items-center gap-1 shrink-0"
                      title="Set ke jam sekarang"
                    >
                      <Clock size={12} /> Sekarang
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Zona Waktu
                  </label>
                  <select
                    value={form.zona_waktu || 'WITA'}
                    onChange={(e) => setForm((p) => ({ ...p, zona_waktu: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {ZONA_WAKTU_OPTIONS.map((z) => (
                      <option key={z} value={z}>{z}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Jam Berlaku & Jam Berakhir (+30m, +1j, +3j) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    (*5) Jam Berlaku
                  </label>
                  <input
                    type="time"
                    value={form.jam_berlaku || ''}
                    onChange={(e) => setForm((p) => ({ ...p, jam_berlaku: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    (*8) Jam Berakhir
                  </label>
                  <div className="flex gap-1.5 items-center">
                    <input
                      type="time"
                      value={form.jam_berakhir || ''}
                      onChange={(e) => setForm((p) => ({ ...p, jam_berakhir: e.target.value }))}
                      className="flex-1 px-2.5 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    {[
                      { label: '+30m', mins: 30 },
                      { label: '+1j', mins: 60 },
                      { label: '+3j', mins: 180 },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => handleQuickDuration(btn.mins)}
                        className="px-2 py-2 rounded-lg bg-slate-100 hover:bg-[#182168] hover:text-white text-slate-700 text-[10px] font-black transition shrink-0"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* (*4) Kondisi Cuaca Ekstrem (fixed controlled input) */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  (*4) Kondisi Cuaca Ekstrem
                </label>
                <select
                  value={isCustomFenomena ? '__custom__' : (form.fenomena || PERBAN_FENOMENA_OPTIONS[0])}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      setIsCustomFenomena(true);
                      setForm((p) => ({
                        ...p,
                        fenomena: PERBAN_FENOMENA_OPTIONS.includes(p.fenomena) ? '' : (p.fenomena || ''),
                      }));
                    } else {
                      setIsCustomFenomena(false);
                      setForm((p) => ({ ...p, fenomena: val }));
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {PERBAN_FENOMENA_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                  <option value="__custom__">Lainnya (Ketik Manual)...</option>
                </select>
                {isCustomFenomena && (
                  <input
                    type="text"
                    value={form.fenomena || ''}
                    onChange={(e) => setForm((p) => ({ ...p, fenomena: e.target.value }))}
                    placeholder="Ketik kondisi cuaca ekstrem lainnya..."
                    autoFocus
                    className="mt-2 w-full px-3 py-2 text-xs font-bold bg-white border border-[#1A499A] rounded-xl outline-none"
                  />
                )}
              </div>
            </div>

            {/* WILAYAH KABUPATEN -> CHECKBOX KECAMATAN (*6 & *7) */}
            <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRegionTab('peringatan')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border transition ${
                      regionTab === 'peringatan'
                        ? 'bg-[#FF9900] text-white border-[#FF9900]'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-white/90" />
                    (*6) Peringatan Dini ({peringatanSet.size})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegionTab('meluas')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border transition ${
                      regionTab === 'meluas'
                        ? 'bg-[#EAB308] text-slate-900 border-[#EAB308]'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-900/70" />
                    (*7) Potensi Meluas ({meluasSet.size})
                  </button>
                </div>

                {activeGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, [activeFieldKey]: [] }))}
                    className="text-[11px] font-bold text-red-600 hover:underline"
                  >
                    Kosongkan
                  </button>
                )}
              </div>

              {/* Saran Potensi Meluas (berdasarkan kedekatan poligon peta SHP) */}
              {regionTab === 'meluas' && meluasSuggestions.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-amber-900 flex items-center gap-1.5">
                      <Sparkles size={13} className="text-amber-600" />
                      Saran Kecamatan Terdekat dari Peta ({meluasSuggestions.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAcceptAllSuggestions}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black transition"
                    >
                      Terima Semua
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {meluasSuggestions.map((sug) => (
                      <div
                        key={sug.key}
                        className="inline-flex items-center bg-white border border-amber-300 rounded-lg overflow-hidden text-[10px] font-bold shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleAcceptSuggestion(sug)}
                          className="px-2 py-1 text-slate-700 hover:bg-amber-100 transition flex items-center gap-1"
                          title={`Tambahkan ${sug.kecamatan} (${sug.kabupaten})`}
                        >
                          <Plus size={10} className="text-emerald-600" />
                          <span>{sug.kecamatan}</span>
                          <span className="text-slate-400 font-normal">({sug.kabupaten.replace(/^Kabupaten\s+/i, '')})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectSuggestion(sug.key)}
                          className="px-1.5 py-1 text-slate-400 hover:text-red-600 hover:bg-red-50 border-l border-amber-200 transition"
                          title="Tolak saran ini"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 1: Pilih Kabupaten/Kota terlebih dahulu */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase">
                    Pilih Kabupaten / Kota
                  </label>
                  {activeKabEntry?.kecamatan?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleToggleAllKabKec(activeFieldKey, activeKabEntry)}
                      className="text-[10px] font-bold text-[#1A499A] hover:underline flex items-center gap-1"
                    >
                      <CheckSquare size={11} /> Pilih / Hapus Semua Kec.
                    </button>
                  )}
                </div>
                <select
                  value={selectedKab || ''}
                  onChange={(e) => setSelectedKab(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {kabupatenOptions.map((item) => (
                    <option key={item.kabupaten} value={item.kabupaten}>
                      {item.kabupaten} {item.kecamatan?.length ? `(${item.kecamatan.length} Kec.)` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Checkbox Kecamatan untuk Kabupaten yang dipilih */}
              {activeKabEntry?.kecamatan?.length > 0 ? (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 max-h-48 overflow-y-auto">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {activeKabEntry.kecamatan.map((kec) => {
                      const key = `${normalizeRegionName(activeKabEntry.kabupaten)}||${normalizeRegionName(kec)}`;
                      const checked = activeSet.has(key);
                      const inOther =
                        regionTab === 'peringatan' ? meluasSet.has(key) : peringatanSet.has(key);

                      return (
                        <label
                          key={kec}
                          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                            checked
                              ? regionTab === 'peringatan'
                                ? 'bg-orange-50 border-[#FF9900] text-[#9a3412]'
                                : 'bg-yellow-50 border-amber-400 text-amber-900'
                              : inOther
                                ? 'bg-slate-100 border-slate-200 text-slate-400'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleKecamatan(activeFieldKey, activeKabEntry.kabupaten, kec)}
                            className="accent-[#1A499A] rounded"
                          />
                          <span className="truncate" title={kec}>
                            {kec}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAddManualKec} className="flex gap-2">
                  <input
                    type="text"
                    placeholder={`Ketik kecamatan di ${selectedKab || 'Kabupaten'} (pisahkan koma)`}
                    value={manualKec}
                    onChange={(e) => setManualKec(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-[#1A499A] text-white text-xs font-bold flex items-center gap-1 shrink-0"
                  >
                    <Plus size={13} /> Tambah
                  </button>
                </form>
              )}

              {/* Ringkasan Wilayah Terpilih */}
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 max-h-32 overflow-y-auto space-y-1">
                <div className="text-[10px] font-black text-slate-400 uppercase">
                  Terpilih ({regionTab === 'peringatan' ? 'Peringatan Dini' : 'Potensi Meluas'}):
                </div>
                {activeGroups.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">Belum ada kecamatan dipilih.</p>
                ) : (
                  activeGroups.map((g) => (
                    <div key={g.kabupaten} className="text-xs">
                      <span className="font-black text-[#182168]">{g.kabupaten}: </span>
                      <span className="text-slate-700">{g.kecamatan.join(', ')}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: INTERACTIVE MAP & LIVE PREVIEW TEKS */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-[#0b2246] rounded-2xl border border-[#1A499A] shadow-sm p-4 space-y-3 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin size={16} className="text-[#A4E20B]" />
                  <span className="text-xs font-black uppercase tracking-wider">
                    Peta Interaktif SHP / GeoJSON
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMapBrush('peringatan')}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition ${
                      mapBrush === 'peringatan' ? 'bg-[#FF9900] text-white' : 'bg-white/10 text-white/75'
                    }`}
                  >
                    Klik = Peringatan Dini
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapBrush('meluas')}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition ${
                      mapBrush === 'meluas' ? 'bg-[#FFFF00] text-slate-900' : 'bg-white/10 text-white/75'
                    }`}
                  >
                    Klik = Potensi Meluas
                  </button>
                  <label className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-bold cursor-pointer flex items-center gap-1">
                    <Upload size={11} />
                    <span>Upload SHP/GeoJSON</span>
                    <input
                      type="file"
                      accept=".zip,.shp,.geojson,.json"
                      onChange={handleUploadMapInline}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="w-full aspect-[710/670] bg-[#071a3a] rounded-xl overflow-hidden border border-white/15">
                <NowcastingMapSvg
                  geojson={mapData?.geojson}
                  meta={mapData?.meta}
                  peringatanSet={peringatanSet}
                  meluasSet={meluasSet}
                  interactive={true}
                  onFeatureClick={handleMapFeatureClick}
                />
              </div>
            </div>

            {/* Live Copyable WhatsApp Text */}
            <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#182168] uppercase tracking-wider">
                  Pratinjau Narasi Siap Copy
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('wa', narrative_wa)}
                    className="px-3 py-1.5 rounded-xl bg-[#60A945] hover:bg-[#4e8f37] text-white text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {copiedKey === 'wa' ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === 'wa' ? 'Tersalin!' : 'Copy WA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('plain', narrative_plain)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {copiedKey === 'plain' ? <Check size={13} /> : <Copy size={13} />}
                    Copy Polos
                  </button>
                </div>
              </div>
              <pre className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed max-h-56 overflow-y-auto">
                {narrative_wa}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* ARCHIVE LIST VIEW */}
      {viewMode === 'archive' && (
        <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <h2 className="text-xs font-black text-[#182168] uppercase tracking-wider">
              Arsip Produk Nowcasting
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              Terhubung ke Arsip Dashboard Utama
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[#182168]/70 uppercase font-black text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Tanggal & Jam</th>
                  <th className="py-2.5 px-4">Jenis</th>
                  <th className="py-2.5 px-4">Fenomena</th>
                  <th className="py-2.5 px-4">Wilayah</th>
                  <th className="py-2.5 px-4">Forecaster</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {archiveList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 italic">
                      Belum ada arsip Nowcasting tersimpan.
                    </td>
                  </tr>
                ) : (
                  archiveList.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-bold text-[#182168]">
                        {row.tgl_id} • {row.jam_berlaku}–{row.jam_berakhir} {row.zona_waktu}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            row.product_mode === 'UPDATE'
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {row.product_mode}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{row.fenomena}</td>
                      <td className="py-2.5 px-4 text-slate-600">{row.wilayah}</td>
                      <td className="py-2.5 px-4 text-slate-600">{row.forecaster || '-'}</td>
                      <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleLoadFromArchive(row, false)}
                          className="px-2.5 py-1 rounded-lg bg-[#1A499A] text-white text-[11px] font-bold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadFromArchive(row, true)}
                          className="px-2.5 py-1 rounded-lg bg-[#60A945] text-white text-[11px] font-bold"
                        >
                          Infografis & Teks
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteArchive(row.id)}
                          className="p-1 rounded-lg text-red-500 hover:bg-red-50 inline-flex align-middle"
                          title="Hapus"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* UNIFIED RESULT MODAL (1 CARD: SLIDE 1/2 + TEKS WA/POLOS + DOWNLOAD BOTH) */}
      <NowcastingResultModal
        isOpen={resultModalOpen}
        onClose={() => setResultModalOpen(false)}
        form={form}
        mapData={mapData}
        settings={productSettings}
      />

      {/* PASTE TEXT MODAL */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-xl border border-slate-200">
            <h3 className="text-sm font-black text-[#182168] uppercase">
              Paste Teks Peringatan Dini Nowcasting
            </h3>
            <p className="text-xs text-slate-500">
              Tempel teks WhatsApp / BMKG Nowcasting untuk mengisi form dan mewarnai peta secara otomatis.
            </p>
            <textarea
              rows={8}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="*UPDATE Peringatan Dini Cuaca Nusa Tenggara Timur* ..."
              className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-[#1A499A]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyPaste}
                className="px-4 py-2 rounded-xl bg-[#1A499A] text-white text-xs font-bold"
              >
                Terapkan ke Form
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
