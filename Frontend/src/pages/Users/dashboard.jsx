import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Archive,
  Award,
  BellRing,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  FileCheck2,
  GraduationCap,
  LifeBuoy,
  PenSquare,
  PlayCircle,
  ScrollText,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { emitNotificationsUpdated } from '../../components/common/NotificationBell';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { Link } from '../../lib/router';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';

export default function DashboardPage() {
  const { t } = useTranslation();
  const { user, hasPermission } = useAuth();
  const { isRtl } = useTheme();
  const [attempts, setAttempts] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [busyExamId, setBusyExamId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const canSeeOwnResults = hasPermission('exams.results_own');

  const loadUpcoming = useCallback(() => {
    apiRequest('/api/exams/upcoming')
      .then((res) => setUpcoming(res.exams || []))
      .catch(() => setUpcoming([]));
  }, []);

  useEffect(() => {
    loadUpcoming();
    if (!canSeeOwnResults) {
      setLoading(false);
      return;
    }
    apiRequest('/api/exams/attempts/mine')
      .then((res) => setAttempts(res.attempts || []))
      .catch(() => setAttempts([]))
      .finally(() => setLoading(false));
  }, [canSeeOwnResults, loadUpcoming]);

  const handleTogglePreRegister = async (exam) => {
    setError('');
    setNotice('');
    setBusyExamId(exam.id);
    try {
      if (exam.isRegistered) {
        await apiRequest(`/api/exams/official/${exam.id}/register`, { method: 'DELETE' });
        setNotice(t('announcements.cancel_registration'));
      } else {
        await apiRequest(`/api/exams/official/${exam.id}/register`, { method: 'POST' });
        setNotice('✓ ' + t('announcements.registered'));
      }
      emitNotificationsUpdated();
      loadUpcoming();
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusyExamId(null);
    }
  };

  const completed = attempts.filter((a) => a.status !== 'IN_PROGRESS');
  const activeAttempts = attempts.filter((a) => a.status === 'IN_PROGRESS');
  const avgNegative =
    completed.length > 0
      ? (completed.reduce((sum, a) => sum + Number(a.negativePercentage || 0), 0) / completed.length).toFixed(1)
      : '—';
  const bestScore =
    completed.length > 0
      ? Math.max(...completed.map((a) => Number(a.negativePercentage || 0))).toFixed(1)
      : '—';

  return (
    <AppShell title={t('menu.dashboard')}>
      <div className="glass-panel-elevated p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-extrabold">
            {t('dashboard.welcome', { name: user?.fullName || user?.username })}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[var(--text-muted)]">{t('dashboard.role_badges')}:</span>
            {user?.roles?.map((r) => (
              <span key={r.id} className="glass-badge">
                {isRtl ? r.nameFa : r.nameEn}
              </span>
            ))}
            {user?.field && (
              <span className="glass-badge !bg-sky-500/15 !text-sky-400">
                <GraduationCap className="w-3.5 h-3.5" />
                {isRtl ? user.field.nameFa : user.field.nameEn}
                {user.specialty ? ` • ${user.specialty}` : ''}
              </span>
            )}
          </div>
        </div>

        {hasPermission('exams.take') && (
          <Link to="/exams" className="glass-button primary shrink-0">
            <PlayCircle className="w-4 h-4" />
            <span>{t('dashboard.quick_start')}</span>
          </Link>
        )}
      </div>

      {/* Onboarding prompt if non-admin user hasn't picked their academic field yet */}
      {!user?.isAdmin && !user?.fieldId && (
        <div className="glass-panel p-4 border border-amber-500/35 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-amber-400">{t('announcements.select_field_prompt')}</p>
          <Link to="/profile" className="glass-button !py-1.5 text-xs">
            {t('announcements.go_profile')}
          </Link>
        </div>
      )}

      {error && (
        <div dir="auto" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {notice}
        </div>
      )}

      {/* Role-aware Quick Actions for Admin / Designer / Grader / Support */}
      {(hasPermission('questions.view') ||
        hasPermission('grading.view_queue') ||
        hasPermission('tickets.view_all') ||
        hasPermission('users.view') ||
        hasPermission('rbac.view')) && (
        <section className="glass-panel p-5 space-y-3">
          <h3 className="font-bold text-sm sm:text-base">{t('rbac.quick_actions')}</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
            {hasPermission('questions.view') && (
              <Link to="/questions" className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-[var(--primary)]">
                <Database className="w-5 h-5 text-[var(--primary)] shrink-0" />
                <span className="text-sm font-semibold">{t('menu.questions_bank')}</span>
              </Link>
            )}
            {(user?.isAdmin || hasPermission('questions.create') || hasPermission('questions.update')) && (
              <Link to="/questions/design" className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-sky-400">
                <PenSquare className="w-5 h-5 text-sky-400 shrink-0" />
                <span className="text-sm font-semibold">{t('menu.questions_design')}</span>
              </Link>
            )}
            {hasPermission('questions.view') && (
              <Link to="/questions/archive" className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-amber-400">
                <Archive className="w-5 h-5 text-amber-400 shrink-0" />
                <span className="text-sm font-semibold">{t('menu.questions_archive')}</span>
              </Link>
            )}
            {hasPermission('grading.view_queue') && (
              <Link to="/grading" className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-emerald-400">
                <ClipboardCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <span className="text-sm font-semibold">{t('menu.grading')}</span>
              </Link>
            )}
            {(hasPermission('tickets.view_own') || hasPermission('tickets.view_all')) && (
              <Link to="/support" className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-teal-400">
                <LifeBuoy className="w-5 h-5 text-teal-400 shrink-0" />
                <span className="text-sm font-semibold">{t('menu.support')}</span>
              </Link>
            )}
            {hasPermission('users.view') && (
              <Link to="/admin/users" className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-sky-400">
                <Users className="w-5 h-5 text-sky-400 shrink-0" />
                <span className="text-sm font-semibold">{t('menu.admin_users')}</span>
              </Link>
            )}
            {hasPermission('rbac.view') && (
              <Link to="/admin/rbac" className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-[var(--primary)]">
                <ShieldCheck className="w-5 h-5 text-[var(--primary)] shrink-0" />
                <span className="text-sm font-semibold">{t('menu.admin_rbac')}</span>
              </Link>
            )}
            {hasPermission('audit.view') && (
              <Link to="/admin/audit" className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-amber-400">
                <ScrollText className="w-5 h-5 text-amber-400 shrink-0" />
                <span className="text-sm font-semibold">{t('menu.admin_audit')}</span>
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Upcoming Exam Announcements & Pre-registration */}
      {upcoming.length > 0 && (
        <section className="glass-panel p-5 space-y-4">
          <h3 className="font-bold text-base flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-400" />
            <span>{t('announcements.upcoming_title')}</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {upcoming.map((exam) => (
              <div key={exam.id} className="glass-card-subtle p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="glass-badge text-[11px]">
                      {isRtl ? exam.field?.nameFa : exam.field?.nameEn}
                    </span>
                    {(exam.examDateLabelFa || exam.examDateLabelEn) && (
                      <span className="glass-badge !bg-amber-500/15 !text-amber-400 text-[11px]">
                        <Calendar className="w-3 h-3" />
                        {isRtl ? exam.examDateLabelFa : exam.examDateLabelEn}
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-sm">{isRtl ? exam.titleFa : exam.titleEn}</div>
                  <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                    {isRtl ? exam.descriptionFa : exam.descriptionEn}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--glass-border-strong)]">
                  <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {t('announcements.registered_count', { count: exam.registrationCount || 0 })}
                  </span>

                  <button
                    type="button"
                    disabled={busyExamId === exam.id}
                    onClick={() => handleTogglePreRegister(exam)}
                    className={`glass-button !py-1.5 !px-3 text-xs ${
                      exam.isRegistered ? '!bg-emerald-500/15 !text-emerald-400 !border-emerald-500/30' : 'primary'
                    }`}
                  >
                    {exam.isRegistered ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t('announcements.registered')}</span>
                      </>
                    ) : (
                      <>
                        <BellRing className="w-3.5 h-3.5" />
                        <span>{t('announcements.pre_register')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {canSeeOwnResults && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="glass-panel p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{t('dashboard.completed_exams')}</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-extrabold">{completed.length}</div>
            </div>

            <div className="glass-panel p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{t('dashboard.avg_percentage')}</span>
                <TrendingUp className="w-4 h-4 text-[var(--primary)]" />
              </div>
              <div className="text-2xl font-extrabold" dir="ltr">
                {avgNegative === '—' ? '—' : `${avgNegative}%`}
              </div>
            </div>

            <div className="glass-panel p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{t('dashboard.best_score')}</span>
                <Award className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-extrabold" dir="ltr">
                {bestScore === '—' ? '—' : `${bestScore}%`}
              </div>
            </div>

            <div className="glass-panel p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{t('dashboard.in_progress')}</span>
                <Clock className="w-4 h-4 text-sky-500" />
              </div>
              <div className="text-2xl font-extrabold">{activeAttempts.length}</div>
            </div>
          </div>

          <div className="glass-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-[var(--primary)]" />
                <span>{t('dashboard.recent_reports')}</span>
              </h3>
              <Link to="/report-cards" className="text-xs font-semibold text-[var(--primary)] hover:underline">
                {t('menu.report_cards')}
              </Link>
            </div>

            {loading ? (
              <div className="text-sm text-[var(--text-muted)]">{t('loading')}</div>
            ) : attempts.length === 0 ? (
              <div className="text-sm text-[var(--text-muted)]">{t('no_data')}</div>
            ) : (
              <div className="space-y-2.5">
                {attempts.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="glass-card-subtle p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-sm">
                        {isRtl ? item.exam?.titleFa : item.exam?.titleEn}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-3">
                        <span>{isRtl ? item.exam?.field?.nameFa : item.exam?.field?.nameEn}</span>
                        <span>• {new Date(item.startedAt).toLocaleDateString(isRtl ? 'fa-IR' : 'en-US')}</span>
                        <span>
                          • {item.correctCount}✓ / {item.wrongCount}✕ / {item.blankCount}−
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                      {item.status === 'IN_PROGRESS' ? (
                        <Link to={`/exams/attempt/${item.id}`} className="glass-button primary !py-1.5 !px-3 text-xs">
                          {t('dashboard.resume_attempt')}
                        </Link>
                      ) : (
                        <>
                          <span className="font-extrabold text-sm text-[var(--primary)]" dir="ltr">
                            {item.negativePercentage}%
                          </span>
                          <Link to={`/report-cards/${item.id}`} className="glass-button !py-1.5 !px-3 text-xs">
                            {t('dashboard.view_report')}
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}
