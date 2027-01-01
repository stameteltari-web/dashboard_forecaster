import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api from '@/api/client';
import ProductFormLayout from '@/components/shared/ProductFormLayout';
import { StatusModal } from '@/components/Modals';
import ArchiveInfographicModal from '@/components/modals/ArchiveInfographicModal';
import NarrativeList from '@/components/editor/NarrativeList';
import { useFormSession } from '@/hooks/useFormSession';
import { useEditPresence } from '@/hooks/useEditPresence';
import { useDataChange } from '@/hooks/useRealtime';
import { Badge, Button, Field, FormCard, SegmentedTabs, fieldClass } from '@/components/form';
import TingkatWilayah from '@/components/siaran-pers/TingkatWilayah';
import GambarInput from '@/components/siaran-pers/GambarInput';
import BarisList from '@/components/siaran-pers/BarisList';
import HimbauanList from '@/components/siaran-pers/HimbauanList';
import PreviewPdfModal from '@/components/siaran-pers/PreviewPdfModal';
import { resolveDefaultForecasterName } from '@/utils/forecasterDefault';
import {
  emptyIsi, hasText, isiFromServer, isiToServer, newId, nomorAkhir, selisihHari, tambahHari, toPoints, turunan,
} from '@/utils/siaranPersText';

/** Siaran Pers (2027-01-01): satu isian → PDF, DOCX, dan infografis. Simpan = NEED QC, QC dilakukan di Dashboard. */

const witaToday = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const tglDmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const NO_GAMBAR = { cover: null, citra: [null, null] };
const TEMPLATE_BAGIAN = [
  { label: 'Informasi Umum', posisi: 'sebelum', gaya: 'paragraf' },
  { label: 'Dinamika Atmosfer', posisi: 'sebelum', gaya: 'butir' },
  { label: 'Potensi Hujan', posisi: 'sesudah', gaya: 'butir' },
  { label: 'Gelombang Tinggi', posisi: 'sesudah', gaya: 'butir', judul: 'Peringatan Dini Gelombang Tinggi' },
  { label: 'Bagian bebas', posisi: 'sesudah', gaya: 'paragraf', judul: '' },
];
const QC_TONE = { 'QC PASS': 'success', 'NEED QC': 'warning', REVISION: 'orange', REJECTED: 'danger' };

function simpanBerkas({ blob, fileName }) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const identitasBaru = (defaults) => {
  const tgl = witaToday();
  return { jenis: 'SIARAN PERS', judul: defaults?.judul || '', periodeMulai: tambahHari(tgl, 1), periodeAkhir: tambahHari(tgl, 5) };
};

export default function SiaranPersPage() {
  const { forecasters } = useApp();
  const { user } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [opts, setOpts] = useState(null);
  const [optsError, setOptsError] = useState('');
  const [date, setDate] = useState(witaToday);
  const [forecaster, setForecaster] = useState('');
  const [identitas, setIdentitas] = useState(identitasBaru);
  const [isi, setIsi] = useState(emptyIsi);
  const [gambar, setGambar] = useState(NO_GAMBAR);
  const [editId, setEditId] = useState(null);
  const [isLocked, setIsLocked] = useState(true);
  const [isDirty, setIsDirty] = useState(false);
  const [list, setList] = useState([]);
  const [saving, setSaving] = useState(false);
  const [pdf, setPdf] = useState({ open: false, url: '' });
  const [info, setInfo] = useState({ open: false, loading: false, slides: [] });
  const [savedModal, setSavedModal] = useState(false);
  const ready = opts?.ready;

  useEffect(() => {
    api.getSiaranPersOptions().then(setOpts).catch((err) => setOptsError(err.message || 'Gagal memuat pilihan form'));
  }, []);

  useEffect(() => {
    if (forecaster) return;
    const name = resolveDefaultForecasterName(user, forecasters);
    if (name) setForecaster(name);
  }, [user, forecasters, forecaster]);

  const refreshList = useCallback(() => api.listSiaranPers().then((r) => setList(r.items || [])).catch(() => {}), []);
  useEffect(() => { refreshList(); }, [refreshList]);
  useDataChange(['produk'], refreshList);

  const presence = useEditPresence({
    form: 'siaran-pers',
    kunci: editId ? String(editId) : `baru_${date}`,
    label: editId ? identitas.judul : `Siaran pers baru tanggal ${tglDmy(date)}`,
    active: !isLocked,
  });

  const patchId = (p) => { setIdentitas((prev) => ({ ...prev, ...p })); setIsDirty(true); };
  const patch = (p) => { setIsi((prev) => ({ ...prev, ...p })); setIsDirty(true); };
  // Selalu dari nilai terakhir: dua gambar bisa selesai diproses hampir bersamaan.
  const gantiCover = (cover) => { setGambar((prev) => ({ ...prev, cover })); setIsDirty(true); };
  const gantiCitra = (i, v) => { setGambar((prev) => ({ ...prev, citra: prev.citra.map((c, n) => (n === i ? v : c)) })); setIsDirty(true); };
  const patchBagian = (id, p) => patch({ bagian: isi.bagian.map((b) => (b.id === id ? { ...b, ...p } : b)) });

  const t = useMemo(() => turunan(isi, opts), [isi, opts]);

  // ─── Sesi form: gambar yang belum tersimpan tidak ikut draf ────────
  const pathOnly = (g) => (g?.path ? g : null);
  const formSession = useFormSession({
    formId: 'siaran-pers',
    enabled: !isLocked,
    snapshot: {
      date, forecaster, identitas, isi, editId, isDirty,
      gambar: { cover: pathOnly(gambar.cover), citra: gambar.citra.map(pathOnly) },
      adaGambarBaru: [gambar.cover, ...gambar.citra].some((g) => g?.data),
    },
    onRestore: (d) => {
      if (d.date) setDate(d.date);
      if (d.forecaster) setForecaster(d.forecaster);
      if (d.identitas) setIdentitas(d.identitas);
      if (d.isi) setIsi({ ...emptyIsi(), ...d.isi });
      if (d.gambar) setGambar({ ...NO_GAMBAR, ...d.gambar });
      setEditId(d.editId || null);
      setIsDirty(Boolean(d.isDirty));
      setIsLocked(false);
      if (d.adaGambarBaru) showToast('Draf dipulihkan tanpa gambar. Unggah lagi gambarnya.', 'info');
    },
    shouldRestore: () => !new URLSearchParams(location.search).get('id'),
  });

  const resetForm = () => {
    setDate(witaToday());
    setIdentitas(identitasBaru(opts?.defaults));
    setIsi(emptyIsi(opts?.defaults));
    setGambar(NO_GAMBAR);
    setEditId(null);
    setIsDirty(false);
  };

  const loadRecord = (item, { salin = false } = {}) => {
    const src = item.isi || {};
    setIsi({ ...isiFromServer(src, opts), ...(salin ? { nomorUrut: '' } : {}) });
    if (salin) {
      const tgl = witaToday();
      const mulai = tambahHari(tgl, 1);
      setDate(tgl);
      setIdentitas({ jenis: item.jenis, judul: item.judul, periodeMulai: mulai, periodeAkhir: tambahHari(mulai, selisihHari(item.periodeMulai, item.periodeAkhir)) });
      setGambar(NO_GAMBAR);
      setEditId(null);
    } else {
      setDate(item.tglId);
      setForecaster(item.forecaster || '');
      setIdentitas({ jenis: item.jenis, judul: item.judul, periodeMulai: item.periodeMulai, periodeAkhir: item.periodeAkhir });
      const c = src.gambar?.citra || [];
      setGambar({ cover: src.gambar?.cover ? { path: src.gambar.cover } : null, citra: [c[0] || null, c[1] || null] });
      setEditId(item.id);
    }
    setIsDirty(salin);
    setIsLocked(false);
  };

  const buka = async (id, { salin = false, tanya = true } = {}) => {
    if (tanya && isDirty && !window.confirm('Isian yang belum disimpan akan diganti. Lanjutkan?')) return;
    try {
      const { item } = await api.getSiaranPers(id);
      loadRecord(item, { salin });
      if (salin) showToast('Isi disalin ke siaran pers baru. Periksa tanggal, nomor, dan gambar.', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal memuat siaran pers', 'error');
    }
  };

  // ?id= dari Arsip dashboard → buka untuk diedit.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id');
    if (!id || !ready) return;
    buka(id, { tanya: false }).then(() => navigate('/siaran-pers', { replace: true }));
  }, [location.search, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleStartWork = () => {
    if (!isLocked && isDirty && !window.confirm('Mulai siaran pers baru? Isian yang belum disimpan akan dikosongkan.')) return;
    formSession.clearSession();
    resetForm();
    setIsLocked(false);
  };

  // ─── Simpan, preview, unduh ────────────────────────────────────────
  const buildPayload = () => ({
    id: editId || undefined,
    tglId: date,
    ...identitas,
    forecaster,
    isi: isiToServer(isi, t),
    gambar: { cover: gambar.cover, citra: gambar.citra.filter(Boolean) },
  });

  const tanggalSalah = () => {
    if (!date || !identitas.periodeMulai || !identitas.periodeAkhir) return 'Lengkapi tanggal surat dan masa berlaku.';
    return identitas.periodeAkhir < identitas.periodeMulai ? 'Tanggal akhir berlaku lebih awal dari tanggal mulai.' : '';
  };
  const validate = () => {
    if (!ready) return 'Tabel belum siap: minta admin menjalankan migration 044.';
    if (!forecaster) return 'Pilih forecaster.';
    if (!identitas.judul.trim()) return 'Isi judul siaran pers.';
    if (!isi.analisis.some((p) => hasText(p.html))) return `Bagian ${isi.analisisJudul} masih kosong.`;
    if (isi.bagian.some((b) => !b.judul.trim())) return 'Ada bagian tambahan yang belum punya judul.';
    return tanggalSalah();
  };

  const unduh = (id, format) => api.downloadSiaranPers(id, format).then(simpanBerkas)
    .catch((err) => showToast(err.message || 'Gagal mengunduh dokumen', 'error'));

  const tutupPdf = useCallback(() => setPdf((prev) => {
    if (prev.url) URL.revokeObjectURL(prev.url);
    return { open: false, url: '' };
  }), []);

  const handlePreview = async () => {
    const msg = tanggalSalah();
    if (msg) { showToast(msg, 'error'); return; }
    setPdf({ open: true, url: '' });
    try {
      const { blob } = await api.previewSiaranPers(buildPayload());
      const url = URL.createObjectURL(blob);
      setPdf((prev) => {
        if (prev.open) return { open: true, url };
        URL.revokeObjectURL(url);
        return prev;
      });
    } catch (err) {
      tutupPdf();
      showToast(err.message || 'Gagal membuat preview', 'error');
    }
  };

  const handlePreviewInfografis = async (groupId = null, theme = info.theme || 'biru') => {
    const msg = tanggalSalah();
    if (msg) { showToast(msg, 'error'); return; }
    setInfo((prev) => ({ ...prev, open: true, loading: true, slides: [], groupId, theme }));
    try {
      const [res, groupRes] = await Promise.all([
        api.previewSiaranPersInfographic({ ...buildPayload(), groupId: groupId || undefined, theme }),
        api.getActiveInfographicGroups('siaran-pers').catch(() => null),
      ]);
      setInfo({
        open: true, loading: false, slides: res.slides || [], groups: groupRes?.groups || [], groupId: res.group?.id || null,
        theme: res.theme || theme, themeSupported: Boolean(res.themeSupported),
      });
    } catch (err) {
      setInfo({ open: false, loading: false, slides: [] });
      showToast(err.message || 'Gagal merender infografis', 'error');
    }
  };

  const handleSave = async ({ download = false } = {}) => {
    const msg = validate();
    if (msg) { showToast(msg, 'error'); return; }
    if (editId && !presence.confirmOverwrite()) return;
    setSaving(true);
    try {
      const { item } = await api.saveSiaranPers(buildPayload());
      loadRecord(item);
      refreshList();
      tutupPdf();
      setInfo((prev) => ({ ...prev, open: false }));
      setSavedModal(true);
      if (download) await unduh(item.id, 'pdf');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus "${item.judul}" tanggal ${tglDmy(item.tglId)}? Gambarnya ikut terhapus dan tidak bisa dikembalikan.`)) return;
    try {
      await api.deleteSiaranPers(item.id);
      showToast('Siaran pers dihapus', 'success');
      if (editId === item.id) { formSession.clearSession(); resetForm(); setIsLocked(true); }
      refreshList();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus', 'error');
    }
  };

  const judulInput = (key, label) => (
    <label className="flex items-center gap-2 text-xs text-slate-600">
      Judul di dokumen
      <input value={isi[key]} maxLength={120} onChange={(e) => patch({ [key]: e.target.value })} className={`${fieldClass({ size: 'sm' })} sm:!w-52`} aria-label={label} />
    </label>
  );

  return (
    <>
      <ProductFormLayout
        fullWidth
        lockedClassName=" "
        dateLabel="Tanggal surat"
        date={date}
        onDateChange={(v) => { setDate(v); setIsDirty(true); }}
        forecaster={forecaster}
        onForecasterChange={(v) => { setForecaster(v); setIsDirty(true); }}
        onStartWork={handleStartWork}
        isLocked={isLocked}
        startLabel={isLocked ? 'Mulai Kerja' : 'Siaran Pers Baru'}
        headerExtra={editId ? <Badge tone="info" icon="fas fa-pen">Mengedit</Badge> : null}
        session={formSession.restoredAt ? {
          restoredAt: formSession.restoredAt,
          label: 'Siaran Pers',
          onReset: () => { formSession.clearSession(); resetForm(); setIsLocked(true); },
        } : null}
        editPresence={{
          presence,
          ...(editId ? { onReload: () => buka(editId, { tanya: false }) } : { savedNote: 'Cek daftar siaran pers supaya tidak dibuat dua kali.' }),
        }}
        extraActions={(
          <Button variant="secondary" size="sm" icon="fas fa-images" onClick={() => handlePreviewInfografis()} disabled={isLocked || !opts}>Preview Infografis</Button>
        )}
        onPreview={handlePreview}
        previewLabel="Preview PDF"
        onSave={() => handleSave()}
        saveLabel={saving ? 'Menyimpan…' : 'Simpan'}
        saveDisabled={saving || !ready}
      >
        {optsError && <p className="mb-4 text-sm font-semibold text-[#DD101A]">{optsError}</p>}
        {opts && !ready && (
          <div className="mb-4 rounded-xl border border-[#FAC016]/60 bg-[#FAC016]/15 px-4 py-3 text-sm text-[#7F4924]">
            <i className="fas fa-exclamation-triangle mr-2" aria-hidden="true" />
            Tabel Siaran Pers belum ada di database. Minta admin menjalankan <strong>migration 044</strong>. Form dan preview bisa dicoba, tetapi belum bisa disimpan.
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          {/* Hanya form yang terkunci; daftar di samping tetap bisa dipakai. */}
          <div inert={isLocked} className={`min-w-0 space-y-6 transition-opacity ${isLocked ? 'opacity-40' : ''}`}>
            <FormCard title="Identitas" icon="fas fa-newspaper" tone="info">
              <div className="space-y-4">
                <SegmentedTabs size="sm" value={identitas.jenis} onChange={(v) => patchId({ jenis: v })}
                  items={[{ id: 'SIARAN PERS', label: 'Siaran Pers' }, { id: 'PRESS RELEASE', label: 'Press Release' }]} />
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Judul" htmlFor="sp-judul" required>
                    <input id="sp-judul" value={identitas.judul} maxLength={300} onChange={(e) => patchId({ judul: e.target.value })} className={fieldClass()} />
                  </Field>
                  <Field label="Baris wilayah" htmlFor="sp-wilayah">
                    <input id="sp-wilayah" value={isi.wilayahJudul} maxLength={200} onChange={(e) => patch({ wilayahJudul: e.target.value })} className={fieldClass()} />
                  </Field>
                  <Field label="Masa berlaku" required error={tanggalSalah()}>
                    <div className="flex items-center gap-2">
                      <input type="date" value={identitas.periodeMulai} onChange={(e) => patchId({ periodeMulai: e.target.value })} className={fieldClass({ size: 'sm', className: 'min-w-0 flex-1' })} aria-label="Berlaku mulai" />
                      <span className="text-sm text-slate-600">s/d</span>
                      <input type="date" value={identitas.periodeAkhir} onChange={(e) => patchId({ periodeAkhir: e.target.value })} className={fieldClass({ size: 'sm', className: 'min-w-0 flex-1' })} aria-label="Berlaku sampai" />
                    </div>
                  </Field>
                  <Field label="Nomor surat" hint="Isi nomor urutnya saja. Boleh kosong dulu.">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#182168]">
                      <input value={isi.nomorDepan} maxLength={30} onChange={(e) => patch({ nomorDepan: e.target.value })} className={fieldClass({ className: '!w-36' })} aria-label="Kode depan nomor" />/
                      <input value={isi.nomorUrut} maxLength={12} onChange={(e) => patch({ nomorUrut: e.target.value })} className={fieldClass({ className: '!w-20' })} aria-label="Nomor urut" placeholder="005" />
                      <span>/ {date ? nomorAkhir(isi.nomorUnit, date) : ''}</span>
                    </div>
                  </Field>
                </div>
                <Field label="Tanda tangan" hint={isi.ttdMode === 'tte' ? 'Dokumen memuat ${ttd} untuk tanda tangan elektronik di e-office.' : undefined}>
                  <SegmentedTabs size="sm" value={isi.ttdMode} onChange={(v) => patch({ ttdMode: v })} items={opts?.ttdMode || []} />
                </Field>
              </div>
            </FormCard>

            <FormCard title="Analisis" icon="fas fa-wind" actions={judulInput('analisisJudul', 'Judul bagian analisis di dokumen')}>
              <div className="space-y-5">
                <Field label="Isi, satu poin = satu paragraf" required>
                  <NarrativeList points={isi.analisis} onChange={(v) => patch({ analisis: v })} disabled={isLocked} accentColor="indigo" />
                </Field>
                <Field label="Faktor untuk infografis" hint="Hanya tampil di slide Analisis, tidak di dokumen.">
                  <BarisList items={t.faktor} manual={isi.faktorManual != null} onChange={(v) => patch({ faktorManual: v })} keys={['nama', 'ket']}
                    labels={['Faktor', 'Keterangan singkat']} maxLen={[60, 160]} max={6} addLabel="Tambah faktor" emptyText="Belum ada faktor yang terbaca dari teks analisis." />
                </Field>
                <Field label="Potensi dampak untuk infografis (opsional)" htmlFor="sp-dampak">
                  <input id="sp-dampak" value={isi.dampak} maxLength={300} onChange={(e) => patch({ dampak: e.target.value })} className={fieldClass()} placeholder="Genangan, banjir, banjir bandang, tanah longsor, dan pohon tumbang" />
                </Field>
              </div>
            </FormCard>

            <FormCard title="Peringatan Dini" icon="fas fa-exclamation-triangle" tone="danger" actions={judulInput('pdJudul', 'Judul bagian peringatan dini di dokumen')}>
              <div className="space-y-5">
                <Field label="Tingkat hujan per kab/kota" hint="Pilih tingkat, lalu klik kab/kota atau nama pulau. Klik lagi untuk melepas.">
                  <TingkatWilayah tingkat={opts?.tingkat || []} value={isi.wilayah} onChange={(v) => patch({ wilayah: v })} />
                </Field>
                <div className="flex flex-wrap gap-4">
                  {[['petir', 'petir/kilat'], ['angin', 'angin kencang'], ['singkat', 'berdurasi singkat']].map(([k, label]) => (
                    <label key={k} className="inline-flex items-center gap-2 text-sm text-[#182168]">
                      <input type="checkbox" checked={isi[k]} onChange={(e) => patch({ [k]: e.target.checked })} className="h-4 w-4 accent-[#1A499A]" />{label}
                    </label>
                  ))}
                </div>
                <Field label="Kalimat di dokumen">
                  {isi.pdManual ? (
                    <NarrativeList points={isi.pdManual} onChange={(v) => patch({ pdManual: v })} disabled={isLocked} accentColor="red" />
                  ) : t.pdOtomatis.length ? (
                    <ul className="list-disc space-y-1 rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] py-3 pl-8 pr-4 text-sm text-[#182168]">
                      {/* Kalimat dirangkai dari daftar tetap di portal, bukan ketikan pengguna. */}
                      {t.pdOtomatis.map((h) => <li key={h} dangerouslySetInnerHTML={{ __html: h }} />)}
                    </ul>
                  ) : <p className="text-sm text-slate-500">Terisi setelah kab/kota dipilih. Bagian ini tidak dicetak bila kosong.</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone={isi.pdManual ? 'warning' : 'success'} icon={isi.pdManual ? 'fas fa-pen' : 'fas fa-magic'}>{isi.pdManual ? 'Diedit manual' : 'Otomatis'}</Badge>
                    {isi.pdManual
                      ? <Button variant="ghost" size="sm" icon="fas fa-undo" onClick={() => patch({ pdManual: null })}>Kembali ke otomatis</Button>
                      : <Button variant="ghost" size="sm" icon="fas fa-pen" onClick={() => patch({ pdManual: toPoints(t.pdOtomatis) })}>Edit kalimat</Button>}
                  </div>
                  {isi.pdManual && <p className="mt-1 text-xs text-slate-600">Perubahan kab/kota tidak lagi mengubah kalimat ini. Pastikan isinya sama dengan peta di infografis.</p>}
                </Field>
              </div>
            </FormCard>

            <FormCard title="Bagian Tambahan" subtitle="Opsional, mis. dinamika atmosfer atau gelombang tinggi" icon="fas fa-layer-group">
              <div className="space-y-4">
                {isi.bagian.map((b, i) => (
                  <div key={b.id} className="rounded-xl border border-[#E6E7E8] p-4">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <input value={b.judul} maxLength={120} onChange={(e) => patchBagian(b.id, { judul: e.target.value })} className={fieldClass({ size: 'sm', className: 'sm:!w-72' })} placeholder="Judul bagian" aria-label={`Judul bagian tambahan ${i + 1}`} />
                      <select value={b.posisi} onChange={(e) => patchBagian(b.id, { posisi: e.target.value })} className={fieldClass({ size: 'sm', className: '!w-auto' })} aria-label={`Letak bagian tambahan ${i + 1}`}>
                        <option value="sebelum">Sebelum Peringatan Dini</option>
                        <option value="sesudah">Sesudah Peringatan Dini</option>
                      </select>
                      <select value={b.gaya} onChange={(e) => patchBagian(b.id, { gaya: e.target.value })} className={fieldClass({ size: 'sm', className: '!w-auto' })} aria-label={`Bentuk bagian tambahan ${i + 1}`}>
                        <option value="paragraf">Paragraf</option>
                        <option value="butir">Butir</option>
                      </select>
                      <Button variant="ghost" size="sm" icon="fas fa-trash" onClick={() => patch({ bagian: isi.bagian.filter((x) => x.id !== b.id) })}>Hapus</Button>
                    </div>
                    <NarrativeList points={b.isi} onChange={(v) => patchBagian(b.id, { isi: v })} disabled={isLocked} accentColor="indigo" />
                  </div>
                ))}
                {isi.bagian.length < 5 && (
                  <div className="flex flex-wrap gap-1.5">
                    {TEMPLATE_BAGIAN.map((b) => (
                      <Button key={b.label} variant="secondary" size="sm" icon="fas fa-plus"
                        onClick={() => patch({ bagian: [...isi.bagian, { id: newId(), judul: b.judul ?? b.label, posisi: b.posisi, gaya: b.gaya, isi: toPoints([]) }] })}>
                        {b.label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </FormCard>

            <FormCard title="Himbauan" icon="fas fa-bullhorn" tone="warning" actions={judulInput('himbauanJudul', 'Judul bagian himbauan di dokumen')}>
              <div className="space-y-4">
                <HimbauanList items={isi.himbauan} onChange={(v) => patch({ himbauan: v })} ikon={opts?.ikon || []} />
                <Field label="Kalimat penutup" htmlFor="sp-penutup">
                  <input id="sp-penutup" value={isi.penutup} maxLength={500} onChange={(e) => patch({ penutup: e.target.value })} className={fieldClass()} />
                </Field>
              </div>
            </FormCard>

            <FormCard title="Gambar & Glosarium Infografis" subtitle="Opsional, tidak masuk dokumen" icon="fas fa-images">
              <div className="space-y-5">
                <div className="grid gap-4 md:grid-cols-3">
                  <GambarInput label="Foto cover" value={gambar.cover} onChange={gantiCover} onError={(m) => showToast(m, 'error')} />
                  {[0, 1].map((i) => (
                    <GambarInput key={i} label={`Citra analisis ${i + 1}`} withJudul value={gambar.citra[i]} onError={(m) => showToast(m, 'error')}
                      onChange={(v) => gantiCitra(i, v)} />
                  ))}
                </div>
                <Field label="Glosarium">
                  <BarisList items={t.glosarium} manual={isi.glosariumManual != null} onChange={(v) => patch({ glosariumManual: v })} keys={['istilah', 'arti']}
                    labels={['Istilah', 'Arti']} maxLen={[60, 300]} max={8} addLabel="Tambah istilah" emptyText="Belum ada istilah yang dikenali di teks." />
                </Field>
              </div>
            </FormCard>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-24">
            <FormCard title="Siaran Pers Terakhir" icon="fas fa-list">
              {list.length === 0 ? <p className="text-sm text-slate-500">Belum ada siaran pers tersimpan.</p> : (
                <ul className="space-y-2">
                  {list.map((it) => (
                    <li key={it.id} className={`rounded-xl border px-3 py-2 ${editId === it.id ? 'border-[#1A499A] bg-[#1A499A]/5' : 'border-[#E6E7E8]'}`}>
                      <p className="break-words font-display text-sm font-semibold text-[#182168]">{it.judul}</p>
                      <p className="mt-0.5 text-xs text-slate-600">Surat {tglDmy(it.tglId)}, berlaku {it.periode}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1"><Badge tone={QC_TONE[it.statusQC]}>{it.statusQC}</Badge></div>
                      <div className="mt-1 flex flex-wrap">
                        <Button variant="ghost" size="sm" icon="fas fa-pen" onClick={() => buka(it.id)} disabled={!opts}>Edit</Button>
                        <Button variant="ghost" size="sm" icon="fas fa-file-pdf" onClick={() => unduh(it.id, 'pdf')}>PDF</Button>
                        <Button variant="ghost" size="sm" icon="fas fa-file-word" onClick={() => unduh(it.id, 'docx')}>DOCX</Button>
                        <Button variant="ghost" size="sm" icon="fas fa-copy" title="Salin sebagai siaran pers baru" onClick={() => buka(it.id, { salin: true })} disabled={!opts}>Salin</Button>
                        <Button variant="ghost" size="sm" icon="fas fa-trash" title="Hapus" aria-label={`Hapus ${it.judul}`} onClick={() => handleDelete(it)} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </FormCard>
          </aside>
        </div>
      </ProductFormLayout>

      {pdf.open && (
        <PreviewPdfModal url={pdf.url} saving={saving} canSave={Boolean(ready)} onClose={tutupPdf}
          onSave={() => handleSave()} onSaveDownload={() => handleSave({ download: true })} />
      )}

      <ArchiveInfographicModal
        isOpen={info.open}
        onClose={() => setInfo((prev) => ({ ...prev, open: false, slides: [] }))}
        title={identitas.judul || 'Siaran Pers'}
        subtitle="Preview dari isian form, belum disimpan"
        slides={info.slides}
        loading={info.loading}
        productType="siaran-pers"
        tglId={date}
        previewOnly
        groups={info.groups || []}
        groupId={info.groupId || null}
        onGroupChange={(g) => handlePreviewInfografis(g)}
        theme={info.theme || 'biru'}
        themeSupported={Boolean(info.themeSupported)}
        onThemeChange={(th) => handlePreviewInfografis(info.groupId, th)}
        primaryAction={{ label: 'Simpan', busyLabel: 'Menyimpan...', busy: saving, disabled: saving || !ready, onClick: () => handleSave() }}
      />

      <StatusModal
        isOpen={savedModal}
        title="Berhasil!"
        message="Siaran pers tersimpan dan menunggu QC. Setelah QC PASS di Dashboard, infografisnya bisa dikirim ke sosmed."
        showRedirect
        onClose={() => setSavedModal(false)}
        onRedirect={() => navigate('/')}
      />
    </>
  );
}
