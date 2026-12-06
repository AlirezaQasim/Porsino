import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, Send } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';

export default function SupportTicketsPage() {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  const { isRtl } = useTheme();

  const [tickets, setTickets] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('TECHNICAL');
  const [body, setBody] = useState('');
  const [replies, setReplies] = useState({});
  const [error, setError] = useState('');

  const canMonitor = hasPermission('sessions.monitor');
  const canResolve = hasPermission('tickets.resolve');

  const loadData = useCallback(() => {
    apiRequest('/api/tickets')
      .then((res) => setTickets(res.tickets || []))
      .catch((err) => setError(err.message));

    if (canMonitor) {
      apiRequest('/api/tickets/sessions/active')
        .then((res) => setSessions(res.sessions || []))
        .catch(() => {});
    }
  }, [canMonitor]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/tickets', {
        method: 'POST',
        body: { subject, category, body },
      });
      setSubject('');
      setBody('');
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReply = async (ticketId) => {
    const text = (replies[ticketId] || '').trim();
    if (!text) return;
    try {
      await apiRequest(`/api/tickets/${ticketId}/reply`, {
        method: 'POST',
        body: { body: text },
      });
      setReplies({ ...replies, [ticketId]: '' });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStatusChange = async (ticketId, status) => {
    try {
      await apiRequest(`/api/tickets/${ticketId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell title={t('support.title')}>
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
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
            <option value="TECHNICAL">TECHNICAL</option>
            <option value="SCORE_APPEAL">SCORE_APPEAL</option>
            <option value="QUESTION_ISSUE">QUESTION_ISSUE</option>
            <option value="ACCOUNT">ACCOUNT</option>
          </select>
          <textarea
            rows={4}
            className="glass-input"
            placeholder={t('support.message')}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
          <button type="submit" className="glass-button primary w-full">
            {t('create')}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-3">
          {tickets.length === 0 ? (
            <div className="glass-panel p-6 text-sm text-[var(--text-muted)]">{t('no_data')}</div>
          ) : (
            tickets.map((ticket) => (
              <div key={ticket.id} className="glass-panel p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm sm:text-base">{ticket.subject}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {ticket.user?.username} • {ticket.category}
                    </div>
                  </div>

                  {canResolve ? (
                    <select
                      className="glass-input !w-auto !py-1.5 text-xs"
                      value={ticket.status}
                      onChange={(e) => handleStatusChange(ticket.id, e.target.value)}
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_REVIEW">IN_REVIEW</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  ) : (
                    <span className="glass-badge">{ticket.status}</span>
                  )}
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {ticket.messages?.map((m) => (
                    <div key={m.id} className="glass-card-subtle p-3 text-xs sm:text-sm space-y-1">
                      <div className="font-semibold text-xs text-[var(--primary)]">
                        {m.sender?.fullName || m.sender?.username || 'System'}
                      </div>
                      <p>{m.body}</p>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    className="glass-input"
                    placeholder={t('support.reply_placeholder')}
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
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
