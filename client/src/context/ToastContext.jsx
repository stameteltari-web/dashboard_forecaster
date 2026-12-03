import { createContext, useContext, useState, useCallback } from 'react';

const ToastContext = createContext();

const toastAudioUrls = {
  success: "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3",
  error: "https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3",
  info: "https://assets.mixkit.co/active_storage/sfx/2350/2350-preview.mp3"
};

const configs = {
  success: { 
    bg: "bg-white/95", 
    border: "border-emerald-500", 
    icon: "fa-check-circle", 
    text: "text-emerald-600",
    accent: "bg-emerald-500",
    shadow: "shadow-emerald-200/50"
  },
  error: { 
    bg: "bg-white/95", 
    border: "border-red-500", 
    icon: "fa-exclamation-circle", 
    text: "text-red-600",
    accent: "bg-red-500",
    shadow: "shadow-red-200/50"
  },
  info: { 
    bg: "bg-white/95", 
    border: "border-blue-500", 
    icon: "fa-info-circle", 
    text: "text-blue-600",
    accent: "bg-blue-500",
    shadow: "shadow-blue-200/50"
  }
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    
    // Play sound
    try {
      const audio = new Audio(toastAudioUrls[type] || toastAudioUrls.info);
      audio.volume = 0.4;
      audio.play().catch(() => undefined);
    } catch (_e) {
      return;
    }

    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-8 right-8 z-10000 flex flex-col gap-4 pointer-events-none max-w-sm w-full">
        {toasts.map(t => {
          const cfg = configs[t.type] || configs.info;
          return (
            <div 
              key={t.id} 
              className={`${cfg.bg} backdrop-blur-md border-l-4 ${cfg.border} p-4 rounded-2xl shadow-xl ${cfg.shadow} flex items-center gap-4 pointer-events-auto toast-slide-in relative overflow-hidden`}
            >
              {/* Progress Bar Background */}
              <div className="absolute bottom-0 left-0 h-1 bg-slate-100 w-full opacity-30"></div>
              {/* Progress Bar Active */}
              <div className={`absolute bottom-0 left-0 h-1 ${cfg.accent} toast-progress`}></div>

              <div className={`${cfg.accent} w-10 h-10 rounded-xl flex items-center justify-center text-white text-lg shadow-lg`}>
                <i className={`fas ${cfg.icon}`}></i>
              </div>
              
              <div className="flex flex-col flex-1">
                <p className={`text-[10px] font-black uppercase tracking-widest ${cfg.text} mb-0.5`}>
                  {t.type} Notification
                </p>
                <p className="text-xs font-bold text-slate-700 leading-tight">
                  {t.message}
                </p>
              </div>

              <button 
                onClick={() => setToasts(prev => prev.filter(toast => toast.id !== t.id))}
                className="text-slate-300 hover:text-slate-500 transition-colors p-1"
              >
                <i className="fas fa-times-circle text-xs"></i>
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
