import { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../utils/api.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => {
    // Handle Google OAuth redirect: ?token=xxx from backend
    try {
      const params = new URLSearchParams(window.location.search);
      const urlToken = params.get('token');
      const urlError = params.get('error');
      if (urlError) console.error('OAuth error:', urlError);
      if (urlToken) {
        localStorage.setItem('token', urlToken);
        // Clean URL without reload
        const clean = new URL(window.location.href);
        clean.searchParams.delete('token');
        clean.searchParams.delete('error');
        window.history.replaceState({}, '', clean.pathname + clean.search + clean.hash);
        return urlToken;
      }
    } catch (error) {
      console.error('Unable to process authentication redirect.', error);
    }
    return localStorage.getItem('token');
  });
  const [loading, setLoading] = useState(!!token);

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    apiFetch('/auth/me')
      .then((data) => {
        setUser(data.user);
        // hydrate firstDay from server into WeekContext via localStorage sync
        if (data.firstDay !== undefined) localStorage.setItem('firstDay', String(data.firstDay));
      })
      .catch(() => {
        localStorage.removeItem('token');
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  async function login(email, name) {
    const data = await apiFetch('/auth/mock-login', { method: 'POST', body: { email, name } });
    localStorage.setItem('token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  }

  return <AuthCtx.Provider value={{ user, token, loading, login, logout }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  return useContext(AuthCtx);
}
