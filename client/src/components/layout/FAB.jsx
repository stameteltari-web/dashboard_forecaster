import { useNavigate } from 'react-router-dom';

export default function FAB() {
  const navigate = useNavigate();

  return (
    <div className="fixed bottom-6 right-6 z-[9999] group">
      <div className="absolute bottom-full right-0 pb-4
                    invisible opacity-0 translate-y-5 pointer-events-none
                    group-hover:visible group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto
                    transition-all duration-300">
        <div className="flex flex-col-reverse items-end gap-3">
          
          <button onClick={() => navigate('/flight-doc')}
            className="flex items-center gap-3 pl-4 pr-3 py-2 bg-slate-500 text-white rounded-full shadow-lg hover:bg-slate-600 hover:scale-105 transition-all duration-300 active:scale-95">
            <span className="text-[10px] font-black uppercase tracking-wider">Flight Document</span>
            <div className="w-7 h-7 bg-white/20 rounded-full flex items-center justify-center">
              <i className="fas fa-file-medical text-xs"></i>
            </div>
          </button>

          <button onClick={() => navigate('/aerodrome')}
            className="flex items-center gap-3 pl-4 pr-3 py-2 bg-orange-500 text-white rounded-full shadow-lg hover:bg-orange-600 hover:scale-105 transition-all duration-300 active:scale-95">
            <span className="text-[10px] font-black uppercase tracking-wider">Aerodrome Warning</span>
            <div className="w-7 h-7 bg-white/20 rounded-full flex items-center justify-center">
              <i className="fas fa-tower-broadcast text-xs"></i>
            </div>
          </button>

          <button onClick={() => navigate('/bandara')}
            className="flex items-center gap-3 pl-4 pr-3 py-2 bg-sky-500 text-white rounded-full shadow-lg hover:bg-sky-600 hover:scale-105 transition-all duration-300 active:scale-95">
            <span className="text-[10px] font-black uppercase tracking-wider">Prakiraan Bandara</span>
            <div className="w-7 h-7 bg-white/20 rounded-full flex items-center justify-center">
              <i className="fas fa-plane-departure text-xs"></i>
            </div>
          </button>

          <button onClick={() => navigate('/harian')}
            className="flex items-center gap-3 pl-4 pr-3 py-2 bg-emerald-500 text-white rounded-full shadow-lg hover:bg-emerald-600 hover:scale-105 transition-all duration-300 active:scale-95">
            <span className="text-[10px] font-black uppercase tracking-wider">Buat Peringatan Dini</span>
            <div className="w-7 h-7 bg-white/20 rounded-full flex items-center justify-center">
              <i className="fas fa-cloud-bolt text-xs"></i>
            </div>
          </button>

          <button onClick={() => navigate('/mingguan')}
            className="flex items-center gap-3 pl-4 pr-3 py-2 bg-blue-500 text-white rounded-full shadow-lg hover:bg-blue-600 hover:scale-105 transition-all duration-300 active:scale-95">
            <span className="text-[10px] font-black uppercase tracking-wider">Prospek Cuaca Mingguan</span>
            <div className="w-7 h-7 bg-blue-50/20 rounded-full flex items-center justify-center">
              <i className="fas fa-clock text-xs"></i>
            </div>
          </button>

        </div>
      </div>

      <button onClick={() => navigate('/')}
        className="w-14 h-14 bg-[#002d5e] text-white rounded-full shadow-xl flex items-center justify-center text-xl transition-all duration-300 group-hover:rotate-45 active:scale-90 border-2 border-white relative overflow-hidden">
        <i className="fas fa-plus transition-all duration-300 group-hover:opacity-0 group-hover:scale-0"></i>
        <i className="fas fa-home absolute transition-all duration-300 opacity-0 scale-0 group-hover:opacity-100 group-hover:scale-100 -rotate-45"></i>
      </button>

    </div>
  );
}
