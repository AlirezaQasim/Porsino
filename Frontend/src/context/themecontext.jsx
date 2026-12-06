import React, { createContext, useContext, useEffect, useState } from 'react';
import i18n from '../i18n';
import { getCookie, setCookie } from '../utils/cookies';

const ThemeContext = createContext(null);

export const ThemeProvider = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const cookieVal = getCookie('porsino_theme');
    if (cookieVal === 'dark') return true;
    if (cookieVal === 'light') return false;
    try {
      return localStorage.getItem('darkMode') === 'true';
    } catch {
      return true;
    }
  });

  const [currentLanguage, setCurrentLanguage] = useState(() => {
    const cookieLang = getCookie('porsino_lang');
    if (cookieLang === 'fa' || cookieLang === 'en') return cookieLang;
    try {
      return localStorage.getItem('appLanguage') || 'fa';
    } catch {
      return 'fa';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = isDarkMode ? 'dark' : 'light';
    setCookie('porsino_theme', isDarkMode ? 'dark' : 'light', 60 * 60 * 24 * 365);
    try {
      localStorage.setItem('darkMode', String(isDarkMode));
    } catch {}
  }, [isDarkMode]);

  useEffect(() => {
    const root = document.documentElement;
    const lang = currentLanguage === 'en' ? 'en' : 'fa';
    root.lang = lang;
    root.dir = lang === 'fa' ? 'rtl' : 'ltr';
    if (i18n.language !== lang) {
      i18n.changeLanguage(lang);
    }
    setCookie('porsino_lang', lang, 60 * 60 * 24 * 365);
    try {
      localStorage.setItem('appLanguage', lang);
    } catch {}
  }, [currentLanguage]);

  const toggleTheme = () => setIsDarkMode((prev) => !prev);
  const changeLanguage = (lang) => setCurrentLanguage(lang === 'en' ? 'en' : 'fa');

  return (
    <ThemeContext.Provider
      value={{
        isDarkMode,
        toggleTheme,
        currentLanguage,
        isRtl: currentLanguage === 'fa',
        changeLanguage,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
