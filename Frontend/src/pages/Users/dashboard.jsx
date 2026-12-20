import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  Archive,
  Award,
  BellRing,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  FileCheck2,
  FileEdit,
  GraduationCap,
  Layers,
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
  const { user, hasPermission, hasMenu } = useAuth();
  const { isRtl } = useTheme();

  // Strict RBAC + Menu Matrix capability checks
  const canTakeExams = hasPermission('exams.take') && hasMenu('exams');
  const canSeeOwnResults = hasPermission('exams.results_own') && hasMenu('report_cards');
  const canGrade = hasPermission('grading.view_queue') && hasMenu('grading');
  const canDesign =
    hasMenu('questions') &&
    (user?.isAdmin ||
      hasPermission('questions.create') ||
      hasPermission('questions.update') ||
      hasPermission('questions.import'));
  const canSupportQueue = hasPermission('tickets.view_all') && hasMenu('support');
  const canMonitorSessions = hasPermission('sessions.monitor') && hasMenu('support');
  const canManageUsers = hasPermission('users.view') && hasMenu('admin_users');
  const canViewRbac = hasPermission('rbac.view') && hasMenu('admin_rbac');
  const canViewAudit = hasPermission('audit.view') && hasMenu('admin_audit');

  // Role-specific data state
  const [attempts, setAttempts] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [gradingQueue, setGradingQueue] = useState([]);
  const [designerStats, setDesignerStats] = useState(null);
  const [supportTickets, setSupportTickets] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [adminStats, setAdminStats] = useState(null);

  const [busyExamId, setBusyExamId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadUpcoming = useCallback(() => {
    if (!canTakeExams) {
      setUpcoming([]);
      return Promise.resolve();
    }
    return apiRequest('/api/exams/upcoming')
      .then((res) => setUpcoming(res.exams || []))
      .catch(() => setUpcoming([]));
  }, [canTakeExams]);

  useEffect(() => {
    let active = true;
    const tasks = [];

    if (canTakeExams) {
      tasks.push(loadUpcoming());
    }
    if (canSeeOwnResults) {
      tasks.push(
        apiRequest('/api/exams/attempts/mine')
          .then((res) => {
            if (active) setAttempts(res.attempts || []);
          })
          .catch(() => {
            if (active) setAttempts([]);
          }),
      );
    }
    if (canGrade) {
      tasks.push(
        apiRequest('/api/grading/queue?status=ALL')
          .then((res) => {
            if (active) setGradingQueue(res.items || []);
          })
          .catch(() => {
            if (active) setGradingQueue([]);
          }),
      );
    }
    if (canDesign) {
      tasks.push(
        Promise.all([
          apiRequest('/api/questions?limit=1&excludeArchived=true').catch(() => ({ total: 0 })),
          apiRequest('/api/questions?limit=1&status=DRAFT').catch(() => ({ total: 0 })),
          apiRequest('/api/questions/groups').catch(() => ({ groups: [] })),
          apiRequest('/api/archive?type=all').catch(() => ({ summary: { total: 0 } })),
        ]).then(([activeRes, draftRes, groupsRes, archRes]) => {
          if (active) {
            setDesignerStats({
              activeQuestions: Number(activeRes.total || 0),
              draftQuestions: Number(draftRes.total || 0),
              groupsCount: (groupsRes.groups || []).length,
              archivedCount: Number(archRes.summary?.total || 0),
            });
          }
        }),
      );
    }
    if (canSupportQueue) {
      tasks.push(
        apiRequest('/api/tickets')
          .then((res) => {
            if (active) setSupportTickets(res.tickets || []);
          })
          .catch(() => {
            if (active) setSupportTickets([]);
          }),
      );
    }
    if (canMonitorSessions) {
      tasks.push(
        apiRequest('/api/tickets/sessions/active')
          .then((res) => {
            if (active) setActiveSessions(res.sessions || []);
          })
          .catch(() => {
            if (active) setActiveSessions([]);
          }),
      );
    }
    if (user?.isAdmin) {
      tasks.push(
        Promise.all([
          apiRequest('/api/rbac/users').catch(() => ({ users: [] })),
          apiRequest('/api/rbac/roles').catch(() => ({ roles: [] })),
        ]).then(([usersRes, rolesRes]) => {
          if (active) {
            setAdminStats({
              usersCount: (usersRes.users || []).length,
              rolesCount: (rolesRes.roles || []).length,
            });
          }
        }),
      );
    }

    Promise.all(tasks).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [
    canTakeExams,
    canSeeOwnResults,
    canGrade,
    canDesign,
    canSupportQueue,
    canMonitorSessions,
    user?.isAdmin,
    loadUpcoming,
  ]);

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

  // Derived metrics per role
  const completedAttempts = attempts.filter((a) => a.status !== 'IN_PROGRESS');
  const activeAttempts = attempts.filter((a) => a.status === 'IN_PROGRESS');
  const avgNegative =
    completedAttempts.length > 0
      ? (completedAttempts.reduce((sum, a) => sum + Number(a.negativePercentage || 0), 0) / completedAttempts.length).toFixed(1)
      : '—';
  const bestScore =
    completedAttempts.length > 0
      ? Math.max(...completedAttempts.map((a) => Number(a.negativePercentage || 0))).toFixed(1)
      : '—';

  const pendingSubmissions = gradingQueue.filter((item) => item.status === 'PENDING_GRADING');
  const gradedSubmissions = gradingQueue.filter((item) => item.status === 'GRADED');
  const pendingShortAnswers = gradingQueue.reduce((sum, item) => sum + Number(item.shortAnswerPending || 0), 0);

  const openTickets = supportTickets.filter((tk) => tk.status === 'OPEN');
  const inReviewTickets = supportTickets.filter((tk) => tk.status === 'IN_REVIEW');
  const closedTickets = supportTickets.filter((tk) => tk.status === 'RESOLVED' || tk.status === 'CLOSED');
  const attentionTickets = supportTickets.filter((tk) => tk.status === 'OPEN' || tk.status === 'IN_REVIEW').slice(0, 5);

  // Hero primary action strictly aligned to the user's allowed role/menu
  const heroAction = canTakeExams && !user?.isAdmin
    ? { to: '/exams', label: t('dashboard.quick_start'), icon: PlayCircle }
    : canGrade && !user?.isAdmin
      ? { to: '/grading', label: t('dashboard.open_grading'), icon: ClipboardCheck }
      : canDesign && !user?.isAdmin
        ? { to: '/questions/design', label: t('questions.go_design'), icon: PenSquare }
        : canSupportQueue && !user?.isAdmin
          ? { to: '/support', label: t('dashboard.open_support'), icon: LifeBuoy }
          : canViewRbac
            ? { to: '/admin/rbac', label: t('menu.admin_rbac'), icon: ShieldCheck }
            : canTakeExams
              ? { to: '/exams', label: t('dashboard.quick_start'), icon: PlayCircle }
              : null;

  // Quick Panel Access strictly obeys BOTH permission AND menu matrix
  const quickLinks = [
    hasMenu('questions') && hasPermission('questions.view') && {
      to: '/questions',
      label: t('menu.questions_bank'),
      icon: Database,
      tone: 'text-[var(--primary)]',
    },
    canDesign && {
      to: '/questions/design',
      label: t('menu.questions_design'),
      icon: PenSquare,
      tone: 'text-sky-400',
    },
    hasMenu('questions') && hasPermission('questions.view') && {
      to: '/questions/archive',
      label: t('menu.questions_archive'),
      icon: Archive,
      tone: 'text-amber-400',
    },
    canGrade && {
      to: '/grading',
      label: t('menu.grading'),
      icon: ClipboardCheck,
      tone: 'text-emerald-400',
    },
    hasMenu('support') && (hasPermission('tickets.view_own') || hasPermission('tickets.view_all')) && {
      to: '/support',
      label: t('menu.support'),
      icon: LifeBuoy,
      tone: 'text-teal-400',
    },
    canManageUsers && {
      to: '/admin/users',
      label: t('menu.admin_users'),
      icon: Users,
      tone: 'text-sky-400',
    },
    user?.isAdmin && {
      to: '/admin/monitoring',
      label: t('monitoring.menu_title'),
      icon: Activity,
      tone: 'text-emerald-400',
    },
    canViewRbac && {
      to: '/admin/rbac',
      label: t('menu.admin_rbac'),
      icon: ShieldCheck,
      tone: 'text-[var(--primary)]',
    },
    canViewAudit && {
      to: '/admin/audit',
      label: t('menu.admin_audit'),
      icon: ScrollText,
      tone: 'text-amber-400',
    },
  ].filter(Boolean);

  const HeroIcon = heroAction?.icon;

  return (
    <AppShell title={t('menu.dashboard')}>
      {/* Welcome Banner */}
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

        {heroAction && HeroIcon && (
          <Link to={heroAction.to} className="glass-button primary shrink-0">
            <HeroIcon className="w-4 h-4" />
            <span>{heroAction.label}</span>
          </Link>
        )}
      </div>

      {/* Onboarding prompt if non-admin user hasn't picked their academic field yet */}
      {!user?.isAdmin && !user?.fieldId && canTakeExams && (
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

      {/* ADMIN OVERVIEW */}
      {user?.isAdmin && adminStats && (
        <section className="glass-panel p-5 space-y-4">
          <h3 className="font-bold text-base flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
            <span>{t('dashboard.admin_overview')}</span>
          </h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Link to="/admin/users" className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.total_users')}</span>
                <Users className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-extrabold">{adminStats.usersCount}</div>
            </Link>
            <Link to="/admin/rbac" className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.active_roles')}</span>
                <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
              </div>
              <div className="text-2xl font-extrabold">{adminStats.rolesCount}</div>
            </Link>
            <Link to="/support" className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.open_tickets')}</span>
                <LifeBuoy className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-extrabold">{openTickets.length + inReviewTickets.length}</div>
            </Link>
            <Link to="/questions/archive" className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.archived_items')}</span>
                <Archive className="w-4 h-4 text-red-400" />
              </div>
              <div className="text-2xl font-extrabold">{designerStats?.archivedCount ?? 0}</div>
            </Link>
          </div>
        </section>
      )}

      {/* GRADER WORKSPACE */}
      {canGrade && (
        <section className="glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-base flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-500" />
              <span>{t('dashboard.grader_workspace')}</span>
            </h3>
            <Link to="/grading" className="text-xs font-semibold text-[var(--primary)] hover:underline">
              {t('dashboard.open_grading')}
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.pending_grading')}</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-extrabold text-amber-500">{pendingSubmissions.length}</div>
            </div>
            <div className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.graded_count')}</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-extrabold text-emerald-500">{gradedSubmissions.length}</div>
            </div>
            <div className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.pending_short_answers')}</span>
                <FileEdit className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-extrabold text-sky-400">{pendingShortAnswers}</div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-muted)]">{t('dashboard.pending_list_title')}</div>
            {loading ? (
              <div className="text-sm text-[var(--text-muted)]">{t('loading')}</div>
            ) : pendingSubmissions.length === 0 ? (
              <div className="text-sm text-[var(--text-muted)]">{t('dashboard.no_pending_grading')}</div>
            ) : (
              pendingSubmissions.slice(0, 5).map((item) => (
                <Link
                  key={item.id}
                  to="/grading"
                  className="glass-card-subtle p-3.5 flex flex-wrap items-center justify-between gap-2 hover:!border-[var(--primary)]"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-sm">{item.candidate?.fullName || item.candidate?.username}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {isRtl ? item.exam?.titleFa : item.exam?.titleEn}
                    </div>
                  </div>
                  <span className="glass-badge !bg-amber-500/15 !text-amber-500 text-[11px]">
                    {t('grading.short_pending', { count: item.shortAnswerPending || 0 })}
                  </span>
                </Link>
              ))
            )}
          </div>
        </section>
      )}

      {/* QUESTION DESIGNER WORKSPACE */}
      {canDesign && !user?.isAdmin && designerStats && (
        <section className="glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-base flex items-center gap-2">
              <PenSquare className="w-4 h-4 text-sky-400" />
              <span>{t('dashboard.designer_workspace')}</span>
            </h3>
            <Link to="/questions/design" className="text-xs font-semibold text-[var(--primary)] hover:underline">
              {t('questions.go_design')}
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Link to="/questions" className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.active_questions')}</span>
                <Database className="w-4 h-4 text-[var(--primary)]" />
              </div>
              <div className="text-2xl font-extrabold">{designerStats.activeQuestions}</div>
            </Link>
            <Link to="/questions" className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.draft_questions')}</span>
                <FileEdit className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-extrabold">{designerStats.draftQuestions}</div>
            </Link>
            <Link to="/questions/design?tab=structure" className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.question_groups_count')}</span>
                <Layers className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-extrabold">{designerStats.groupsCount}</div>
            </Link>
            <Link to="/questions/archive" className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.archived_items')}</span>
                <Archive className="w-4 h-4 text-red-400" />
              </div>
              <div className="text-2xl font-extrabold">{designerStats.archivedCount}</div>
            </Link>
          </div>
        </section>
      )}

      {/* SUPPORT WORKSPACE */}
      {(canSupportQueue || canMonitorSessions) && !user?.isAdmin && (
        <section className="glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-base flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-teal-400" />
              <span>{t('dashboard.support_workspace')}</span>
            </h3>
            <Link to="/support" className="text-xs font-semibold text-[var(--primary)] hover:underline">
              {t('dashboard.open_support')}
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)]">{t('dashboard.open_tickets')}</div>
              <div className="text-2xl font-extrabold text-amber-500">{openTickets.length}</div>
            </div>
            <div className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)]">{t('dashboard.in_review_tickets')}</div>
              <div className="text-2xl font-extrabold text-sky-400">{inReviewTickets.length}</div>
            </div>
            <div className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)]">{t('dashboard.resolved_tickets')}</div>
              <div className="text-2xl font-extrabold text-emerald-500">{closedTickets.length}</div>
            </div>
            <div className="glass-card-subtle p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                <span>{t('dashboard.live_sessions')}</span>
                <Activity className="w-4 h-4 text-[var(--primary)]" />
              </div>
              <div className="text-2xl font-extrabold text-[var(--primary)]">{activeSessions.length}</div>
            </div>
          </div>

          {attentionTickets.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                {t('dashboard.recent_open_tickets')}
              </div>
              {attentionTickets.map((tk) => (
                <Link
                  key={tk.id}
                  to="/support"
                  className="glass-card-subtle p-3.5 flex flex-wrap items-center justify-between gap-2 hover:!border-[var(--primary)]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{tk.subject}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {tk.user?.username} • {t(`support.cat_${tk.category}`, { defaultValue: tk.category })}
                    </div>
                  </div>
                  <span className="glass-badge text-[11px]">
                    {t(`support.status_${tk.status}`, { defaultValue: tk.status })}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Quick Panel Access — strictly obeys BOTH permission AND menu matrix */}
      {quickLinks.length > 0 && (
        <section className="glass-panel p-5 space-y-3">
          <h3 className="font-bold text-sm sm:text-base">{t('rbac.quick_actions')}</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
            {quickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="glass-card-subtle p-4 flex items-center gap-3 hover:!border-[var(--primary)]"
                >
                  <Icon className={`w-5 h-5 shrink-0 ${item.tone}`} />
                  <span className="text-sm font-semibold truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* STUDENT / CANDIDATE ONLY: Upcoming Exam Announcements & Pre-Registration */}
      {canTakeExams && upcoming.length > 0 && (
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

      {/* STUDENT / CANDIDATE ONLY: KPIs & Recent Report Cards */}
      {canSeeOwnResults && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="glass-panel p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{t('dashboard.completed_exams')}</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-extrabold">{completedAttempts.length}</div>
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
