import React from 'react';
import { useNavigate } from '../../lib/router';
import { useTranslation } from 'react-i18next';
import ReactCountryFlag from 'react-country-flag';
import { ArrowRight, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/themecontext';

function LanguageSelection() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { theme, toggleTheme, setLanguage, currentLanguage } = useTheme();

  const handleLanguageChange = (language) => {
    setLanguage(language);
    navigate('/main');
  };

  return (
    <main className="center-page app-shell">
      <section className="page-grid grid items-center gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="py-10">
          <p className="eyebrow">Porsino</p>
          <h1 className="text-balance mt-4 text-5xl font-black leading-tight max-sm:text-4xl">
            {t('welcome')}
          </h1>
          <p className="muted mt-5 max-w-xl text-lg leading-8">{t('about_us_text')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button className="glass-button primary" onClick={() => handleLanguageChange('en')} type="button">
              <ReactCountryFlag countryCode="US" svg />
              English
              <ArrowRight size={18} />
            </button>
            <button className="glass-button" onClick={() => handleLanguageChange('fa')} type="button">
              <ReactCountryFlag countryCode="IR" svg />
              فارسی
              <ArrowRight size={18} />
            </button>
          </div>
        </div>

        <div className="glass-panel-strong rounded-lg p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="eyebrow">{t('select_language')}</p>
              <h2 className="mt-2 text-2xl font-extrabold">{t('choose_experience')}</h2>
            </div>
            <button className="glass-button subtle !w-auto" onClick={toggleTheme} type="button" title={t('toggle_theme')}>
              {theme.isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
          <div className="mt-6 grid gap-3">
            {[
              { code: 'en', country: 'US', label: 'English' },
              { code: 'fa', country: 'IR', label: 'فارسی' },
            ].map((language) => (
              <button
                className={`glass-button justify-between ${currentLanguage === language.code ? 'primary' : ''}`}
                key={language.code}
                onClick={() => handleLanguageChange(language.code)}
                type="button"
              >
                <span className="flex items-center gap-2">
                  <ReactCountryFlag countryCode={language.country} svg />
                  {language.label}
                </span>
                <ArrowRight size={18} />
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

export default LanguageSelection;
