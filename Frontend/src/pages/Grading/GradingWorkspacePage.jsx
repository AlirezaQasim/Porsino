import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, Check, ClipboardCheck, GraduationCap, Layers, RefreshCw, Save, User } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';

export default function GradingWorkspacePage() {
  const { t } = useTranslation();
  const { isRtl } = useTheme();

  const [queue, setQueue] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedReport, setSelectedReport] = useState(null);
  const [scores, setScores] = useState({});
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadQueue = useCallback(() => {
    setLoading(true);
    apiRequest(`/api/grading/queue?status=${statusFilter}`)
      .then((res) => setQueue(res.items || []))
      .catch((err) => setError(translateApiError(err, t)))
      .finally(() => setLoading(false));
  }, [statusFilter, t]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const openAttempt = async (attemptId) => {
    setError('');
    setNotice('');
    try {
      const res = await apiRequest(`/api/exams/attempts/${attemptId}/report-card`);
      setSelectedReport(res.reportCard);
      const nextScores = {};
      const nextNotes = {};
      for (const item of res.reportCard.items) {
        nextScores[item.questionId] = item.manualScore ?? 0;
        nextNotes[item.questionId] = item.graderNote ?? '';
      }
      setScores(nextScores);
      setNotes(nextNotes);
    } catch (err) {
      setError(translateApiError(err, t));
    }
  };

  const handleGrade = async (questionId, finalizeAttempt = false) => {
    if (!selectedReport || busy) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await apiRequest(`/api/grading/attempts/${selectedReport.id}/questions/${questionId}`, {
        method: 'PUT',
        body: {
          manualScore: Number(scores[questionId] ?? 0),
          graderNote: notes[questionId] || '',
          finalizeAttempt,
        },
      });
      setNotice('✓ ' + (finalizeAttempt ? t('grading.finalize') : t('grading.save_grade')));
      loadQueue();
      openAttempt(selectedReport.id);
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const formatDate = (val) => {
    if (!val) return '—';
    return new Date(val).toLocaleString(isRtl ? 'fa-IR' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  return (
    <AppShell title={t('grading.title')}>
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-[var(--text-muted)]">{t('grading.subtitle')}</div>
        <div className="flex flex-wrap items-center gap-2">
          {[
            ['ALL', t('grading.filter_all')],
            ['PENDING', t('grading.filter_pending')],
            ['GRADED', t('grading.filter_graded')],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`glass-button !py-1.5 !px-3 text-xs ${statusFilter === key ? 'primary' : ''}`}
            >
              {label}
            </button>
          ))}
          <button type="button" onClick={loadQueue} className="glass-button !py-1.5 !px-2.5 text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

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

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Queue Cards */}
        <div className="glass-panel p-4 space-y-3 h-fit">
          {loading ? (
            <div className="text-sm text-[var(--text-muted)]">{t('loading')}</div>
          ) : queue.length === 0 ? (
            <div className="text-sm text-[var(--text-muted)]">{t('no_data')}</div>
          ) : (
            queue.map((item) => {
              const candidateField = item.candidate?.field || item.exam?.field;
              const cohortLabel =
                (isRtl
                  ? item.exam?.examDateLabelFa || item.exam?.questionGroup?.examDateLabelFa
                  : item.exam?.examDateLabelEn || item.exam?.questionGroup?.examDateLabelEn) ||
                formatDate(item.submittedAt || item.startedAt);

              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => openAttempt(item.id)}
                  className={`w-full text-start glass-card-subtle p-4 space-y-2.5 cursor-pointer ${
                    selectedReport?.id === item.id ? 'ring-2 ring-[var(--primary)] bg-[var(--primary-soft)]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm leading-snug">
                      {item.candidate?.fullName || item.candidate?.username}
                    </div>
                    <span
                      className={`glass-badge text-[10px] shrink-0 ${
                        item.status === 'PENDING_GRADING'
                          ? '!bg-amber-500/15 !text-amber-500'
                          : '!bg-emerald-500/15 !text-emerald-500'
                      }`}
                    >
                      {t(`report.${item.status}`, { defaultValue: item.status })}
                    </span>
                  </div>

                  <div className="text-xs text-[var(--text-muted)] space-y-1">
                    <div className="flex items-center gap-1.5">
                      <GraduationCap className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="truncate">
                        {isRtl ? candidateField?.nameFa : candidateField?.nameEn}
                        {candidateField?.code ? ` (#${candidateField.code})` : ''}
                      </span>
                    </div>
                    {item.candidate?.specialty && (
                      <div className="text-[11px] text-[var(--text-soft)] ps-5 truncate">
                        {t('grading.candidate_specialty')}: {item.candidate.specialty}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{isRtl ? item.exam?.titleFa : item.exam?.titleEn}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                      <span>{cohortLabel}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--glass-border-strong)]">
                    <span className="text-[11px] text-[var(--text-soft)]">
                      {item.shortAnswerPending > 0
                        ? t('grading.short_pending', { count: item.shortAnswerPending })
                        : t('grading.open_sheet')}
                    </span>
                    <span
                      className={`text-sm font-extrabold ${
                        item.negativePercentage < 0 ? 'text-red-500' : 'text-[var(--primary)]'
                      }`}
                      dir="ltr"
                    >
                      {item.negativePercentage}%
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Opened Submission Detail */}
        <div className="lg:col-span-2 glass-panel p-5 space-y-4">
          {!selectedReport ? (
            <div className="text-center py-12 text-sm text-[var(--text-muted)] space-y-2">
              <ClipboardCheck className="w-8 h-8 mx-auto text-[var(--primary)]" />
              <div>{t('grading.open_sheet')}</div>
            </div>
          ) : (
            <>
              <div className="glass-card-subtle p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="text-[var(--text-soft)] flex items-center gap-1">
                    <User className="w-3.5 h-3.5" />
                    <span>{selectedReport.candidate?.username}</span>
                  </div>
                  <div className="font-bold text-sm">
                    {selectedReport.candidate?.fullName || selectedReport.candidate?.username}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[var(--text-soft)]">{t('grading.candidate_field')}</div>
                  <div className="font-semibold">
                    {isRtl
                      ? (selectedReport.candidate?.field || selectedReport.exam?.field)?.nameFa
                      : (selectedReport.candidate?.field || selectedReport.exam?.field)?.nameEn}
                  </div>
                  {selectedReport.candidate?.specialty && (
                    <div className="text-[11px] text-[var(--text-muted)]">{selectedReport.candidate.specialty}</div>
                  )}
                </div>

                <div className="space-y-0.5">
                  <div className="text-[var(--text-soft)]">{t('grading.cohort')}</div>
                  <div className="font-semibold truncate">
                    {isRtl ? selectedReport.exam?.titleFa : selectedReport.exam?.titleEn}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[var(--text-soft)]">{t('grading.submitted_at')}</div>
                  <div className="font-semibold">
                    {formatDate(selectedReport.submittedAt || selectedReport.startedAt)}
                  </div>
                </div>
              </div>

              {selectedReport.items.map((item) => (
                <div key={item.questionId} className="glass-card-subtle p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
                    <span className="glass-badge">
                      #{item.orderIndex} • {item.type}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {isRtl ? item.subject?.nameFa : item.subject?.nameEn}
                    </span>
                  </div>
                  <p className="text-sm font-medium">{isRtl ? item.textFa : item.textEn || item.textFa}</p>

                  {item.type === 'SHORT_ANSWER' ? (
                    <div className="space-y-3 pt-2 border-t border-[var(--glass-border-strong)]">
                      <div className="p-3 rounded-xl bg-slate-500/10 text-xs sm:text-sm">
                        <strong>{t('report.your_answer')}: </strong>
                        {item.textAnswer || '—'}
                      </div>
                      <div className="p-3 rounded-xl bg-[var(--primary-soft)] text-xs">
                        <strong>{t('report.explanation')}: </strong>
                        {isRtl ? item.sampleAnswerFa : item.sampleAnswerEn || item.sampleAnswerFa}
                      </div>
                      <div className="grid sm:grid-cols-3 gap-2">
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={1}
                          dir="ltr"
                          className="glass-input"
                          placeholder={t('grading.score_fraction')}
                          value={scores[item.questionId] ?? 0}
                          onChange={(e) => setScores({ ...scores, [item.questionId]: e.target.value })}
                        />
                        <input
                          type="text"
                          className="glass-input sm:col-span-2"
                          placeholder={t('grading.note')}
                          value={notes[item.questionId] ?? ''}
                          onChange={(e) => setNotes({ ...notes, [item.questionId]: e.target.value })}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleGrade(item.questionId, false)}
                          className="glass-button !py-2 text-xs"
                        >
                          <Save className="w-3.5 h-3.5 text-[var(--primary)]" />
                          <span>{t('grading.save_grade')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleGrade(item.questionId, true)}
                          className="glass-button primary !py-2 text-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{t('grading.finalize')}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--text-muted)]">
                      {t('report.your_answer')}: <strong>{item.selectedOption || '—'}</strong> •{' '}
                      {t('report.correct_answer')}: <strong className="text-emerald-500">{item.correctOption}</strong>
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
