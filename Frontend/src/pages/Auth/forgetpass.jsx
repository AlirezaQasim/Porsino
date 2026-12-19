import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { Link, useNavigate } from '../../lib/router';
import { translateApiError } from '../../utils/errorMessages';
import ThemeLangControls from '../../components/common/ThemeLangControls';

export default function ForgetPasswordPage() {
  const { t } = useTranslation();
  const { requestEmailOtp, resetPasswordWithOtp } = useAuth();
  const { currentLanguage } = useTheme();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const redirectTimerRef = useRef(null);

  useEffect(() => () => {
    if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await requestEmailOtp({
        email,
        purpose: 'RESET_PASSWORD',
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

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (newPassword !== confirmPassword) {
      setError(t('auth.password_mismatch'));
      return;
    }

    setBusy(true);
    try {
      await resetPasswordWithOtp({ email, code, newPassword });
      setNotice(t('auth.reset_success'));
      redirectTimerRef.current = setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md mb-4 flex items-center justify-between gap-2">
        <Link to="/login" className="glass-button !py-1.5 !px-3 text-xs">
          {t('login')}
        </Link>
        <ThemeLangControls compact />
      </div>

      <div className="glass-panel-elevated w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-extrabold">{t('auth.reset_password_title')}</h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">{t('auth.reset_password_subtitle')}</p>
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

        <form onSubmit={handleRequestCode} className="space-y-3">
          <div className="relative">
            <Mail className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
            <input
              type="email"
              dir="ltr"
              className="glass-input !ps-10"
              placeholder="name@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <button type="submit" disabled={busy || cooldown > 0} className="glass-button w-full">
            {cooldown > 0
              ? `${t('auth.resend_otp')} (${cooldown}s)`
              : otpSent
                ? t('auth.resend_otp')
                : t('auth.send_otp')}
          </button>
        </form>

        {otpSent && (
          <form onSubmit={handleResetSubmit} className="space-y-3.5 pt-3 border-t border-[var(--glass-border-strong)]">
            <div className="relative">
              <KeyRound className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                dir="ltr"
                className="glass-input !ps-10 tracking-[0.4em] text-center font-bold"
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
              <input
                type={showPassword ? 'text' : 'password'}
                className="glass-input !ps-10 !pe-10"
                placeholder={`${t('auth.new_password')} (8+)`}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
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
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>

            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="glass-button primary w-full py-3"
            >
              {busy ? t('loading') : t('auth.reset_submit')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
