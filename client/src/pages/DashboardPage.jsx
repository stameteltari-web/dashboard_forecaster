import React, { useState, useEffect } from 'react';
import {
  CloudRain,
  Globe,
  Bell,
  Zap,
  LayoutDashboard,
  Wind,
  LogIn,
  Lock,
  Send,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDashboard } from '@/hooks/useDashboard';
import { useAuth } from '@/context/AuthContext';
import api from '@/api/client';
import { ALL_PRODUCTS, DATABASE_NAV } from '@/components/layout/navConfig';

import LogbookSopCard from '@/components/dashboard/LogbookSopCard';
import ToolsCard from '@/components/dashboard/ToolsCard';
import ForecasterPerformanceCard from '@/components/dashboard/ForecasterPerformanceCard';
import { ConfirmModal } from '@/components/Modals';
import PreviewHarianModal from '@/components/modals/PreviewHarianModal';
import PreviewMingguanModal from '@/components/modals/PreviewMingguanModal';
import PreviewBandaraModal from '@/components/modals/PreviewBandaraModal';
import ArchiveInfographicModal from '@/components/modals/ArchiveInfographicModal';
import ProductionTile, { ModuleTile } from '@/components/dashboard/ProductionTile';
import ArchiveHistoryDrawer from '@/components/dashboard/ArchiveHistoryDrawer';
import { useToast } from '@/context/ToastContext';
import ArsipTable from '@/components/dashboard/ArsipTable';
import AtmosferCarousel from '@/components/dashboard/AtmosferCarousel';
import SupergraphicPattern from '@/components/shared/SupergraphicPattern';

/* ── Login Required Card (shown to guests) ── */
// Prop `icon` masih dikirim pemanggil tetapi tidak dipakai (kartu selalu menampilkan ikon gembok).
function LoginRequiredCard({ title, description }) {
  const navigate = useNavigate();
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col items-center justify-center text-center space-y-3 relative overflow-hidden">
      <SupergraphicPattern position="bottom-right" size="xs" variant="light" opacity={0.04} />
      <div className="relative z-10 flex flex-col items-center gap-3">
        <div className="w-14 h-14 rounded-2xl bg-[#182168]/5 border border-[#4D99D3]/20 flex items-center justify-center">
          <Lock size={22} className="text-[#1A499A]" />
        </div>
        <div>
          <h3 className="text-sm font-black text-[#182168] uppercase tracking-wider">{title}</h3>
          <p className="text-[10px] text-slate-400 mt-1 font-medium">{description}</p>
        </div>
        <button
          onClick={() => navigate('/forecaster-login')}
          className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#1A499A] to-[#182168] text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md hover:shadow-lg transition-all active:scale-95"
        >
          <LogIn size={13} /> Login untuk Akses
        </button>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [infoModal, setInfoModal] = useState({ open: false, title: '', slides: [], loading: false, missingImages: [], row: null, tglId: '', send: false, groups: [], groupId: null, theme: 'biru', themeSupported: false });
  const [publishing, setPublishing] = useState(false);

  // send = true: dibuka dari tombol Kirim Sosmed → preview infografis dengan tombol Kirim.
  // groupId: grup infografis yang dirender (kosong = grup bawaan); pemilih grup tampil bila > 1 grup aktif.
  // theme: mode warna slide ('biru' | 'putih'); toggle tampil bila ada slide yang mendukung.
  const handleOpenInfographic = async (row, { send = false, groupId = null, theme = 'biru' } = {}) => {
    setInfoModal((prev) => ({
      open: true,
      title: `${row.subType || row.type} (${row.tglId})`,
      slides: [],
      loading: true,
      missingImages: [],
      row,
      tglId: '',
      send,
      groups: prev.row === row ? prev.groups : [],
      groupId,
      theme,
      themeSupported: prev.row === row ? prev.themeSupported : false,
    }));
    try {
      const [res, groupRes] = await Promise.all([
        api.renderArchiveInfographic({
          type: row.type,
          recordId: row.recordId,
          tglId: row.tglId,
          groupId: groupId || undefined,
          theme,
        }),
        api.getActiveInfographicGroups(row.type).catch(() => null),
      ]);
      setInfoModal((prev) => ({
        ...prev,
        slides: res.slides || [],
        missingImages: res.missingImages || [],
        tglId: res.tglId || row.tglId,
        groups: groupRes?.groups || [],
        groupId: res.group?.id || null,
        theme: res.theme || theme,
        themeSupported: !!res.themeSupported,
        loading: false,
      }));
    } catch (err) {
      setInfoModal({ open: false, title: '', slides: [], loading: false, missingImages: [], row: null, tglId: '', send: false, groups: [], groupId: null, theme: 'biru', themeSupported: false });
      showToast(err.message || 'Gagal memuat infografis arsip', 'error');
    }
  };

  // Kirim sosmed: server membuat caption (AI → manual acak), lalu render+unggah+kirim ke n8n di latar belakang.
  const handlePublishSosmed = async () => {
    const row = infoModal.row;
    if (!row) return;
    setPublishing(true);
    try {
      const res = await api.publishSosmed({ type: row.type, tglId: infoModal.tglId || row.tglId, groupId: infoModal.groupId, theme: infoModal.theme });
      showToast(
        res.captionSource === 'ai'
          ? 'Dikirim ke sosmed dengan caption AI. Proses berjalan di latar belakang.'
          : 'Dikirim ke sosmed dengan caption manual (AI tidak tersedia). Proses berjalan di latar belakang.',
        'success'
      );
      setInfoModal({ open: false, title: '', slides: [], loading: false, missingImages: [], row: null, tglId: '', send: false, groups: [], groupId: null, theme: 'biru', themeSupported: false });
      refreshData();
      // Status Sending → Terkirim / ERROR / Belum Dikonfirmasi setelah n8n membalas (maks. ±2 menit termasuk render).
      [20000, 60000, 130000].forEach((ms) => setTimeout(() => refreshData(), ms));
    } catch (err) {
      if (err.status === 401 || err.isUnauthorized) return;
      showToast(err.message || 'Gagal mengirim ke sosmed', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleArchivePreview = (row) => {
    if (row.type === 'nowcasting') {
      navigate(`/nowcasting?id=${row.recordId}&tab=infographic`);
      return;
    }
    if (row.type === 'aerodrome' || row.type === 'flight' || row.type === 'lewotobi') {
      if (row.pdfUrl) {
        window.open(row.pdfUrl, '_blank', 'noopener,noreferrer');
      } else {
        showToast('PDF belum tersedia untuk arsip ini', 'info');
      }
      return;
    }
    return handlePreview(row);
  };

  const handleArchivePrint = (row) => {
    if (row.type === 'aerodrome' || row.type === 'flight' || row.type === 'lewotobi') {
      if (row.pdfUrl) {
        const link = document.createElement('a');
        link.href = row.pdfUrl;
        link.setAttribute('download', '');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        showToast('PDF belum tersedia untuk diunduh', 'info');
      }
      return;
    }
    return handlePrintPuppeteer(row);
  };
  const {
    data, loading, refreshData, confirmModal, setConfirmModal,
    previewHarian, setPreviewHarian, previewMingguan, setPreviewMingguan, previewBandara, setPreviewBandara,
    executeApproveQC, handlePreview, handleDownload, handleSendWhatsapp,
    handleNavHarian, handleNavMingguan, handleNavBandara, handlePrintPuppeteer,
  } = useDashboard();

  // Logbook State (24 Jam Terakhir)
  const [logNotes, setLogNotes] = useState([]);
  const [newLog, setNewLog] = useState('');

  // Quick Links State
  const [quickLinks, setQuickLinks] = useState([]);
  const [myTodayShift, setMyTodayShift] = useState(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setMyTodayShift(null);
      return;
    }
    api.getMyTodaySop()
      .then((res) => setMyTodayShift(res))
      .catch(() => setMyTodayShift(null));
  }, [isAuthenticated]);

  // Time State
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (date, offset = 0) => {
    const d = new Date(date.getTime() + offset * 3600000);
    return d.toLocaleTimeString('en-GB', { hour12: false });
  };

  // Prioritas & Status Produk: status dihitung di server (GET /api/dashboard/production-status).
  // Dimuat ulang tiap 60 detik dan setiap kali data arsip berubah (setelah QC/kirim sosmed).
  const [prodStatus, setProdStatus] = useState({ loading: true, cards: [], others: [], summary: null, error: '' });
  const [historyRow, setHistoryRow] = useState(null);
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let alive = true;
    const load = () => api.getProductionStatus()
      .then((res) => alive && setProdStatus({ loading: false, cards: res.cards || [], others: res.others || [], summary: res.summary || null, error: '' }))
      .catch((err) => alive && setProdStatus((prev) => ({ ...prev, loading: false, error: err.message || 'Gagal memuat status produk' })));
    load();
    const interval = setInterval(load, 60000);
    return () => { alive = false; clearInterval(interval); };
  }, [isAuthenticated, data]);

  useEffect(() => {
    const fetchAuxiliaryData = async () => {
      try {
        // Produk yang tampil (visibleIds) kini dibaca server di /api/dashboard/production-status.
        const [logsRes, linksRes] = await Promise.all([
          api.getLogbook(),
          api.getQuickLinks(),
        ]);
        setLogNotes(logsRes);
        setQuickLinks(linksRes);
      } catch (err) {
        console.error('Failed fetching aux data', err);
      }
    };
    fetchAuxiliaryData();
    const interval = setInterval(fetchAuxiliaryData, 60000);
    return () => clearInterval(interval);
  }, []);

  const sendLog = async (e) => {
    e.preventDefault();
    if (!newLog.trim()) return;
    try {
      const added = await api.createLogbook(newLog);
      setLogNotes([...logNotes, added]);
      setNewLog('');
    } catch (err) {
      console.error(err);
    }
  };

  const PRODUCT_META = Object.fromEntries([...ALL_PRODUCTS, ...DATABASE_NAV].map((p) => [p.id, p]));
  const NAV_BY_CARD = {
    harian: (row) => handleNavHarian(row),
    mingguan: (row) => handleNavMingguan(row),
    bandara: (row) => handleNavBandara(row),
    aerodrome: () => navigate('/aerodrome'),
    flight: () => navigate('/flight-doc'),
    // Kartu TAF Hari Ini: params.validator → buka TAF Validator pada slot itu (sandi lewat state, bukan URL).
    'database-taf': (_row, params) => (params?.validator
      ? navigate('/taf-validator', { state: { tafSlot: { tanggal: params.tanggal, jam: params.jam }, sandi: params.sandi || '' } })
      : navigate('/database/taf')),
    'database-metar': () => navigate('/database/metar'),
  };

  // Baris arsip untuk aksi Harian/Mingguan/Bandara (QC, preview, unduh, sosmed). Cadangan dari kartu bila arsip belum dimuat.
  const rowForCard = (card) => {
    if (!card.rowRef) return null;
    const { type, tglId } = card.rowRef;
    const found = data.find((d) => d.type === type && d.tglId === tglId);
    return found || {
      id: `${type}_${tglId}`, type, tglId, recordId: tglId, recordKey: tglId, subType: card.label,
      forecaster: card.meta?.forecaster || '-', statusQC: card.meta?.statusQC, statusSosmed: card.meta?.statusSosmed,
    };
  };

  const otherTiles = (prodStatus.others || [])
    .map((id) => PRODUCT_META[id])
    .filter(Boolean);

  return (
    <div className="min-h-full bg-[#F3F5F8] text-slate-900 font-sans selection:bg-[#4D99D3]/20 pb-8">
      <main className="w-full p-3 space-y-3 animate-fade-in-up">
        {/* SPLIT FOCUS MAIN GRID (uniform 12px outer padding & inter-card gap) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* BAGIAN KIRI (8/9 KOLOM): DINAMIKA ATMOSFER -> STATUS PRODUK (4 PER BARIS) */}
          <div className="lg:col-span-8 2xl:col-span-9 space-y-3 min-w-0">
            {/* 1. Dinamika Atmosfer */}
            <AtmosferCarousel />

            {/* 2. Prioritas & Status Produk (maks. 3 kartu per baris) */}
            {isAuthenticated ? (
            <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-sm">
              <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-500 shrink-0">
                    <Zap size={16} className="fill-amber-400" />
                  </span>
                  <div>
                    <h2 className="font-display text-sm sm:text-base font-extrabold tracking-wide text-[#182168] uppercase">
                      Prioritas & Status Produk
                    </h2>
                    <p className="text-xs text-slate-400">Monitoring kelengkapan dokumen & jadwal operasional harian</p>
                  </div>
                </div>
                {prodStatus.summary && (
                  <div className="self-start flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-medium bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200/60 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-amber-700 font-semibold">
                      <span className={`w-2 h-2 rounded-full bg-amber-500 ${prodStatus.summary.action ? 'animate-pulse' : ''}`} />
                      {prodStatus.summary.action} perlu tindakan
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="inline-flex items-center gap-1.5 text-[#1A499A]">
                      <span className="w-2 h-2 rounded-full bg-[#4D99D3]" />
                      {prodStatus.summary.progress} proses
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      {prodStatus.summary.done} selesai
                    </span>
                  </div>
                )}
              </div>

              {prodStatus.error && (
                <p className="mt-3 text-xs font-semibold text-red-600">{prodStatus.error}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
                {prodStatus.loading && prodStatus.cards.length === 0 && [0, 1, 2].map((i) => (
                  <div key={i} className="h-[210px] rounded-2xl border border-slate-200 bg-slate-50 animate-pulse" />
                ))}
                {prodStatus.cards.map((card) => {
                  const row = rowForCard(card);
                  const nav = NAV_BY_CARD[card.id] || (() => PRODUCT_META[card.id] && navigate(PRODUCT_META[card.id].path));
                  return (
                    <ProductionTile
                      key={card.id}
                      card={card}
                      row={row}
                      Icon={PRODUCT_META[card.id]?.icon}
                      busy={loading && !!row}
                      onCreate={() => nav(null)}
                      onEdit={(r) => nav(r)}
                      onQc={(r) => setConfirmModal({ isOpen: true, row: r })}
                      onSend={(r) => handleOpenInfographic(r, { send: true })}
                      onPreview={handlePreview}
                      onDownload={handlePrintPuppeteer}
                      onHistory={(r) => setHistoryRow({ ...r, recordKey: r.recordKey || r.tglId })}
                      onOpen={(params) => nav(row, params)}
                    />
                  );
                })}
                {otherTiles.map((p) => (
                  <ModuleTile key={p.id} title={p.label} subtitle={p.shortSubtitle || p.subtitle || ''} Icon={p.icon} onNav={() => navigate(p.path)} />
                ))}
              </div>
            </section>
            ) : (
              <LoginRequiredCard
                title="Status Produksi"
                description="Login untuk melihat status produksi harian, mingguan, dan bandara"
              />
            )}

          </div>

          {/* BAGIAN KANAN (4/3 KOLOM): JAM + TOOLS + QUICK LINKS + PERFORMA + LOGBOOK/SOP TAB */}
          <div className="lg:col-span-4 2xl:col-span-3 space-y-3 flex flex-col min-w-0">
            {/* 1. Jam Operasional UTC & WITA */}
            <div className="bg-[#182168] text-white rounded-2xl px-4 py-3 relative overflow-hidden shadow-sm border border-[#1A499A]/40">
              <SupergraphicPattern position="bottom-right" size="xs" variant="dark" opacity={0.07} />
              <div className="relative z-10 flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono font-bold tracking-[0.18em] uppercase text-white/75">
                  Chronometer Operasional
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8DC341] animate-pulse" />
                  <span className="text-[10px] font-bold text-[#8DC341] font-mono uppercase">
                    Live
                  </span>
                </div>
              </div>

              <div className="relative z-10 grid grid-cols-2 gap-3 items-center">
                <div>
                  <p className="text-[10px] font-mono font-bold text-white/60 uppercase tracking-widest">
                    UTC
                  </p>
                  <div className="font-mono text-2xl font-bold tracking-tight">
                    {formatTime(time, -8).split(':')[0]}
                    <span className="animate-pulse text-[#FAC016]">:</span>
                    {formatTime(time, -8).split(':')[1]}
                    <span className="text-white/45 text-sm ml-0.5">
                      {time.getSeconds().toString().padStart(2, '0')}
                    </span>
                  </div>
                </div>
                <div className="border-l border-white/10 pl-3">
                  <p className="text-[10px] font-mono font-bold text-[#4D99D3] uppercase tracking-widest">
                    WITA
                  </p>
                  <div className="font-mono text-2xl font-bold tracking-tight text-[#4D99D3]">
                    {formatTime(time).split(':')[0]}
                    <span className="animate-pulse text-[#FAC016]">:</span>
                    {formatTime(time).split(':')[1]}
                    <span className="text-[#4D99D3]/50 text-sm ml-0.5">
                      {time.getSeconds().toString().padStart(2, '0')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Tools: alat bantu, dibuka sebagai modal atau halaman penuh */}
            {isAuthenticated && <ToolsCard />}

            {/* 3. Quick Access Resources */}
            <div className="bg-gradient-to-br from-[#1A499A] to-[#182168] px-4 py-3 rounded-2xl text-white shadow-sm relative overflow-hidden border border-[#4D99D3]/25 space-y-2">
              <SupergraphicPattern position="top-right" size="xs" variant="dark" opacity={0.07} />
              <h3 className="relative z-10 text-[10px] font-black text-[#4D99D3] uppercase tracking-[0.18em] flex items-center gap-1.5">
                <Zap size={12} className="text-[#FAC016] fill-[#FAC016]" /> Quick Links
              </h3>
              <div className="relative z-10 flex flex-wrap gap-1.5 items-center">
                {quickLinks.map((item, i) => {
                  const icons = {
                    Globe,
                    Wind,
                    Zap,
                    FileText: LayoutDashboard,
                    CloudRain,
                    AlertTriangle: Bell,
                  };
                  const ItemIcon = icons[item.icon] || Globe;
                  return (
                    <a
                      key={i}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl ${
                        item.color || 'bg-white/10'
                      } hover:brightness-110 transition-all shadow-xs border border-white/15 active:scale-95 text-[10px] font-black uppercase tracking-tight`}
                    >
                      <ItemIcon size={12} className="shrink-0" />
                      <span className="truncate max-w-[125px]">{item.label}</span>
                    </a>
                  );
                })}
                {quickLinks.length === 0 && (
                  <span className="text-[10px] font-bold text-white/60 italic">
                    Memuat tautan cepat...
                  </span>
                )}
              </div>
            </div>

            {/* 4. Performa Prakirawan & Shift Hari Ini */}
            {isAuthenticated ? (
              <>
                {/* Shift Dinas Hari Ini sementara di-hide bersama menu Jadwal Dinas & Tukar Shift */}
                {/* {myTodayShift?.hasPublishedSchedule && (
                  <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Shift Dinas Hari Ini
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        {myTodayShift.activeShift ? (
                          <>
                            <span
                              style={{
                                backgroundColor: myTodayShift.activeShift.color_hex,
                                color: myTodayShift.activeShift.text_color_hex,
                              }}
                              className="px-2 py-0.5 rounded-md border border-slate-300 text-xs font-black shrink-0"
                            >
                              {myTodayShift.activeShift.code}
                            </span>
                            <span className="text-xs font-bold text-[#182168] truncate">
                              {myTodayShift.activeShift.name}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-semibold text-slate-500">Belum terjadwal</span>
                        )}
                      </div>
                      {myTodayShift.nextEntry && (
                        <p className="text-[10px] text-slate-500 mt-1">
                          Berikutnya: <strong>{myTodayShift.nextEntry.duty_date}</strong> ({myTodayShift.nextEntry.shift_label || myTodayShift.nextEntry.shift_code})
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/jadwal-dinas')}
                      className="shrink-0 px-3 py-2 rounded-xl bg-[#182168] hover:bg-[#1A499A] text-white text-[10px] font-black uppercase tracking-wider"
                    >
                      Jadwal & Tukar
                    </button>
                  </div>
                )} */}
                <ForecasterPerformanceCard />
              </>
            ) : (
              <LoginRequiredCard
                title="Performa Prakirawan"
                description="Login untuk melihat statistik performa forecaster"
              />
            )}

            {/* 5. Tabbed Digital Logbook (24H) & SOP Checklist */}
            {isAuthenticated ? (
              <LogbookSopCard
                logNotes={logNotes}
                newLog={newLog}
                setNewLog={setNewLog}
                onSendLog={sendLog}
              />
            ) : (
              <LoginRequiredCard
                title="Logbook & SOP"
                description="Login untuk mengakses logbook digital dan daftar SOP"
              />
            )}
          </div>
        </div>

        {/* ARSIP PRODUK — lebar penuh di bawah grid (Paginasi 10 / 25 / 50) */}
        {isAuthenticated ? (
        <ArsipTable
          data={data}
          loading={loading}
          onRefresh={refreshData}
          onPreview={handleArchivePreview}
          onPrint={handleArchivePrint}
          onInfographic={handleOpenInfographic}
          onNav={(row) => {
            if (row.type === 'harian') return handleNavHarian(row);
            if (row.type === 'mingguan') return handleNavMingguan(row);
            if (row.type === 'bandara') return handleNavBandara(row);
            if (row.type === 'aerodrome') return navigate('/aerodrome');
            if (row.type === 'flight') return navigate('/flight-doc');
            if (row.type === 'lewotobi') return navigate(`/lewotobi?id=${row.recordId}`);
            if (row.type === 'nowcasting') return navigate(`/nowcasting?id=${row.recordId}`);
          }}
          onSosmed={(row) => handleOpenInfographic(row, { send: true })}
          onWhatsapp={handleSendWhatsapp}
          onApproveQC={(row) => setConfirmModal({ isOpen: true, row })}
        />
        ) : (
          <LoginRequiredCard
            title="Arsip Produk"
            description="Login untuk melihat riwayat dan arsip produk cuaca"
          />
        )}
      </main>

      {/* MODALS */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Konfirmasi QC"
        message={`Setujui QC (QC PASS) untuk ${confirmModal.row?.type.toUpperCase()} tanggal ${confirmModal.row?.tglId}?`}
        onConfirm={executeApproveQC}
        onCancel={() => setConfirmModal({ isOpen: false, row: null })}
        confirmText="Setujui Sekarang"
        type="info"
      />

      {previewHarian.data && (
        <PreviewHarianModal
          isOpen={previewHarian.open}
          onClose={() => setPreviewHarian({ open: false, data: null })}
          onDownload={() => handleDownload('harian', previewHarian.data.date)}
          {...previewHarian.data}
        />
      )}

      {previewMingguan.data && (
        <PreviewMingguanModal
          isOpen={previewMingguan.open}
          onClose={() => setPreviewMingguan({ open: false, data: null })}
          onDownload={() => handleDownload('mingguan', previewMingguan.data.date)}
          {...previewMingguan.data}
        />
      )}

      {previewBandara.data && (
        <PreviewBandaraModal
          isOpen={previewBandara.open}
          onClose={() => setPreviewBandara({ open: false, data: null })}
          onDownload={() => handleDownload('bandara', previewBandara.data.date)}
          date={previewBandara.data.tglId}
          forecaster={previewBandara.data.forecaster}
          warningText={previewBandara.data.peringatan}
          periods={previewBandara.data.raw_json}
        />
      )}

      {historyRow && <ArchiveHistoryDrawer row={historyRow} onClose={() => setHistoryRow(null)} />}

      <ArchiveInfographicModal
        isOpen={infoModal.open}
        onClose={() => setInfoModal({ open: false, title: '', slides: [], loading: false, missingImages: [], row: null, tglId: '', send: false, groups: [], groupId: null, theme: 'biru', themeSupported: false })}
        title={infoModal.title}
        slides={infoModal.slides}
        loading={infoModal.loading}
        missingImages={infoModal.missingImages}
        productType={infoModal.row?.type}
        tglId={infoModal.tglId}
        recordId={infoModal.row?.recordId}
        onRerender={() => infoModal.row && handleOpenInfographic(infoModal.row, { send: infoModal.send, groupId: infoModal.groupId, theme: infoModal.theme })}
        groups={infoModal.groups}
        groupId={infoModal.groupId}
        onGroupChange={(gid) => infoModal.row && handleOpenInfographic(infoModal.row, { send: infoModal.send, groupId: gid, theme: infoModal.theme })}
        theme={infoModal.theme}
        themeSupported={infoModal.themeSupported}
        onThemeChange={(t) => infoModal.row && handleOpenInfographic(infoModal.row, { send: infoModal.send, groupId: infoModal.groupId, theme: t })}
        subtitle={infoModal.send ? 'Periksa infografis, lalu tekan Kirim ke Sosmed' : undefined}
        primaryAction={infoModal.send ? {
          label: 'Kirim ke Sosmed',
          busyLabel: 'Menyiapkan caption...',
          busy: publishing,
          tone: 'send',
          icon: <Send size={13} />,
          onClick: handlePublishSosmed,
        } : null}
      />
    </div>
  );
}
