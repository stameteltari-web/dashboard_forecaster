import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';

const AppContext = createContext();

export function AppProvider({ children }) {
  const [forecasters, setForecasters] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [sop, setSop] = useState(null);
  const [autoFormatRules, setAutoFormatRules] = useState([]);
  const [loading, setLoading] = useState(false);

  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  // Dimuat setelah cek sesi selesai dan diulang saat akun berganti (login/logout), karena SOP mengikuti akun.
  useEffect(() => {
    if (authLoading) return;
    // Daftar forecaster memuat NIP & TTD, jadi server mewajibkan login.
    if (userId) api.getForecasters().then(setForecasters).catch(console.error);
    else setForecasters([]);
    api.getTemplates().then(setTemplates).catch(console.error);
    api.getDynamicSOP().then(setSop).catch(console.error);
    api.getAutoFormats().then(setAutoFormatRules).catch(console.error);
  }, [authLoading, userId]);

  const getForecasterByName = useCallback((name) => {
    return forecasters.find(f => f.name === name) || null;
  }, [forecasters]);

  return (
    <AppContext.Provider value={{
      forecasters, setForecasters,
      templates, setTemplates,
      sop, setSop,
      autoFormatRules, setAutoFormatRules,
      loading, setLoading,
      getForecasterByName,
    }}>
      {children}
      {/* Global Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] z-[500] flex items-center justify-center">
          <div className="bg-white p-6 rounded-3xl shadow-2xl flex items-center gap-4 border-t-4 border-blue-600">
            <i className="fas fa-circle-notch fa-spin text-3xl text-blue-600"></i>
            <span className="font-black text-slate-700 uppercase text-[10px] tracking-widest">Sinkronisasi...</span>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
