import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { useTheme } from '../../context/themecontext';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from '../../lib/router';
import ThemeLangControls from '../../components/common/ThemeLangControls';

export default function LanguageSelection() {
  const { t } = useTranslation();
  const { currentLanguage, changeLanguage, isRtl } = useTheme();
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoggedIn) {
      navigate('/dashboard');
    }
  }, [isLoggedIn, navigate]);

  const pickLanguage = (lang) => {
    changeLanguage(lang);
    navigate('/main');
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8 relative">
      <div className="w-full max-w-2xl mb-4 flex justify-end">
        <ThemeLangControls />
      </div>

      <div className="glass-panel-elevated w-full max-w-2xl p-6 sm:p-10 text-center space-y-8">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-teal-500 to-sky-500 flex items-center justify-center text-white shadow-xl">
          <GraduationCap className="w-9 h-9" />
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{t('app_name')}</h1>
          <p className="text-sm sm:text-base text-[var(--text-muted)] max-w-lg mx-auto">{t('app_tagline')}</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-start">
          <button
            type="button"
            onClick={() => pickLanguage('fa')}
            className={`glass-card-subtle p-5 flex items-center justify-between gap-3 cursor-pointer ${
              currentLanguage === 'fa' ? 'ring-2 ring-[var(--primary)]' : ''
            }`}
          >
            <div>
              <div className="font-bold text-lg">فارسی</div>
              <div className="text-xs text-[var(--text-muted)]">چینش راست‌به‌چپ (RTL) • کنکور ارشد</div>
            </div>
            <ArrowRight className={`w-5 h-5 text-[var(--primary)] ${isRtl ? 'rotate-180' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => pickLanguage('en')}
            className={`glass-card-subtle p-5 flex items-center justify-between gap-3 cursor-pointer ${
              currentLanguage === 'en' ? 'ring-2 ring-[var(--primary)]' : ''
            }`}
          >
            <div>
              <div className="font-bold text-lg">English</div>
              <div className="text-xs text-[var(--text-muted)]">Left-to-Right (LTR) • Full Bilingual UI</div>
            </div>
            <ArrowRight className={`w-5 h-5 text-[var(--primary)] ${isRtl ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
    </div>
  );
}
