import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { modeKey, readMode, suggestedMode, writeMode } from '@/utils/dashboardMode';

const DashboardModeContext = createContext(null);

/**
 * { mode, chosen, isObserver, setMode }. Sebelum petugas memilih, mode = saran dari divisinya dan chosen = false.
 */
export function DashboardModeProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const suggested = suggestedMode(user);
  // Disimpan bersama id akunnya, jadi pilihan akun sebelumnya tidak pernah terbawa.
  const [picked, setPicked] = useState({ userId: null, mode: null });
  const chosenMode = picked.userId === userId ? picked.mode : (userId ? readMode(userId) : null);

  // Pilihan di satu tab berlaku di tab lain.
  useEffect(() => {
    if (!userId) return undefined;
    const onStorage = (e) => { if (e.key === modeKey(userId)) setPicked({ userId, mode: readMode(userId) }); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [userId]);

  // Logout menghapus pilihan di localStorage; buang juga yang di memori.
  useEffect(() => { if (!userId) setPicked({ userId: null, mode: null }); }, [userId]);

  const setMode = useCallback((mode) => {
    if (!userId) return;
    writeMode(userId, mode);
    setPicked({ userId, mode });
  }, [userId]);

  const value = useMemo(() => {
    const mode = chosenMode || suggested;
    return { mode, chosen: Boolean(chosenMode), isObserver: Boolean(userId) && mode === 'observer', setMode };
  }, [chosenMode, suggested, userId, setMode]);

  return <DashboardModeContext.Provider value={value}>{children}</DashboardModeContext.Provider>;
}

export const useDashboardMode = () => useContext(DashboardModeContext);
