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
  Hammer,
} from 'lucide-react';
import SupergraphicPattern from '../shared/SupergraphicPattern';

/**
 * Compact production status tile sized for 4-column desktop rows.
 */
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
  onApproveQC,
  accentColor = 'blue',
  isPlaceholder = false,
}) {
  const isHarian = type === 'harian';
  const isDone = status?.code === 'C' || status?.code === 'D';

  const themeConfig = {
    blue: {
      borderHover: 'hover:border-[#1A499A]/50',
      iconBg: 'bg-[#1A499A]/10',
      iconColor: 'text-[#1A499A]',
      PrimaryIcon: CloudRain,
    },
    emerald: {
      borderHover: 'hover:border-[#60A945]/50',
      iconBg: 'bg-[#60A945]/10',
      iconColor: 'text-[#60A945]',
      PrimaryIcon: Wind,
    },
    sky: {
      borderHover: 'hover:border-[#4D99D3]/50',
      iconBg: 'bg-[#4D99D3]/15',
      iconColor: 'text-[#1A499A]',
      PrimaryIcon: CloudRain,
    },
    orange: {
      borderHover: 'hover:border-[#F36821]/50',
      iconBg: 'bg-[#F36821]/10',
      iconColor: 'text-[#F36821]',
      PrimaryIcon: AlertCircle,
    },
    slate: {
      borderHover: 'hover:border-slate-400/50',
      iconBg: 'bg-[#E6E7E8]',
      iconColor: 'text-slate-600',
      PrimaryIcon: Hammer,
    },
  };

  const theme = themeConfig[accentColor] || themeConfig.blue;
  const IconComponent = theme.PrimaryIcon;

  if (isPlaceholder) {
    return (
      <div
        onClick={onNav}
        className={`w-full bg-white rounded-xl border border-[#E6E7E8] p-2.5 ${theme.borderHover} transition-all group relative overflow-hidden shadow-xs opacity-85 hover:opacity-100 flex flex-col justify-between min-h-[104px] ${onNav ? 'cursor-pointer' : ''}`}
      >
        <SupergraphicPattern position="bottom-right" size="xs" variant="light" opacity={0.04} />
        <div className="relative z-10 flex items-center gap-2">
          <div
            className={`w-7 h-7 rounded-lg ${theme.iconBg} ${theme.iconColor} flex items-center justify-center shrink-0`}
          >
            <IconComponent size={14} />
          </div>
          <div className="min-w-0">
            <h4 className="text-[15px] font-black text-[#182168] uppercase tracking-tight truncate" title={title}>
              {title}
            </h4>
            <p className="text-[10px] text-slate-400 font-bold uppercase">{subtitle}</p>
          </div>
        </div>
        <div className="relative z-10 pt-1.5 border-t border-slate-100 text-[10px] font-semibold text-slate-400 italic flex items-center justify-between">
          <span>Under Construction</span>
          {onNav && <span className="text-[#1A499A] font-black not-italic uppercase">Buka →</span>}
        </div>
      </div>
    );
  }

  const renderStatusPill = () => {
    if (status?.code === 'A') {
      return (
        <span className="text-[10px] font-black text-slate-500 uppercase bg-[#E6E7E8]/70 px-1.5 py-0.5 rounded border border-[#E6E7E8] inline-flex items-center gap-1 shrink-0">
          <History size={9} /> Kosong
        </span>
      );
    }
    if (status?.code === 'B') {
      return (
        <span className="text-[10px] font-black text-[#7F4924] uppercase bg-[#FAC016]/20 px-1.5 py-0.5 rounded border border-[#FAC016]/40 inline-flex items-center gap-1 shrink-0">
          <AlertCircle size={9} className="text-[#F36821]" />
          {todayData && todayData.statusQC !== 'QC PASS' ? 'QC' : 'Proses'}
        </span>
      );
    }
    if (status?.code === 'C' || status?.code === 'D') {
      return (
        <span className="text-[10px] font-black text-[#60A945] uppercase bg-[#8DC341]/15 px-1.5 py-0.5 rounded border border-[#60A945]/30 inline-flex items-center gap-1 shrink-0">
          <CheckCircle2 size={9} /> Selesai
        </span>
      );
    }
    return null;
  };

  const renderBottomAction = () => {
    if (status?.code === 'A') {
      if (isHarian || type === 'bandara') {
        return (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-semibold text-slate-400 truncate">Belum ada</span>
            <button
              onClick={onNav}
              className="bg-[#182168] text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-[#1A499A] active:scale-95 transition-all shadow-xs flex items-center gap-1 shrink-0"
            >
              <PlusCircle size={11} /> Buat
            </button>
          </div>
        );
      }
      return (
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1 truncate">
            <Calendar size={10} /> Sel / Jum
          </span>
          <span className="bg-[#E6E7E8] text-slate-500 px-2 py-0.5 rounded text-[10px] font-black uppercase shrink-0">
            Off
          </span>
        </div>
      );
    }

    if (status?.code === 'B') {
      if (!todayData) {
        return (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-semibold text-slate-400 truncate">Tersedia</span>
            <button
              onClick={() => onNav()}
              className="bg-[#182168] text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-[#1A499A] active:scale-95 transition-all shadow-xs flex items-center gap-1 shrink-0"
            >
              <PlusCircle size={11} /> Buat
            </button>
          </div>
        );
      }

      return (
        <div className="pt-2 border-t border-slate-100 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold gap-1">
            <span className="truncate">{todayData.tglId}</span>
            <span className="text-[#182168] uppercase truncate max-w-[85px]">
              {todayData.forecaster}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1">
            {todayData.statusQC !== 'QC PASS' ? (
              <div className="flex gap-1">
                <button
                  onClick={() => onNav(todayData)}
                  className="bg-slate-100 text-[#182168] px-2 py-1 rounded-md text-[10px] font-black uppercase hover:bg-[#E6E7E8] border border-[#E6E7E8]"
                >
                  Edit
                </button>
                <button
                  onClick={() => onApproveQC(todayData)}
                  className="bg-[#F36821] hover:bg-[#dd5b18] text-white px-2 py-1 rounded-md text-[10px] font-black uppercase shadow-xs"
                >
                  QC
                </button>
              </div>
            ) : (
              <span className="text-[10px] font-black text-[#60A945] uppercase">QC PASS</span>
            )}

            <div className="flex gap-1 shrink-0">
              <ActionButtons
                row={todayData}
                onPreview={onPreview}
                onPrint={onPrint}
                onPrintPuppeteer={onPrintPuppeteer}
                onSosmed={onSosmed}
              />
            </div>
          </div>
        </div>
      );
    }

    if (isDone) {
      return (
        <div className="pt-2 border-t border-[#60A945]/20 flex items-center justify-between gap-1.5">
          <span className="text-[10px] font-bold text-[#60A945] truncate">
            {todayData?.tglId || 'Selesai'}
          </span>
          {isHarian ? (
            <button
              onClick={onNav}
              className="bg-[#60A945] text-white px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-[#4e8f37] active:scale-95 transition-all shadow-xs flex items-center gap-1 shrink-0"
            >
              <PlusCircle size={10} /> Esok
            </button>
          ) : (
            <div className="flex gap-1 shrink-0">
              <ActionButtons
                row={todayData}
                onPreview={onPreview}
                onPrint={onPrint}
                onPrintPuppeteer={onPrintPuppeteer}
                onSosmed={onSosmed}
              />
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div
      className={`w-full ${
        isDone ? 'bg-[#8DC341]/5 border-[#60A945]/30' : 'bg-white border-[#E6E7E8]'
      } rounded-xl border p-2.5 ${theme.borderHover} transition-all group relative overflow-hidden shadow-xs hover:shadow-md flex flex-col justify-between min-h-[104px]`}
    >
      <SupergraphicPattern position="top-right" size="xs" variant="light" opacity={0.03} />

      <div className="relative z-10 flex items-start justify-between gap-1.5 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg ${theme.iconBg} ${theme.iconColor} flex items-center justify-center shrink-0`}
          >
            <IconComponent size={14} />
          </div>
          <div className="min-w-0">
            <h4
              className="text-[15px] font-black text-[#182168] uppercase tracking-tight leading-tight truncate"
              title={title}
            >
              {title}
            </h4>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">
              {subtitle}
            </p>
          </div>
        </div>
        {renderStatusPill()}
      </div>

      <div className="relative z-10 mt-auto">{renderBottomAction()}</div>
    </div>
  );
}

function ActionButtons({ row, onPreview, onPrint, onPrintPuppeteer, onSosmed }) {
  const isQcPass = row?.statusQC === 'QC PASS';
  if (!row) return null;
  return (
    <>
      <button
        onClick={() => onPreview(row)}
        className="w-6 h-6 rounded-md bg-white text-slate-600 hover:bg-[#182168] hover:text-white transition-all border border-[#E6E7E8] flex items-center justify-center active:scale-95"
        title="Preview"
      >
        <Eye size={11} />
      </button>
      <button
        onClick={() => onPrint(row)}
        disabled={!isQcPass}
        className={`w-6 h-6 rounded-md transition-all flex items-center justify-center border ${
          isQcPass
            ? 'bg-white text-[#1A499A] border-[#E6E7E8] hover:bg-[#1A499A] hover:text-white hover:border-transparent active:scale-95'
            : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-70'
        }`}
        title={isQcPass ? 'Cetak via GAS' : 'Butuh QC'}
      >
        <Download size={11} />
      </button>
      <button
        onClick={() => onPrintPuppeteer(row)}
        disabled={!isQcPass}
        className={`w-6 h-6 rounded-md transition-all flex items-center justify-center border ${
          isQcPass
            ? 'bg-white text-[#60A945] border-[#E6E7E8] hover:bg-[#60A945] hover:text-white hover:border-transparent active:scale-95'
            : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-70'
        }`}
        title={isQcPass ? 'Cetak via Puppeteer' : 'Butuh QC'}
      >
        <Hammer size={11} />
      </button>
      <button
        onClick={() => onSosmed(row)}
        disabled={!isQcPass}
        className={`w-6 h-6 rounded-md transition-all flex items-center justify-center border ${
          isQcPass
            ? 'bg-white text-[#4D99D3] border-[#E6E7E8] hover:bg-[#4D99D3] hover:text-white hover:border-transparent active:scale-95'
            : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-70'
        }`}
        title="Kirim Dashboard/Socmed"
      >
        <Send size={11} />
      </button>
    </>
  );
}
