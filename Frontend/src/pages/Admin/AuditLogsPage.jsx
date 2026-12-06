import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AppShell from '../../components/layout/AppShell';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';

export default function AuditLogsPage() {
  const { t } = useTranslation();
  const { isRtl } = useTheme();
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/rbac/audit-logs?limit=100')
      .then((res) => setLogs(res.logs || []))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <AppShell title={t('rbac.audit_title')}>
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
      )}

      <div className="glass-panel p-4 space-y-2.5 overflow-x-auto">
        {logs.length === 0 ? (
          <div className="text-sm text-[var(--text-muted)]">{t('no_data')}</div>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div key={log.id} className="glass-card-subtle p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="glass-badge" dir="ltr">
                    {log.action}
                  </span>
                  <span className={log.status === 'SUCCESS' ? 'text-emerald-500' : 'text-red-500'}>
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
