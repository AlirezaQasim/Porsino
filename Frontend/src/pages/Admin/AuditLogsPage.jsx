import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';

export default function AuditLogsPage() {
  const { t } = useTranslation();
  const { isRtl } = useTheme();
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(() => {
    setLoading(true);
    setError('');
    apiRequest('/api/rbac/audit-logs?limit=150')
      .then((res) => setLogs(res.logs || []))
      .catch((err) => setError(translateApiError(err, t)))
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (statusFilter !== 'ALL' && log.status !== statusFilter) return false;
      if (!needle) return true;
      const hay = `${log.action || ''} ${log.actor?.username || ''} ${log.actor?.email || ''} ${log.targetType || ''} ${log.targetId || ''}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [logs, search, statusFilter]);

  const hasFilters = Boolean(search.trim() || statusFilter !== 'ALL');

  const badgeTone = (action = '') => {
    if (action.includes('PURGE') || action.includes('DELETE')) return '!bg-red-500/15 !text-red-500';
    if (action.includes('ARCHIVE')) return '!bg-amber-500/15 !text-amber-500';
    if (action.includes('RBAC') || action.includes('ROLE')) return '!bg-sky-500/15 !text-sky-400';
    return '';
  };

  return (
    <AppShell title={t('rbac.audit_title')}>
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
            <input
              type="text"
              className={`glass-input !ps-10 !py-2 !w-56 sm:!w-72 text-xs sm:text-sm ${search ? '!pe-8' : ''}`}
              placeholder={t('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 -translate-y-1/2 end-2.5 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                aria-label={t('clear_filter')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            className="glass-input !w-auto !py-2 text-xs sm:text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">{t('rbac.audit_all')}</option>
            <option value="SUCCESS">{t('rbac.audit_success')}</option>
            <option value="FAILURE">{t('rbac.audit_failure')}</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('ALL');
              }}
              className="glass-button !py-2 !px-3 text-xs whitespace-nowrap !border-red-500/35 !text-red-500 !bg-red-500/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('clear_filters')}</span>
            </button>
          )}
        </div>

        <button type="button" onClick={loadLogs} className="glass-button !py-2 !px-3 text-xs">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t('grading.refresh')}</span>
        </button>
      </div>

      {error && (
        <div dir="auto" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">
          {error}
        </div>
      )}

      <div className="glass-panel p-4 space-y-2.5 overflow-x-auto">
        {loading ? (
          <div className="py-6 text-sm text-[var(--text-muted)]">{t('loading')}</div>
        ) : filtered.length === 0 ? (
          <div className="py-6 text-center text-sm text-[var(--text-muted)]">{t('no_data')}</div>
        ) : (
          <div className="space-y-2">
            {filtered.map((log) => (
              <div key={log.id} className="glass-card-subtle p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`glass-badge ${badgeTone(log.action)}`} dir="ltr">
                    {log.action}
                  </span>
                  <span className={log.status === 'SUCCESS' ? 'text-emerald-500 font-semibold' : 'text-red-500 font-semibold'}>
                    {log.status}
                  </span>
                  <span>
                    {log.actor ? `${log.actor.username} (${log.actor.email})` : 'Anonymous / System'}
                  </span>
                  {log.targetType && (
                    <span className="text-[var(--text-muted)]" dir="ltr">
                      → {log.targetType}#{log.targetId}
                    </span>
                  )}
                </div>
                <div className="text-[var(--text-muted)]" dir="ltr">
                  {log.ipAddress || '—'} • {new Date(log.createdAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
