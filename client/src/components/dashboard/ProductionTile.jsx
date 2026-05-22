import React from 'react';
import { 
  CloudRain, 
  Wind, 
  CheckCircle2, 
  History, 
  PlusCircle, 
  Eye, 
  Download, 
  Send,
  AlertCircle,
  Calendar,
  Hammer
} from 'lucide-react';

export default function ProductionTile({ 
  title, 
  subtitle, 
  type, 
  status, 
  todayData, 
  onNav, 
  onPreview, 
  onPrint, 
  onPrintPuppeteer,
  onSosmed, 
  onWhatsapp, 
  onApproveQC,
  accentColor = "blue",
  isPlaceholder = false
}) {
  const isHarian = type === 'harian';
  const isDone = status?.code === 'C' || status?.code === 'D';
  
  const themeConfig = {
    blue:   { borderHover: "hover:border-blue-500/50",   iconBg: "bg-blue-50",     iconColor: "text-blue-600",     groupHover: "group-hover:bg-blue-600",     PrimaryIcon: CloudRain },
    emerald:{ borderHover: "hover:border-emerald-500/50",iconBg: "bg-emerald-50",  iconColor: "text-emerald-600",  groupHover: "group-hover:bg-emerald-600",  PrimaryIcon: Wind },
    sky:    { borderHover: "hover:border-sky-500/50",    iconBg: "bg-sky-50",      iconColor: "text-sky-600",      groupHover: "group-hover:bg-sky-600",      PrimaryIcon: CloudRain },
    orange: { borderHover: "hover:border-orange-500/50", iconBg: "bg-orange-50",   iconColor: "text-orange-600",   groupHover: "group-hover:bg-orange-600",   PrimaryIcon: AlertCircle },
    slate:  { borderHover: "hover:border-slate-500/50",  iconBg: "bg-slate-50",    iconColor: "text-slate-600",    groupHover: "group-hover:bg-slate-600",    PrimaryIcon: Hammer }
  };

  const theme = themeConfig[accentColor] || themeConfig.blue;
  const IconComponent = theme.PrimaryIcon;

  if (isPlaceholder) {
    return (
      <div className={`min-w-[320px] bg-white rounded-[2rem] border-2 border-slate-100 p-6 ${theme.borderHover} transition-all group relative shadow-sm opacity-60 flex flex-col justify-center items-center h-full min-h-[220px]`}>
        <div className={`w-14 h-14 rounded-2xl ${theme.iconBg} ${theme.iconColor} flex items-center justify-center mb-4`}>
           <IconComponent size={28} />
        </div>
        <h4 className="text-sm font-black text-slate-800 uppercase tracking-tighter text-center">{title}</h4>
        <p className="text-[10px] text-slate-500 font-medium mt-1 leading-relaxed italic text-center">{subtitle}</p>
      </div>
    );
  }

  // Descriptions map
  const getDesc = () => {
    if (type === 'harian') return "Segera rilis untuk pembaruan cuaca buruk harian wilayah sekitar.";
    if (type === 'mingguan') return "Prospek cuaca untuk periode mingguan ke depan.";
    if (type === 'bandara') return "Draft prakiraan bandara untuk 24 jam ke depan.";
    return subtitle;
  };

  // Build the top right status pill based on current status code
  const renderTopRight = () => {
    if (status?.code === 'A') {
        return (
          <div className="text-right">
            <span className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Status</span>
            <span className="text-[10px] font-black text-slate-400 uppercase italic bg-slate-50 px-3 py-1 rounded-lg border border-slate-100 flex items-center gap-1">
               <History size={12} /> Menunggu
            </span>
          </div>
        );
    }
    if (status?.code === 'B') {
        return (
           <div className="text-right">
             <span className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">{todayData ? 'Status QC' : 'Action Req'}</span>
             <span className="text-[10px] font-black text-amber-600 uppercase italic bg-amber-50 px-3 py-1 rounded-lg border border-amber-100 flex items-center gap-1">
               <AlertCircle size={12} /> {todayData && todayData.statusQC !== 'QC PASS' ? 'Pending QC' : 'In Progress'}
             </span>
           </div>
        );
    }
    if (status?.code === 'C' || status?.code === 'D') {
        return (
           <div className="text-right">
             <span className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Status QC</span>
             <span className="text-[10px] font-black text-emerald-600 uppercase italic bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-100 flex items-center gap-1">
               <CheckCircle2 size={12} /> Terselesaikan
             </span>
           </div>
        );
    }
    return null;
  };

  const renderBottomAction = () => {
    if (status?.code === 'A') { // Tipe A: Belum dibuat 
      if (isHarian || type === 'bandara') {
         return (
            <div className="mt-auto pt-6 border-t border-slate-50 flex items-center justify-between">
               <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                 <History size={14} /> Belum Ada Data
               </span>
               <button onClick={onNav} className="bg-[#002d5e] text-white px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-800 active:scale-95 transition-all shadow-lg flex items-center gap-2">
                 <PlusCircle size={16} /> Buat Produk
               </button>
            </div>
         );
      } else {
         return (
            <div className="mt-auto pt-6 border-t border-slate-50 flex items-center justify-between">
               <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                 <Calendar size={14} /> Diluar Jadwal
               </span>
               <button disabled className="bg-slate-100 text-slate-400 px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest cursor-not-allowed transition-all shadow-none flex items-center gap-2">
                 Menunggu Jadwal
               </button>
            </div>
         );
      }
    }

    if (status?.code === 'B') {
      if (!todayData) {
         // (Khusus mingguan, available hari ini tp blm ada)
         return (
             <div className="mt-auto pt-6 border-t border-slate-50 flex items-center justify-between">
               <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                 <History size={14} /> Tersedia Jadwal
               </span>
               <button onClick={() => onNav()} className="bg-[#002d5e] text-white px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-800 active:scale-95 transition-all shadow-lg flex items-center gap-2">
                 <PlusCircle size={16} /> Buat Mingguan
               </button>
            </div>
         );
      }

      // Draft tersimpan / Pending QC
      return (
         <div className="mt-auto pt-6 border-t border-slate-50 flex flex-col gap-3">
             <div className="flex items-center justify-between">
               <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                 <Calendar size={12} /> {todayData.tglId}
               </span>
               <span className="text-[10px] font-bold text-slate-500 uppercase">{todayData.forecaster}</span>
             </div>
             
             {todayData.statusQC !== 'QC PASS' && (
               <div className="flex gap-2">
                 <button onClick={() => onNav(todayData)} className="flex-1 bg-slate-100 text-slate-700 px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-200 active:scale-95 transition-all outline outline-1 outline-slate-200">
                    Edit Draft
                 </button>
                 <button onClick={() => onApproveQC(todayData)} className="flex-1 bg-gradient-to-r from-amber-500 to-amber-600 text-white px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-md">
                    Konfirmasi QC
                 </button>
               </div>
             )}

             <div className="flex gap-2 justify-center">
                 <ActionButtons row={todayData} onPreview={onPreview} onPrint={onPrint} onPrintPuppeteer={onPrintPuppeteer} onSosmed={onSosmed} onWhatsapp={onWhatsapp} />
             </div>
         </div>
      );
    }

    if (isDone) {
      return (
         <div className="mt-auto pt-6 border-t border-emerald-100/50 flex flex-col gap-3">
             <div className="flex items-center justify-between">
                 <span className="text-[10px] font-black text-emerald-600 flex items-center gap-1 uppercase tracking-tighter">
                   <CheckCircle2 size={14} /> Tugas Selesai
                 </span>
                 <span className="text-[10px] font-bold text-slate-400">{todayData?.tglId}</span>
             </div>
             
             {isHarian ? (
                 <button onClick={onNav} className="w-full mt-2 bg-emerald-600 text-white px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-700 active:scale-95 transition-all shadow-lg shadow-emerald-200 border border-emerald-500/20 flex items-center justify-center gap-2">
                   <PlusCircle size={16} /> Buat Untuk Esok Hari
                 </button>
             ) : (
                <div className="flex gap-2 justify-center mt-2">
                    <ActionButtons row={todayData} onPreview={onPreview} onPrint={onPrint} onPrintPuppeteer={onPrintPuppeteer} onSosmed={onSosmed} onWhatsapp={onWhatsapp} />
                </div>
             )}
         </div>
      );
    }
  };

  return (
    <div className={`min-w-[320px] max-w-[360px] ${isDone ? 'bg-[#f0fdf4] border-emerald-100' : 'bg-white border-slate-100'} rounded-[2.5rem] border-2 p-6 ${theme.borderHover} transition-all group relative shadow-sm hover:shadow-xl flex flex-col h-full flex-shrink-0 min-h-[300px]`}>
      <div className="flex justify-between items-start mb-6">
        <div className={`w-14 h-14 rounded-2xl ${theme.iconBg} ${theme.iconColor} flex items-center justify-center ${theme.groupHover} group-hover:text-white transition-all shadow-inner`}>
          <IconComponent size={28} />
        </div>
        {renderTopRight()}
      </div>
      <h4 className="text-lg font-black text-slate-800 uppercase tracking-tighter">{title}</h4>
      <p className="text-[10px] text-slate-500 font-medium mt-2 mb-4 leading-relaxed italic">{getDesc()}</p>
      
      {renderBottomAction()}
    </div>
  );
}

function ActionButtons({ row, onPreview, onPrint, onPrintPuppeteer, onSosmed, onWhatsapp }) {
  const isQcPass = row?.statusQC === 'QC PASS';
  if(!row) return null;
  return (
    <>
      <button 
        onClick={() => onPreview(row)} 
        className="w-10 h-10 rounded-xl bg-white text-slate-500 hover:bg-[#002d5e] hover:text-white transition-all shadow-sm border border-slate-200 flex items-center justify-center active:scale-95"
        title="Preview"
      >
        <Eye size={18} />
      </button>
      <button 
        onClick={() => onPrint(row)} 
        disabled={!isQcPass}
        className={`w-10 h-10 rounded-xl transition-all shadow-sm flex items-center justify-center border ${isQcPass ? 'bg-white text-blue-600 border-slate-200 hover:bg-blue-600 hover:text-white hover:border-transparent active:scale-95' : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-70'}`}
        title={isQcPass ? "Cetak via GAS" : "Butuh QC"}
      >
        <Download size={18} />
      </button>
      <button 
        onClick={() => onPrintPuppeteer(row)} 
        disabled={!isQcPass}
        className={`w-10 h-10 rounded-xl transition-all shadow-sm flex items-center justify-center border ${isQcPass ? 'bg-white text-emerald-600 border-slate-200 hover:bg-emerald-600 hover:text-white hover:border-transparent active:scale-95' : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-70'}`}
        title={isQcPass ? "Cetak via Puppeteer" : "Butuh QC"}
      >
        <Hammer size={18} />
      </button>
      <button 
        onClick={() => onSosmed(row)}
        disabled={!isQcPass}
        className={`w-10 h-10 rounded-xl transition-all shadow-sm flex items-center justify-center border ${isQcPass ? 'bg-white text-indigo-600 border-slate-200 hover:bg-indigo-600 hover:text-white hover:border-transparent active:scale-95' : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-70'}`}
        title="Kirim Dashboard/Socmed"
      >
        <Send size={18} />
      </button>
    </>
  );
}
