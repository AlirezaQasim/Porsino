import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { Link, useNavigate } from '../../lib/router';
import { translateApiError } from '../../utils/errorMessages';
import ThemeLangControls from '../../components/common/ThemeLangControls';
import PrivacyNoticeModal from '../../components/common/PrivacyNoticeModal';

export default function LoginPage() {
  const { t } = useTranslation();
  const { loginWithPassword, requestEmailOtp, verifyOtpLogin, isLoggedIn } = useAuth();
  const { currentLanguage } = useTheme();
  const navigate = useNavigate();

  const [mode, setMode] = useState('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    if (isLoggedIn) navigate('/dashboard');
  }, [isLoggedIn, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginWithPassword(identifier, password);
      navigate('/dashboard');
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await requestEmailOtp({
        email: otpEmail,
        purpose: 'LOGIN',
        lang: currentLanguage,
      });
      setOtpSent(true);
      setCooldown(res.cooldownSeconds || 60);
      setNotice(t('auth.otp_sent_notice'));
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await verifyOtpLogin({ email: otpEmail, code: otpCode });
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
          <h1 className="text-2xl font-extrabold">{t('auth.welcome_back')}</h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">{t('auth.login_subtitle')}</p>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-500/10">
          <button
            type="button"
            onClick={() => {
              setMode('password');
              setError('');
              setNotice('');
            }}
            className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              mode === 'password'
                ? 'bg-[var(--primary)] text-white dark:text-slate-950 shadow'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {t('auth.tab_password')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('otp');
              setError('');
              setNotice('');
            }}
            className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              mode === 'otp'
                ? 'bg-[var(--primary)] text-white dark:text-slate-950 shadow'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {t('auth.tab_gmail_otp')}
          </button>
        </div>

        {error && (
          <div dir="auto" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs sm:text-sm">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-xs sm:text-sm">
            {notice}
          </div>
        )}

        {mode === 'password' ? (
          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div className="relative">
              <User className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
              <input
                type="text"
                className="glass-input !ps-10"
                placeholder={t('auth.identifier')}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
              <input
                type={showPassword ? 'text' : 'password'}
                className="glass-input !ps-10 !pe-10"
                placeholder={t('auth.password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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

            <div className="flex justify-end">
              <Link to="/forgot-password" className="text-xs font-medium text-[var(--primary)] hover:underline">
                {t('auth.forgot_password')}
              </Link>
            </div>

            <button type="submit" disabled={busy} className="glass-button primary w-full py-3">
              {busy ? t('loading') : t('login')}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="relative">
              <Mail className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
              <input
                type="email"
                dir="ltr"
                className="glass-input !ps-10"
                placeholder="example@gmail.com"
                value={otpEmail}
                onChange={(e) => setOtpEmail(e.target.value)}
                required
              />
            </div>

            <button
              type="button"
              onClick={handleRequestOtp}
              disabled={busy || cooldown > 0 || !otpEmail.trim()}
              className="glass-button w-full"
            >
              {cooldown > 0
                ? `${t('auth.resend_otp')} (${cooldown}s)`
                : otpSent
                  ? t('auth.resend_otp')
                  : t('auth.send_otp')}
            </button>

            {otpSent && (
              <>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    dir="ltr"
                    className="glass-input !ps-10 tracking-[0.4em] text-center font-bold"
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || otpCode.length !== 6}
                  className="glass-button primary w-full py-3"
                >
                  {busy ? t('loading') : t('auth.verify_and_login')}
                </button>
              </>
            )}
          </form>
        )}

        <div className="pt-2 border-t border-[var(--glass-border-strong)] space-y-2 text-center text-xs text-[var(--text-muted)]">
          <div className="flex items-center justify-center gap-1.5 text-emerald-500">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('auth.security_note')}</span>
          </div>
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="text-[11px] text-sky-400 hover:underline cursor-pointer"
          >
            {t('privacy.link_label')}
          </button>
          <div>
            {t('auth.no_account')}{' '}
            <Link to="/signup" className="font-bold text-[var(--primary)] hover:underline">
              {t('signup')}
            </Link>
          </div>
        </div>
      </div>
      <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
