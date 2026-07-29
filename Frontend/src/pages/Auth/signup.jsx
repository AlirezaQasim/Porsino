import React, { useState } from 'react';
import { Link, useNavigate } from '../../lib/router';
import { Mail, LockKeyhole, UserRound, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

function Signup() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSignup = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const response = await fetch('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password }),
      });

      if (!response.ok) {
        const fallback = t('registration_failed');
        let errorMessage = fallback;
        try {
          const data = await response.json();
          errorMessage = data.message || fallback;
        } catch {
          errorMessage = fallback;
        }
        throw new Error(errorMessage);
      }

      await response.json();
      setMessage(t('registration_success'));
      setUsername('');
      setEmail('');
      setPassword('');
      setTimeout(() => navigate('/login'), 900);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page app-shell">
      <section className="auth-card glass-panel-strong">
        <p className="eyebrow">Porsino</p>
        <h1 className="mt-2 text-3xl font-black">{t('signupTitle')}</h1>
        <p className="muted mt-2">{t('signup_subtitle')}</p>

        {error && <div className="notice error mt-6">{error}</div>}
        {message && <div className="notice success mt-6">{message}</div>}

        <form className="form-stack mt-6" onSubmit={handleSignup}>
          <label className="field">
            <span>{t('username')}</span>
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-text)]" size={18} />
              <input className="glass-input pl-10" value={username} onChange={(event) => setUsername(event.target.value)} required />
            </div>
          </label>

          <label className="field">
            <span>{t('email')}</span>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-text)]" size={18} />
              <input className="glass-input pl-10" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" required />
            </div>
          </label>

          <label className="field">
            <span>{t('password')}</span>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-text)]" size={18} />
              <input className="glass-input pl-10" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="********" required minLength={6} />
            </div>
          </label>

          <button className="glass-button primary" type="submit" disabled={loading}>
            <UserPlus size={18} />
            {loading ? t('creating') : t('submitSignup')}
          </button>
        </form>

        <p className="muted mt-6 text-center text-sm">
          {t('hasAccount')} <Link className="font-bold text-[var(--primary)]" to="/login">{t('submitLogin')}</Link>
        </p>
      </section>
    </main>
  );
}

export default Signup;
