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
import { ALL_PRODUCTS } from '@/components/layout/navConfig';

import LogbookSopCard from '@/components/dashboard/LogbookSopCard';
import ForecasterPerformanceCard from '@/components/dashboard/ForecasterPerformanceCard';
import { ConfirmModal } from '@/components/Modals';
import PreviewHarianModal from '@/components/modals/PreviewHarianModal';
import PreviewMingguanModal from '@/components/modals/PreviewMingguanModal';
import PreviewBandaraModal from '@/components/modals/PreviewBandaraModal';
import ArchiveInfographicModal from '@/components/modals/ArchiveInfographicModal';
import ProductionTile from '@/components/dashboard/ProductionTile';
import { useToast } from '@/context/ToastContext';
import ArsipTable from '@/components/dashboard/ArsipTable';
import AtmosferCarousel from '@/components/dashboard/AtmosferCarousel';
import SupergraphicPattern from '@/components/shared/SupergraphicPattern';

/* ── Login Required Card (shown to guests) ── */
function LoginRequiredCard({ title, icon: Icon, description }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [infoModal, setInfoModal] = useState({ open: false, title: '', slides: [], loading: false });

  const handleOpenInfographic = async (row) => {
    setInfoModal({
      open: true,
      title: `${row.subType || row.type} (${row.tglId})`,
      slides: [],
      loading: true,
    });
    try {
      const res = await api.renderArchiveInfographic({
        type: row.type,
        recordId: row.recordId,
        tglId: row.tglId,
      });
      setInfoModal((prev) => ({ ...prev, slides: res.slides || [], loading: false }));
    } catch (err) {
      setInfoModal({ open: false, title: '', slides: [], loading: false });
      showToast(err.message || 'Gagal memuat infografis arsip', 'error');
    }
  };

  const handleArchivePreview = (row) => {
    if (row.type === 'nowcasting') {
      navigate(`/nowcasting?id=${row.recordId}&tab=infographic`);
      return;
    }
    if (row.type === 'aerodrome' || row.type === 'flight') {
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
    if (row.type === 'aerodrome' || row.type === 'flight') {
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
  const [infoModal, setInfoModal] = useState({ open: false, title: '', slides: [], loading: false, missingImages: [], row: null, tglId: '', send: false });
  const [publishing, setPublishing] = useState(false);

  // send = true: dibuka dari tombol Kirim Sosmed → preview infografis dengan tombol Kirim.
  const handleOpenInfographic = async (row, { send = false } = {}) => {
    setInfoModal({
      open: true,
      title: `${row.subType || row.type} (${row.tglId})`,
      slides: [],
      loading: true,
      missingImages: [],
      row,
      tglId: '',
      send,
    });
    try {
      const res = await api.renderArchiveInfographic({
        type: row.type,
        recordId: row.recordId,
        tglId: row.tglId,
      });
      setInfoModal((prev) => ({
        ...prev,
        slides: res.slides || [],
        missingImages: res.missingImages || [],
        tglId: res.tglId || row.tglId,
        loading: false,
      }));
    } catch (err) {
      setInfoModal({ open: false, title: '', slides: [], loading: false, missingImages: [], row: null, tglId: '', send: false });
      showToast(err.message || 'Gagal memuat infografis arsip', 'error');
    }
  };

  // Kirim sosmed: server membuat caption (AI → manual acak), lalu render+unggah+kirim ke n8n di latar belakang.
  const handlePublishSosmed = async () => {
    const row = infoModal.row;
    if (!row) return;
    setPublishing(true);
    try {
      const res = await api.publishSosmed({ type: row.type, tglId: infoModal.tglId || row.tglId });
      showToast(
        res.captionSource === 'ai'
          ? 'Dikirim ke sosmed dengan caption AI. Proses berjalan di latar belakang.'
          : 'Dikirim ke sosmed dengan caption manual (AI tidak tersedia). Proses berjalan di latar belakang.',
        'success'
      );
      setInfoModal({ open: false, title: '', slides: [], loading: false, missingImages: [], row: null, tglId: '', send: false });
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
    if (row.type === 'aerodrome' || row.type === 'flight') {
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
    if (row.type === 'aerodrome' || row.type === 'flight') {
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
    executeApproveQC, handlePrintDoc, handlePreview, handleDownload, handleSendWhatsapp,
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

  // Dashboard Products Visibility Config
  const [visibleProductIds, setVisibleProductIds] = useState(['harian', 'mingguan', 'bandara', 'flight']);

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

  // Status computation logic
  const now = new Date();
  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const dayOfWeekStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Makassar',
    weekday: 'short',
  }).format(now);
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const currentDayOfWeek = dayMap[dayOfWeekStr];

  const tomorrow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Makassar' }));
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(tomorrow);

  const harianToday = data.find((d) => d.type === 'harian' && d.tglId === todayStr);
  const getHarianStatus = () => {
    if (!harianToday) return { code: 'A', text: 'Produk harian belum dibuat' };
    if (harianToday.statusQC === 'QC PASS' && harianToday.statusSosmed === 'Terkirim') {
      return { code: 'C', text: 'Selesai!' };
    }
    return { code: 'B', text: 'In Progress' };
  };

  const mingguanToday = data.find((d) => d.type === 'mingguan' && d.tglId === todayStr);
  const getMingguanStatus = () => {
    if (currentDayOfWeek !== 2 && currentDayOfWeek !== 5) {
      return { code: 'A', text: 'Jadwal: Tue/Fri', disabled: true };
    }
    if (!mingguanToday) return { code: 'B', text: 'Belum dibuat', disabled: false };
    if (mingguanToday.statusQC === 'QC PASS' && mingguanToday.statusSosmed === 'Terkirim') {
      return { code: 'D', text: 'Prospek OK!' };
    }
    return { code: 'B', text: 'In Progress', disabled: false };
  };

  const bandaraTomorrow = data.find((d) => d.type === 'bandara' && d.tglId === tomorrowStr);
  const getBandaraStatus = () => {
    if (!bandaraTomorrow) return { code: 'A', text: 'Produk belum dibuat' };
    if (bandaraTomorrow.statusQC === 'QC PASS' && bandaraTomorrow.statusSosmed === 'Terkirim') {
      return { code: 'C', text: 'Selesai!' };
    }
    return { code: 'B', text: 'In Progress' };
  };

  useEffect(() => {
    const fetchAuxiliaryData = async () => {
      try {
        const [logsRes, linksRes, dashProdRes] = await Promise.all([
          api.getLogbook(),
          api.getQuickLinks(),
          api.getDashboardProducts().catch(() => null),
        ]);
        setLogNotes(logsRes);
        setQuickLinks(linksRes);
        if (dashProdRes?.data?.visibleIds) {
          setVisibleProductIds(dashProdRes.data.visibleIds);
        }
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

  const operationalTiles = {
    harian: {
      id: 'harian',
      title: 'Peringatan Dini Harian',
      subtitle: 'DAILY',
      type: 'harian',
      status: getHarianStatus(),
      todayData: harianToday,
      onNav: handleNavHarian,
      accentColor: 'emerald',
      visible: visibleProductIds.includes('harian'),
    },
    mingguan: {
      id: 'mingguan',
      title: 'Prospek Mingguan',
      subtitle: 'SEL / JUM',
      type: 'mingguan',
      status: getMingguanStatus(),
      todayData: mingguanToday,
      onNav: handleNavMingguan,
      accentColor: 'blue',
      visible:
        visibleProductIds.includes('mingguan') &&
        (currentDayOfWeek === 2 || currentDayOfWeek === 5 || Boolean(mingguanToday)),
    },
    bandara: {
      id: 'bandara',
      title: 'Peringatan Bandara',
      subtitle: 'BESOK (H+1)',
      type: 'bandara',
      status: getBandaraStatus(),
      todayData: bandaraTomorrow,
      onNav: handleNavBandara,
      accentColor: 'sky',
      visible: visibleProductIds.includes('bandara'),
    },
  };

  const placeholderTiles = ALL_PRODUCTS
    .filter((p) => !['harian', 'mingguan', 'bandara'].includes(p.id) && visibleProductIds.includes(p.id))
    .map((p) => ({
      id: p.id,
      title: p.label,
      subtitle: p.shortSubtitle || 'UNDER CONSTRUCTION',
      isPlaceholder: true,
      accentColor: p.accentColor || 'slate',
      onNav: () => navigate(p.path),
      visible: true,
    }));

  const productionTiles = [
    operationalTiles.harian,
    operationalTiles.mingguan,
    operationalTiles.bandara,
    ...placeholderTiles,
  ]
    .filter((t) => t.visible !== false)
    .sort((a, b) => {
      const getPriority = (tile) => {
        if (tile.isPlaceholder) return 3;
        if (tile.status?.code === 'C' || tile.status?.code === 'D') return 2;
        if (tile.status?.code === 'A') return 1;
        return 0;
      };
      return getPriority(a) - getPriority(b);
    });

  return (
    <div className="min-h-full bg-[#F3F5F8] text-slate-900 font-sans selection:bg-[#4D99D3]/20 pb-8">
      <main className="w-full p-3 space-y-3 animate-fade-in-up">
        {/* SPLIT FOCUS MAIN GRID (uniform 12px outer padding & inter-card gap) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* BAGIAN KIRI (8/9 KOLOM): DINAMIKA ATMOSFER -> STATUS PRODUK (4 PER BARIS) -> ARSIP */}
          <div className="lg:col-span-8 2xl:col-span-9 space-y-3 min-w-0">
            {/* 1. Dinamika Atmosfer */}
            <AtmosferCarousel />

            {/* 2. Prioritas & Status Produk (Mini Grid: 4 per baris) */}
            {isAuthenticated ? (
            <section className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[15px] font-black text-[#182168] uppercase tracking-[0.18em] flex items-center gap-1.5">
                  <Zap size={14} className="text-[#FAC016] fill-[#FAC016]" /> Prioritas & Status Produk
                </h2>
                <span className="text-[10px] font-bold text-slate-400">
                  {productionTiles.length} Modul
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {productionTiles.map((tile) => (
                  <ProductionTile
                    key={tile.id}
                    {...tile}
                    onPreview={handlePreview}
                    onPrint={handlePrintDoc}
                    onPrintPuppeteer={handlePrintPuppeteer}
                    onSosmed={(row) => handleOpenInfographic(row, { send: true })}
                    onWhatsapp={handleSendWhatsapp}
                    onApproveQC={(row) => setConfirmModal({ isOpen: true, row })}
                  />
                ))}
              </div>
            </section>
            ) : (
              <LoginRequiredCard
                title="Status Produksi"
                description="Login untuk melihat status produksi harian, mingguan, dan bandara"
              />
            )}

            {/* 3. Arsip Produk (Paginasi 10 / 25 / 50) */}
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
          </div>

          {/* BAGIAN KANAN (4/3 KOLOM): JAM + QUICK LINKS + PERFORMA + LOGBOOK/SOP TAB */}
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

            {/* 2. Quick Access Resources */}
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

            {/* 3. Performa Prakirawan & Shift Hari Ini */}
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
                          Berikutnya: <strong>{myTodayShift.nextEntry.duty_date}</strong> ({myTodayShift.nextEntry.shift_code})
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

            {/* 4. Tabbed Digital Logbook (24H) & SOP Checklist */}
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

      <ArchiveInfographicModal
        isOpen={infoModal.open}
        onClose={() => setInfoModal({ open: false, title: '', slides: [], loading: false, missingImages: [], row: null, tglId: '', send: false })}
        title={infoModal.title}
        slides={infoModal.slides}
        loading={infoModal.loading}
        missingImages={infoModal.missingImages}
        productType={infoModal.row?.type}
        tglId={infoModal.tglId}
        recordId={infoModal.row?.recordId}
        onRerender={() => infoModal.row && handleOpenInfographic(infoModal.row, { send: infoModal.send })}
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
