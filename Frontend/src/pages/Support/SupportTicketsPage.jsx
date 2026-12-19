import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, Lock, RotateCcw, Send } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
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
  const [busy, setBusy] = useState(false);

  const canMonitor = hasPermission('sessions.monitor');
  const canResolve = hasPermission('tickets.resolve');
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
    </AppShell>
  );
}
