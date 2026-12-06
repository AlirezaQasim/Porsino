import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle, Clock, Eraser, Flag, ShieldAlert } from 'lucide-react';
import ProtectedRoute from '../../components/common/ProtectedRoute';
import { useTheme } from '../../context/themecontext';
import { useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';
import { clearExamDraftCookie, loadExamDraftCookie, saveExamDraftCookie } from '../../utils/cookies';

export default function ExamRunnerPage({ attemptId }) {
  const { t } = useTranslation();
  const { isRtl } = useTheme();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest(`/api/exams/attempts/${attemptId}`)
      .then((res) => {
        const data = res.attempt;
        if (data.status !== 'IN_PROGRESS') {
          clearExamDraftCookie(attemptId);
          navigate(`/report-cards/${attemptId}`);
          return;
        }
        setAttempt(data);
        setSecondsLeft(data.remainingSeconds || 0);
        setTabSwitches(data.tabSwitchCount || 0);

        const cookieDrafts = loadExamDraftCookie(attemptId);
        const initial = {};
        for (const q of data.questions) {
          const cached = cookieDrafts[q.id];
          initial[q.id] = {
            selectedOption: cached?.selectedOption ?? q.selectedOption ?? null,
            textAnswer: cached?.textAnswer ?? q.textAnswer ?? '',
            isFlagged: cached?.isFlagged ?? q.isFlagged ?? false,
          };
        }
        setAnswers(initial);
      })
      .catch((err) => setError(err.message));
  }, [attemptId, navigate]);

  const handleSubmitExam = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/exams/attempts/${attemptId}/submit`, { method: 'POST' });
      clearExamDraftCookie(attemptId);
      navigate(`/report-cards/${attemptId}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }, [attemptId, navigate, submitting]);

  // Countdown timer synced to server remainingSeconds
  useEffect(() => {
    if (!attempt) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [attempt, handleSubmitExam]);

  // Anti-cheat tab visibility / blur detection
  useEffect(() => {
    if (!attempt) return;
    const notifyBlur = (eventType) => {
      apiRequest(`/api/exams/attempts/${attemptId}/blur`, {
        method: 'POST',
        body: { eventType },
      })
        .then((res) => {
          if (typeof res.tabSwitchCount === 'number') {
            setTabSwitches(res.tabSwitchCount);
          }
        })
        .catch(() => {});
    };

    const onVisibility = () => {
      if (document.hidden) notifyBlur('TAB_HIDDEN');
    };
    const onBlur = () => notifyBlur('WINDOW_BLUR');

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [attempt, attemptId]);

  const updateAnswer = async (questionId, patch) => {
    const nextMap = {
      ...answers,
      [questionId]: {
        ...(answers[questionId] || { selectedOption: null, textAnswer: '', isFlagged: false }),
        ...patch,
      },
    };
    setAnswers(nextMap);
    saveExamDraftCookie(attemptId, nextMap);

    try {
      await apiRequest(`/api/exams/attempts/${attemptId}/answer`, {
        method: 'PUT',
        body: {
          questionId,
          ...nextMap[questionId],
        },
      });
    } catch {
      // Cookie still preserves draft safely for retry
    }
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (error) {
    return (
      <ProtectedRoute requiredPermissions={['exams.take']}>
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="glass-panel p-6 max-w-md text-center space-y-4">
            <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
            <p className="text-sm">{error}</p>
            <button type="button" onClick={() => navigate('/exams')} className="glass-button primary">
              {t('exam.hub_title')}
            </button>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  if (!attempt) {
    return (
      <ProtectedRoute requiredPermissions={['exams.take']}>
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="glass-panel px-8 py-6 text-sm">{t('loading')}</div>
        </div>
      </ProtectedRoute>
    );
  }

  const currentQ = attempt.questions[currentIndex];
  const currentAns = answers[currentQ.id] || {};
  const optionList = [
    { key: 'A', fa: currentQ.optionA, en: currentQ.optionAEn },
    { key: 'B', fa: currentQ.optionB, en: currentQ.optionBEn },
    { key: 'C', fa: currentQ.optionC, en: currentQ.optionCEn },
    { key: 'D', fa: currentQ.optionD, en: currentQ.optionDEn },
  ];

  return (
    <ProtectedRoute requiredPermissions={['exams.take']}>
      <div className="min-h-screen max-w-6xl mx-auto p-3 sm:p-6 space-y-4">
        {/* Top bar */}
        <header className="glass-panel-elevated px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-3 z-20">
          <div className="min-w-0">
            <h1 className="font-bold text-sm sm:text-base truncate">
              {isRtl ? attempt.titleFa : attempt.titleEn}
            </h1>
            <p className="text-[11px] text-[var(--text-muted)]">{t('exam.draft_synced')}</p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="glass-badge !bg-amber-500/15 !text-amber-500">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>
                {t('exam.tab_switches')}: {tabSwitches}
              </span>
            </div>

            <div
              dir="ltr"
              className={`glass-badge text-sm font-extrabold px-3 py-1.5 ${
                secondsLeft < 120 ? '!bg-red-500/20 !text-red-500' : ''
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatTimer(secondsLeft)}</span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                if (window.confirm(t('exam.confirm_submit'))) {
                  handleSubmitExam();
                }
              }}
              className="glass-button primary !py-2"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{t('exam.submit_exam')}</span>
            </button>
          </div>
        </header>

        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-500 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t('exam.blur_warning')}</span>
        </div>

        <div className="grid lg:grid-cols-4 gap-4">
          {/* Question Body */}
          <div className="lg:col-span-3 glass-panel-elevated p-5 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--glass-border-strong)]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="glass-badge">
                  #{currentIndex + 1} / {attempt.questions.length}
                </span>
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  {isRtl ? currentQ.subject?.nameFa : currentQ.subject?.nameEn}
                </span>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-500/10">
                  {t(`exam.${currentQ.difficulty}`)} • {currentQ.year}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {currentQ.type === 'MCQ' && currentAns.selectedOption && (
                  <button
                    type="button"
                    onClick={() => updateAnswer(currentQ.id, { selectedOption: null })}
                    className="glass-button !py-1 !px-2.5 text-xs"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>{t('exam.clear_answer')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => updateAnswer(currentQ.id, { isFlagged: !currentAns.isFlagged })}
                  className={`glass-button !py-1 !px-2.5 text-xs ${
                    currentAns.isFlagged ? '!bg-amber-500/20 !text-amber-500 !border-amber-500/40' : ''
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{t('exam.flag_question')}</span>
                </button>
              </div>
            </div>

            <div className="text-base sm:text-lg leading-relaxed whitespace-pre-line font-medium">
              {isRtl ? currentQ.textFa : currentQ.textEn || currentQ.textFa}
            </div>

            {currentQ.type === 'MCQ' ? (
              <div className="space-y-3">
                {optionList.map((opt) => {
                  const selected = currentAns.selectedOption === opt.key;
                  const label = isRtl ? opt.fa : opt.en || opt.fa;
                  return (
                    <button
                      type="button"
                      key={opt.key}
                      onClick={() => updateAnswer(currentQ.id, { selectedOption: opt.key })}
                      className={`w-full text-start glass-card-subtle p-4 flex items-center gap-3 cursor-pointer ${
                        selected ? 'ring-2 ring-[var(--primary)] bg-[var(--primary-soft)]' : ''
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
                          selected
                            ? 'bg-[var(--primary)] text-white dark:text-slate-950'
                            : 'bg-slate-500/15 text-[var(--text-main)]'
                        }`}
                      >
                        {opt.key}
                      </span>
                      <span className="text-sm sm:text-base">{label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <textarea
                rows={6}
                className="glass-input"
                placeholder={t('exam.short_answer_placeholder')}
                value={currentAns.textAnswer || ''}
                onChange={(e) => updateAnswer(currentQ.id, { textAnswer: e.target.value })}
              />
            )}

            <div className="flex items-center justify-between pt-3 border-t border-[var(--glass-border-strong)]">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="glass-button"
              >
                {t('exam.previous')}
              </button>

              <button
                type="button"
                disabled={currentIndex >= attempt.questions.length - 1}
                onClick={() => setCurrentIndex((i) => Math.min(attempt.questions.length - 1, i + 1))}
                className="glass-button primary"
              >
                {t('exam.next')}
              </button>
            </div>
          </div>

          {/* Question Palette */}
          <aside className="glass-panel p-4 space-y-4 h-fit">
            <div className="font-bold text-sm">{t('exam.questions_unit')}</div>
            <div className="grid grid-cols-5 gap-2">
              {attempt.questions.map((q, idx) => {
                const ans = answers[q.id];
                const answered = Boolean(ans?.selectedOption || (ans?.textAnswer && ans.textAnswer.trim()));
                const flagged = Boolean(ans?.isFlagged);
                const active = idx === currentIndex;
                return (
                  <button
                    type="button"
                    key={q.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-9 rounded-lg text-xs font-bold border transition-all cursor-pointer relative ${
                      active
                        ? 'ring-2 ring-[var(--primary)] border-[var(--primary)]'
                        : 'border-[var(--glass-border-strong)]'
                    } ${answered ? 'bg-emerald-500/20 text-emerald-500' : 'bg-slate-500/10'}`}
                  >
                    {idx + 1}
                    {flagged && <span className="w-2 h-2 rounded-full bg-amber-400 absolute top-1 end-1" />}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </ProtectedRoute>
  );
}
