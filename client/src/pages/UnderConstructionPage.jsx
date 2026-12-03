import React from 'react';
import SupergraphicPattern from '../components/shared/SupergraphicPattern';

export default function UnderConstructionPage({
  title,
  subtitle = 'Fitur ini sedang dalam tahap pengembangan.',
  iconClass = 'fas fa-tools',
  accentGradient = 'from-[#182168] via-[#4D99D3] to-[#60A945]',
  iconBgClass = 'bg-[#1A499A]/10 border-[#1A499A]/20 text-[#1A499A]',
}) {
  return (
    <main className="container mx-auto mt-8 px-4 animate-fade-in-up">
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="bg-white p-12 rounded-[2.5rem] border border-[#E6E7E8] shadow-lg text-center max-w-lg w-full relative overflow-hidden">
          <div className={`absolute top-0 left-0 right-0 h-2 bg-gradient-to-r ${accentGradient}`}></div>
          <SupergraphicPattern position="bottom-right" size="md" variant="light" opacity={0.05} />
          <div className="relative z-10">
            <div className={`w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-6 border ${iconBgClass}`}>
              <i className={`${iconClass} text-3xl`}></i>
            </div>
            <h2 className="text-lg font-black text-[#182168] uppercase tracking-tight mb-2">{title}</h2>
            <p className="text-xs text-slate-500 italic mb-6">{subtitle}</p>
            <div className="inline-flex items-center gap-2 bg-[#FAC016]/15 text-[#7F4924] px-5 py-2 rounded-full border border-[#FAC016]/40">
              <i className="fas fa-hard-hat text-sm text-[#F36821]"></i>
              <span className="text-[10px] font-black uppercase tracking-wider">Under Construction</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
