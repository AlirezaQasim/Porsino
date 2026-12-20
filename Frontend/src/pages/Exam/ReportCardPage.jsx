import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, EyeOff, LifeBuoy, Printer, Sparkles, TrendingDown } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import GlassModal from '../../components/common/GlassModal';
import { AccuracyDonut, SubjectPerformanceChart } from '../../components/common/Charts';
import { useTheme } from '../../context/themecontext';
import { Link, useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';

export default function ReportCardPage({ attemptId = null }) {
  const { t } = useTranslation();
  const { isRtl } = useTheme();
  const navigate = useNavigate();

  const [history, setHistory] = useState([]);
  const [report, setReport] = useState(null);
  const [appealNotice, setAppealNotice] = useState('');
  const [appealQuestionId, setAppealQuestionId] = useState(null);
  const [appealReason, setAppealReason] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    if (attemptId) {
      apiRequest(`/api/exams/attempts/${attemptId}/report-card`)
        .then((res) => setReport(res.reportCard))
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    } else {
      apiRequest('/api/exams/attempts/mine')
        .then((res) => setHistory(res.attempts || []))
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [attemptId]);

  const openAppealModal = (questionId) => {
    setAppealQuestionId(questionId);
    setAppealReason('');
    setError('');
  };

  const handleSubmitAppeal = async (e) => {
    e.preventDefault();
    if (!appealQuestionId || appealReason.trim().length < 5 || appealSubmitting) return;
    setAppealSubmitting(true);
    setError('');
    try {
      await apiRequest('/api/tickets', {
        method: 'POST',
        body: {
          category: 'SCORE_APPEAL',
          priority: 'NORMAL',
          subject: `${t('report.appeal_button')} (#${report.id} / Q#${appealQuestionId})`,
          body: appealReason.trim(),
          attemptId: report.id,
          questionId: appealQuestionId,
        },
      });
      setAppealQuestionId(null);
      setAppealReason('');
      setAppealNotice('✓ ' + t('support.title'));
    } catch (err) {
      setError(err.message);
    } finally {
      setAppealSubmitting(false);
    }
  };

  return (
    <AppShell title={attemptId ? t('report.title') : t('report.history_title')}>
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
      )}
      {appealNotice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {appealNotice}
        </div>
      )}

      {loading ? (
        <div className="glass-panel p-6 text-sm text-[var(--text-muted)]">{t('loading')}</div>
      ) : !attemptId ? (
        <div className="glass-panel p-5 space-y-3">
          {history.length === 0 ? (
            <div className="text-sm text-[var(--text-muted)]">{t('no_data')}</div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="glass-card-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="font-bold text-sm sm:text-base">
                    {isRtl ? item.exam?.titleFa : item.exam?.titleEn}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-3">
                    <span>{isRtl ? item.exam?.field?.nameFa : item.exam?.field?.nameEn}</span>
                    <span>• {new Date(item.startedAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')}</span>
                    <span className="glass-badge">{t(`report.${item.status}`, { defaultValue: item.status })}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {item.status === 'IN_PROGRESS' ? (
                    <Link to={`/exams/attempt/${item.id}`} className="glass-button primary !py-1.5 text-xs">
                      {t('dashboard.resume_attempt')}
                    </Link>
                  ) : item.resultsLocked ? (
                    <>
                      <span className="glass-badge !bg-amber-500/15 !text-amber-400 text-[11px]">
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>{t('report.embargo_badge')}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/report-cards/${item.id}`)}
                        className="glass-button !py-1.5 text-xs"
                      >
                        {t('dashboard.view_report')}
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="font-extrabold text-base text-[var(--primary)]" dir="ltr">
                        {item.negativePercentage}%
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/report-cards/${item.id}`)}
                        className="glass-button !py-1.5 text-xs"
                      >
                        {t('dashboard.view_report')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        report && (
          <div className="space-y-4">
            {/* Header & Print */}
            <div className="glass-panel-elevated p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="glass-badge">{t(`report.${report.status}`, { defaultValue: report.status })}</span>
                  {report.isMakeup && (
                    <span className="glass-badge !bg-emerald-500/15 !text-emerald-400">
                      <Sparkles className="w-3 h-3" />
                      <span>{t('exam.makeup_badge')}</span>
                    </span>
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold">
                  {isRtl ? report.exam.titleFa : report.exam.titleEn}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {isRtl ? report.exam.field?.nameFa : report.exam.field?.nameEn} •{' '}
                  {report.candidate?.fullName || report.candidate?.username}
                </p>
              </div>
              {!report.answerKeyLocked && (
                <button type="button" onClick={() => window.print()} className="glass-button no-print">
                  <Printer className="w-4 h-4" />
                  <span>{t('report.print_report')}</span>
                </button>
              )}
            </div>

            {report.answerKeyLocked ? (
              <div className="glass-panel p-6 sm:p-8 border border-amber-500/35 bg-amber-500/10 text-center space-y-3">
                <EyeOff className="w-10 h-10 text-amber-400 mx-auto" />
                <h3 className="font-extrabold text-base sm:text-lg text-amber-400">
                  {t('report.embargo_title')}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl mx-auto leading-relaxed">
                  {t('report.embargo_desc', {
                    date: report.resultsReleaseAt
                      ? new Date(report.resultsReleaseAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')
                      : '—',
                  })}
                </p>
                <div className="text-xs text-[var(--text-muted)] pt-2">
                  {t('exam.questions_unit')}: <strong>{report.metrics.totalQuestions}</strong>
                </div>
              </div>
            ) : (
              <>
            {/* Key KPI cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="glass-panel p-4 sm:p-5 space-y-1">
                <div className="text-xs text-[var(--text-muted)]">{t('report.negative_pct')}</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[var(--primary)]" dir="ltr">
                  {report.metrics.negativePercentage}%
                </div>
              </div>
              <div className="glass-panel p-4 sm:p-5 space-y-1">
                <div className="text-xs text-[var(--text-muted)]">{t('report.raw_pct')}</div>
                <div className="text-2xl sm:text-3xl font-extrabold" dir="ltr">
                  {report.metrics.rawPercentage}%
                </div>
              </div>
              <div className="glass-panel p-4 sm:p-5 space-y-1">
                <div className="text-xs text-[var(--text-muted)]">{t('report.correct')} / {t('report.wrong')}</div>
                <div className="text-xl sm:text-2xl font-extrabold" dir="ltr">
                  <span className="text-emerald-500">{report.metrics.correctCount}</span> /{' '}
                  <span className="text-red-500">{report.metrics.wrongCount}</span>
                </div>
              </div>
              <div className="glass-panel p-4 sm:p-5 space-y-1">
                <div className="text-xs text-[var(--text-muted)]">{t('report.tab_switches')}</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-amber-500">
                  {report.metrics.tabSwitchCount}
                </div>
              </div>
            </div>

            {/* Charts */}
            <div className="grid lg:grid-cols-3 gap-4">
              <div className="glass-panel p-5 flex flex-col items-center justify-center">
                <AccuracyDonut
                  correct={report.metrics.correctCount}
                  wrong={report.metrics.wrongCount}
                  blank={report.metrics.blankCount}
                  labels={{
                    correct: t('report.correct'),
                    wrong: t('report.wrong'),
                    blank: t('report.blank'),
                  }}
                />
              </div>

              <div className="lg:col-span-2 glass-panel p-5 space-y-4">
                <h3 className="font-bold text-sm sm:text-base">{t('report.subject_breakdown')}</h3>
                <SubjectPerformanceChart subjects={report.reportSummary?.bySubject || []} isRtl={isRtl} />
              </div>
            </div>

            {/* Strengths & Weaknesses */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="glass-panel p-5 space-y-3">
                <h3 className="font-bold text-sm flex items-center gap-2 text-emerald-500">
                  <Sparkles className="w-4 h-4" />
                  <span>{t('report.strengths')}</span>
                </h3>
                {(report.reportSummary?.strengths || []).length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)]">{t('no_data')}</div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {report.reportSummary.strengths.map((st) => (
                      <span key={st.topicId} className="glass-badge !bg-emerald-500/15 !text-emerald-500">
                        {isRtl ? st.nameFa : st.nameEn} ({st.percentage}%)
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="glass-panel p-5 space-y-3">
                <h3 className="font-bold text-sm flex items-center gap-2 text-amber-500">
                  <TrendingDown className="w-4 h-4" />
                  <span>{t('report.weaknesses')}</span>
                </h3>
                {(report.reportSummary?.weaknesses || []).length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)]">{t('no_data')}</div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {report.reportSummary.weaknesses.map((wk) => (
                      <span key={wk.topicId} className="glass-badge !bg-amber-500/15 !text-amber-500">
                        {isRtl ? wk.nameFa : wk.nameEn} ({wk.percentage}%)
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Answer Key & Explanatory Solutions */}
            <div className="glass-panel p-5 space-y-4">
              <h3 className="font-bold text-base">{t('report.answer_review')}</h3>
              <div className="space-y-3">
                {report.items.map((item) => {
                  const statusIcon =
                    item.isCorrect === true ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : item.isCorrect === false ? (
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                    ) : null;

                  return (
                    <div key={item.questionId} className="glass-card-subtle p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold text-sm">
                          {statusIcon}
                          <span>
                            #{item.orderIndex} • {isRtl ? item.subject?.nameFa : item.subject?.nameEn}
                          </span>
                          <span className="text-xs font-normal text-[var(--text-muted)]">({item.year})</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => openAppealModal(item.questionId)}
                          className="glass-button !py-1 !px-2.5 text-xs no-print"
                        >
                          <LifeBuoy className="w-3.5 h-3.5" />
                          <span>{t('report.appeal_button')}</span>
                        </button>
                      </div>

                      <p className="text-sm whitespace-pre-line">{isRtl ? item.textFa : item.textEn || item.textFa}</p>

                      {item.type === 'MCQ' ? (
                        <div className="flex flex-wrap gap-3 text-xs">
                          <span>
                            {t('report.your_answer')}:{' '}
                            <strong className={item.isCorrect ? 'text-emerald-500' : 'text-red-500'}>
                              {item.selectedOption || '—'}
                            </strong>
                          </span>
                          <span>
                            {t('report.correct_answer')}:{' '}
                            <strong className="text-emerald-500">{item.correctOption}</strong>
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs space-y-1">
                          <div>
                            <strong>{t('report.your_answer')}:</strong> {item.textAnswer || '—'}
                          </div>
                          {item.graderNote && (
                            <div className="text-sky-400">
                              <strong>{t('report.grader_note')}:</strong> {item.graderNote} ({item.manualScore ?? 0}/1)
                            </div>
                          )}
                        </div>
                      )}

                      <div className="p-3 rounded-xl bg-[var(--primary-soft)] text-xs sm:text-sm leading-relaxed">
                        <strong>{t('report.explanation')}: </strong>
                        {isRtl ? item.explanationFa : item.explanationEn || item.explanationFa}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
              </>
            )}
          </div>
        )
      )}

      <GlassModal
        open={Boolean(appealQuestionId)}
        title={`${t('report.appeal_button')} (Q#${appealQuestionId || ''})`}
        onClose={() => {
          if (!appealSubmitting) setAppealQuestionId(null);
        }}
      >
        <form onSubmit={handleSubmitAppeal} className="space-y-4">
          <textarea
            rows={4}
            className="glass-input"
            placeholder={t('report.appeal_placeholder')}
            value={appealReason}
            onChange={(e) => setAppealReason(e.target.value)}
            minLength={5}
            required
            autoFocus
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={appealSubmitting}
              onClick={() => setAppealQuestionId(null)}
              className="glass-button"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={appealSubmitting || appealReason.trim().length < 5}
              className="glass-button primary"
            >
              {t('support.send_reply')}
            </button>
          </div>
        </form>
      </GlassModal>
    </AppShell>
  );
}
