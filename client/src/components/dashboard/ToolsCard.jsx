import React, { createElement, memo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { BMKGSATU_NAV, TOOLS_NAV, toolsFor } from '@/components/layout/navConfig';
import { useDashboardMode } from '@/context/DashboardModeContext';
import ToolModal from '@/components/dashboard/ToolModal';
import SupergraphicPattern from '@/components/shared/SupergraphicPattern';
import UnderConstructionPage from '@/pages/UnderConstructionPage';
import lazyWithRetry from '@/utils/lazyWithRetry';

/** Isi modal per alat = komponen halaman yang sama. Alat baru: daftarkan di sini dan set implemented di TOOLS_NAV. */
const TOOL_VIEWS = {
  'nowcasting-helper': lazyWithRetry(() => import('@/pages/NowcastingHelperPage')),
  'taf-validator': lazyWithRetry(() => import('@/pages/TafValidatorPage')),
  'metar-validator': lazyWithRetry(() => import('@/pages/MetarValidatorPage')),
  'metar-doc': lazyWithRetry(() => import('@/pages/MetarDocPage')),
  'me45-get': lazyWithRetry(() => import('@/pages/Me45Page')),
  'get-wxrev': lazyWithRetry(() => import('@/pages/WxrevPage')),
  'met-report': lazyWithRetry(() => import('@/pages/MetReportPage')),
  'met-report-teks': lazyWithRetry(() => import('@/pages/MetReportTextPage')),
};

/** Kartu Tools dashboard: klik = modal (di dalamnya ada "Buka halaman"). memo: dashboard dirender ulang tiap detik oleh jam. */
function ToolsCard() {
  const navigate = useNavigate();
  const { isObserver } = useDashboardMode();
  // BMKGSatu dipakai observer mengirim Sinoptik; dibuka sebagai halaman supaya isiannya tidak dimuat ulang.
  const tiles = isObserver ? [...toolsFor(true).slice(0, 5), { ...BMKGSATU_NAV, implemented: true }, ...toolsFor(true).slice(5)] : TOOLS_NAV;
  const [openId, setOpenId] = useState(null);
  const tool = TOOLS_NAV.find((t) => t.id === openId);

  return (
    <section className="bg-gradient-to-br from-[#3F7A2C] to-[#285420] text-white rounded-2xl px-4 py-3 relative overflow-hidden shadow-sm border border-[#60A945]/40">
      <SupergraphicPattern position="bottom-right" size="xs" variant="dark" opacity={0.07} />
      <h3 className="relative z-10 text-[10px] font-mono font-bold tracking-[0.18em] uppercase text-white/85 flex items-center gap-1.5 mb-2">
        <Wrench size={12} className="text-[#FAC016]" /> Tools
      </h3>
      <div className="relative z-10 @container">
        <div className="grid grid-cols-3 @[16rem]:grid-cols-4 @[34rem]:grid-cols-8 gap-x-1 gap-y-2.5 pt-1">
          {tiles.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => (t.id === BMKGSATU_NAV.id ? navigate(t.path) : setOpenId(t.id))}
                aria-haspopup={t.id === BMKGSATU_NAV.id ? undefined : 'dialog'}
                aria-label={t.label}
                title={t.implemented ? t.subtitle : `${t.subtitle} (segera)`}
                className="group flex flex-col items-center gap-1.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#FAC016]"
              >
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 group-hover:-translate-y-0.5 ${
                    t.implemented
                      ? 'bg-white text-[#3F7A2C] shadow-md shadow-black/20 group-hover:text-[#1A499A]'
                      : 'bg-white/10 text-white/75 ring-1 ring-white/15 group-hover:bg-white/20 group-hover:text-white'
                  }`}
                >
                  <Icon size={18} strokeWidth={1.75} />
                </span>
                <span className={`text-[11px] leading-tight font-medium text-center ${t.implemented ? 'text-white' : 'text-white/80 group-hover:text-white'}`}>
                  {t.tileLabel || t.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {tool && (
        <ToolModal tool={tool} onClose={() => setOpenId(null)} onOpenPage={() => navigate(tool.path)}>
          {TOOL_VIEWS[tool.id]
            ? createElement(TOOL_VIEWS[tool.id], { embedded: true })
            : <UnderConstructionPage title={tool.label} subtitle={tool.subtitle} />}
        </ToolModal>
      )}
    </section>
  );
}

export default memo(ToolsCard);
