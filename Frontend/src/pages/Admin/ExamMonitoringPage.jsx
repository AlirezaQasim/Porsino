import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Eye,
  FileCheck2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import GlassModal from '../../components/common/GlassModal';
import { useTheme } from '../../context/themecontext';
import { Link } from '../../lib/router';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';

export default function ExamMonitoringPage() {
  const { t } = useTranslation();
  const { isRtl } = useTheme();

  const [tab, setTab] = useState('exams'); // 'exams' | 'candidates'
  const [overview, setOverview] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [fields, setFields] = useState([]);
  const [modeFilter, setModeFilter] = useState('ALL');
  const [fieldFilter, setFieldFilter] = useState('');
  const [search, setSearch] = useState('');
  const [candSearch, setCandSearch] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Exam Details Modal
  const [examDetails, setExamDetails] = useState(null);
  const [examDetailsOpen, setExamDetailsOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Attempt Incident Diagnostics Modal
  const [diagnostics, setDiagnostics] = useState(null);
  const [diagOpen, setDiagOpen] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);

  useEffect(() => {
    apiRequest('/api/exams/taxonomy')
      .then((res) => setFields(res.fields || []))
      .catch(() => setFields([]));
  }, []);

  const loadOverview = useCallback(() => {
    const qs = new URLSearchParams();
    if (modeFilter && modeFilter !== 'ALL') qs.set('mode', modeFilter);
    if (fieldFilter) qs.set('fieldId', fieldFilter);
    if (search.trim()) qs.set('search', search.trim());

    return apiRequest(`/api/monitoring/overview?${qs.toString()}`)
      .then((res) => {
        setOverview(res);
        setError('');
      })
      .catch((err) => setError(translateApiError(err, t)))
      .finally(() => setLoading(false));
  }, [modeFilter, fieldFilter, search, t]);

  const loadCandidates = useCallback(() => {
    const qs = new URLSearchParams();
    if (candSearch.trim()) qs.set('search', candSearch.trim());
    return apiRequest(`/api/monitoring/candidates?${qs.toString()}`)
      .then((res) => setCandidates(res.candidates || []))
      .catch((err) => setError(translateApiError(err, t)));
  }, [candSearch, t]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'candidates') {
      loadCandidates();
    }
  }, [tab, loadCandidates]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      loadOverview();
    }, 15_000);
    return () => clearInterval(timer);
  }, [autoRefresh, loadOverview]);

  const openExamDetails = async (examId) => {
    setExamDetailsOpen(true);
    setExamDetails(null);
    setDetailsLoading(true);
    try {
      const res = await apiRequest(`/api/monitoring/exams/${examId}/details`);
      setExamDetails(res);
    } catch (err) {
      setError(translateApiError(err, t));
      setExamDetailsOpen(false);
    } finally {
      setDetailsLoading(false);
    }
  };

  const openDiagnostics = async (attemptId) => {
    setDiagOpen(true);
    setDiagnostics(null);
    setDiagLoading(true);
    try {
      const res = await apiRequest(`/api/monitoring/attempts/${attemptId}/diagnostics`);
      setDiagnostics(res);
    } catch (err) {
      setError(translateApiError(err, t));
      setDiagOpen(false);
    } finally {
      setDiagLoading(false);
    }
  };

  const hasExamFilters = modeFilter !== 'ALL' || Boolean(fieldFilter) || Boolean(search.trim());
  const presence = overview?.presence || { onlineTotal: 0, byArea: {}, activeUsers: [] };
  const summary = overview?.summary || {};
  const byArea = presence.byArea || {};

  return (
    <AppShell title={t('monitoring.title')}>
      {/* Privacy-by-Design Notice */}
      <div className="glass-panel p-4 border border-sky-500/30 bg-sky-500/10 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
          {t('monitoring.privacy_notice')}
        </p>
      </div>

      {error && (
        <div dir="auto" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">
          {error}
        </div>
      )}

      {/* Live Ephemeral Presence Section */}
      <section className="glass-panel-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <span>{t('monitoring.live_presence_title')}</span>
            <span className="glass-badge !bg-emerald-500/15 !text-emerald-400 text-xs">
              {presence.onlineTotal} {t('monitoring.online_now')}
            </span>
          </h2>

          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="accent-[var(--primary)]"
              />
              <span>{t('monitoring.auto_refresh')}</span>
            </label>
            <button
              type="button"
              onClick={() => {
                loadOverview();
                if (tab === 'candidates') loadCandidates();
              }}
              className="glass-button !py-1.5 !px-3 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('grading.refresh')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {[
            { key: 'EXAM_RUNNER', label: t('monitoring.area_EXAM_RUNNER'), count: byArea.EXAM_RUNNER || 0, tone: 'text-amber-400' },
            { key: 'REPORT_CARD', label: t('monitoring.area_REPORT_CARD'), count: byArea.REPORT_CARD || 0, tone: 'text-sky-400' },
            { key: 'EXAMS', label: t('monitoring.area_EXAMS'), count: byArea.EXAMS || 0, tone: 'text-[var(--primary)]' },
            { key: 'DASHBOARD', label: t('monitoring.area_DASHBOARD'), count: byArea.DASHBOARD || 0, tone: 'text-emerald-400' },
            { key: 'SUPPORT', label: t('monitoring.area_SUPPORT'), count: byArea.SUPPORT || 0, tone: 'text-teal-400' },
            { key: 'ADMIN', label: t('monitoring.area_ADMIN'), count: (byArea.ADMIN || 0) + (byArea.QUESTIONS || 0) + (byArea.GRADING || 0), tone: 'text-[var(--text-main)]' },
          ].map((tile) => (
            <div key={tile.key} className="glass-card-subtle p-3 space-y-1">
              <div className="text-[11px] text-[var(--text-muted)] truncate">{tile.label}</div>
              <div className={`text-xl font-extrabold ${tile.tone}`}>{tile.count}</div>
            </div>
          ))}
        </div>

        {presence.activeUsers?.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {presence.activeUsers.map((u) => (
              <div key={u.userId} className="glass-card-subtle px-3 py-1.5 text-xs flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="font-semibold">{u.fullName || u.username}</span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  • {t(`monitoring.area_${u.area}`, { defaultValue: u.area })}
                </span>
                <span className="text-[10px] text-[var(--text-soft)]" dir="ltr">
                  {u.secondsAgo}s
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>{t('monitoring.total_registrations')}</span>
            <Users className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-extrabold">{summary.totalRegistrations ?? 0}</div>
        </div>
        <div className="glass-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>{t('monitoring.official_vs_custom')}</span>
            <FileCheck2 className="w-4 h-4 text-[var(--primary)]" />
          </div>
          <div className="text-2xl font-extrabold" dir="ltr">
            {summary.officialExams ?? 0} / {summary.customExams ?? 0}
          </div>
        </div>
        <div className="glass-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>{t('monitoring.total_attempts')}</span>
            <BarChart3 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold">{summary.totalAttempts ?? 0}</div>
        </div>
        <div className="glass-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>{t('monitoring.flagged_attempts')}</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-extrabold text-amber-400">{summary.flaggedAttempts ?? 0}</div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="glass-panel p-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('exams')}
          className={`glass-button !py-2 !px-4 text-xs sm:text-sm ${tab === 'exams' ? 'primary' : ''}`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>{t('monitoring.tab_exams')}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('candidates')}
          className={`glass-button !py-2 !px-4 text-xs sm:text-sm ${tab === 'candidates' ? 'primary' : ''}`}
        >
          <Users className="w-4 h-4" />
          <span>{t('monitoring.tab_candidates')}</span>
        </button>
      </div>

      {/* TAB 1: Exams (Official & Informal) */}
      {tab === 'exams' && (
        <div className="space-y-4">
          <div className="glass-panel p-4 flex flex-wrap items-center gap-3">
            <select
              className="glass-input !w-auto !py-2 text-xs sm:text-sm"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
            >
              <option value="ALL">{t('monitoring.filter_all_modes')}</option>
              <option value="OFFICIAL">{t('monitoring.mode_OFFICIAL')}</option>
              <option value="CUSTOM">{t('monitoring.mode_CUSTOM')}</option>
            </select>
            <select
              className="glass-input !w-auto !py-2 text-xs sm:text-sm"
              value={fieldFilter}
              onChange={(e) => setFieldFilter(e.target.value)}
            >
              <option value="">{t('questions.all_fields')}</option>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {isRtl ? f.nameFa : f.nameEn}
                </option>
              ))}
            </select>
            <input
              className="glass-input !w-auto min-w-[200px] flex-1 !py-2 text-xs sm:text-sm"
              placeholder={t('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {hasExamFilters && (
              <button
                type="button"
                onClick={() => {
                  setModeFilter('ALL');
                  setFieldFilter('');
                  setSearch('');
                }}
                className="glass-button !py-2 !px-3 text-xs text-red-500 !border-red-500/35 !bg-red-500/10"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('clear_filters')}</span>
              </button>
            )}
          </div>

          {summary.customPracticeSummary && (
            <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="w-4 h-4 text-sky-400" />
                <span>{t('monitoring.custom_summary_label')}</span>
              </div>
              <div className="flex flex-wrap gap-4 text-[var(--text-muted)]">
                <span>
                  {t('monitoring.total_attempts')}: <strong>{summary.customPracticeSummary.totalCustomAttempts}</strong>
                </span>
                <span>
                  {t('monitoring.unique_users')}: <strong>{summary.customPracticeSummary.uniquePracticeUsers}</strong>
                </span>
                <span>
                  {t('dashboard.avg_percentage')}:{' '}
                  <strong dir="ltr">
                    {summary.customPracticeSummary.avgNegativePercentage !== null
                      ? `${summary.customPracticeSummary.avgNegativePercentage}%`
                      : '—'}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {loading ? (
            <div className="glass-panel p-6 text-sm text-[var(--text-muted)]">{t('loading')}</div>
          ) : (overview?.exams || []).length === 0 ? (
            <div className="glass-panel p-6 text-sm text-[var(--text-muted)]">{t('no_data')}</div>
          ) : (
            <div className="space-y-3">
              {overview.exams.map((ex) => (
                <div
                  key={ex.id}
                  className="glass-panel p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`glass-badge text-[11px] ${
                          ex.mode === 'OFFICIAL' ? '!bg-[var(--primary-soft)] !text-[var(--primary)]' : '!bg-sky-500/15 !text-sky-400'
                        }`}
                      >
                        {t(`monitoring.mode_${ex.mode}`)}
                      </span>
                      <span className="glass-badge text-[11px]">
                        {isRtl ? ex.field?.nameFa : ex.field?.nameEn}
                      </span>
                      {ex.examDateLabelFa && (
                        <span className="text-[11px] text-amber-400">
                          {isRtl ? ex.examDateLabelFa : ex.examDateLabelEn}
                        </span>
                      )}
                      {ex.flaggedCount > 0 && (
                        <span className="glass-badge !bg-amber-500/15 !text-amber-400 text-[11px]">
                          <AlertTriangle className="w-3 h-3" />
                          <span>
                            {ex.flaggedCount} {t('monitoring.with_blur')}
                          </span>
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm sm:text-base">
                      {isRtl ? ex.titleFa : ex.titleEn}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
                      <span>
                        {t('monitoring.registered')}: <strong>{ex.registeredCount}</strong>
                      </span>
                      <span>
                        {t('monitoring.attempts')}: <strong>{ex.attemptCount}</strong>
                      </span>
                      <span>
                        {t('monitoring.in_progress')}: <strong>{ex.inProgressCount}</strong>
                      </span>
                      <span>
                        {t('monitoring.completed')}: <strong>{ex.completedCount}</strong>
                      </span>
                      <span>
                        {t('monitoring.avg_score')}:{' '}
                        <strong dir="ltr">
                          {ex.avgNegativePercentage !== null ? `${ex.avgNegativePercentage}%` : '—'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openExamDetails(ex.id)}
                    className="glass-button primary !py-2 !px-3.5 text-xs shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t('monitoring.inspect_exam')}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Candidates & Scores */}
      {tab === 'candidates' && (
        <div className="space-y-4">
          <div className="glass-panel p-4 flex flex-wrap items-center gap-3">
            <input
              className="glass-input flex-1 min-w-[220px] !py-2 text-xs sm:text-sm"
              placeholder={t('monitoring.search_candidate')}
              value={candSearch}
              onChange={(e) => setCandSearch(e.target.value)}
            />
            {candSearch && (
              <button
                type="button"
                onClick={() => setCandSearch('')}
                className="glass-button !py-2 !px-3 text-xs text-red-500 !border-red-500/35 !bg-red-500/10"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('clear_filter')}</span>
              </button>
            )}
          </div>

          {candidates.length === 0 ? (
            <div className="glass-panel p-6 text-sm text-[var(--text-muted)]">{t('no_data')}</div>
          ) : (
            <div className="space-y-3">
              {candidates.map((cand) => (
                <div key={cand.id} className="glass-panel p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="font-bold text-sm sm:text-base">
                        {cand.fullName || cand.username}{' '}
                        <span className="text-xs font-normal text-[var(--text-muted)]">({cand.username})</span>
                      </div>
                      <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-3">
                        {cand.field && <span>{isRtl ? cand.field.nameFa : cand.field.nameEn}</span>}
                        <span>
                          {t('monitoring.registered')}: <strong>{cand.registeredExamsCount}</strong>
                        </span>
                        <span>
                          {t('monitoring.official_vs_custom')}:{' '}
                          <strong dir="ltr">
                            {cand.officialAttempts} / {cand.customAttempts}
                          </strong>
                        </span>
                        <span className={cand.totalTabSwitches > 0 ? 'text-amber-400' : ''}>
                          Blur: <strong>{cand.totalTabSwitches}</strong>
                        </span>
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="text-[11px] text-[var(--text-muted)]">{t('dashboard.avg_percentage')}</div>
                      <div className="text-xl font-extrabold text-[var(--primary)]" dir="ltr">
                        {cand.avgNegativePercentage !== null ? `${cand.avgNegativePercentage}%` : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {cand.attempts.map((a) => (
                      <div
                        key={a.id}
                        className="glass-card-subtle p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold flex flex-wrap items-center gap-2">
                            <span>{isRtl ? a.exam.titleFa : a.exam.titleEn}</span>
                            <span className="glass-badge text-[10px]">{t(`monitoring.mode_${a.exam.mode}`)}</span>
                            {a.isMakeup && (
                              <span className="glass-badge !bg-emerald-500/15 !text-emerald-400 text-[10px]">
                                {t('exam.makeup_badge')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap gap-3">
                            <span>{new Date(a.startedAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')}</span>
                            <span>{t(`report.${a.status}`, { defaultValue: a.status })}</span>
                            <span className={a.tabSwitchCount > 0 ? 'text-amber-400' : ''}>
                              Blur: {a.tabSwitchCount}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-extrabold text-[var(--primary)]" dir="ltr">
                            {a.status === 'IN_PROGRESS' ? '—' : `${a.negativePercentage}%`}
                          </span>
                          <button
                            type="button"
                            onClick={() => openDiagnostics(a.id)}
                            className="glass-button !py-1 !px-2.5 text-[11px]"
                          >
                            <Clock className="w-3 h-3" />
                            <span>{t('monitoring.diagnostics_btn')}</span>
                          </button>
                          {a.status !== 'IN_PROGRESS' && (
                            <Link to={`/report-cards/${a.id}`} className="glass-button !py-1 !px-2.5 text-[11px]">
                              {t('dashboard.view_report')}
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Exam Details Modal (Registrations & Attempts) */}
      <GlassModal
        open={examDetailsOpen}
        title={t('monitoring.exam_details_title')}
        onClose={() => setExamDetailsOpen(false)}
        maxWidthClass="max-w-3xl"
      >
        {detailsLoading || !examDetails ? (
          <div className="text-sm text-[var(--text-muted)]">{t('loading')}</div>
        ) : (
          <div className="space-y-4">
            <div className="glass-card-subtle p-3.5 text-xs sm:text-sm space-y-1">
              <div className="font-bold">
                {isRtl ? examDetails.exam.titleFa : examDetails.exam.titleEn}
              </div>
              <div className="text-[var(--text-muted)]">
                {t('monitoring.registered')}: {examDetails.registrations.filter((r) => r.status === 'REGISTERED').length} •{' '}
                {t('monitoring.attempts')}: {examDetails.attempts.length}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-xs sm:text-sm">{t('monitoring.registrations_list')}</h4>
              {examDetails.registrations.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)]">{t('no_data')}</div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {examDetails.registrations.map((r) => (
                    <div key={r.id} className="glass-card-subtle p-2.5 flex flex-wrap justify-between gap-2 text-xs">
                      <span>
                        <strong>{r.user?.fullName || r.user?.username}</strong> ({r.user?.username})
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {r.status} • {new Date(r.createdAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-xs sm:text-sm">{t('monitoring.attempts_list')}</h4>
              {examDetails.attempts.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)]">{t('no_data')}</div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {examDetails.attempts.map((a) => (
                    <div key={a.id} className="glass-card-subtle p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-bold">
                          {a.user?.fullName || a.user?.username}{' '}
                          <span className="font-normal text-[var(--text-muted)]">({a.status})</span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap gap-3">
                          <span>
                            {a.answeredCount}/{a.totalQuestions}
                          </span>
                          <span className={a.tabSwitchCount > 0 ? 'text-amber-400' : ''}>
                            Blur: {a.tabSwitchCount}
                          </span>
                          <span>
                            {t('monitoring.last_answer')}:{' '}
                            {a.lastAnswerAt ? new Date(a.lastAnswerAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US') : '—'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[var(--primary)]" dir="ltr">
                          {a.status === 'IN_PROGRESS' ? '—' : `${a.negativePercentage}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => openDiagnostics(a.id)}
                          className="glass-button !py-1 !px-2.5 text-[11px]"
                        >
                          {t('monitoring.diagnostics_btn')}
                        </button>
                        {a.status !== 'IN_PROGRESS' && (
                          <Link to={`/report-cards/${a.id}`} className="glass-button !py-1 !px-2.5 text-[11px]">
                            {t('dashboard.view_report')}
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </GlassModal>

      {/* Attempt Incident Diagnostics Modal */}
      <GlassModal
        open={diagOpen}
        title={t('monitoring.diagnostics_title')}
        onClose={() => setDiagOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        {diagLoading || !diagnostics ? (
          <div className="text-sm text-[var(--text-muted)]">{t('loading')}</div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="glass-card-subtle p-3.5 space-y-1.5">
              <div className="font-bold text-sm">
                {diagnostics.attempt.user?.fullName || diagnostics.attempt.user?.username} —{' '}
                {isRtl ? diagnostics.attempt.exam?.titleFa : diagnostics.attempt.exam?.titleEn}
              </div>
              <div className="grid sm:grid-cols-2 gap-1.5 text-[var(--text-muted)]">
                <div>{t('status')}: <strong>{diagnostics.attempt.status}</strong></div>
                <div>{t('monitoring.progress')}: <strong>{diagnostics.attempt.answeredCount}/{diagnostics.attempt.totalQuestions}</strong></div>
                <div>{t('monitoring.started_at')}: {new Date(diagnostics.attempt.startedAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')}</div>
                <div>{t('monitoring.last_answer')}: {diagnostics.attempt.lastAnswerAt ? new Date(diagnostics.attempt.lastAnswerAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US') : '—'}</div>
                <div>{t('monitoring.submitted_at')}: {diagnostics.attempt.submittedAt ? new Date(diagnostics.attempt.submittedAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US') : '—'}</div>
                <div className={diagnostics.attempt.tabSwitchCount > 0 ? 'text-amber-400' : ''}>
                  {t('exam.tab_switches')}: <strong>{diagnostics.attempt.tabSwitchCount}</strong>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold">{t('monitoring.blur_events_title')} ({diagnostics.attempt.blurEvents.length})</div>
              {diagnostics.attempt.blurEvents.length === 0 ? (
                <div className="text-[var(--text-muted)]">{t('no_data')}</div>
              ) : (
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {diagnostics.attempt.blurEvents.map((ev, idx) => (
                    <div key={`${ev.at}-${idx}`} className="glass-card-subtle px-3 py-1.5 flex justify-between gap-2">
                      <span className="text-amber-400 font-semibold">{ev.type || ev.eventType || 'BLUR'}</span>
                      <span dir="ltr">{ev.at ? new Date(ev.at).toLocaleString(isRtl ? 'fa-IR' : 'en-US') : '—'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="font-bold">{t('monitoring.session_events_title')}</div>
              {diagnostics.sessionEvents.length === 0 ? (
                <div className="text-[var(--text-muted)]">{t('no_data')}</div>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {diagnostics.sessionEvents.map((ev) => (
                    <div key={ev.id} className="glass-card-subtle px-3 py-1.5 flex flex-wrap justify-between gap-2">
                      <span className="font-semibold">{ev.action}</span>
                      <span className="text-[var(--text-muted)]" dir="ltr">
                        {ev.maskedIp || '—'} • {ev.device || '—'} • {new Date(ev.createdAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </GlassModal>
    </AppShell>
  );
}
