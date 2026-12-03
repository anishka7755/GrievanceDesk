import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const meData = await apiFetch('/me');
      setUser(meData.user);
      setSessionExpired(false);
      const metaData = await apiFetch('/meta');
      setMeta(metaData);
    } catch (err) {
      setUser(null);
      setMeta(null);
      if (err instanceof ApiError && err.error === 'session_expired') {
        setSessionExpired(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const signIn = useCallback(async (email, password) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    setUser(data.user);
    setSessionExpired(false);
    const metaData = await apiFetch('/meta');
    setMeta(metaData);
    return data.user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setMeta(null);
      setSessionExpired(false);
    }
  }, []);

  const handleApiError = useCallback((err) => {
    if (err instanceof ApiError && err.error === 'session_expired') {
      setUser(null);
      setSessionExpired(true);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        meta,
        loading,
        sessionExpired,
        refreshAuth,
        signIn,
        signOut,
        handleApiError
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
