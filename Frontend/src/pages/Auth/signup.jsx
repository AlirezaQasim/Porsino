import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, GraduationCap, Lock, Mail, User, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { Link, useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';
import ThemeLangControls from '../../components/common/ThemeLangControls';
import PrivacyNoticeModal from '../../components/common/PrivacyNoticeModal';

export default function SignupPage() {
  const { t } = useTranslation();
  const { register, isLoggedIn } = useAuth();
  const { currentLanguage, isRtl } = useTheme();
  const navigate = useNavigate();

  const [fields, setFields] = useState([]);
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    fieldId: '',
    specialty: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    if (isLoggedIn) navigate('/dashboard');
  }, [isLoggedIn, navigate]);

  useEffect(() => {
    apiRequest('/api/exams/taxonomy')
      .then((res) => setFields(res.fields || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError(t('auth.password_mismatch'));
      return;
    }

    setBusy(true);
    try {
      await register({
        fullName: form.fullName,
        username: form.username,
        email: form.email,
        password: form.password,
        preferredLang: currentLanguage,
        fieldId: form.fieldId ? Number(form.fieldId) : null,
        specialty: form.specialty.trim() || null,
      });
      navigate('/dashboard');
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md mb-4 flex items-center justify-between gap-2">
        <Link to="/main" className="glass-button !py-1.5 !px-3 text-xs">
          {t('back_home')}
        </Link>
        <ThemeLangControls compact />
      </div>

      <div className="glass-panel-elevated w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-extrabold">{t('auth.signup_title')}</h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">{t('auth.signup_subtitle')}</p>
        </div>

        {error && (
          <div dir="auto" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs sm:text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="relative">
            <UserCheck className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
            <input
              type="text"
              className="glass-input !ps-10"
              placeholder={t('auth.full_name')}
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </div>
          <div className="relative">
            <User className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
            <input
              type="text"
              dir="ltr"
              className="glass-input !ps-10"
              placeholder={t('auth.username')}
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
            />
          </div>
          <div className="relative">
            <Mail className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
            <input
              type="email"
              dir="ltr"
              className="glass-input !ps-10"
              placeholder="name@gmail.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div className="relative">
            <GraduationCap className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
            <select
              className="glass-input !ps-10"
              value={form.fieldId}
              onChange={(e) => setForm({ ...form, fieldId: e.target.value })}
            >
              <option value="">{t('profile.field_label')}</option>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {isRtl ? f.nameFa : f.nameEn}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            className="glass-input"
            placeholder={t('profile.specialty_placeholder')}
            value={form.specialty}
            onChange={(e) => setForm({ ...form, specialty: e.target.value })}
          />
          <div className="relative">
            <Lock className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
            <input
              type={showPassword ? 'text' : 'password'}
              className="glass-input !ps-10 !pe-10"
              placeholder={`${t('auth.password')} (8+)`}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              minLength={8}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute top-1/2 -translate-y-1/2 end-3 text-[var(--text-soft)] hover:text-[var(--text-main)] cursor-pointer"
              aria-label="Toggle password"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
            <input
              type={showPassword ? 'text' : 'password'}
              className="glass-input !ps-10"
              placeholder={t('auth.confirm_password')}
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              minLength={8}
              required
            />
          </div>

          <button type="submit" disabled={busy} className="glass-button primary w-full py-3 mt-1">
            {busy ? t('loading') : t('signup')}
          </button>
        </form>

        <div className="text-center text-xs text-[var(--text-muted)] space-y-2">
          <div>
            {t('auth.already_have_account')}{' '}
            <Link to="/login" className="font-bold text-[var(--primary)] hover:underline">
              {t('login')}
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="text-[11px] text-sky-400 hover:underline cursor-pointer"
          >
            {t('privacy.link_label')}
          </button>
        </div>
      </div>
      <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
