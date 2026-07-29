import React, { useState } from 'react';
import { Link, useNavigate } from '../../lib/router';
import {
  Bell,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Home,
  LogOut,
  Moon,
  Settings,
  Sun,
  UserRound,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';

function DashboardPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { t } = useTranslation();
  const { theme, toggleTheme, currentLanguage, setLanguage } = useTheme();
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([
    { id: 1, title: t('upcoming_exam_compiler'), date: '2026-08-15', read: false },
    { id: 2, title: t('new_notes_available'), date: '2026-08-01', read: false },
    { id: 3, title: t('system_update_notice'), date: '2026-07-29', read: true },
  ]);

  const unreadCount = notifications.filter((notification) => !notification.read).length;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <main className="app-shell py-6">
      <section className="page-grid grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="glass-panel-strong rounded-lg p-4 lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)]">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-lg bg-[var(--primary)] text-white">
              <BookOpen size={22} />
            </div>
            <div>
              <p className="eyebrow">Porsino</p>
              <h1 className="font-black">{t('dashboard')}</h1>
            </div>
          </div>

          <nav className="mt-8 grid gap-2">
            <Link className="glass-button primary justify-start" to="/dashboard"><Home size={18} />{t('dashboard')}</Link>
            <Link className="glass-button justify-start" to="/main"><BookOpen size={18} />{t('my_notes')}</Link>
            <Link className="glass-button justify-start" to="/profile"><Settings size={18} />{t('settings')}</Link>
          </nav>

          <div className="mt-8 grid gap-2">
            <button className="glass-button justify-start" onClick={toggleTheme} type="button">
              {theme.isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
              {theme.isDarkMode ? t('light_mode') : t('dark_mode')}
            </button>
            <button className="glass-button justify-start" onClick={() => setLanguage(currentLanguage === 'fa' ? 'en' : 'fa')} type="button">
              {currentLanguage === 'fa' ? 'EN' : 'فا'}
            </button>
            <button className="glass-button justify-start" onClick={handleLogout} type="button">
              <LogOut size={18} />
              {t('logout')}
            </button>
          </div>
        </aside>

        <section>
          <header className="glass-panel-strong mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg p-5">
            <div>
              <p className="eyebrow">{t('welcome_back')}</p>
              <h2 className="text-3xl font-black">{t('welcome_user', { username: 'usertest' })}</h2>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <button className="glass-button !w-auto" onClick={() => setShowNotifications((value) => !value)} type="button">
                  <Bell size={18} />
                  {unreadCount > 0 && <span className="rounded-full bg-[var(--danger)] px-2 py-0.5 text-xs text-white">{unreadCount}</span>}
                </button>
                {showNotifications && (
                  <div className="glass-panel-strong absolute right-0 z-20 mt-3 w-80 rounded-lg p-4 max-sm:right-[-5rem] max-sm:w-[calc(100vw-2rem)]">
                    <div className="flex items-center justify-between">
                      <strong>{t('notifications')}</strong>
                      <button className="text-sm font-bold text-[var(--primary)]" onClick={() => setNotifications((items) => items.map((item) => ({ ...item, read: true })))} type="button">
                        {t('mark_all_read')}
                      </button>
                    </div>
                    <div className="mt-3 grid gap-2">
                      {notifications.map((notification) => (
                        <div className="glass-panel rounded-lg p-3" key={notification.id}>
                          <p className="font-semibold">{notification.title}</p>
                          <p className="muted text-sm">{notification.date}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <Link className="glass-button !w-auto" to="/profile">
                <UserRound size={18} />
                usertest
              </Link>
            </div>
          </header>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              [t('total_notes'), '150', BookOpen],
              [t('completed_chapters'), '25', CheckCircle2],
              [t('upcoming_exams'), '3', CalendarCheck],
            ].map(([label, value, Icon]) => (
              <article className="glass-panel rounded-lg p-5" key={label}>
                <Icon className="text-[var(--primary)]" size={24} />
                <strong className="mt-5 block text-4xl">{value}</strong>
                <p className="muted mt-1">{label}</p>
              </article>
            ))}
          </div>

          <section className="glass-panel-strong mt-6 rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow">{t('activity')}</p>
                <h3 className="text-2xl font-black">{t('recent_activity')}</h3>
              </div>
              <Link className="glass-button primary !w-auto" to="/main">{t('explore_project')}</Link>
            </div>
            <div className="mt-5 grid gap-3">
              {[
                [t('activity_reviewed_chapter', { chapter: t('topic_data_structures') }), '2026-07-29'],
                [t('activity_completed_quiz', { quiz: t('topic_algorithms') }), '2026-07-27'],
                [t('activity_added_note', { topic: t('topic_databases') }), '2026-07-24'],
              ].map(([text, date]) => (
                <div className="glass-panel flex flex-wrap justify-between gap-3 rounded-lg p-4" key={text}>
                  <span className="font-semibold">{text}</span>
                  <span className="muted">{date}</span>
                </div>
              ))}
            </div>
          </section>
        </section>
      </section>
    </main>
  );
}

export default DashboardPage;
