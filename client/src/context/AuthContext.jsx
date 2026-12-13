import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client';
import { clearAllFormSessions } from '../utils/formSessionStorage';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  const verifyAuth = async () => {
    try {
      const res = await api.checkAuth();
      if (res && res.authenticated) {
        setIsAuthenticated(true);
        setUser(res.user);
      } else {
        setIsAuthenticated(false);
        setUser(null);
      }
    } catch (err) {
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
      setUser(res.user);
      setIsAuthenticated(true);
      return res;
    }
    throw new Error('Login failed');
  };

  const logout = async () => {
    await api.logout();
    clearAllFormSessions();
    setUser(null);
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, loading, login, logout, verifyAuth }}>
      {children}
    </AuthContext.Provider>
  );
}
