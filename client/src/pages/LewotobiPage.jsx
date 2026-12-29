import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api from '@/api/client';
import ProductFormLayout from '@/components/shared/ProductFormLayout';
import { StatusModal } from '@/components/Modals';
import { useFormSession } from '@/hooks/useFormSession';
import { useEditPresence } from '@/hooks/useEditPresence';
import { useDataChange } from '@/hooks/useRealtime';
import { FormCard, Field, Button, Badge, SegmentedTabs, fieldClass } from '@/components/form';
import LewotobiMapComposer, { EMPTY_MAP, TAMPILAN, tampilanOf, urlToBaseImage } from '@/components/lewotobi/LewotobiMapComposer';
import { normalizeName } from '@/utils/geoProject';
import KecamatanPicker from '@/components/lewotobi/KecamatanPicker';
import LewotobiTextModal from '@/components/lewotobi/LewotobiTextModal';
import { resolveDefaultForecasterName } from '@/utils/forecasterDefault';
import {
  DURASI_OPTIONS, CUACA_CODES, normalizeJam, computeEnd, cuacaText, orderCuaca,
  buildNarasi, buildDampak, buildRekomendasi, groupByLevel,
} from '@/utils/lewotobiNarrative';

/**
 * Informasi Cuaca Kawasan G. Lewotobi Laki-Laki (2026-12-18).
 * Mode Normal (Template 1) / Cuaca Buruk PD (Template 2). Self QC: Simpan = QC PASS. PDF A4 1 halaman.
 */

const witaNow = () => new Date(Date.now() + 8 * 3600 * 1000);
const witaToday = () => witaNow().toISOString().slice(0, 10);
const witaHour = () => `${String(witaNow().getUTCHours()).padStart(2, '0')}.00`;

/** State peta tanpa gambar unggahan; bingkai mode Peta Upload mengikuti gambarnya, jadi ikut dikosongkan. */
const withoutBase = (m) => ({ base: null, tampilan: 'overlay', showMap: true, view: m?.showMap === false ? null : (m?.view ?? null) });

const EMPTY_INPUT = {
  kecNormal: [],
  kecPd: [],
  rincian: '',
  cuacaA: 'CB',
  cuacaB: 'BT',
  intensitas: '',
  levelMode: 'same', // 'same' = satu intensitas; 'perKec' = berbeda per kecamatan (input.intensitas = level yang sedang dipilih)
  kecLevel: {},
  petir: true,
  angin: true,
  arah: '',
  kecepatan: 'perlahan',
  dampak: [],
  dampakLokasiMode: 'same',
  dampakKecamatan: [],
  dampakRincian: '',
};

const LEVEL_STYLE = {
  WASPADA: { backgroundColor: '#FAC016', borderColor: '#FAC016', color: '#182168' },
  SIAGA: { backgroundColor: '#F36821', borderColor: '#F36821', color: '#FFFFFF' },
  AWAS: { backgroundColor: '#DD101A', borderColor: '#DD101A', color: '#FFFFFF' },
};
const NO_OPTIONS = [];

const tglDmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

export default function LewotobiPage() {
  const { forecasters, setLoading } = useApp();
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [opts, setOpts] = useState(null);
  const [optsError, setOptsError] = useState('');

  const [date, setDate] = useState(witaToday);
  const [jamMulai, setJamMulai] = useState(witaHour);
  const [jamDraft, setJamDraft] = useState(witaHour);
  const [durasiJam, setDurasiJam] = useState(3);
  const [forecaster, setForecaster] = useState('');
  const [mode, setMode] = useState('NORMAL');
  const [input, setInput] = useState(EMPTY_INPUT);
  const [narasiManual, setNarasiManual] = useState(null); // null = otomatis
  const [dampakManual, setDampakManual] = useState(null);
  const [rekManual, setRekManual] = useState(null);
  const [editId, setEditId] = useState(null);
  const [isLocked, setIsLocked] = useState(true);
  const [isDirty, setIsDirty] = useState(false);

  // Peta interaktif: state (disimpan di input.map) + layer bawah { src, w, h } (screenshot radar / satelit).
  const [mapState, setMapState] = useState(EMPTY_MAP);
  const [baseImg, setBaseImg] = useState(null);
  const [baseIsNew, setBaseIsNew] = useState(false);
  const composerRef = useRef(null);

  const [todayList, setTodayList] = useState([]);
  const [textOpen, setTextOpen] = useState(false);
  const [preview, setPreview] = useState({ open: false, loading: false, image: '' });
  const [saving, setSaving] = useState(false);
  const [savedModal, setSavedModal] = useState({ open: false, title: '', message: '' });

  const settings = opts?.settings;
  const ready = opts?.ready;

  // ─── Opsi form ─────────────────────────────────────────────────────
  useEffect(() => {
    api.getLewotobiOptions()
      .then((res) => setOpts(res))
      .catch((err) => setOptsError(err.message || 'Gagal memuat pilihan form'));
  }, []);

  useEffect(() => {
    if (!forecaster) {
      const name = resolveDefaultForecasterName(user, forecasters);
      if (name) setForecaster(name);
    }
  }, [user, forecasters, forecaster]);

  const refreshList = useCallback(async (tgl) => {
    if (!tgl) return;
    try {
      const res = await api.listLewotobi(tgl);
      setTodayList(res.items || []);
    } catch {
      setTodayList([]);
    }
  }, []);
  useEffect(() => { refreshList(date); }, [date, refreshList]);
  useDataChange(['produk'], () => refreshList(date));
  const presence = useEditPresence({
    form: 'lewotobi', kunci: `${date}_${jamMulai}`, label: `Tanggal ${tglDmy(date)}, ${jamMulai} WITA`, active: !isLocked,
  });

  const patch = (p) => { setInput((prev) => ({ ...prev, ...p })); setIsDirty(true); };

  // ─── Turunan ───────────────────────────────────────────────────────
  const end = computeEnd(date, jamMulai, durasiJam);
  const intensitasList = opts?.intensitas || NO_OPTIONS;
  const intensitasOpt = intensitasList.find((x) => x.id === input.intensitas);
  const perKec = mode === 'PD' && input.levelMode === 'perKec';
  const levelGroups = useMemo(
    () => (mode === 'PD' ? groupByLevel(input.kecPd, perKec ? input.kecLevel : {}, input.intensitas, intensitasList) : []),
    [mode, perKec, input.kecPd, input.kecLevel, input.intensitas, intensitasList],
  );
  const level = levelGroups[0]?.level || intensitasOpt?.level || ''; // tertinggi
  const kecamatan = mode === 'PD' ? input.kecPd : input.kecNormal;
  const radarArrow = (mapState.annotations || []).some((a) => a.type === 'arrow') ? 'panah' : '';
  const formData = useMemo(() => ({
    mode, tglId: date, jamMulai, durasiJam,
    input: {
      ...input,
      kecamatan: mode === 'PD' ? input.kecPd : input.kecNormal,
      cuacaText: cuacaText(input.cuacaA, input.cuacaB),
      // Terbitan memakai intensitas tertinggi; rincian per kecamatan hanya bila levelnya berbeda.
      intensitas: levelGroups[0]?.id || input.intensitas,
      kecamatanLevel: levelGroups.length > 1
        ? Object.fromEntries(levelGroups.flatMap((g) => g.kecamatan.map((k) => [k, g.level]))) : {},
      radarArrow,
    },
  }), [mode, date, jamMulai, durasiJam, input, radarArrow, levelGroups]);

  const narasiAuto = buildNarasi(formData, opts?.intensitas || []);
  const dampakAuto = buildDampak(formData);
  const rekAuto = buildRekomendasi(mode, settings, levelGroups.length ? levelGroups.map((g) => g.level) : [level].filter(Boolean));
  const narasi = narasiManual ?? narasiAuto;
  const dampak = mode === 'PD' ? (dampakManual ?? dampakAuto) : '';
  const rekomendasi = rekManual ?? rekAuto;

  // ─── Sesi form (tanpa gambar radar) ───────────────────────────────
  const formSession = useFormSession({
    formId: 'lewotobi',
    enabled: !isLocked,
    snapshot: { date, jamMulai, durasiJam, forecaster, mode, input, narasiManual, dampakManual, rekManual, editId, isDirty, mapState },
    onRestore: (d) => {
      if (d.date) setDate(d.date);
      if (d.jamMulai) { setJamMulai(d.jamMulai); setJamDraft(d.jamMulai); }
      if (d.durasiJam) setDurasiJam(d.durasiJam);
      if (d.forecaster) setForecaster(d.forecaster);
      if (d.mode) setMode(d.mode);
      if (d.input) setInput({ ...EMPTY_INPUT, ...d.input });
      setNarasiManual(d.narasiManual ?? null);
      setDampakManual(d.dampakManual ?? null);
      setRekManual(d.rekManual ?? null);
      setEditId(d.editId || null);
      // Gambar layer bawah tidak disimpan di sesi browser; posisinya tetap.
      // Gambar layer bawah tidak ikut draf, jadi tampilan kembali ke peta bawaan.
      if (d.mapState) setMapState({ ...EMPTY_MAP, ...d.mapState, ...withoutBase(d.mapState), fillOpacity: d.mapState.base ? 1 : (d.mapState.fillOpacity ?? 1) });
      setIsDirty(Boolean(d.isDirty));
      setIsLocked(false);
    },
    shouldRestore: () => !new URLSearchParams(location.search).get('id'),
  });

  const resetForm = useCallback((keepDate = false) => {
    if (!keepDate) { setDate(witaToday()); setJamMulai(witaHour()); setJamDraft(witaHour()); }
    setDurasiJam(3);
    setMode('NORMAL');
    setInput({ ...EMPTY_INPUT, kecNormal: settings?.normalDefault || [] });
    setNarasiManual(null);
    setDampakManual(null);
    setRekManual(null);
    setEditId(null);
    setMapState(EMPTY_MAP);
    setBaseImg(null);
    setBaseIsNew(false);
    setIsDirty(false);
  }, [settings]);

  // Kecamatan bawaan mode Normal setelah opsi dimuat.
  useEffect(() => {
    if (settings?.normalDefault && !editId) {
      setInput((prev) => (prev.kecNormal.length ? prev : { ...prev, kecNormal: settings.normalDefault }));
    }
  }, [settings, editId]);

  /** Isi form dari record server. asUpdate: salin untuk pemutakhiran (record baru, radar kosong). */
  const loadRecord = useCallback((item, { asUpdate = false } = {}) => {
    const inp = item.input || {};
    const kec = Array.isArray(inp.kecamatan) ? inp.kecamatan : [];
    setMode(item.mode === 'PD' ? 'PD' : 'NORMAL');
    setInput({
      ...EMPTY_INPUT,
      kecNormal: item.mode === 'PD' ? (settings?.normalDefault || []) : kec,
      kecPd: item.mode === 'PD' ? kec : [],
      rincian: inp.rincian || '',
      cuacaA: inp.cuacaA || '',
      cuacaB: inp.cuacaB || '',
      intensitas: inp.intensitas || '',
      levelMode: Object.keys(inp.kecamatanLevel || {}).length ? 'perKec' : 'same',
      kecLevel: inp.kecamatanLevel || {},
      petir: Boolean(inp.petir),
      angin: Boolean(inp.angin),
      arah: inp.arah || '',
      kecepatan: inp.kecepatan || 'perlahan',
      dampak: Array.isArray(inp.dampak) ? inp.dampak : [],
      dampakLokasiMode: inp.dampakLokasiMode === 'custom' ? 'custom' : 'same',
      dampakKecamatan: Array.isArray(inp.dampakKecamatan) ? inp.dampakKecamatan : [],
      dampakRincian: inp.dampakRincian || '',
    });
    setNarasiManual(inp.narasiManual ? item.narasi : null);
    setDampakManual(inp.dampakManual ? item.dampak : null);
    setRekManual(null);
    setBaseImg(null);
    setBaseIsNew(false);
    const savedMap = inp.map && typeof inp.map === 'object' ? inp.map : null;
    if (asUpdate) {
      // Pemutakhiran: posisi peta & penanda disalin, layer bawah wajib baru.
      setMapState(savedMap ? { ...EMPTY_MAP, ...savedMap, ...withoutBase(savedMap), fillOpacity: 1 } : EMPTY_MAP);
    } else if (savedMap) {
      setMapState({ ...EMPTY_MAP, ...savedMap });
      if (item.baseUrl) {
        urlToBaseImage(item.baseUrl)
          .then((img) => { setBaseImg(img); setBaseIsNew(false); })
          .catch(() => showToast('Layer bawah tersimpan tidak dapat dimuat; unggah ulang bila perlu.', 'error'));
      }
    } else if (item.radarUrl) {
      // Terbitan lama (sebelum peta interaktif): citra radar dijadikan layer bawah, peta disembunyikan.
      setMapState({ ...EMPTY_MAP, showMap: false });
      urlToBaseImage(item.radarUrl)
        .then((img) => { setBaseImg(img); setBaseIsNew(true); })
        .catch(() => {});
    } else {
      setMapState(EMPTY_MAP);
    }
    if (asUpdate) {
      setDate(item.tglBerakhir);
      setJamMulai(item.jamBerakhir);
      setJamDraft(item.jamBerakhir);
      setDurasiJam(item.durasiJam || 3);
      setEditId(null);
      setNarasiManual(null);
      setDampakManual(null);
    } else {
      setDate(item.tglId);
      setJamMulai(item.jamMulai);
      setJamDraft(item.jamMulai);
      setDurasiJam(item.durasiJam || 3);
      setForecaster(item.forecaster || '');
      setEditId(item.id);
    }
    setIsLocked(false);
    setIsDirty(asUpdate);
  }, [settings, showToast]);

  // ?id= dari Arsip dashboard → buka untuk edit.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id');
    if (!id || !opts?.ready) return;
    setLoading(true);
    api.getLewotobi(id)
      .then((res) => { loadRecord(res.item); showToast(`Membuka terbitan ${res.item.jamMulai}–${res.item.jamBerakhir} WITA untuk diedit`, 'info'); })
      .catch((err) => showToast(err.message || 'Gagal memuat data', 'error'))
      .finally(() => { setLoading(false); navigate('/lewotobi', { replace: true }); });
  }, [location.search, opts?.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Aksi ─────────────────────────────────────────────────────────
  const handleStartWork = () => {
    if (isLocked) {
      if (!input.kecNormal.length && settings?.normalDefault) patch({ kecNormal: settings.normalDefault });
      setIsLocked(false);
      return;
    }
    if (isDirty && !window.confirm('Mulai terbitan baru? Isian yang belum disimpan akan dikosongkan.')) return;
    formSession.clearSession();
    resetForm();
  };

  const handlePemutakhiran = async () => {
    try {
      const res = await api.getLatestLewotobi();
      if (!res.item) { showToast('Belum ada terbitan sebelumnya untuk disalin', 'info'); return; }
      if (isDirty && !window.confirm('Isian form akan diganti dengan salinan terbitan terakhir. Lanjutkan?')) return;
      loadRecord(res.item, { asUpdate: true });
      showToast(`Disalin dari terbitan ${tglDmy(res.item.tglId)} ${res.item.jamMulai}–${res.item.jamBerakhir}. Tempel citra radar/satelit terbaru bila ada.`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal memuat terbitan terakhir', 'error');
    }
  };

  /** Isi form dari teks yang ditempel. Waktu yang tidak disebut di teks mengikuti form. */
  const applyText = (r, { asli, baru }) => {
    const pd = r.mode === 'PD';
    setMode(r.mode);
    setInput((prev) => ({
      ...prev,
      ...r.input,
      ...(!pd && !r.input.kecNormal.length ? { kecNormal: settings?.normalDefault || [] } : {}),
    }));
    if (r.date) setDate(r.date);
    if (r.jamMulai) { setJamMulai(r.jamMulai); setJamDraft(r.jamMulai); }
    if (r.durasiJam) setDurasiJam(r.durasiJam);
    setNarasiManual(asli ? r.asli.narasi : null);
    setDampakManual(pd && r.asli.dampak && (asli || r.dampakAsli) ? r.asli.dampak : null);
    setRekManual(r.asli.rekomendasi.length && (asli || !r.rekBawaan) ? r.asli.rekomendasi : null);
    if (editId && baru) {
      // Citra dan penanda milik terbitan lama tidak ikut; posisi peta tetap.
      setEditId(null);
      setMapState((prev) => ({ ...EMPTY_MAP, view: withoutBase(prev).view }));
      setBaseImg(null);
      setBaseIsNew(false);
    }
    setIsLocked(false);
    setIsDirty(true);
    showToast('Form diisi dari teks. Periksa isian dan peta sebelum disimpan.', 'success');
  };

  const commitJam = () => {
    const j = normalizeJam(jamDraft);
    if (j) { setJamMulai(j); setJamDraft(j); setIsDirty(true); } else { setJamDraft(jamMulai); showToast('Jam harus berformat HH.MM, mis. 11.00', 'error'); }
  };

  /** Payload simpan/preview. Gambar PDF = ekspor peta interaktif (layer bawah + peta + penanda). */
  const buildPayload = async () => {
    if (!composerRef.current?.isReady()) throw new Error('Peta belum selesai dimuat. Coba lagi sebentar.');
    const image = await composerRef.current.exportImage();
    const map = mapState;
    return {
      id: editId || undefined,
      tglId: date,
      jamMulai,
      durasiJam,
      mode,
      forecaster,
      narasi,
      dampak,
      rekomendasi,
      radarImage: image,
      baseImage: baseImg && baseIsNew ? baseImg.src : undefined,
      keepBase: Boolean(baseImg && !baseIsNew),
      input: {
        ...formData.input,
        kecNormal: undefined,
        kecPd: undefined,
        kecLevel: undefined,
        levelMode: undefined,
        narasiManual: narasiManual != null,
        dampakManual: dampakManual != null,
        map: baseImg ? { ...map, tampilan: tampilanOf(map, baseImg) } : { ...map, ...withoutBase(map) },
      },
    };
  };

  const validate = () => {
    if (!ready) return 'Tabel belum siap: jalankan migration 034 terlebih dahulu.';
    if (!forecaster) return 'Pilih forecaster.';
    if (mode === 'PD' && !level) return 'Pilih intensitas hujan.';
    if (!kecamatan.length && mode === 'PD') return 'Pilih minimal 1 kecamatan terdampak.';
    if (mode === 'NORMAL' && !input.cuacaA && !input.cuacaB) return 'Pilih kondisi cuaca.';
    if (!rekomendasi.length) return 'Rekomendasi minimal 1 poin.';
    return '';
  };

  const handlePreview = async () => {
    const msg = validate();
    if (msg && ready) { showToast(msg, 'error'); return; }
    setPreview({ open: true, loading: true, image: '' });
    try {
      const payload = await buildPayload();
      const res = await api.previewLewotobi({ ...payload, baseImage: undefined });
      setPreview({ open: true, loading: false, image: res.image });
    } catch (err) {
      setPreview({ open: false, loading: false, image: '' });
      showToast(err.message || 'Gagal membuat preview', 'error');
    }
  };

  const downloadPdf = async (id) => {
    const { blob, fileName } = await api.downloadLewotobiPdf(id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSave = async ({ download = false } = {}) => {
    const msg = validate();
    if (msg) { showToast(msg, 'error'); return; }
    if (editId && !presence.confirmOverwrite()) return;
    setSaving(true);
    try {
      const res = await api.saveLewotobi(await buildPayload());
      setEditId(res.item.id);
      setBaseIsNew(false);
      setIsDirty(false);
      if (res.pdfError) showToast(res.pdfError, 'error');
      refreshList(date);
      setSavedModal({
        open: true,
        title: 'Berhasil!',
        message: `Terbitan ${res.item.jamMulai}–${res.item.jamBerakhir} WITA tersimpan (QC PASS).${mode === 'PD' ? ' Infografisnya bisa dikirim ke sosmed dari Dashboard.' : ''}`,
      });
      if (download && !res.pdfError) await downloadPdf(res.item.id);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus terbitan ${item.jamMulai}–${item.jamBerakhir} WITA (${item.mode === 'PD' ? 'PD' : 'Normal'})? PDF, gambar peta, dan layer bawahnya ikut dihapus.`)) return;
    try {
      await api.deleteLewotobi(item.id);
      showToast('Terbitan dihapus', 'success');
      if (editId === item.id) setEditId(null);
      refreshList(date);
    } catch (err) {
      showToast(err.message || 'Gagal menghapus', 'error');
    }
  };

  const onMapChange = useCallback((next) => { setMapState(next); setIsDirty(true); }, []);
  const onBaseImageChange = useCallback((img, { isNew }) => { setBaseImg(img); setBaseIsNew(Boolean(img) && isNew); setIsDirty(true); }, []);

  // Intensitas per kecamatan: klik = beri level yang sedang dipilih; klik lagi pada level yang sama = lepas.
  const paintKecamatan = useCallback((name) => {
    if (!intensitasOpt) { showToast('Pilih intensitas dulu, lalu klik kecamatan.', 'error'); return; }
    setInput((prev) => {
      const cur = prev.kecPd.find((k) => normalizeName(k) === normalizeName(name));
      const kecLevel = { ...prev.kecLevel };
      if (cur && kecLevel[cur] === intensitasOpt.level) {
        delete kecLevel[cur];
        return { ...prev, kecLevel, kecPd: prev.kecPd.filter((k) => k !== cur) };
      }
      kecLevel[cur || name] = intensitasOpt.level;
      return { ...prev, kecLevel, kecPd: cur ? prev.kecPd : [...prev.kecPd, name] };
    });
    setIsDirty(true);
  }, [intensitasOpt, showToast]);

  /** Kecamatan yang belum punya level mengikuti level yang diberikan. */
  const fillLevels = (kecPd, kecLevel, lv) => Object.fromEntries(kecPd.map((k) => [k, kecLevel[k] || lv]).filter(([, v]) => v));

  const changeLevelMode = (v) => patch(v === 'perKec'
    ? { levelMode: v, kecLevel: fillLevels(input.kecPd, {}, intensitasOpt?.level) }
    : { levelMode: v, kecLevel: {}, intensitas: levelGroups[0]?.id || input.intensitas });

  const pickIntensitas = (it) => patch(perKec
    ? { intensitas: it.id, kecLevel: fillLevels(input.kecPd, input.kecLevel, it.level) }
    : { intensitas: it.id });

  // Klik kecamatan di peta = pilih/lepas di daftar kecamatan mode aktif (ejaan dicocokkan tanpa spasi/huruf besar).
  const toggleKecamatanFromMap = useCallback((name) => {
    if (isLocked) return;
    if (perKec) { paintKecamatan(name); return; }
    const key = mode === 'PD' ? 'kecPd' : 'kecNormal';
    setInput((prev) => {
      const list = prev[key] || [];
      const has = list.some((k) => normalizeName(k) === normalizeName(name));
      return { ...prev, [key]: has ? list.filter((k) => normalizeName(k) !== normalizeName(name)) : [...list, name] };
    });
    setIsDirty(true);
  }, [isLocked, mode, perKec, paintKecamatan]);

  const toggleCuaca = (code) => {
    let { cuacaA: a, cuacaB: b } = input;
    if (code === a) { a = b; b = ''; }
    else if (code === b) { b = ''; }
    else if (!a) { a = code; }
    else { b = code; }
    const [x, y] = orderCuaca(a, b);
    patch({ cuacaA: x || '', cuacaB: y || '' });
  };

  const toggleDampak = (d) => patch({ dampak: input.dampak.includes(d) ? input.dampak.filter((x) => x !== d) : [...input.dampak, d] });

  // ─── Render ───────────────────────────────────────────────────────
  const headerExtra = (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1.5" title="Jam mulai berlaku (WITA)">
        <i className="fas fa-clock text-[#1A499A] text-sm" aria-hidden="true" />
        <span className="sr-only">Jam mulai (WITA)</span>
        <input
          value={jamDraft}
          onChange={(e) => setJamDraft(e.target.value)}
          onBlur={commitJam}
          onKeyDown={(e) => e.key === 'Enter' && commitJam()}
          className={`${fieldClass({ size: 'sm', mono: true })} w-[72px] text-center`}
          aria-label="Jam mulai (WITA)"
          disabled={isLocked}
        />
      </label>
      <SegmentedTabs
        size="sm"
        value={String(durasiJam)}
        onChange={(v) => { setDurasiJam(Number(v)); setIsDirty(true); }}
        items={DURASI_OPTIONS.map((d) => ({ id: String(d), label: `${d} jam` }))}
      />
      <span className="font-display text-xs font-semibold text-[#182168]">
        → s/d {end.tgl && end.tgl !== date ? `${tglDmy(end.tgl)} ` : ''}{end.jam} WITA
      </span>
      {editId ? <Badge tone="info" icon="fas fa-pen">Mengedit terbitan</Badge> : <Badge tone="neutral" icon="fas fa-plus">Terbitan baru</Badge>}
    </div>
  );

  return (
    <>
      <ProductFormLayout
        fullWidth
        dateLabel="Tanggal mulai berlaku (WITA)"
        date={date}
        onDateChange={(v) => { setDate(v); setIsDirty(true); }}
        forecaster={forecaster}
        onForecasterChange={(v) => { setForecaster(v); setIsDirty(true); }}
        onStartWork={handleStartWork}
        isLocked={isLocked}
        startLabel={isLocked ? 'Mulai Kerja' : 'Terbitan Baru'}
        headerExtra={headerExtra}
        session={formSession.restoredAt ? {
          restoredAt: formSession.restoredAt,
          label: 'Info Cuaca Lewotobi',
          onReset: () => { formSession.clearSession(); resetForm(); setIsLocked(true); },
        } : null}
        editPresence={{
          presence,
          savedNote: 'Cek daftar terbitan tanggal ini sebelum menyimpan, supaya tidak terbit dua kali.',
        }}
        extraActions={(
          <>
          <Button variant="secondary" size="sm" icon="fas fa-paste" onClick={() => setTextOpen(true)} disabled={!settings}
            title="Isi form dari teks info cuaca yang sudah jadi">
            Tempel Teks
          </Button>
          <Button variant="secondary" size="sm" icon="fas fa-sync-alt" onClick={handlePemutakhiran} disabled={!ready || !isAuthenticated}
            title="Salin isian terbitan terakhir; jam mulai = jam berakhir terbitan itu">
            Pemutakhiran
          </Button>
          </>
        )}
        onPreview={handlePreview}
        previewLabel="Preview PDF"
        onSave={() => handleSave()}
        saveLabel={saving ? 'Menyimpan…' : 'Simpan (QC PASS)'}
        saveDisabled={saving || !ready}
      >
        {optsError && <p className="mb-4 text-sm font-semibold text-[#DD101A]">{optsError}</p>}
        {opts && !ready && (
          <div className="mb-4 rounded-xl border border-[#FAC016]/60 bg-[#FAC016]/15 px-4 py-3 text-sm text-[#7F4924]">
            <i className="fas fa-exclamation-triangle mr-2" aria-hidden="true" />
            Tabel Info Cuaca Lewotobi belum ada di database. Minta admin menjalankan <strong>migration 034</strong> (<code>npm run db:migrate</code>). Form tetap bisa dicoba dan di-preview, tetapi belum bisa disimpan.
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
          <div className="space-y-6 min-w-0">
            <FormCard
              title="Kondisi"
              subtitle="Normal = Template 1; Cuaca Buruk = Template 2 (Peringatan Dini)"
              icon="fas fa-mountain"
              tone={mode === 'PD' ? 'danger' : 'info'}
            >
              <SegmentedTabs
                value={mode}
                onChange={(v) => { setMode(v); setIsDirty(true); }}
                items={[
                  { id: 'NORMAL', label: 'Normal', hint: 'Cerah–hujan ringan', icon: 'fas fa-cloud-sun' },
                  { id: 'PD', label: 'Cuaca Buruk (PD)', hint: 'Hujan sedang–ekstrem', icon: 'fas fa-cloud-showers-heavy' },
                ]}
              />
            </FormCard>

            {mode === 'NORMAL' ? (
              <FormCard title="Kondisi Cuaca" icon="fas fa-cloud-sun" tone="info">
                <div className="space-y-4">
                  <Field label="Cuaca umumnya (pilih 1–2 untuk rentang)">
                    <div className="flex flex-wrap gap-1.5">
                      {CUACA_CODES.map((c) => {
                        const active = input.cuacaA === c.id || input.cuacaB === c.id;
                        return (
                          <button key={c.id} type="button" onClick={() => toggleCuaca(c.id)} aria-pressed={active}
                            className={`rounded-full border px-3 py-1 text-sm font-semibold ${active ? 'border-[#1A499A] bg-[#1A499A] text-white' : 'border-[#E6E7E8] bg-white text-[#182168] hover:border-[#1A499A]/50'}`}>
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                  <Field label="Kecamatan yang disebut" hint="Bawaan: lokasi G. Lewotobi Laki-Laki (Wulanggitang & Ile Bura)">
                    <KecamatanPicker idPrefix="kec-normal" value={input.kecNormal} onChange={(v) => patch({ kecNormal: v })}
                      groups={settings?.kecamatanGroups || []} nearest={settings?.nearest || []} disabled={isLocked} />
                  </Field>
                </div>
              </FormCard>
            ) : (
              <FormCard title="Cuaca Buruk (Peringatan Dini)" icon="fas fa-cloud-showers-heavy" tone="danger">
                <div className="space-y-5">
                  <Field label="Intensitas hujan" required
                    hint={perKec ? 'Pilih level, lalu klik kecamatan di daftar atau peta. Klik lagi dengan level yang sama untuk melepas.' : undefined}>
                    <div className="mb-2">
                      <SegmentedTabs size="sm" value={input.levelMode} onChange={changeLevelMode}
                        items={[{ id: 'same', label: 'Sama untuk semua' }, { id: 'perKec', label: 'Berbeda per kecamatan' }]} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(opts?.intensitas || []).map((it) => {
                        const active = input.intensitas === it.id;
                        const tone = { WASPADA: '#FAC016', SIAGA: '#F36821', AWAS: '#DD101A' }[it.level];
                        return (
                          <button key={it.id} type="button" onClick={() => pickIntensitas(it)} aria-pressed={active}
                            className={`rounded-xl border-2 px-3 py-1.5 text-sm font-semibold transition ${active ? 'text-white' : 'bg-white text-[#182168]'}`}
                            style={{ borderColor: tone, backgroundColor: active ? tone : undefined, color: active && it.level === 'WASPADA' ? '#182168' : undefined }}>
                            {it.label} <span className="ml-1 text-xs opacity-80">· {it.level.charAt(0) + it.level.slice(1).toLowerCase()}</span>
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                  <div className="flex flex-wrap gap-4">
                    <label className="inline-flex items-center gap-2 text-sm text-[#182168]">
                      <input type="checkbox" checked={input.petir} onChange={(e) => patch({ petir: e.target.checked })} className="h-4 w-4 accent-[#1A499A]" />
                      disertai kilat/petir
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm text-[#182168]">
                      <input type="checkbox" checked={input.angin} onChange={(e) => patch({ angin: e.target.checked })} className="h-4 w-4 accent-[#1A499A]" />
                      disertai angin kencang
                    </label>
                  </div>
                  <Field label="Kecamatan terdampak" required>
                    <KecamatanPicker idPrefix="kec-pd" value={input.kecPd} onChange={(v) => patch({ kecPd: v })}
                      onToggle={perKec ? paintKecamatan : undefined}
                      chipStyle={perKec ? (name) => LEVEL_STYLE[levelGroups.find((g) => g.kecamatan.some((k) => k.toLowerCase() === name.toLowerCase()))?.level] : undefined}
                      groups={settings?.kecamatanGroups || []} nearest={settings?.nearest || []} disabled={isLocked} />
                  </Field>
                  <Field label="Rincian lokasi (opsional)" htmlFor="lw-rincian" hint="Mis. nama desa; ikut ditulis di narasi.">
                    <input id="lw-rincian" value={input.rincian} onChange={(e) => patch({ rincian: e.target.value })} className={fieldClass()} maxLength={500} />
                  </Field>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Awan hujan bergerak dari" htmlFor="lw-arah" hint="Tombol &quot;Panah dari …&quot; di peta membuat panah sesuai arah ini.">
                      <select id="lw-arah" value={input.arah} onChange={(e) => patch({ arah: e.target.value })} className={fieldClass()}>
                        <option value="">— tidak disebut —</option>
                        {(opts?.arah || []).map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </Field>
                    <Field label="Pergerakan">
                      <SegmentedTabs size="sm" value={input.kecepatan} onChange={(v) => patch({ kecepatan: v })}
                        items={(opts?.kecepatan || []).map((k) => ({ id: k, label: k.charAt(0).toUpperCase() + k.slice(1) }))} />
                    </Field>
                  </div>
                  <Field label="Potensi dampak">
                    <div className="flex flex-wrap gap-1.5">
                      {(opts?.dampak || []).map((d) => {
                        const active = input.dampak.includes(d);
                        return (
                          <button key={d} type="button" onClick={() => toggleDampak(d)} aria-pressed={active}
                            className={`rounded-full border px-3 py-1 text-sm font-semibold ${active ? 'border-[#1A499A] bg-[#1A499A] text-white' : 'border-[#E6E7E8] bg-white text-[#182168] hover:border-[#1A499A]/50'}`}>
                            {active && <i className="fas fa-check mr-1 text-xs" aria-hidden="true" />}{d}
                          </button>
                        );
                      })}
                    </div>
                    {input.dampak.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <SegmentedTabs size="sm" value={input.dampakLokasiMode} onChange={(v) => patch({ dampakLokasiMode: v })}
                          items={[{ id: 'same', label: 'Lokasi = kecamatan terdampak' }, { id: 'custom', label: 'Pilih kecamatan lain' }]} />
                        {input.dampakLokasiMode === 'custom' && (
                          <KecamatanPicker idPrefix="kec-dampak" value={input.dampakKecamatan} onChange={(v) => patch({ dampakKecamatan: v })}
                            groups={settings?.kecamatanGroups || []} nearest={settings?.nearest || []} disabled={isLocked} />
                        )}
                        <input value={input.dampakRincian} onChange={(e) => patch({ dampakRincian: e.target.value })} className={fieldClass()} maxLength={500}
                          placeholder="Rincian lokasi dampak, mis. nama desa (opsional)" aria-label="Rincian lokasi dampak" />
                      </div>
                    )}
                  </Field>
                </div>
              </FormCard>
            )}

            <FormCard title="Citra & Peta" subtitle="Peta wilayah (klik kecamatan untuk memilih) + layer bawah radar/satelit opsional; gambar ini dimuat di PDF" icon="fas fa-map-marked-alt">
              <LewotobiMapComposer
                ref={composerRef}
                value={mapState}
                onChange={onMapChange}
                baseImage={baseImg}
                onBaseImageChange={onBaseImageChange}
                selected={kecamatan}
                onToggleKecamatan={toggleKecamatanFromMap}
                mode={mode}
                level={level}
                levelGroups={levelGroups}
                arah={input.arah}
                disabled={isLocked}
              />
            </FormCard>

            <FormCard title="Teks Dokumen" subtitle="Dirangkai otomatis dari pilihan di atas; bisa diedit manual" icon="fas fa-align-left">
              <div className="space-y-5">
                <Field label="Narasi kondisi cuaca" htmlFor="lw-narasi">
                  <textarea id="lw-narasi" rows={mode === 'PD' ? 6 : 3} value={narasi}
                    onChange={(e) => { setNarasiManual(e.target.value); setIsDirty(true); }}
                    className={fieldClass()} />
                  <div className="mt-1 flex items-center gap-2">
                    <Badge tone={narasiManual != null ? 'warning' : 'success'} icon={narasiManual != null ? 'fas fa-pen' : 'fas fa-magic'}>
                      {narasiManual != null ? 'Diedit manual' : 'Otomatis'}
                    </Badge>
                    {narasiManual != null && <Button variant="ghost" size="sm" icon="fas fa-undo" onClick={() => setNarasiManual(null)}>Kembali ke otomatis</Button>}
                  </div>
                </Field>
                {mode === 'PD' && (
                  <Field label="Potensi dampak" htmlFor="lw-dampak">
                    <textarea id="lw-dampak" rows={2} value={dampak}
                      onChange={(e) => { setDampakManual(e.target.value); setIsDirty(true); }} className={fieldClass()} />
                    <div className="mt-1 flex items-center gap-2">
                      <Badge tone={dampakManual != null ? 'warning' : 'success'} icon={dampakManual != null ? 'fas fa-pen' : 'fas fa-magic'}>
                        {dampakManual != null ? 'Diedit manual' : 'Otomatis'}
                      </Badge>
                      {dampakManual != null && <Button variant="ghost" size="sm" icon="fas fa-undo" onClick={() => setDampakManual(null)}>Kembali ke otomatis</Button>}
                    </div>
                  </Field>
                )}
                <Field label={`Rekomendasi (${rekomendasi.length} poin)`} hint="Satu poin per baris. Bawaan diatur admin di Produk Dashboard.">
                  <textarea rows={mode === 'PD' ? 6 : 2} value={rekomendasi.join('\n')}
                    onChange={(e) => { setRekManual(e.target.value.split('\n')); setIsDirty(true); }}
                    onBlur={() => rekManual && setRekManual(rekManual.map((r) => r.trim()).filter(Boolean))}
                    className={fieldClass()} aria-label="Rekomendasi" />
                  {rekManual != null && (
                    <Button variant="ghost" size="sm" icon="fas fa-undo" onClick={() => setRekManual(null)}>Kembali ke bawaan</Button>
                  )}
                </Field>
              </div>
            </FormCard>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-24">
            <FormCard title="Terbitan" subtitle={tglDmy(date)} icon="fas fa-list">
              {todayList.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada terbitan pada tanggal ini.</p>
              ) : (
                <ul className="space-y-2">
                  {todayList.map((it) => (
                    <li key={it.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${editId === it.id ? 'border-[#1A499A] bg-[#1A499A]/5' : 'border-[#E6E7E8]'}`}>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-sm font-semibold text-[#182168]">{it.jamMulai}–{it.jamBerakhir} WITA</p>
                        <p className="text-xs text-slate-600 truncate">
                          {it.mode === 'PD' ? `Cuaca Buruk · ${it.input?.level ? it.input.level.charAt(0) + it.input.level.slice(1).toLowerCase() : 'PD'}` : `Normal · ${it.input?.cuacaText || ''}`}
                        </p>
                      </div>
                      <Button variant="ghost" size="sm" icon="fas fa-pen" title="Edit" aria-label="Edit" onClick={() => {
                        if (isDirty && !window.confirm('Isian yang belum disimpan akan diganti. Lanjutkan?')) return;
                        loadRecord(it);
                      }} />
                      {it.pdfUrl && <Button variant="ghost" size="sm" icon="fas fa-file-pdf" title="Unduh PDF" aria-label="Unduh PDF" onClick={() => downloadPdf(it.id).catch((e) => showToast(e.message, 'error'))} />}
                      <Button variant="ghost" size="sm" icon="fas fa-trash" title="Hapus" aria-label="Hapus" onClick={() => handleDelete(it)} />
                    </li>
                  ))}
                </ul>
              )}
            </FormCard>
            <FormCard title="Ringkasan" icon="fas fa-info-circle">
              <dl className="space-y-1.5 text-sm text-[#182168]">
                <div className="flex justify-between gap-2"><dt className="text-slate-600">Berlaku</dt><dd className="text-right">{tglDmy(date)} {jamMulai} – {end.tgl !== date ? `${tglDmy(end.tgl)} ` : ''}{end.jam} WITA</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-600">Kondisi</dt><dd className="text-right">{mode === 'PD' ? `Cuaca Buruk${level ? ` (${levelGroups.length > 1 ? levelGroups.map((g) => `${g.level} ${g.kecamatan.length}`).join(', ') : level})` : ''}` : 'Normal'}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-600">Kecamatan</dt><dd>{kecamatan.length}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-600">Layer bawah</dt><dd>{baseImg ? (baseIsNew ? 'Baru' : 'Tersimpan') : 'Tidak ada'}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-600">Tampilan peta</dt><dd>{TAMPILAN.find((t) => t.id === tampilanOf(mapState, baseImg)).label}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-600">Penanda</dt><dd>{(mapState.annotations || []).length}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-600">QC</dt><dd>Self QC (QC PASS saat simpan)</dd></div>
              </dl>
            </FormCard>
          </aside>
        </div>
      </ProductFormLayout>

      <LewotobiTextModal isOpen={textOpen} onClose={() => setTextOpen(false)} options={opts} editing={Boolean(editId)}
        isDirty={isDirty} today={witaToday()} onApply={applyText} />

      {preview.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182168]/60 p-4" role="dialog" aria-modal="true" aria-label="Preview PDF Info Cuaca Lewotobi">
          <div className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E7E8] px-4 py-2.5">
              <span className="font-display text-sm font-semibold text-[#182168]"><i className="fas fa-eye mr-2 text-[#1A499A]" aria-hidden="true" />Preview Info Cuaca Lewotobi</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="success" size="sm" icon="fas fa-file-download" loading={saving}
                  disabled={preview.loading || !ready} onClick={async () => { await handleSave({ download: true }); setPreview({ open: false, loading: false, image: '' }); }}>
                  Simpan &amp; Unduh PDF
                </Button>
                <Button variant="primary" size="sm" icon="fas fa-save" disabled={preview.loading || !ready || saving}
                  onClick={async () => { await handleSave(); setPreview({ open: false, loading: false, image: '' }); }}>
                  Simpan
                </Button>
                <Button variant="ghost" size="sm" icon="fas fa-times" onClick={() => setPreview({ open: false, loading: false, image: '' })}>Batal</Button>
              </div>
            </div>
            <div className="overflow-auto bg-[#F5F7FA] p-4">
              {preview.loading ? (
                <div className="flex h-96 items-center justify-center text-sm text-slate-600">
                  <i className="fas fa-spinner fa-spin mr-2" aria-hidden="true" /> Membuat preview…
                </div>
              ) : (
                <img src={preview.image} alt="Preview PDF" className="mx-auto w-full max-w-[640px] border border-[#E6E7E8] bg-white shadow-sm" />
              )}
            </div>
          </div>
        </div>
      )}

      <StatusModal
        isOpen={savedModal.open}
        title={savedModal.title}
        message={savedModal.message}
        showRedirect
        onClose={() => setSavedModal((prev) => ({ ...prev, open: false }))}
        onRedirect={() => navigate('/')}
      />
    </>
  );
}
