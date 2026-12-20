import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  ClipboardCheck,
  Database,
  FileCheck2,
  GraduationCap,
  Archive,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu as MenuIcon,
  PenSquare,
  ScrollText,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { Link, useLocation, useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';
import ThemeLangControls from '../common/ThemeLangControls';
import NotificationBell from '../common/NotificationBell';
import PrivacyNoticeModal from '../common/PrivacyNoticeModal';

const ICON_MAP = {
  Activity,
  LayoutDashboard,
  FileCheck2,
  BarChart3,
  BookOpenCheck,
  ClipboardCheck,
  LifeBuoy,
  Users,
  ShieldCheck,
  ScrollText,
  UserCog,
};

export default function AppShell({ title, children }) {
  const { t } = useTranslation();
  const { user, logout, hasPermission } = useAuth();
  const { isRtl } = useTheme();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  // Ephemeral presence heartbeat (area only, 2-min sliding TTL on server, never stored permanently)
  useEffect(() => {
    if (!user?.id) return undefined;
    const matchReport = pathname.match(/^\/report-cards\/(\d+)$/);
    const area = pathname.startsWith('/dashboard')
      ? 'DASHBOARD'
      : pathname.startsWith('/report-cards')
        ? 'REPORT_CARD'
        : pathname.startsWith('/exams')
          ? 'EXAMS'
          : pathname.startsWith('/questions')
            ? 'QUESTIONS'
            : pathname.startsWith('/grading')
              ? 'GRADING'
              : pathname.startsWith('/support')
                ? 'SUPPORT'
                : pathname.startsWith('/admin')
                  ? 'ADMIN'
                  : pathname.startsWith('/profile')
                    ? 'PROFILE'
                    : 'OTHER';
    const sendBeat = () => {
      apiRequest('/api/monitoring/heartbeat', {
        method: 'POST',
        body: { area, attemptId: matchReport ? Number(matchReport[1]) : null },
      }).catch(() => {});
    };
    sendBeat();
    const timer = setInterval(sendBeat, 45_000);
    return () => clearInterval(timer);
  }, [user?.id, pathname]);

  const menus = user?.menus?.length
    ? user.menus
    : [
        { key: 'dashboard', route: '/dashboard', labelFa: 'داشبورد', labelEn: 'Dashboard', icon: 'LayoutDashboard' },
        { key: 'profile', route: '/profile', labelFa: 'پروفایل', labelEn: 'Profile', icon: 'UserCog' },
      ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const canAuthorQuestions = Boolean(
    user &&
      (user.isAdmin ||
        hasPermission('questions.create') ||
        hasPermission('questions.update') ||
        hasPermission('questions.import') ||
        hasPermission('exams.create') ||
        hasPermission('exams.manage')),
  );

  const renderNavLinks = (onSelect) => (
    <nav className="space-y-1.5">
      {menus.map((item) => {
        const Icon = ICON_MAP[item.icon] || LayoutDashboard;
        const isQuestionsGroup = item.key === 'questions';
        const active = isQuestionsGroup
          ? pathname === '/questions' || pathname.startsWith('/questions/')
          : pathname === item.route || (item.route !== '/dashboard' && pathname.startsWith(item.route));

        if (isQuestionsGroup) {
          const bankActive = pathname === '/questions';
          const designActive = pathname === '/questions/design';
          const archiveActive = pathname === '/questions/archive';
          return (
            <div key={item.key} className="space-y-1">
              <Link
                to="/questions"
                onClick={onSelect}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/30 shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--glass-bg-hover)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{isRtl ? item.labelFa : item.labelEn}</span>
              </Link>
              <div className="ms-5 ps-3 border-s border-[var(--glass-border-strong)] space-y-1 py-0.5">
                <Link
                  to="/questions"
                  onClick={onSelect}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    bankActive
                      ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--glass-bg-hover)]'
                  }`}
                >
                  <Database className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t('menu.questions_bank')}</span>
                </Link>
                {canAuthorQuestions && (
                  <Link
                    to="/questions/design"
                    onClick={onSelect}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      designActive
                        ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--glass-bg-hover)]'
                    }`}
                  >
                    <PenSquare className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('menu.questions_design')}</span>
                  </Link>
                )}
                <Link
                  to="/questions/archive"
                  onClick={onSelect}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    archiveActive
                      ? 'bg-amber-500/15 text-amber-500 font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--glass-bg-hover)]'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t('menu.questions_archive')}</span>
                </Link>
              </div>
            </div>
          );
        }

        return (
          <Link
            key={item.key}
            to={item.route}
            onClick={onSelect}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
              active
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/30 shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--glass-bg-hover)]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{isRtl ? item.labelFa : item.labelEn}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row gap-4 p-3 sm:p-5 max-w-[1480px] mx-auto">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 shrink-0 flex-col glass-panel p-4 justify-between sticky top-5 z-20 h-[calc(100vh-2.5rem)] no-print">
        <div className="space-y-6 overflow-y-auto pe-1">
          <Link to="/main" className="flex items-center gap-3 px-2 py-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-sky-500 flex items-center justify-center text-white shadow-lg">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-base leading-tight">{t('app_name')}</div>
              <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[170px]">
                {user?.fullName || user?.username}
              </div>
            </div>
          </Link>

          <div className="flex flex-wrap gap-1.5 px-1">
            {user?.roles?.map((r) => (
              <span key={r.id} className="glass-badge text-[11px]">
                {isRtl ? r.nameFa : r.nameEn}
              </span>
            ))}
            {user?.field && (
              <span className="glass-badge text-[10px] !bg-sky-500/15 !text-sky-400">
                {user.field.code ? `#${user.field.code} ` : ''}
                {isRtl ? user.field.nameFa : user.field.nameEn}
              </span>
            )}
          </div>

          {renderNavLinks()}
        </div>

        <div className="space-y-2 mt-4">
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="glass-button w-full justify-start text-xs text-[var(--text-muted)]"
          >
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            <span>{t('privacy.link_label')}</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="glass-button w-full justify-start text-red-500 hover:bg-red-500/10"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('logout')}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/55 backdrop-blur-sm animate-fade-in" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] glass-popover p-4 m-3 flex flex-col justify-between z-10 overflow-y-auto animate-modal">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-sky-500 flex items-center justify-center text-white">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <span className="font-bold">{t('app_name')}</span>
                </div>
                <button type="button" onClick={() => setMobileOpen(false)} className="glass-button !p-2">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {user?.roles?.map((r) => (
                  <span key={r.id} className="glass-badge text-[11px]">
                    {isRtl ? r.nameFa : r.nameEn}
                  </span>
                ))}
              </div>
              {renderNavLinks(() => setMobileOpen(false))}
            </div>
            <div className="space-y-2 mt-4">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setPrivacyOpen(true);
                }}
                className="glass-button w-full justify-start text-xs text-[var(--text-muted)]"
              >
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                <span>{t('privacy.link_label')}</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="glass-button w-full justify-start text-red-500"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('logout')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col gap-4">
        <header className="relative z-40 glass-panel px-4 py-3 flex items-center justify-between gap-3 flex-wrap no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden glass-button !p-2"
              aria-label="Open menu"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold truncate">{title}</h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <NotificationBell />
            <ThemeLangControls compact />
          </div>
        </header>

        <main className="relative z-10 flex-1 min-w-0 space-y-4 animate-fade-up">{children}</main>
      </div>
      <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
