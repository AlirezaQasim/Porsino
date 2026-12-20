import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  CloudCheck,
  CloudOff,
  Eraser,
  Flag,
  RefreshCw,
  ShieldAlert,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import ProtectedRoute from '../../components/common/ProtectedRoute';
import GlassModal from '../../components/common/GlassModal';
import PrivacyNoticeModal from '../../components/common/PrivacyNoticeModal';
import { useTheme } from '../../context/themecontext';
import { useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';
import {
  clearExamDraft,
  computeBackoffMs,
  computeReconnectJitterMs,
  loadExamDraft,
  saveExamDraft,
} from '../../utils/examDraftStore';

const DEBOUNCE_MS = 1500;
const PERIODIC_FLUSH_MS = 10000;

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
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [error, setError] = useState('');
  const [syncState, setSyncState] = useState('saved'); // 'saved' | 'saving' | 'pending' | 'offline'
  const [pendingCount, setPendingCount] = useState(0);

  const answersRef = useRef({});
  const dirtyIdsRef = useRef(new Set());
  const blurQueueRef = useRef([]);
  const isFlushingRef = useRef(false);
  const retryCountRef = useRef(0);
  const syncTimerRef = useRef(null);
  const attemptActiveRef = useRef(false);
  const lastBlurAtRef = useRef(0);

  const persistLocalDraft = useCallback(async () => {
    await saveExamDraft(attemptId, {
      answers: answersRef.current,
      dirtyQuestionIds: Array.from(dirtyIdsRef.current),
      pendingBlurEvents: blurQueueRef.current,
    });
  }, [attemptId]);

  const updateSyncBadge = useCallback(() => {
    const count = dirtyIdsRef.current.size + blurQueueRef.current.length;
    setPendingCount(count);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState('offline');
    } else if (isFlushingRef.current) {
      setSyncState('saving');
    } else if (count > 0) {
      setSyncState('pending');
    } else {
      setSyncState('saved');
    }
  }, []);

  const buildPendingPayload = useCallback(() => {
    const dirtyIds = Array.from(dirtyIdsRef.current);
    const answerItems = dirtyIds
      .map((id) => {
        const entry = answersRef.current[id];
        if (!entry) return null;
        return {
          questionId: Number(id),
          selectedOption: entry.selectedOption ?? null,
          textAnswer: entry.textAnswer ?? null,
          isFlagged: Boolean(entry.isFlagged),
          updatedAt: entry.updatedAt || new Date().toISOString(),
        };
      })
      .filter(Boolean);

    const blurItems = blurQueueRef.current.slice(0, 100);
    return { dirtyIds, answerItems, blurItems };
  }, []);

  const flushSync = useCallback(async () => {
    if (!attemptActiveRef.current || isFlushingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      updateSyncBadge();
      return;
    }

    const { dirtyIds, answerItems, blurItems } = buildPendingPayload();
    if (answerItems.length === 0 && blurItems.length === 0) {
      updateSyncBadge();
      return;
    }

    const sentTimestamps = new Map(answerItems.map((item) => [item.questionId, item.updatedAt]));
    const sentBlurCount = blurItems.length;

    isFlushingRef.current = true;
    updateSyncBadge();

    try {
      const res = await apiRequest(`/api/exams/attempts/${attemptId}/sync`, {
        method: 'POST',
        body: {
          answers: answerItems,
          blurEvents: blurItems,
        },
      });

      // Clear only items that were not modified again while the request was in flight
      for (const qId of dirtyIds) {
        const current = answersRef.current[qId];
        if (!current || current.updatedAt === sentTimestamps.get(Number(qId))) {
          dirtyIdsRef.current.delete(qId);
        }
      }
      if (sentBlurCount > 0) {
        blurQueueRef.current = blurQueueRef.current.slice(sentBlurCount);
      }

      if (typeof res.tabSwitchCount === 'number') {
        setTabSwitches(res.tabSwitchCount);
      }

      retryCountRef.current = 0;
      await persistLocalDraft();
    } catch (err) {
      if (err?.code === 'ATTEMPT_EXPIRED') {
        attemptActiveRef.current = false;
        await clearExamDraft(attemptId);
        navigate(`/report-cards/${attemptId}`);
        return;
      }

      retryCountRef.current += 1;
      const delay = computeBackoffMs(retryCountRef.current);
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        flushSync();
      }, delay);
    } finally {
      isFlushingRef.current = false;
      updateSyncBadge();
    }
  }, [attemptId, buildPendingPayload, navigate, persistLocalDraft, updateSyncBadge]);

  const scheduleSync = useCallback(
    (delayMs = DEBOUNCE_MS) => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        flushSync();
      }, delayMs);
    },
    [flushSync],
  );

  // Initial load: fetch server state & merge any unsynced IndexedDB answers (Last-Write-Wins)
  useEffect(() => {
    let cancelled = false;

    Promise.all([apiRequest(`/api/exams/attempts/${attemptId}`), loadExamDraft(attemptId)])
      .then(async ([res, draft]) => {
        if (cancelled) return;
        const data = res.attempt;
        if (data.status !== 'IN_PROGRESS') {
          attemptActiveRef.current = false;
          await clearExamDraft(attemptId);
          navigate(`/report-cards/${attemptId}`);
          return;
        }

        const merged = {};
        const restoredDirty = new Set(draft.dirtyQuestionIds.map(Number));

        for (const q of data.questions) {
          const cached = draft.answers[q.id];
          const useCached = Boolean(cached && restoredDirty.has(Number(q.id)));
          merged[q.id] = {
            selectedOption: useCached ? cached.selectedOption ?? null : q.selectedOption ?? null,
            textAnswer: useCached ? cached.textAnswer ?? '' : q.textAnswer ?? '',
            isFlagged: useCached ? Boolean(cached.isFlagged) : Boolean(q.isFlagged),
            updatedAt: useCached ? cached.updatedAt || new Date().toISOString() : undefined,
          };
        }

        answersRef.current = merged;
        dirtyIdsRef.current = restoredDirty;
        blurQueueRef.current = draft.pendingBlurEvents || [];
        attemptActiveRef.current = true;

        setAnswers(merged);
        setAttempt(data);
        setSecondsLeft(data.remainingSeconds || 0);
        setTabSwitches(data.tabSwitchCount || 0);
        updateSyncBadge();

        // Flush any previously queued offline answers with random jitter to prevent burst spikes
        if (restoredDirty.size > 0 || blurQueueRef.current.length > 0) {
          scheduleSync(computeReconnectJitterMs(4000));
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [attemptId, navigate, scheduleSync, updateSyncBadge]);

  const handleSubmitExam = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);

    const { answerItems, blurItems } = buildPendingPayload();
    try {
      await apiRequest(`/api/exams/attempts/${attemptId}/submit`, {
        method: 'POST',
        body: {
          answers: answerItems,
          blurEvents: blurItems,
        },
      });
      attemptActiveRef.current = false;
      await clearExamDraft(attemptId);
      navigate(`/report-cards/${attemptId}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }, [attemptId, buildPendingPayload, navigate, submitting]);

  // Countdown timer synced to server remainingSeconds
  useEffect(() => {
    if (!attempt) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [attempt]);

  useEffect(() => {
    if (attempt && secondsLeft === 0 && attemptActiveRef.current && !submitting) {
      handleSubmitExam();
    }
  }, [attempt, secondsLeft, submitting, handleSubmitExam]);

  // Periodic background flush (every 10s if dirty)
  useEffect(() => {
    if (!attempt) return;
    const interval = setInterval(() => {
      if (dirtyIdsRef.current.size > 0 || blurQueueRef.current.length > 0) {
        flushSync();
      }
    }, PERIODIC_FLUSH_MS);
    return () => clearInterval(interval);
  }, [attempt, flushSync]);

  // Ephemeral presence heartbeat so Admin live monitor knows candidate is taking an exam
  useEffect(() => {
    if (!attempt) return undefined;
    const sendExamBeat = () => {
      if (!attemptActiveRef.current) return;
      apiRequest('/api/monitoring/heartbeat', {
        method: 'POST',
        body: { area: 'EXAM_RUNNER', attemptId: Number(attemptId) },
      }).catch(() => {});
    };
    sendExamBeat();
    const timer = setInterval(sendExamBeat, 45_000);
    return () => clearInterval(timer);
  }, [attempt, attemptId]);

  // Network reconnect with random jitter (0..4s) to eliminate 100-student thundering herd
  useEffect(() => {
    if (!attempt) return;

    const onOnline = () => {
      retryCountRef.current = 0;
      updateSyncBadge();
      if (dirtyIdsRef.current.size > 0 || blurQueueRef.current.length > 0) {
        scheduleSync(computeReconnectJitterMs(4000));
      }
    };
    const onOffline = () => {
      updateSyncBadge();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [attempt, scheduleSync, updateSyncBadge]);

  // Flush unsynced batch via navigator.sendBeacon when tab refreshes or closes
  useEffect(() => {
    if (!attempt) return;

    const sendFinalBeacon = () => {
      if (!attemptActiveRef.current) return;
      const { answerItems, blurItems } = buildPendingPayload();
      if (answerItems.length === 0 && blurItems.length === 0) return;

      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob(
          [JSON.stringify({ answers: answerItems, blurEvents: blurItems })],
          { type: 'application/json' },
        );
        navigator.sendBeacon(`/api/exams/attempts/${attemptId}/sync`, blob);
      }
    };

    window.addEventListener('pagehide', sendFinalBeacon);
    window.addEventListener('beforeunload', sendFinalBeacon);
    return () => {
      window.removeEventListener('pagehide', sendFinalBeacon);
      window.removeEventListener('beforeunload', sendFinalBeacon);
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      sendFinalBeacon();
    };
  }, [attempt, attemptId, buildPendingPayload]);

  // Anti-cheat tab visibility / blur detection (batched into the same /sync queue)
  useEffect(() => {
    if (!attempt) return;
    const queueBlur = (eventType) => {
      const now = Date.now();
      if (now - lastBlurAtRef.current < 500) return;
      lastBlurAtRef.current = now;
      blurQueueRef.current = [
        ...blurQueueRef.current.slice(-99),
        { eventType, at: new Date(now).toISOString() },
      ];
      setTabSwitches((prev) => prev + 1);
      persistLocalDraft();
      updateSyncBadge();
      scheduleSync(DEBOUNCE_MS);
    };

    const onVisibility = () => {
      if (document.hidden) queueBlur('TAB_HIDDEN');
    };
    const onBlur = () => queueBlur('WINDOW_BLUR');

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [attempt, persistLocalDraft, scheduleSync, updateSyncBadge]);

  const updateAnswer = (questionId, patch) => {
    const qId = Number(questionId);
    const updatedEntry = {
      ...(answersRef.current[qId] || { selectedOption: null, textAnswer: '', isFlagged: false }),
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    const nextMap = { ...answersRef.current, [qId]: updatedEntry };
    answersRef.current = nextMap;
    dirtyIdsRef.current.add(qId);

    setAnswers(nextMap);
    persistLocalDraft();
    updateSyncBadge();
    scheduleSync(DEBOUNCE_MS);
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderSyncPill = () => {
    if (syncState === 'offline') {
      return (
        <span className="glass-badge !bg-red-500/15 !text-red-500 text-[11px]">
          <CloudOff className="w-3.5 h-3.5" />
          <span>{t('exam.sync_offline')}</span>
        </span>
      );
    }
    if (syncState === 'saving') {
      return (
        <span className="glass-badge !bg-sky-500/15 !text-sky-500 text-[11px]">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>{t('exam.sync_saving')}</span>
        </span>
      );
    }
    if (syncState === 'pending') {
      return (
        <span className="glass-badge !bg-amber-500/15 !text-amber-500 text-[11px]">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t('exam.sync_pending', { count: pendingCount })}</span>
        </span>
      );
    }
    return (
      <span className="glass-badge !bg-emerald-500/15 !text-emerald-500 text-[11px]">
        <CloudCheck className="w-3.5 h-3.5" />
        <span>{t('exam.sync_saved')}</span>
      </span>
    );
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
        <header className="glass-panel-elevated px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-3 z-30">
          <div className="min-w-0 space-y-1">
            <h1 className="font-bold text-sm sm:text-base truncate">
              {isRtl ? attempt.titleFa : attempt.titleEn}
            </h1>
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-[11px] text-[var(--text-muted)]">{t('exam.draft_synced')}</p>
              {attempt.isMakeup && (
                <span className="glass-badge !bg-emerald-500/15 !text-emerald-400 text-[10px]">
                  <Sparkles className="w-3 h-3" />
                  <span>{t('exam.makeup_badge')}</span>
                </span>
              )}
              {attempt.optionsShuffled && (
                <span className="glass-badge text-[10px]">
                  <Shuffle className="w-3 h-3" />
                  <span>{t('exam.anti_cheat_shuffled')}</span>
                </span>
              )}
              {renderSyncPill()}
            </div>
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
              onClick={() => setShowSubmitModal(true)}
              className="glass-button primary !py-2"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{t('exam.submit_exam')}</span>
            </button>
          </div>
        </header>

        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-500 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{t('exam.blur_warning')} {t('privacy.runner_inline_note')}</span>
          </div>
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="underline font-semibold cursor-pointer shrink-0"
          >
            {t('privacy.view_details')}
          </button>
        </div>

        <div className="grid lg:grid-cols-4 gap-4">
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

        <GlassModal
          open={showSubmitModal}
          title={t('exam.submit_exam')}
          onClose={() => {
            if (!submitting) setShowSubmitModal(false);
          }}
        >
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">{t('exam.confirm_submit')}</p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowSubmitModal(false)}
              className="glass-button"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setShowSubmitModal(false);
                handleSubmitExam();
              }}
              className="glass-button primary"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{t('exam.submit_exam')}</span>
            </button>
          </div>
        </GlassModal>
        <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      </div>
    </ProtectedRoute>
  );
}
