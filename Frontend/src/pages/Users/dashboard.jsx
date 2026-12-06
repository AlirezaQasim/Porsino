import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, CheckCircle2, Clock, FileCheck2, PlayCircle, TrendingUp } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { Link } from '../../lib/router';
import { apiRequest } from '../../services/api';

export default function DashboardPage() {
  const { t } = useTranslation();
  const { user, hasPermission } = useAuth();
  const { isRtl } = useTheme();
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);

  const canSeeOwnResults = hasPermission('exams.results_own');

  useEffect(() => {
    if (!canSeeOwnResults) {
      setLoading(false);
      return;
    }
    apiRequest('/api/exams/attempts/mine')
      .then((res) => setAttempts(res.attempts || []))
      .catch(() => setAttempts([]))
      .finally(() => setLoading(false));
  }, [canSeeOwnResults]);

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
          </div>
        </div>

        {hasPermission('exams.take') && (
          <Link to="/exams" className="glass-button primary shrink-0">
            <PlayCircle className="w-4 h-4" />
            <span>{t('dashboard.quick_start')}</span>
          </Link>
        )}
      </div>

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
