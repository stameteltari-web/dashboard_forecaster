import React, { useState, useEffect, useRef } from 'react';
import { 
  CloudRain, 
  Globe, 
  Clock, 
  Settings, 
  Bell, 
  Zap,
  MessageSquare,
  Send,
  PlusCircle,
  LayoutDashboard,
  Wind
} from 'lucide-react';
import { useDashboard } from '@/hooks/useDashboard';
import { useApp } from '@/context/AppContext';
import clientApi from '@/api/client';

import SOPCard from '@/components/dashboard/SOPCard';
import SosmedQCModal from '@/components/modals/SosmedQCModal';
import { ConfirmModal } from '@/components/Modals';
import PreviewHarianModal from '@/components/modals/PreviewHarianModal';
import PreviewMingguanModal from '@/components/modals/PreviewMingguanModal';
import PreviewBandaraModal from '@/components/modals/PreviewBandaraModal';
import ProductionTile from '@/components/dashboard/ProductionTile';
import ArsipTable from '@/components/dashboard/ArsipTable';
import AtmosferCarousel from '@/components/dashboard/AtmosferCarousel';

export default function DashboardPage() {
  const { user } = useApp();
  const {
    data, loading, refreshData, confirmModal, setConfirmModal, sosmedModal, setSosmedModal,
    previewHarian, setPreviewHarian, previewMingguan, setPreviewMingguan, previewBandara, setPreviewBandara,
    executeApproveQC, handlePrintDoc, handlePreview, handleDownload, handleSendWhatsapp,
    handleNavHarian, handleNavMingguan, handleNavBandara, handlePrintPuppeteer
  } = useDashboard();

  // Atoms Sync State
  const [activeAtmosIndex, setActiveAtmosIndex] = React.useState(0);
  const [isAtmosAnalyzing, setIsAtmosAnalyzing] = React.useState(false);
  const [atmosConfig, setAtmosConfig] = React.useState([]);

  // Logbook State
  const [logNotes, setLogNotes] = useState([]);
  const [newLog, setNewLog] = useState('');

  // Quick Links State
  const [quickLinks, setQuickLinks] = useState([]);

  // Time State
  const [time, setTime] = useState(new Date());
  
  // Horizontal Scroll Ref
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      const onWheel = (e) => {
        if (e.deltaY === 0) return;
        e.preventDefault();
        el.scrollTo({
          left: el.scrollLeft + e.deltaY,
          behavior: 'auto'
        });
      };
      el.addEventListener('wheel', onWheel);
      return () => el.removeEventListener('wheel', onWheel);
    }
  }, []);
  
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (date, offset = 0) => {
    const d = new Date(date.getTime() + offset * 3600000);
    return d.toLocaleTimeString('en-GB', { hour12: false });
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
  };

  // Status computation logic
  const now = new Date();
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const dayOfWeekStr = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Makassar', weekday: 'short' }).format(now);
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const currentDayOfWeek = dayMap[dayOfWeekStr];

  const tomorrow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Makassar' }));
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(tomorrow);

  const harianToday = data.find(d => d.type === 'harian' && d.tglId === todayStr);
  const getHarianStatus = () => {
    if (!harianToday) return { code: 'A', text: 'Produk harian belum dibuat' };
    if (harianToday.statusQC === 'QC PASS' && harianToday.statusSosmed === 'Terkirim') return { code: 'C', text: 'Selesai!' };
    return { code: 'B', text: 'In Progress' };
  };

  const mingguanToday = data.find(d => d.type === 'mingguan' && d.tglId === todayStr);
  const getMingguanStatus = () => {
    if (currentDayOfWeek !== 2 && currentDayOfWeek !== 5) return { code: 'A', text: 'Jadwal: Tue/Fri', disabled: true };
    if (!mingguanToday) return { code: 'B', text: 'Belum dibuat', disabled: false };
    if (mingguanToday.statusQC === 'QC PASS' && mingguanToday.statusSosmed === 'Terkirim') return { code: 'D', text: 'Prospek OK!' };
    return { code: 'B', text: 'In Progress', disabled: false };
  };

  const bandaraTomorrow = data.find(d => d.type === 'bandara' && d.tglId === tomorrowStr);
  const getBandaraStatus = () => {
    if (!bandaraTomorrow) return { code: 'A', text: 'Produk belum dibuat' };
    if (bandaraTomorrow.statusQC === 'QC PASS' && bandaraTomorrow.statusSosmed === 'Terkirim') return { code: 'C', text: 'Selesai!' };
    return { code: 'B', text: 'In Progress' };
  };

  // Fetch Logbook and Quick Links on Mount
  useEffect(() => {
    const fetchAuxiliaryData = async () => {
      try {
        const [logsRes, linksRes] = await Promise.all([
           fetch('/api/logbook'),
           fetch('/api/quicklinks')
        ]);
        if (logsRes.ok) setLogNotes(await logsRes.json());
        if (linksRes.ok) setQuickLinks(await linksRes.json());
      } catch(err) {
        console.error("Failed fetching aux data", err);
      }
    };
    fetchAuxiliaryData();
    const interval = setInterval(fetchAuxiliaryData, 60000);
    return () => clearInterval(interval);
  }, []);

  const sendLog = async (e) => {
     e.preventDefault();
     if(!newLog.trim()) return;
     try {
       const res = await fetch('/api/logbook', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ note: newLog })
       });
       if(res.ok) {
         const added = await res.json();
         setLogNotes([...logNotes, added]);
         setNewLog('');
       }
     } catch(err) {
       console.error(err);
     }
  };

  return (
    <div className="min-h-screen bg-[#f5f7f9] text-slate-900 font-sans selection:bg-blue-100 pb-20">
      
      <main className="container mx-auto px-4 py-8 space-y-10 animate-fade-in-up">
        
        {/* 3. HERO: DUAL CLOCK & QUICK LINKS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[#002d5e] text-white rounded-[2.5rem] p-8 relative overflow-hidden group shadow-2xl">
            <div className="absolute -right-16 -top-16 w-64 h-64 bg-blue-400 rounded-full blur-3xl opacity-30 group-hover:opacity-50 transition-opacity"></div>
            <div className="relative z-10 flex flex-col justify-between h-full gap-8">
              <div className="flex items-center justify-between">
                <span className="px-4 py-1 bg-white/10 backdrop-blur-md rounded-full text-[10px] font-mono font-bold tracking-[0.2em] uppercase">Global Chronometer</span>
                <div className="flex gap-2 items-center">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span className="text-[10px] font-bold text-emerald-400 font-mono uppercase">Live Telemetry Sync</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-8 items-end">
                <div>
                  <p className="text-[10px] font-mono font-bold text-white/50 mb-2 tracking-widest uppercase">Universal Coordinated (UTC)</p>
                  <div className="font-mono text-5xl md:text-6xl font-bold tracking-tight">
                    {formatTime(time, -8).split(':')[0]}<span className="animate-pulse text-white/70">:</span>{formatTime(time, -8).split(':')[1]}<span className="text-white/40 text-3xl ml-1">{time.getSeconds().toString().padStart(2, '0')}</span>
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-mono font-bold text-blue-300 mb-2 tracking-widest uppercase">Central Indonesia (WITA)</p>
                  <div className="font-mono text-5xl md:text-6xl font-bold tracking-tight text-blue-300">
                    {formatTime(time).split(':')[0]}<span className="animate-pulse text-blue-300/70">:</span>{formatTime(time).split(':')[1]}<span className="text-blue-300/40 text-3xl ml-1">{time.getSeconds().toString().padStart(2, '0')}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#002d5e] p-8 rounded-[2.5rem] text-white shadow-2xl relative">
             <div className="relative z-10 h-full flex flex-col justify-between">
                <h3 className="text-[10px] font-black text-blue-200 uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
                  <Zap size={14} className="text-amber-400" /> Quick Access Resources
                </h3>
                <div className="flex overflow-x-auto gap-4 py-4 -my-4 scrollbar-hide snap-x px-2 -mx-2">
                  {quickLinks.map((item, i) => {
                    const icons = { Globe, Wind, Zap, FileText: LayoutDashboard, CloudRain, AlertTriangle: Bell };
                    const ItemIcon = icons[item.icon] || Globe;
                    return (
                      <a key={i} href={item.url} target="_blank" rel="noopener noreferrer" 
                         className={`flex flex-col items-center justify-center p-4 min-w-[100px] h-24 rounded-[1.5rem] ${item.color || 'bg-slate-600'} hover:scale-105 transition-all shadow-lg group border border-white/10 active:scale-95 snap-start shrink-0`}>
                         <span className="mb-2 group-hover:-translate-y-1 transition-transform"><ItemIcon size={22}/></span>
                         <span className="text-[9px] font-black uppercase tracking-tight text-center truncate w-full">{item.label}</span>
                      </a>
                    );
                  })}
                  {quickLinks.length === 0 && (
                    <div className="flex flex-col items-center justify-center p-4 min-w-[100px] h-24 rounded-[1.5rem] bg-white/10 shrink-0">
                       <span className="text-[9px] font-bold text-white/50 uppercase">Loading...</span>
                    </div>
                  )}
                </div>
             </div>
          </div>
        </div>

        {/* 4. MAIN CONTENT GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* PRODUCTION CARDS & ATMOSPHERE */}
          <div className="lg:col-span-8 space-y-8 min-w-0">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-sm font-black text-slate-700 uppercase tracking-[0.2em] flex items-center gap-2">
                <Zap size={18} className="text-amber-500 fill-amber-500" /> Prioritas Produksi
              </h2>
            </div>

            <div className="w-full overflow-hidden">
              <div 
                ref={scrollRef}
                className="flex overflow-x-auto pb-8 gap-6 px-2 -mx-2 flex-nowrap scroll-smooth no-scrollbar-on-edge"
              >
              {[
                {
                  id: 'harian',
                  title: "Peringatan Dini Harian",
                  subtitle: "DAILY",
                  type: "harian",
                  status: getHarianStatus(),
                  todayData: harianToday,
                  onNav: handleNavHarian,
                  accentColor: "emerald",
                  visible: true
                },
                {
                  id: 'mingguan',
                  title: "Prospek Cuaca Mingguan",
                  subtitle: "TUE / FRI",
                  type: "mingguan",
                  status: getMingguanStatus(),
                  todayData: mingguanToday,
                  onNav: handleNavMingguan,
                  accentColor: "blue",
                  visible: (currentDayOfWeek === 2 || currentDayOfWeek === 5 || mingguanToday)
                },
                {
                  id: 'bandara',
                  title: "Peringatan Dini Bandara",
                  subtitle: "TMRW (H+1)",
                  type: "bandara",
                  status: getBandaraStatus(),
                  todayData: bandaraTomorrow,
                  onNav: handleNavBandara,
                  accentColor: "sky",
                  visible: true
                },
                {
                  id: 'flight',
                  title: "Flight Documentation",
                  subtitle: "COMING SOON",
                  isPlaceholder: true,
                  accentColor: "slate"
                }
              ]
              .filter(t => t.visible !== false)
              .sort((a, b) => {
                const getPriority = (tile) => {
                  if (tile.isPlaceholder) return 3;
                  if (tile.status?.code === 'C' || tile.status?.code === 'D') return 2;
                  if (tile.status?.code === 'A') return 1;
                  return 0; // In Progress (B) is top priority
                };
                return getPriority(a) - getPriority(b);
              })
              .map((tile) => (
                <div key={tile.id} className="snap-start shrink-0 w-[320px] sm:w-[360px]">
                  <ProductionTile
                    {...tile}
                    onPreview={handlePreview}
                    onPrint={handlePrintDoc}
                    onPrintPuppeteer={handlePrintPuppeteer}
                    onSosmed={(row) => setSosmedModal({ open: true, row })}
                    onWhatsapp={handleSendWhatsapp}
                    onApproveQC={(row) => setConfirmModal({ isOpen: true, row })}
                  />
                </div>
              ))}
              </div>
            </div>

            <AtmosferCarousel
              onIndexChange={setActiveAtmosIndex}
              isLocked={isAtmosAnalyzing}
              onConfigLoaded={setAtmosConfig}
            />
          </div>

          {/* SIDEBAR: LOGBOOK & SOP */}
          <div className="lg:col-span-4 space-y-8 flex flex-col min-w-0">
            
            <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[450px]">
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-amber-50/40">
                 <h3 className="text-[11px] font-black text-amber-800 uppercase tracking-widest flex items-center gap-2">
                   <MessageSquare size={16} className="text-amber-600" /> Digital Logbook
                 </h3>
                 <span className="text-[9px] font-black text-amber-600 bg-white px-3 py-1 rounded-lg border border-amber-100 shadow-sm">OPERASIONAL</span>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar bg-slate-50/30">
                {logNotes.map((log, i) => (
                  <div key={i} className="relative pl-5 border-l-4 border-amber-400/30 py-1 hover:bg-amber-50/30 transition-colors rounded-r-xl">
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-[10px] font-black text-slate-800 uppercase tracking-tight">{log.user}</span>
                      <span className="text-[9px] font-bold text-slate-400 italic">{log.time}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 font-bold leading-relaxed italic">"{log.note}"</p>
                  </div>
                ))}
                {logNotes.length === 0 && (
                  <div className="text-center text-slate-400 italic text-[10px] mt-10">Buku log operasional (12 Jam Terakhir) masih kosong.</div>
                )}
              </div>
              <div className="p-4 bg-slate-50 border-t border-slate-100">
                <form onSubmit={sendLog} className="flex gap-2 relative">
                   <input 
                      type="text" 
                      value={newLog}
                      onChange={e => setNewLog(e.target.value)}
                      placeholder="Tulis catatan operasional..." 
                      className="flex-1 text-[11px] font-bold bg-white border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:border-amber-400 transition-all shadow-inner placeholder:italic pr-12" 
                   />
                   <button type="submit" className="absolute right-1 top-1 bottom-1 bg-amber-500 text-white p-2 w-10 flex items-center justify-center rounded-xl shadow-md hover:bg-amber-600 active:scale-95 transition-all"><Send size={16} /></button>
                </form>
              </div>
            </div>

            <SOPCard />
          </div>
        </div>

        {/* 5. ARSIP PRODUK */}
        <ArsipTable
          data={data}
          loading={loading}
          onRefresh={refreshData}
          onPreview={handlePreview}
          onPrint={handlePrintDoc}
          onNav={(row) => {
            if (row.type === 'harian') return handleNavHarian(row);
            if (row.type === 'mingguan') return handleNavMingguan(row);
            if (row.type === 'bandara') return handleNavBandara(row);
          }}
          onSosmed={(row) => setSosmedModal({ open: true, row })}
          onWhatsapp={handleSendWhatsapp}
          onApproveQC={(row) => setConfirmModal({ isOpen: true, row })}
        />
        
      </main>

      {/* MODALS AND STYLES */}
      <SosmedQCModal
        isOpen={sosmedModal.open}
        onClose={() => setSosmedModal({ open: false, row: null })}
        targetRow={sosmedModal.row}
        onRefresh={refreshData}
      />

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

    </div>
  );
}
