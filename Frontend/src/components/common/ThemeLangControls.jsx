import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Globe, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/themecontext';

export default function ThemeLangControls({ compact = false }) {
  const { t } = useTranslation();
  const { isDarkMode, toggleTheme, currentLanguage, changeLanguage } = useTheme();
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {deferredPrompt && (
        <button
          type="button"
          onClick={handleInstall}
          className="glass-button !py-1.5 !px-3 text-xs"
          title={t('install_app')}
        >
          <Download className="w-3.5 h-3.5 text-[var(--primary)]" />
          {!compact && <span>{t('install_app')}</span>}
        </button>
      )}

      <button
        type="button"
        onClick={() => changeLanguage(currentLanguage === 'fa' ? 'en' : 'fa')}
        className="glass-button !py-1.5 !px-3 text-xs"
        aria-label={t('language')}
      >
        <Globe className="w-3.5 h-3.5 text-[var(--primary)]" />
        <span>{currentLanguage === 'fa' ? 'EN' : 'فارسی'}</span>
      </button>

      <button
        type="button"
        onClick={toggleTheme}
        className="glass-button !py-1.5 !px-3 text-xs"
        aria-label={t('switch_theme')}
      >
        {isDarkMode ? (
          <Sun className="w-3.5 h-3.5 text-amber-400" />
        ) : (
          <Moon className="w-3.5 h-3.5 text-slate-700" />
        )}
        {!compact && <span>{isDarkMode ? t('light_mode') : t('dark_mode')}</span>}
      </button>
    </div>
  );
}
