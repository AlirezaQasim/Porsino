import React, { useState } from 'react';
import { Link } from '../../lib/router';
import { KeyRound, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';

function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  const handleResetPassword = (event) => {
    event.preventDefault();
    setMessage(t('reset_password_sent'));
  };

  return (
    <main className="auth-page app-shell">
      <section className="auth-card glass-panel-strong">
        <p className="eyebrow">Porsino</p>
        <h1 className="mt-2 text-3xl font-black">{t('forgot_password_title')}</h1>
        <p className="muted mt-2">{t('forgot_password_subtitle')}</p>

        {message && <div className="notice success mt-6">{message}</div>}

        <form className="form-stack mt-6" onSubmit={handleResetPassword}>
          <label className="field">
            <span>{t('email')}</span>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-text)]" size={18} />
              <input
                className="glass-input pl-10"
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
          </label>
          <button className="glass-button primary" type="submit">
            <KeyRound size={18} />
            {t('reset_password_button')}
          </button>
        </form>

        <p className="muted mt-6 text-center text-sm">
          <Link className="font-bold text-[var(--primary)]" to="/login">{t('back_to_login')}</Link>
        </p>
      </section>
    </main>
  );
}

export default ForgotPasswordPage;
