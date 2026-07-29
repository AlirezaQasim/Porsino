import React, { useState } from 'react';
import { Link, useNavigate } from '../../lib/router';
import { Mail, LockKeyhole, LogIn, Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';

function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { currentLanguage, setLanguage } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || t('auth_error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page app-shell">
      <section className="auth-card glass-panel-strong">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Porsino</p>
            <h1 className="mt-2 text-3xl font-black">{t('loginTitle')}</h1>
            <p className="muted mt-2">{t('login_subtitle')}</p>
          </div>
          <button
            className="glass-button subtle !w-auto"
            type="button"
            title={t('change_language')}
            onClick={() => setLanguage(currentLanguage === 'fa' ? 'en' : 'fa')}
          >
            <Languages size={18} />
            {currentLanguage.toUpperCase()}
          </button>
        </div>

        {error && <div className="notice error mt-6">{error}</div>}

        <form className="form-stack mt-6" onSubmit={handleSubmit}>
          <label className="field">
            <span>{t('email')}</span>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-text)]" size={18} />
              <input
                className="glass-input pl-10"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                required
              />
            </div>
          </label>

          <label className="field">
            <span>{t('password')}</span>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-text)]" size={18} />
              <input
                className="glass-input pl-10"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="********"
                required
              />
            </div>
          </label>

          <Link className="muted text-sm font-semibold hover:text-[var(--primary)]" to="/forgot-password">
            {t('forgetPass')}
          </Link>

          <button className="glass-button primary" type="submit" disabled={loading}>
            <LogIn size={18} />
            {loading ? t('checking') : t('submitLogin')}
          </button>
        </form>

        <p className="muted mt-6 text-center text-sm">
          {t('noAccount')} <Link className="font-bold text-[var(--primary)]" to="/signup">{t('signupTitle')}</Link>
        </p>
      </section>
    </main>
  );
}

export default Login;
