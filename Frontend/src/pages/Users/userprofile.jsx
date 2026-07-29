import React, { useEffect, useState } from 'react';
import { Link } from '../../lib/router';
import { Calendar, KeyRound, Mail, Save, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';

function UserProfilePage() {
  const { t } = useTranslation();
  const [user, setUser] = useState({
    username: 'usertest',
    email: 'user.test@example.com',
  });
  const [editUsername, setEditUsername] = useState(user.username);
  const [editEmail, setEditEmail] = useState(user.email);
  const [profileMessage, setProfileMessage] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedTopic, setSelectedTopic] = useState('');

  useEffect(() => {
    setEditUsername(user.username);
    setEditEmail(user.email);
  }, [user]);

  const handleProfileUpdate = (event) => {
    event.preventDefault();
    setUser({ username: editUsername.trim(), email: editEmail.trim() });
    setProfileMessage(t('profile_updated_success'));
  };

  const handlePasswordUpdate = (event) => {
    event.preventDefault();
    setPasswordMessage(t('password_changed_success'));
    event.currentTarget.reset();
  };

  return (
    <main className="app-shell py-6">
      <section className="page-grid">
        <nav className="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg p-3">
          <Link className="glass-button subtle !w-auto" to="/dashboard">{t('dashboard')}</Link>
          <Link className="glass-button primary !w-auto" to="/login">{t('return_to_login')}</Link>
        </nav>

        <header className="glass-panel-strong rounded-lg p-6">
          <div className="flex flex-wrap items-center gap-5">
            <div className="grid size-20 place-items-center rounded-lg bg-[var(--primary)] text-white">
              <UserRound size={36} />
            </div>
            <div>
              <p className="eyebrow">{t('user_profile')}</p>
              <h1 className="text-4xl font-black">{user.username}</h1>
              <p className="muted mt-1">{user.email}</p>
            </div>
          </div>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <form className="glass-panel rounded-lg p-5" onSubmit={handleProfileUpdate}>
            <h2 className="mb-5 flex items-center gap-2 text-2xl font-black"><Mail size={22} />{t('personal_info')}</h2>
            <div className="form-stack">
              <label className="field">
                <span>{t('username')}</span>
                <input className="glass-input" value={editUsername} onChange={(event) => setEditUsername(event.target.value)} required />
              </label>
              <label className="field">
                <span>{t('email')}</span>
                <input className="glass-input" type="email" value={editEmail} onChange={(event) => setEditEmail(event.target.value)} required />
              </label>
              {profileMessage && <div className="notice success">{profileMessage}</div>}
              <button className="glass-button primary" type="submit"><Save size={18} />{t('update_profile')}</button>
            </div>
          </form>

          <form className="glass-panel rounded-lg p-5" onSubmit={handlePasswordUpdate}>
            <h2 className="mb-5 flex items-center gap-2 text-2xl font-black"><KeyRound size={22} />{t('change_password')}</h2>
            <div className="form-stack">
              <label className="field">
                <span>{t('current_password')}</span>
                <input className="glass-input" type="password" required />
              </label>
              <label className="field">
                <span>{t('new_password')}</span>
                <input className="glass-input" type="password" minLength={6} required />
              </label>
              <label className="field">
                <span>{t('confirm_new_password')}</span>
                <input className="glass-input" type="password" minLength={6} required />
              </label>
              {passwordMessage && <div className="notice success">{passwordMessage}</div>}
              <button className="glass-button primary" type="submit"><KeyRound size={18} />{t('change_password_button')}</button>
            </div>
          </form>
        </div>

        <form className="glass-panel-strong mt-6 rounded-lg p-5">
          <h2 className="mb-5 flex items-center gap-2 text-2xl font-black"><Calendar size={22} />{t('learning_settings')}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="field">
              <span>{t('select_exam_year')}</span>
              <select className="glass-input" value={selectedYear} onChange={(event) => setSelectedYear(Number(event.target.value))}>
                {[2026, 2025, 2024, 2023].map((year) => <option key={year}>{year}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{t('select_exam_topic')}</span>
              <select className="glass-input" value={selectedTopic} onChange={(event) => setSelectedTopic(event.target.value)}>
                <option value="">{t('all_topics')}</option>
                {[t('topic_data_structures'), t('topic_algorithms'), t('topic_operating_systems'), t('topic_databases')].map((topic) => (
                  <option key={topic} value={topic}>{topic}</option>
                ))}
              </select>
            </label>
          </div>
          <button className="glass-button primary mt-5 !w-auto" type="button">{t('save_settings')}</button>
        </form>
      </section>
    </main>
  );
}

export default UserProfilePage;
