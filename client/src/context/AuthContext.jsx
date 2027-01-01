import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { clearAllFormSessions } from '../utils/formSessionStorage';
import { clearDashboardModes } from '../utils/dashboardMode';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  // Naik setiap login/logout. Hasil cek sesi yang dimulai sebelumnya sudah basi dan diabaikan,
  // supaya balasan 401 yang terlambat tidak membatalkan login yang baru berhasil.
  const authVersion = useRef(0);

  const verifyAuth = async () => {
    const version = authVersion.current;
    try {
      const res = await api.checkAuth();
      if (version !== authVersion.current) return;
      if (res && res.authenticated) {
        setIsAuthenticated(true);
        setUser(res.user);
      } else {
        setIsAuthenticated(false);
        setUser(null);
      }
    } catch (err) {
      // Hanya 401 yang berarti sesi habis; gangguan server tidak mengeluarkan pengguna.
      if (version !== authVersion.current || err.status !== 401) return;
      setIsAuthenticated(false);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    verifyAuth();
  }, []);

  const login = async (username, password) => {
    const res = await api.login(username, password);
    if (res.user) {
      authVersion.current += 1;
      setLoading(false);
      setUser(res.user);
      setIsAuthenticated(true);
      return res;
    }
    throw new Error('Login failed');
  };

  const logout = async () => {
    await api.logout();
    authVersion.current += 1;
    clearAllFormSessions();
    clearDashboardModes();
    setUser(null);
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, loading, login, logout, verifyAuth }}>
      {children}
    </AuthContext.Provider>
  );
}
