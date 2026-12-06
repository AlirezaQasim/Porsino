import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3, BookOpenCheck, GraduationCap, Layers, ShieldCheck } from 'lucide-react';
import { Link } from '../../lib/router';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';
import ThemeLangControls from '../../components/common/ThemeLangControls';

export default function MainPage() {
  const { t } = useTranslation();
  const { isLoggedIn } = useAuth();
  const { isRtl } = useTheme();
  const [fields, setFields] = useState([]);

  useEffect(() => {
    apiRequest('/api/exams/taxonomy')
      .then((res) => setFields(res.fields || []))
      .catch(() => setFields([]));
  }, []);

  const features = [
    {
      icon: Layers,
      title: t('landing.feat_exam_title'),
      desc: t('landing.feat_exam_desc'),
    },
    {
      icon: BarChart3,
      title: t('landing.feat_report_title'),
      desc: t('landing.feat_report_desc'),
    },
    {
      icon: ShieldCheck,
      title: t('landing.feat_rbac_title'),
      desc: t('landing.feat_rbac_desc'),
    },
  ];

  return (
    <div className="min-h-screen max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-8">
      <header className="glass-panel px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 flex-wrap">
        <Link to="/main" className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-sky-500 flex items-center justify-center text-white shadow-md">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-base">{t('app_name')}</div>
            <div className="text-xs text-[var(--text-muted)] hidden sm:block">{t('app_tagline')}</div>
          </div>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <ThemeLangControls />
          {isLoggedIn ? (
            <Link to="/dashboard" className="glass-button primary !py-2">
              {t('get_started')}
            </Link>
          ) : (
            <>
              <Link to="/login" className="glass-button !py-2">
                {t('login')}
              </Link>
              <Link to="/signup" className="glass-button primary !py-2">
                {t('signup')}
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="glass-panel-elevated p-6 sm:p-12 space-y-6 text-center">
        <span className="glass-badge mx-auto">{t('landing.badge')}</span>
        <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold leading-tight max-w-4xl mx-auto">
          {t('landing.title')}
        </h1>
        <p className="text-sm sm:text-base text-[var(--text-muted)] max-w-2xl mx-auto leading-relaxed">
          {t('landing.subtitle')}
        </p>
        <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
          <Link to={isLoggedIn ? '/exams' : '/login'} className="glass-button primary px-6 py-3">
            {isLoggedIn ? t('landing.enter_exams') : t('landing.login_now')}
          </Link>
          {!isLoggedIn && (
            <Link to="/signup" className="glass-button px-6 py-3">
              {t('landing.create_account')}
            </Link>
          )}
        </div>
      </section>

      <section className="grid md:grid-cols-3 gap-4">
        {features.map((feat) => {
          const Icon = feat.icon;
          return (
            <div key={feat.title} className="glass-panel p-6 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="font-bold text-base sm:text-lg">{feat.title}</h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">{feat.desc}</p>
            </div>
          );
        })}
      </section>

      {fields.length > 0 && (
        <section className="glass-panel p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base sm:text-lg">
            <BookOpenCheck className="w-5 h-5 text-[var(--primary)]" />
            <span>{t('exam.select_field')}</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {fields.map((field) => (
              <div key={field.id} className="glass-card-subtle p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm sm:text-base">{isRtl ? field.nameFa : field.nameEn}</h3>
                  {field.code && <span className="glass-badge">#{field.code}</span>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {field.subjects.map((subj) => (
                    <span
                      key={subj.id}
                      className="text-xs px-2.5 py-1 rounded-lg bg-slate-500/10 border border-[var(--glass-border-strong)]"
                    >
                      {isRtl ? subj.nameFa : subj.nameEn} ({subj.questionCount})
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
