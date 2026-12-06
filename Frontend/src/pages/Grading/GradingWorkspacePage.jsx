import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ClipboardCheck } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';

export default function GradingWorkspacePage() {
  const { t } = useTranslation();
  const { isRtl } = useTheme();

  const [queue, setQueue] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [scores, setScores] = useState({});
  const [notes, setNotes] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadQueue = useCallback(() => {
    apiRequest('/api/grading/queue')
      .then((res) => setQueue(res.items || []))
      .catch((err) => setError(err.message));
  }, []);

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
      setError(err.message);
    }
  };

  const handleGrade = async (questionId) => {
    if (!selectedReport) return;
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/grading/attempts/${selectedReport.id}/questions/${questionId}`, {
        method: 'PUT',
        body: {
          manualScore: Number(scores[questionId] ?? 0),
          graderNote: notes[questionId] || '',
          finalizeAttempt: true,
        },
      });
      setNotice('✓ ' + t('grading.finalize'));
      loadQueue();
      openAttempt(selectedReport.id);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title={t('grading.title')}>
      <div className="glass-panel p-4 text-xs sm:text-sm text-[var(--text-muted)]">{t('grading.subtitle')}</div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {notice}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="glass-panel p-4 space-y-2.5 h-fit">
          {queue.length === 0 ? (
            <div className="text-sm text-[var(--text-muted)]">{t('no_data')}</div>
          ) : (
            queue.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => openAttempt(item.id)}
                className={`w-full text-start glass-card-subtle p-3.5 space-y-1 cursor-pointer ${
                  selectedReport?.id === item.id ? 'ring-2 ring-[var(--primary)]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm">{item.candidate?.fullName || item.candidate?.username}</span>
                  <span className="glass-badge text-[10px]">{t(`report.${item.status}`, { defaultValue: item.status })}</span>
                </div>
                <div className="text-xs text-[var(--text-muted)] truncate">
                  {isRtl ? item.exam?.titleFa : item.exam?.titleEn}
                </div>
                <div className="text-xs text-[var(--primary)] font-semibold" dir="ltr">
                  {item.negativePercentage}%
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-2 glass-panel p-5 space-y-4">
          {!selectedReport ? (
            <div className="text-center py-12 text-sm text-[var(--text-muted)] space-y-2">
              <ClipboardCheck className="w-8 h-8 mx-auto text-[var(--primary)]" />
              <div>{t('grading.open_sheet')}</div>
            </div>
          ) : (
            selectedReport.items.map((item) => (
              <div key={item.questionId} className="glass-card-subtle p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="glass-badge">
                    #{item.orderIndex} • {item.type}
                  </span>
                  <span>{isRtl ? item.subject?.nameFa : item.subject?.nameEn}</span>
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
                    <button
                      type="button"
                      onClick={() => handleGrade(item.questionId)}
                      className="glass-button primary !py-2 text-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('grading.finalize')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-[var(--text-muted)]">
                    {t('report.your_answer')}: <strong>{item.selectedOption || '—'}</strong> •{' '}
                    {t('report.correct_answer')}: <strong className="text-emerald-500">{item.correctOption}</strong>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
