import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BellRing,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  EyeOff,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { emitNotificationsUpdated } from '../../components/common/NotificationBell';
import PrivacyNoticeModal from '../../components/common/PrivacyNoticeModal';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';

export default function ExamHubPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { isRtl } = useTheme();
  const navigate = useNavigate();

  const [fields, setFields] = useState([]);
  const [officialExams, setOfficialExams] = useState([]);
  const [tab, setTab] = useState('official');
  const [selectedFieldId, setSelectedFieldId] = useState(null);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState([]);
  const [questionCount, setQuestionCount] = useState(10);
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [negativeRatio, setNegativeRatio] = useState(3);
  const [includeShortAnswer, setIncludeShortAnswer] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const loadData = useCallback(() => {
    Promise.all([
      apiRequest('/api/exams/taxonomy'),
      apiRequest('/api/exams/official').catch(() => ({ exams: [] })),
    ])
      .then(([taxRes, offRes]) => {
        const allFields = taxRes.fields || [];
        const scoped =
          user && !user.isAdmin && user.fieldId
            ? allFields.filter((f) => f.id === Number(user.fieldId))
            : allFields;
        setFields(scoped);
        if (scoped.length > 0) {
          setSelectedFieldId((prev) => prev || scoped[0].id);
          setSelectedSubjectIds((prev) => (prev.length > 0 ? prev : scoped[0].subjects.map((s) => s.id)));
        }
        setOfficialExams(offRes.exams || []);
      })
      .catch((err) => setError(err.message));
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentField = fields.find((f) => f.id === selectedFieldId) || fields[0];

  const handleFieldChange = (id) => {
    const numId = Number(id);
    setSelectedFieldId(numId);
    const nextField = fields.find((f) => f.id === numId);
    setSelectedSubjectIds(nextField ? nextField.subjects.map((s) => s.id) : []);
  };

  const toggleSubject = (id) => {
    setSelectedSubjectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleDifficulty = (diff) => {
    setSelectedDifficulties((prev) => (prev.includes(diff) ? prev.filter((x) => x !== diff) : [...prev, diff]));
  };

  const handleStartCustom = async (e) => {
    e.preventDefault();
    if (!selectedFieldId || selectedSubjectIds.length === 0) return;
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest('/api/exams/custom/start', {
        method: 'POST',
        body: {
          fieldId: selectedFieldId,
          subjectIds: selectedSubjectIds,
          difficulties: selectedDifficulties,
          questionCount: Number(questionCount),
          durationMinutes: Number(durationMinutes),
          negativeRatio: Number(negativeRatio),
          includeShortAnswer,
        },
      });
      navigate(`/exams/attempt/${res.attemptId}`);
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleStartOfficial = async (examId) => {
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest(`/api/exams/official/${examId}/start`, { method: 'POST' });
      navigate(`/exams/attempt/${res.attemptId}`);
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePreRegister = async (exam) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (exam.isRegistered) {
        await apiRequest(`/api/exams/official/${exam.id}/register`, { method: 'DELETE' });
        setNotice(t('announcements.cancel_registration'));
      } else {
        await apiRequest(`/api/exams/official/${exam.id}/register`, { method: 'POST' });
        setNotice('✓ ' + t('announcements.registered'));
      }
      emitNotificationsUpdated();
      loadData();
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title={t('exam.hub_title')}>
      <div className="glass-panel p-2 inline-flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('official')}
          className={`glass-button !py-2 ${tab === 'official' ? 'primary' : '!border-transparent'}`}
        >
          <Sparkles className="w-4 h-4" />
          <span>{t('exam.official_tab')}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('custom')}
          className={`glass-button !py-2 ${tab === 'custom' ? 'primary' : '!border-transparent'}`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>{t('exam.custom_tab')}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {notice}
        </div>
      )}

      <div className="glass-panel p-3.5 border border-sky-500/25 bg-sky-500/5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-2 text-[var(--text-muted)]">
          <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{t('privacy.candidate_short_notice')}</span>
        </span>
        <button
          type="button"
          onClick={() => setPrivacyOpen(true)}
          className="text-sky-400 font-semibold hover:underline cursor-pointer shrink-0"
        >
          {t('privacy.view_details')}
        </button>
      </div>

      {tab === 'custom' ? (
        <form onSubmit={handleStartCustom} className="glass-panel-elevated p-5 sm:p-7 space-y-6">
          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs text-sky-400 flex items-center gap-2">
            <Shuffle className="w-4 h-4 shrink-0" />
            <span>{t('exam.practice_mode_notice')}</span>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold block">{t('exam.select_field')}</label>
            <select
              className="glass-input max-w-xl"
              value={selectedFieldId || ''}
              onChange={(e) => handleFieldChange(e.target.value)}
              disabled={fields.length <= 1}
            >
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {isRtl ? f.nameFa : f.nameEn}
                </option>
              ))}
            </select>
          </div>

          {currentField && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-bold block">{t('exam.select_subjects')}</label>
                {selectedSubjectIds.length < currentField.subjects.length && (
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectIds(currentField.subjects.map((s) => s.id))}
                    className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    {t('select_all')}
                  </button>
                )}
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {currentField.subjects.map((subj) => {
                  const checked = selectedSubjectIds.includes(subj.id);
                  return (
                    <button
                      type="button"
                      key={subj.id}
                      onClick={() => toggleSubject(subj.id)}
                      className={`glass-card-subtle p-3.5 text-start flex items-center justify-between gap-2 cursor-pointer ${
                        checked ? 'ring-2 ring-[var(--primary)] bg-[var(--primary-soft)]' : ''
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-sm">{isRtl ? subj.nameFa : subj.nameEn}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {subj.questionCount} {t('exam.available_questions')} • coeff {subj.coefficient}
                        </div>
                      </div>
                      <input type="checkbox" checked={checked} readOnly className="accent-[var(--primary)]" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-muted)]">{t('exam.question_count')}</label>
              <input
                type="number"
                min={1}
                max={60}
                className="glass-input"
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-muted)]">{t('exam.duration_minutes')}</label>
              <input
                type="number"
                min={3}
                max={240}
                className="glass-input"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-[var(--text-muted)]">{t('exam.negative_ratio')}</label>
              <select
                className="glass-input"
                value={negativeRatio}
                onChange={(e) => setNegativeRatio(Number(e.target.value))}
              >
                <option value={3}>{t('exam.ratio_3')}</option>
                <option value={0}>{t('exam.ratio_0')}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">{t('exam.select_difficulty')}:</span>
              {['EASY', 'MEDIUM', 'HARD'].map((diff) => {
                const active = selectedDifficulties.includes(diff);
                return (
                  <button
                    type="button"
                    key={diff}
                    onClick={() => toggleDifficulty(diff)}
                    className={`glass-button !py-1.5 !px-3 text-xs ${active ? 'primary' : ''}`}
                  >
                    {t(`exam.${diff}`)}
                  </button>
                );
              })}

              {selectedDifficulties.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDifficulties([])}
                  className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap !border-red-500/35 !text-red-500 !bg-red-500/10"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('clear_filter')}</span>
                </button>
              )}

              <label className="flex items-center gap-2 text-xs ms-3 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-[var(--primary)]"
                  checked={includeShortAnswer}
                  onChange={(e) => setIncludeShortAnswer(e.target.checked)}
                />
                <span>{t('questions.type_short')}</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={busy || selectedSubjectIds.length === 0}
              className="glass-button primary px-6 py-3"
            >
              <Play className="w-4 h-4" />
              <span>{t('exam.start_custom')}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/30 text-xs sm:text-sm flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" />
            <span className="text-[var(--text-muted)] leading-relaxed">{t('exam.official_mode_notice')}</span>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {officialExams.length === 0 ? (
              <div className="glass-panel p-6 text-sm text-[var(--text-muted)]">{t('no_data')}</div>
            ) : (
              officialExams.map((exam) => {
                const summary = exam.myAttemptSummary || {};
                const completedLocked =
                  !summary.inProgressAttemptId &&
                  !summary.canUseMakeup &&
                  summary.nonMakeupCompletedCount >= (exam.maxAttempts || 1);

                return (
                  <div key={exam.id} className="glass-panel p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="glass-badge">
                          {isRtl ? exam.field?.nameFa : exam.field?.nameEn}
                        </span>
                        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] flex-wrap">
                          {(exam.examDateLabelFa || exam.examDateLabelEn) && (
                            <span className="glass-badge !bg-amber-500/15 !text-amber-400">
                              <Calendar className="w-3 h-3" />
                              {isRtl ? exam.examDateLabelFa : exam.examDateLabelEn}
                            </span>
                          )}
                          <span>
                            {exam.questionCount} {t('exam.questions_unit')}
                          </span>
                        </div>
                      </div>
                      <h3 className="font-bold text-base sm:text-lg">{isRtl ? exam.titleFa : exam.titleEn}</h3>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                        {isRtl ? exam.descriptionFa : exam.descriptionEn}
                      </p>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(exam.shuffleQuestions || exam.shuffleOptions) && (
                          <span className="glass-badge text-[10px]">
                            <Shuffle className="w-3 h-3" />
                            <span>{t('exam.anti_cheat_shuffled')}</span>
                          </span>
                        )}
                        <span className="glass-badge text-[10px]">
                          <Lock className="w-3 h-3" />
                          <span>{t('exam.single_attempt_badge')}</span>
                        </span>
                        {exam.resultsReleaseAt && summary.resultsLocked && (
                          <span className="glass-badge !bg-amber-500/15 !text-amber-400 text-[10px]">
                            <EyeOff className="w-3 h-3" />
                            <span>
                              {t('exam.key_release_at', {
                                date: new Date(exam.resultsReleaseAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US'),
                              })}
                            </span>
                          </span>
                        )}
                      </div>

                      {summary.canUseMakeup && (
                        <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-400">
                          {t('exam.makeup_authorized_banner', {
                            date: new Date(summary.activeMakeup.expiresAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US'),
                          })}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 pt-3 border-t border-[var(--glass-border-strong)]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <div className="flex items-center gap-4">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {exam.durationMinutes} {t('exam.minutes')}
                          </span>
                          <span className="flex items-center gap-1">
                            <BookOpen className="w-3.5 h-3.5" />
                            <span dir="ltr">
                              {exam.negativeRatio > 0 ? `-1/${exam.negativeRatio}` : '0'}
                            </span>
                          </span>
                        </div>
                        {exam.preRegistrationOpen && (
                          <span className="flex items-center gap-1 text-sky-400">
                            <Users className="w-3.5 h-3.5" />
                            {t('announcements.registered_count', { count: exam.registrationCount || 0 })}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {exam.preRegistrationOpen && !completedLocked && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleTogglePreRegister(exam)}
                            className={`glass-button !py-2 text-xs ${
                              exam.isRegistered ? '!bg-emerald-500/15 !text-emerald-400 !border-emerald-500/30' : ''
                            }`}
                          >
                            {exam.isRegistered ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <BellRing className="w-3.5 h-3.5 text-[var(--primary)]" />
                            )}
                            <span>
                              {exam.isRegistered
                                ? t('announcements.registered')
                                : t('announcements.pre_register')}
                            </span>
                          </button>
                        )}

                        {summary.inProgressAttemptId ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/exams/attempt/${summary.inProgressAttemptId}`)}
                            className="glass-button primary !py-2 text-xs"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{t('dashboard.resume_attempt')}</span>
                          </button>
                        ) : summary.canUseMakeup ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleStartOfficial(exam.id)}
                            className="glass-button !py-2 text-xs !bg-emerald-500/20 !text-emerald-400 !border-emerald-500/40"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{t('exam.start_makeup')}</span>
                          </button>
                        ) : completedLocked ? (
                          <button
                            type="button"
                            onClick={() =>
                              summary.latestCompletedAttemptId
                                ? navigate(`/report-cards/${summary.latestCompletedAttemptId}`)
                                : null
                            }
                            className="glass-button !py-2 text-xs"
                          >
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                            <span>{t('exam.completed_view_status')}</span>
                          </button>
                        ) : summary.windowNotOpen ? (
                          <button type="button" disabled className="glass-button !py-2 text-xs opacity-60">
                            <span>{t('exam.window_not_open')}</span>
                          </button>
                        ) : summary.windowClosed ? (
                          <button type="button" disabled className="glass-button !py-2 text-xs opacity-60">
                            <span>{t('exam.window_closed')}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleStartOfficial(exam.id)}
                            className="glass-button primary !py-2 text-xs"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{t('exam.start_official')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
      <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </AppShell>
  );
}
