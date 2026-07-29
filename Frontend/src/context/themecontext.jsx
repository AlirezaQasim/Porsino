import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

const ThemeContext = createContext(null);

const readStorage = (key) => {
  if (import.meta.env.MODE === 'test') return null;
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const writeStorage = (key, value) => {
  if (import.meta.env.MODE === 'test') return;
  try {
    window.localStorage?.setItem(key, value);
  } catch {
    // Storage can be unavailable in tests or restricted browsers.
  }
};

const createTheme = (isDarkMode) => ({
  isDarkMode,
  background: 'var(--page-bg)',
  text: 'var(--page-text)',
  heading: 'var(--page-text)',
  secondaryText: 'var(--muted-text)',
  primary: 'var(--primary)',
  primaryHover: 'var(--primary-strong)',
  buttonBackground: 'var(--panel-strong)',
  buttonText: isDarkMode ? '#06110f' : '#ffffff',
  buttonHover: 'rgba(255, 255, 255, 0.72)',
  buttonHoverText: 'var(--page-text)',
  cardBackground: 'var(--panel)',
});

export const ThemeProvider = ({ children }) => {
  const { i18n } = useTranslation();
  const [isDarkMode, setIsDarkMode] = useState(() => readStorage('darkMode') === 'true');
  const [currentLanguage, setCurrentLanguage] = useState(() => {
    return readStorage('appLanguage') || i18n.language || 'en';
  });

  useEffect(() => {
    writeStorage('darkMode', String(isDarkMode));
    document.documentElement.dataset.theme = isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  useEffect(() => {
    writeStorage('appLanguage', currentLanguage);
    document.documentElement.lang = currentLanguage;
    document.documentElement.dir = currentLanguage === 'fa' ? 'rtl' : 'ltr';
    i18n.changeLanguage(currentLanguage);
  }, [currentLanguage, i18n]);

  const value = useMemo(
    () => ({
      theme: createTheme(isDarkMode),
      toggleTheme: () => setIsDarkMode((value) => !value),
      currentLanguage,
      setLanguage: setCurrentLanguage,
    }),
    [currentLanguage, isDarkMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);
