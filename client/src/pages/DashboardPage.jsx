import React, { useState, useEffect } from 'react';
import {
  CloudRain,
  Globe,
  Bell,
  Zap,
  LayoutDashboard,
  Wind,
  LogIn,
  Send,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDashboard } from '@/hooks/useDashboard';
import { useDataChange } from '@/hooks/useRealtime';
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
import ProductionBoard, { BoardFrame } from '@/components/dashboard/ProductionBoard';
import ArchiveHistoryDrawer from '@/components/dashboard/ArchiveHistoryDrawer';
import { useToast } from '@/context/ToastContext';
import ArsipTable from '@/components/dashboard/ArsipTable';
import AtmosferCarousel from '@/components/dashboard/AtmosferCarousel';
import SupergraphicPattern from '@/components/shared/SupergraphicPattern';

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
      const res = await api.publishSosmed({ type: row.type, tglId: infoModal.tglId || row.tglId, recordId: row.recordId, groupId: infoModal.groupId, theme: infoModal.theme });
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
    if (row.type === 'bandara') return handleDownloadBandara(row);
    return handlePrintPuppeteer(row);
  };
  const {
    data, loading, refreshData, confirmModal, setConfirmModal,
    previewHarian, setPreviewHarian, previewMingguan, setPreviewMingguan, previewBandara, setPreviewBandara,
    executeApproveQC, handlePreview, handleDownload, handleSendWhatsapp,
    handleNavHarian, handleNavMingguan, handleNavBandara, handlePrintPuppeteer, handleDownloadBandara,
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

  // Papan Produksi: status dihitung di server (GET /api/dashboard/production-status).
  // Dimuat ulang tiap 60 detik dan setiap kali data arsip berubah (setelah QC/kirim sosmed).
  const [prodStatus, setProdStatus] = useState({ loading: true, cards: [], others: [], summary: null, error: '' });
  const [historyRow, setHistoryRow] = useState(null);
  const [statusTick, setStatusTick] = useState(0);
  const [contentTick, setContentTick] = useState(0);
  useDataChange(['taf', 'metar'], () => setStatusTick((n) => n + 1), { includeOwn: true });
  useDataChange(['konten'], () => setContentTick((n) => n + 1));
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let alive = true;
    const load = () => api.getProductionStatus()
      .then((res) => alive && setProdStatus({ loading: false, cards: res.cards || [], others: res.others || [], summary: res.summary || null, error: '' }))
      .catch((err) => alive && setProdStatus((prev) => ({ ...prev, loading: false, error: err.message || 'Gagal memuat status produk' })));
    load();
    const interval = setInterval(load, 60000);
    return () => { alive = false; clearInterval(interval); };
  }, [isAuthenticated, data, statusTick]);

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
  }, [contentTick]);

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
    'database-metar': (_row, params) => (params?.validator
      ? navigate('/metar-validator', { state: { sandi: params.sandi, refDate: params.refDate } })
      : navigate('/database/metar')),
    'database-met-report': () => navigate('/database/met-report'),
  };

  // Baris arsip untuk aksi QC, preview, unduh, dan sosmed (Lewotobi: per id terbitan). Cadangan dari kartu bila arsip belum dimuat.
  const rowForCard = (card) => {
    if (!card.rowRef) return null;
    const { type, tglId, recordId = tglId } = card.rowRef;
    const found = data.find((d) => d.type === type && d.tglId === tglId && type !== 'lewotobi');
    return found || {
      id: `${type}_${recordId}`, type, tglId, recordId, recordKey: String(recordId), subType: card.label,
      forecaster: card.meta?.forecaster || '-', statusQC: card.meta?.statusQC, statusSosmed: card.meta?.statusSosmed,
    };
  };

  const boardHandlers = (card, row) => {
    const nav = NAV_BY_CARD[card.id] || (() => PRODUCT_META[card.id] && navigate(PRODUCT_META[card.id].path));
    return {
      onCreate: () => nav(null),
      onEdit: (r) => (r.type === 'lewotobi' ? navigate(`/lewotobi?id=${r.recordId}`) : nav(r)),
      onOpen: (params) => nav(row, params),
      onQc: (r) => setConfirmModal({ isOpen: true, row: r }),
      onSend: (r) => handleOpenInfographic(r, { send: true }),
      onPreview: handlePreview,
      onDownload: handlePrintPuppeteer,
      onHistory: (r) => setHistoryRow({ ...r, recordKey: r.recordKey || r.tglId }),
    };
  };

  return (
    <div className="min-h-full bg-[#F3F5F8] text-slate-900 font-sans selection:bg-[#4D99D3]/20 pb-8">
      <main className="@container w-full p-3 animate-fade-in-up">
        {/* Layar lebar (isi ≥ 1440px): Arsip masuk ke bawah papan. Lebih sempit: Arsip selebar halaman karena tabelnya butuh 1088px. */}
        <div className="grid grid-cols-1 lg:grid-cols-12 @min-[1440px]:grid-rows-[auto_1fr] gap-3 items-start">
          {/* KIRI: Papan Produksi (jam UTC & WITA menyatu di kepala papan) */}
          <div className={`lg:col-span-8 @min-[1440px]:col-span-9 min-w-0 ${isAuthenticated ? 'lg:self-stretch @min-[1440px]:self-start' : ''}`}>
            {isAuthenticated ? (
              <ProductionBoard
                status={prodStatus}
                busy={loading}
                getRow={rowForCard}
                getIcon={(id) => PRODUCT_META[id]?.icon}
                getHandlers={boardHandlers}
                others={prodStatus.others.map((id) => PRODUCT_META[id]).filter(Boolean)}
                onOpenModule={(p) => navigate(p.path)}
              />
            ) : (
              <BoardFrame>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-4 py-5">
                  <p className="max-w-xl text-sm text-ink-soft">Status produksi, arsip, logbook, dan tools tersedia setelah login.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/forecaster-login')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#1A499A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#182168]"
                  >
                    <LogIn size={16} aria-hidden="true" /> Login Forecaster
                  </button>
                </div>
              </BoardFrame>
            )}
            {/* Tamu tidak punya kartu lain di kolom kiri */}
            {!isAuthenticated && <div className="mt-3"><AtmosferCarousel /></div>}
          </div>

          {/* KANAN: Tools, Quick Links, Performa, Dinamika Atmosfer, Logbook/SOP */}
          <div className="lg:col-span-4 @min-[1440px]:col-span-3 @min-[1440px]:row-span-2 space-y-3 flex flex-col min-w-0">
            {/* 1. Tools: alat bantu, dibuka sebagai modal atau halaman penuh */}
            {isAuthenticated && <ToolsCard />}

            {/* 2. Quick Access Resources */}
            <div className="bg-gradient-to-br from-[#1A499A] to-[#182168] px-4 py-3 rounded-2xl text-white shadow-sm relative overflow-hidden border border-[#4D99D3]/25 space-y-2">
              <SupergraphicPattern position="top-right" size="xs" variant="dark" opacity={0.07} />
              <h3 className="relative z-10 text-[10px] font-black text-[#9CC8EC] uppercase tracking-[0.18em] flex items-center gap-1.5">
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
            {isAuthenticated && (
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
            )}

            {/* 4. Dinamika Atmosfer */}
            {isAuthenticated && <AtmosferCarousel />}

            {/* 5. Tabbed Digital Logbook (24H) & SOP Checklist */}
            {isAuthenticated && (
              <LogbookSopCard
                logNotes={logNotes}
                newLog={newLog}
                setNewLog={setNewLog}
                onSendLog={sendLog}
              />
            )}
          </div>

          {isAuthenticated && (
          <div className="lg:col-span-12 @min-[1440px]:col-span-9 min-w-0">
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
          </div>
          )}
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
        subtitle={!infoModal.send ? undefined : infoModal.row?.expired
          ? 'Masa berlaku terbitan ini sudah lewat. Pastikan memang masih perlu dikirim ke sosmed.'
          : 'Periksa infografis, lalu tekan Kirim ke Sosmed'}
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
