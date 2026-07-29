import React, { createContext, useContext, useEffect, useState } from 'react';

const AuthContext = createContext(null);

const storage = {
  get(key) {
    if (import.meta.env.MODE === 'test') return null;
    try {
      return typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  set(key, value) {
    if (import.meta.env.MODE === 'test') return;
    try {
      window.localStorage?.setItem(key, value);
    } catch {
      // Storage can be unavailable in tests or restricted browsers.
    }
  },
  remove(key) {
    if (import.meta.env.MODE === 'test') return;
    try {
      window.localStorage?.removeItem(key);
    } catch {
      // Storage can be unavailable in tests or restricted browsers.
    }
  },
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = storage.get('token');
    if (token) setUser({ isLoggedIn: true });
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    const response = await fetch('/api/users/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      let errorMessage = 'Email or password is invalid';
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
      } catch {
        // Ignore non-JSON error bodies.
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    storage.set('token', data.token);
    setUser({ isLoggedIn: true, ...data.user });
    return data;
  };

  const logout = () => {
    storage.remove('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
