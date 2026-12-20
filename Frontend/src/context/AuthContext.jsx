import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    try {
      const data = await apiRequest('/api/auth/me');
      setUser(data.user || null);
      return data.user || null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const loginWithPassword = async (identifier, password) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
    setUser(data.user);
    return data.user;
  };

  const requestEmailOtp = async ({ email, purpose, lang }) => {
    return apiRequest('/api/auth/otp/request', {
      method: 'POST',
      body: { email, purpose, lang },
    });
  };

  const verifyOtpLogin = async ({ email, code }) => {
    const data = await apiRequest('/api/auth/otp/verify-login', {
      method: 'POST',
      body: { email, code },
    });
    setUser(data.user);
    return data.user;
  };

  const resetPasswordWithOtp = async ({ email, code, newPassword }) => {
    return apiRequest('/api/auth/password/reset', {
      method: 'POST',
      body: { email, code, newPassword },
    });
  };

  const updateProfile = async (payload) => {
    const data = await apiRequest('/api/auth/me', {
      method: 'PATCH',
      body: payload,
    });
    setUser(data.user);
    return data.user;
  };

  const changePassword = async (payload) => {
    return apiRequest('/api/auth/password/change', {
      method: 'POST',
      body: payload,
    });
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  };

  const hasPermission = useCallback(
    (key) => {
      if (!user) return false;
      if (user.isAdmin) return true;
      return Array.isArray(user.permissions) && user.permissions.includes(key);
    },
    [user],
  );

  const hasAnyPermission = useCallback(
    (...keys) => keys.some((k) => hasPermission(k)),
    [hasPermission],
  );

  const hasRole = useCallback(
    (code) => Boolean(user?.roles?.some((r) => r.code === code)),
    [user],
  );

  const hasMenu = useCallback(
    (key) => {
      if (!user) return false;
      if (user.isAdmin) return true;
      return Array.isArray(user.menus) && user.menus.some((m) => m.key === key);
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoggedIn: Boolean(user),
        isLoading,
        refreshProfile,
        loginWithPassword,
        register,
        requestEmailOtp,
        verifyOtpLogin,
        resetPasswordWithOtp,
        updateProfile,
        changePassword,
        logout,
        hasPermission,
        hasAnyPermission,
        hasRole,
        hasMenu,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
