import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, AlertTriangle, Lock, RotateCcw, Send, ShieldAlert, Sparkles } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import GlassModal from '../../components/common/GlassModal';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';

export default function SupportTicketsPage() {
  const { t } = useTranslation();
  const { user, hasPermission } = useAuth();
  const { isRtl } = useTheme();

  const [tickets, setTickets] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('TECHNICAL');
  const [body, setBody] = useState('');
  const [replies, setReplies] = useState({});
  const [internalFlags, setInternalFlags] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // Admin Official Exam Request Decision Modal (Reject or Technical Makeup ONLY)
  const [reviewTicket, setReviewTicket] = useState(null);
  const [reviewContext, setReviewContext] = useState(null);
  const [reviewTab, setReviewTab] = useState('reject'); // 'reject' | 'makeup'
  const [rejectReason, setRejectReason] = useState('');
  const [closeOnReject, setCloseOnReject] = useState(true);
  const [makeupExamId, setMakeupExamId] = useState('');
  const [makeupGroupId, setMakeupGroupId] = useState('');
  const [makeupHours, setMakeupHours] = useState(72);
  const [makeupReason, setMakeupReason] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const canMonitor = hasPermission('sessions.monitor');
  const canResolve = hasPermission('tickets.resolve');
  const canManageExams = Boolean(user?.isAdmin || hasPermission('exams.manage'));
  const isStaff = Boolean(user?.isAdmin || hasPermission('tickets.view_all'));

  const loadData = useCallback(() => {
    apiRequest('/api/tickets')
      .then((res) => setTickets(res.tickets || []))
      .catch((err) => setError(translateApiError(err, t)));

    if (canMonitor) {
      apiRequest('/api/tickets/sessions/active')
        .then((res) => setSessions(res.sessions || []))
        .catch(() => {});
    }
  }, [canMonitor, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await apiRequest('/api/tickets', {
        method: 'POST',
        body: { subject, category, body },
      });
      setSubject('');
      setBody('');
      loadData();
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (ticketId) => {
    const text = (replies[ticketId] || '').trim();
    if (!text) return;
    setError('');
    try {
      const ticketObj = tickets.find((tk) => tk.id === ticketId);
      const isClosed = ticketObj?.status === 'CLOSED';
      await apiRequest(`/api/tickets/${ticketId}/reply`, {
        method: 'POST',
        body: {
          body: text,
          isInternal: isStaff ? (isClosed ? true : Boolean(internalFlags[ticketId])) : false,
        },
      });
      setReplies({ ...replies, [ticketId]: '' });
      setInternalFlags({ ...internalFlags, [ticketId]: false });
      loadData();
    } catch (err) {
      setError(translateApiError(err, t));
    }
  };

  const handleStatusChange = async (ticketId, status) => {
    setError('');
    try {
      await apiRequest(`/api/tickets/${ticketId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      loadData();
    } catch (err) {
      setError(translateApiError(err, t));
    }
  };

  const openExamReview = async (ticket) => {
    setReviewTicket(ticket);
    setReviewContext(null);
    setReviewTab('reject');
    setRejectReason('');
    setCloseOnReject(true);
    setMakeupReason('');
    setMakeupGroupId('');
    setMakeupHours(72);
    setReviewError('');
    try {
      const res = await apiRequest(`/api/tickets/${ticket.id}/candidate-attempts`);
      setReviewContext(res);
      if (res.officialExams?.length > 0) {
        setMakeupExamId(String(res.officialExams[0].id));
      } else {
        setMakeupExamId('');
      }
    } catch (err) {
      setReviewError(translateApiError(err, t));
    }
  };

  const handleRejectRetake = async (e) => {
    e.preventDefault();
    if (!reviewTicket || rejectReason.trim().length < 5) return;
    setReviewBusy(true);
    setReviewError('');
    try {
      await apiRequest(`/api/tickets/${reviewTicket.id}/reject-retake`, {
        method: 'POST',
        body: { reason: rejectReason.trim(), closeTicket: closeOnReject },
      });
      setNotice(`✓ ${t('support.reject_done')}`);
      setReviewTicket(null);
      loadData();
    } catch (err) {
      setReviewError(translateApiError(err, t));
    } finally {
      setReviewBusy(false);
    }
  };

  const handleGrantMakeup = async (e) => {
    e.preventDefault();
    if (!reviewTicket || !makeupExamId || makeupReason.trim().length < 5) return;
    setReviewBusy(true);
    setReviewError('');
    try {
      await apiRequest(`/api/tickets/${reviewTicket.id}/grant-makeup`, {
        method: 'POST',
        body: {
          examId: Number(makeupExamId),
          reason: makeupReason.trim(),
          expiresInHours: Math.max(1, Number(makeupHours) || 72),
          makeupGroupId: makeupGroupId ? Number(makeupGroupId) : null,
        },
      });
      setNotice(`✓ ${t('support.makeup_done')}`);
      setReviewTicket(null);
      loadData();
    } catch (err) {
      setReviewError(translateApiError(err, t));
    } finally {
      setReviewBusy(false);
    }
  };

  const visibleTickets = useMemo(() => {
    if (statusFilter === 'ALL') return tickets;
    return tickets.filter((tk) => tk.status === statusFilter);
  }, [tickets, statusFilter]);

  return (
    <AppShell title={t('support.title')}>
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

      {canMonitor && (
        <div className="glass-panel p-5 space-y-3">
          <h2 className="font-bold text-sm sm:text-base flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--primary)]" />
            <span>{t('support.active_sessions')}</span>
          </h2>
          {sessions.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)]">{t('no_data')}</div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {sessions.map((s) => (
                <div key={s.id} className="glass-card-subtle p-3.5 space-y-1 text-xs">
                  <div className="font-bold">{s.user?.username} ({s.user?.email})</div>
                  <div className="text-[var(--text-muted)] truncate">{isRtl ? s.exam?.titleFa : s.exam?.titleEn}</div>
                  <div className="flex justify-between pt-1">
                    <span>{s.answeredCount}/{s.totalQuestions}</span>
                    <span className="text-amber-500">Blur: {s.tabSwitchCount}</span>
                    <span dir="ltr">{Math.ceil(s.remainingSeconds / 60)}m left</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <form onSubmit={handleCreate} className="glass-panel p-5 space-y-3 h-fit">
          <h2 className="font-bold text-base">{t('support.new_ticket')}</h2>
          <input
            className="glass-input"
            placeholder={t('support.subject')}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          />
          <select className="glass-input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="TECHNICAL">{t('support.cat_TECHNICAL')}</option>
            <option value="SCORE_APPEAL">{t('support.cat_SCORE_APPEAL')}</option>
            <option value="QUESTION_ISSUE">{t('support.cat_QUESTION_ISSUE')}</option>
            <option value="ACCOUNT">{t('support.cat_ACCOUNT')}</option>
          </select>
          <textarea
            rows={4}
            className="glass-input"
            placeholder={t('support.message')}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
          <button type="submit" disabled={busy} className="glass-button primary w-full">
            {t('create')}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-3">
          <div className="glass-panel p-3 flex flex-wrap items-center gap-2">
            {['ALL', 'OPEN', 'IN_REVIEW', 'RESOLVED', 'CLOSED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`glass-button !py-1.5 !px-3 text-xs ${statusFilter === st ? 'primary' : ''}`}
              >
                {st === 'ALL' ? t('grading.filter_all') : t(`support.status_${st}`, { defaultValue: st })}
              </button>
            ))}
            {statusFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className="glass-button !py-1.5 !px-2.5 text-xs text-red-500 !border-red-500/35 !bg-red-500/10"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('clear_filter')}</span>
              </button>
            )}
          </div>

          {visibleTickets.length === 0 ? (
            <div className="glass-panel p-6 text-sm text-[var(--text-muted)]">{t('no_data')}</div>
          ) : (
            visibleTickets.map((ticket) => (
              <div key={ticket.id} className="glass-panel p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm sm:text-base">{ticket.subject}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {ticket.user?.username} • {t(`support.cat_${ticket.category}`, { defaultValue: ticket.category })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canManageExams && (
                      <button
                        type="button"
                        onClick={() => openExamReview(ticket)}
                        className="glass-button !py-1.5 !px-3 text-xs !border-sky-500/35 !text-sky-400 !bg-sky-500/10"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{t('support.review_exam_request')}</span>
                      </button>
                    )}

                    {canResolve ? (
                      <select
                        className="glass-input !w-auto !py-1.5 text-xs"
                        value={ticket.status}
                        onChange={(e) => handleStatusChange(ticket.id, e.target.value)}
                      >
                        <option value="OPEN">{t('support.status_OPEN')}</option>
                        <option value="IN_REVIEW">{t('support.status_IN_REVIEW')}</option>
                        <option value="RESOLVED">{t('support.status_RESOLVED')}</option>
                        <option value="CLOSED">{t('support.status_CLOSED')}</option>
                      </select>
                    ) : (
                      <span className="glass-badge">
                        {t(`support.status_${ticket.status}`, { defaultValue: ticket.status })}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {ticket.messages?.map((m) => (
                    <div
                      key={m.id}
                      className={`glass-card-subtle p-3 text-xs sm:text-sm space-y-1 ${
                        m.isInternal ? '!border-amber-500/40 !bg-amber-500/10' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-[var(--primary)]">
                          {m.sender?.fullName || m.sender?.username || 'System'}
                        </span>
                        {m.isInternal && (
                          <span className="glass-badge !bg-amber-500/15 !text-amber-500 text-[10px]">
                            <Lock className="w-3 h-3" />
                            <span>{t('support.internal_badge')}</span>
                          </span>
                        )}
                      </div>
                      <p>{m.body}</p>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  {ticket.status === 'CLOSED' && !isStaff ? (
                    <div className="p-3 rounded-xl bg-slate-500/10 border border-[var(--glass-border-strong)] text-xs text-[var(--text-muted)] flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0 text-[var(--text-soft)]" />
                      <span>{t('support.closed_notice')}</span>
                    </div>
                  ) : (
                    <>
                      {isStaff && (
                        ticket.status === 'CLOSED' ? (
                          <div className="flex items-center gap-2 text-xs text-amber-500">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>{t('support.closed_internal_only')}</span>
                          </div>
                        ) : (
                          <label className="flex items-center gap-2 text-xs text-amber-500 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(internalFlags[ticket.id])}
                              onChange={(e) =>
                                setInternalFlags({ ...internalFlags, [ticket.id]: e.target.checked })
                              }
                              className="accent-amber-500"
                            />
                            <span>{t('support.internal_note')}</span>
                          </label>
                        )
                      )}
                      <div className="flex gap-2">
                        <input
                          className="glass-input"
                          placeholder={
                            ticket.status === 'CLOSED'
                              ? t('support.internal_note')
                              : t('support.reply_placeholder')
                          }
                          value={replies[ticket.id] || ''}
                          onChange={(e) => setReplies({ ...replies, [ticket.id]: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => handleReply(ticket.id)}
                          className="glass-button primary shrink-0"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Admin Official Exam Request Decision Modal */}
      <GlassModal
        open={Boolean(reviewTicket)}
        title={t('support.review_exam_modal_title')}
        onClose={() => {
          if (!reviewBusy) setReviewTicket(null);
        }}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          {reviewError && (
            <div dir="auto" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs sm:text-sm">
              {reviewError}
            </div>
          )}

          {!reviewContext ? (
            <div className="text-sm text-[var(--text-muted)]">{t('loading')}</div>
          ) : (
            <>
              <div className="glass-card-subtle p-3.5 text-xs space-y-2">
                <div className="font-bold">
                  {reviewContext.candidate?.fullName || reviewContext.candidate?.username}
                </div>
                <div className="text-[var(--text-muted)]">
                  {t('support.candidate_official_attempts')}: {reviewContext.officialAttempts?.length || 0}
                </div>
                {reviewContext.officialAttempts?.length > 0 && (
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {reviewContext.officialAttempts.map((a) => (
                      <div key={a.id} className="flex justify-between gap-2 text-[11px] border-t border-[var(--glass-border-strong)] pt-1">
                        <span>
                          {isRtl ? a.examTitleFa : a.examTitleEn}
                          {a.isMakeup ? ` (${t('exam.makeup_badge')})` : ''}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {a.status} • {a.negativePercentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setReviewTab('reject')}
                  className={`glass-button !py-1.5 text-xs ${reviewTab === 'reject' ? 'primary' : ''}`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{t('support.tab_reject_retake')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReviewTab('makeup')}
                  className={`glass-button !py-1.5 text-xs ${reviewTab === 'makeup' ? 'primary' : ''}`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t('support.tab_grant_makeup')}</span>
                </button>
              </div>

              {reviewTab === 'reject' ? (
                <form onSubmit={handleRejectRetake} className="space-y-3">
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {t('support.reject_policy_hint')}
                  </p>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    className="glass-input"
                    placeholder={t('support.reject_reason_ph')}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-[var(--primary)]"
                      checked={closeOnReject}
                      onChange={(e) => setCloseOnReject(e.target.checked)}
                    />
                    <span>{t('support.close_after_reject')}</span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setReviewTicket(null)} className="glass-button">
                      {t('cancel')}
                    </button>
                    <button type="submit" disabled={reviewBusy || rejectReason.trim().length < 5} className="glass-button primary">
                      {t('support.confirm_reject')}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleGrantMakeup} className="space-y-3">
                  <p className="text-xs text-amber-400 leading-relaxed">
                    {t('support.makeup_policy_hint')}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-[var(--text-muted)]">{t('support.select_official_exam')}</label>
                      <select
                        className="glass-input"
                        value={makeupExamId}
                        onChange={(e) => setMakeupExamId(e.target.value)}
                        required
                      >
                        {reviewContext.officialExams?.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {isRtl ? ex.titleFa : ex.titleEn} ({ex.unseenAvailable}/{ex.requiredForMakeup} unseen)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[var(--text-muted)]">{t('support.makeup_expiry_hours')}</label>
                      <input
                        type="number"
                        min={1}
                        max={720}
                        className="glass-input"
                        value={makeupHours}
                        onChange={(e) => setMakeupHours(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[var(--text-muted)]">{t('official_designer.makeup_pool')}</label>
                    <select
                      className="glass-input"
                      value={makeupGroupId}
                      onChange={(e) => setMakeupGroupId(e.target.value)}
                    >
                      <option value="">{t('official_designer.makeup_pool_auto')}</option>
                      {reviewContext.groups?.map((g) => (
                        <option key={g.id} value={g.id}>
                          {isRtl ? g.titleFa : g.titleEn} ({g._count?.questions || 0})
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    className="glass-input"
                    placeholder={t('support.makeup_reason_ph')}
                    value={makeupReason}
                    onChange={(e) => setMakeupReason(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setReviewTicket(null)} className="glass-button">
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={reviewBusy || !makeupExamId || makeupReason.trim().length < 5}
                      className="glass-button primary"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{t('support.confirm_grant_makeup')}</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </GlassModal>
    </AppShell>
  );
}
