export default function AerodromePage() {
  return (
    <main className="container mx-auto mt-8 px-4 animate-fade-in-up">
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="bg-white p-12 rounded-[3rem] border shadow-lg text-center max-w-lg relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-orange-500 via-red-500 to-pink-500"></div>
          <div className="w-20 h-20 bg-orange-50 rounded-3xl flex items-center justify-center mx-auto mb-6">
            <i className="fas fa-tower-broadcast text-3xl text-orange-500"></i>
          </div>
          <h2 className="text-lg font-black text-slate-800 uppercase tracking-tight mb-2">Aerodrome Warning</h2>
          <p className="text-xs text-slate-400 italic mb-6">Fitur ini sedang dalam tahap pengembangan.</p>
          <div className="inline-flex items-center gap-2 bg-amber-50 text-amber-600 px-5 py-2 rounded-full border border-amber-200">
            <i className="fas fa-hard-hat text-sm"></i>
            <span className="text-[10px] font-black uppercase tracking-wider">Under Construction</span>
          </div>
          <div className="mt-8 space-y-2">
            <div className="h-3 bg-slate-100 rounded-full w-full animate-pulse"></div>
            <div className="h-3 bg-slate-100 rounded-full w-4/5 animate-pulse delay-100"></div>
            <div className="h-3 bg-slate-100 rounded-full w-3/5 animate-pulse delay-200"></div>
          </div>
        </div>
      </div>
    </main>
  );
}
