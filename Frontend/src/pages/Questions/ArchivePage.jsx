import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Archive,
  Clock,
  Lock,
  RotateCcw,
  ShieldAlert,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import GlassModal from '../../components/common/GlassModal';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';
import { formatFieldLabel } from './questionUtils';

export default function ArchivePage() {
  const { t } = useTranslation();
  const { user, hasPermission } = useAuth();
  const { isRtl } = useTheme();

  const [data, setData] = useState({
    retentionDays: 14,
    summary: { total: 0, fields: 0, subjects: 0, groups: 0, questions: 0, expiredCount: 0 },
    fields: [],
    subjects: [],
    groups: [],
    questions: [],
  });
  const [typeTab, setTypeTab] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Multi-stage Popups
  const [restoreTarget, setRestoreTarget] = useState(null); // { kind, item }
  const [restoreStatus, setRestoreStatus] = useState('PUBLISHED');
  const [restoreError, setRestoreError] = useState('');

  const [purgeTarget, setPurgeTarget] = useState(null); // { kind, item }
  const [purgeError, setPurgeError] = useState('');

  const [showPurgeExpiredModal, setShowPurgeExpiredModal] = useState(false);
  const [purgeExpiredError, setPurgeExpiredError] = useState('');

  const canRestore = Boolean(
    user?.isAdmin ||
      hasPermission('questions.update') ||
      hasPermission('questions.delete') ||
      hasPermission('exams.manage'),
  );
  const canDeletePerm = Boolean(
    user?.isAdmin || hasPermission('questions.delete') || hasPermission('exams.manage'),
  );

  const loadArchive = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('type', typeTab);
    if (search.trim()) params.set('search', search.trim());
    apiRequest(`/api/archive?${params.toString()}`)
      .then((res) =>
        setData({
          retentionDays: res.retentionDays || 14,
          summary: res.summary || { total: 0, fields: 0, subjects: 0, groups: 0, questions: 0, expiredCount: 0 },
          fields: res.fields || [],
          subjects: res.subjects || [],
          groups: res.groups || [],
          questions: res.questions || [],
        }),
      )
      .catch((err) => setError(translateApiError(err, t)))
      .finally(() => setLoading(false));
  }, [typeTab, search, t]);

  useEffect(() => {
    loadArchive();
  }, [loadArchive]);

  const formatDate = (val) => {
    if (!val) return '—';
    return new Date(val).toLocaleString(isRtl ? 'fa-IR' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget || busy) return;
    setRestoreError('');
    setBusy(true);
    try {
      await apiRequest(`/api/archive/${restoreTarget.kind}/${restoreTarget.item.id}/restore`, {
        method: 'POST',
        body: restoreTarget.kind === 'question' ? { targetStatus: restoreStatus } : {},
      });
      setRestoreTarget(null);
      setNotice(`✓ ${t('archive.restored_ok')}`);
      loadArchive();
    } catch (err) {
      setRestoreError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPurge = async () => {
    if (!purgeTarget || busy) return;
    setPurgeError('');
    setBusy(true);
    try {
      await apiRequest(`/api/archive/${purgeTarget.kind}/${purgeTarget.item.id}`, {
        method: 'DELETE',
      });
      setPurgeTarget(null);
      setNotice(`✓ ${t('archive.purged_ok')}`);
      loadArchive();
    } catch (err) {
      setPurgeError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handlePurgeExpired = async () => {
    if (busy) return;
    setPurgeExpiredError('');
    setBusy(true);
    try {
      const res = await apiRequest('/api/archive/purge-expired', { method: 'POST' });
      setShowPurgeExpiredModal(false);
      setNotice(
        `✓ ${t('archive.purge_result', {
          total: res.totalDeleted,
          questions: res.deletedQuestions,
          groups: res.deletedGroups,
          subjects: res.deletedSubjects,
          fields: res.deletedFields,
          skipped: res.skippedQuestions,
        })}`,
      );
      loadArchive();
    } catch (err) {
      setPurgeExpiredError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const renderArchivedCard = (kind, item) => {
    const title =
      kind === 'field'
        ? formatFieldLabel(item, isRtl)
        : kind === 'subject'
          ? isRtl ? item.nameFa : item.nameEn
          : kind === 'group'
            ? isRtl ? item.titleFa : item.titleEn
            : `#${item.id} — ${(isRtl ? item.textFa : item.textEn || item.textFa || '').slice(0, 140)}`;

    const kindLabel =
      kind === 'field'
        ? t('archive.tab_fields')
        : kind === 'subject'
          ? t('archive.tab_subjects')
          : kind === 'group'
            ? t('archive.tab_groups')
            : t('archive.tab_questions');

    const archiverName = item.archivedBy?.fullName || item.archivedBy?.username || 'System';
    const historyLocked = Boolean(item.linkedToHistory);
    const deleteAllowed = canDeletePerm && item.canPhysicalDelete && !historyLocked;

    return (
      <div key={`${kind}-${item.id}`} className="glass-card-subtle p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="glass-badge !bg-amber-500/15 !text-amber-500">{kindLabel}</span>
            {item.isExpired ? (
              <span className="glass-badge !bg-red-500/15 !text-red-500">{t('archive.expired_badge')}</span>
            ) : (
              <span className="glass-badge !bg-sky-500/15 !text-sky-400">
                <Clock className="w-3 h-3" />
                <span>{t('archive.days_left', { count: item.remainingDays })}</span>
              </span>
            )}
            {historyLocked && (
              <span className="glass-badge !bg-slate-500/20 !text-[var(--text-muted)]">
                <Lock className="w-3 h-3" />
                <span>{t('archive.history_locked')}</span>
              </span>
            )}
          </div>

          <div className="font-bold text-sm break-words">{title}</div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <UserIcon className="w-3 h-3 text-[var(--primary)]" />
              <span>
                {t('archive.archived_by')}: {archiverName}
              </span>
            </span>
            <span>
              {t('archive.archived_at')}: {formatDate(item.archivedAt)}
            </span>
            <span>
              {t('archive.purge_at')}: {formatDate(item.purgeAfter)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canRestore && (
            <button
              type="button"
              onClick={() => {
                setRestoreError('');
                setRestoreStatus('PUBLISHED');
                setRestoreTarget({ kind, item, title });
              }}
              className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
              <span>{t('archive.restore')}</span>
            </button>
          )}
          {canDeletePerm && (
            <button
              type="button"
              disabled={!deleteAllowed}
              title={
                historyLocked
                  ? t('archive.history_locked')
                  : !item.canPhysicalDelete
                    ? t('archive.physical_delete_locked', { count: item.remainingDays })
                    : t('archive.physical_delete')
              }
              onClick={() => {
                setPurgeError('');
                setPurgeTarget({ kind, item, title });
              }}
              className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap text-red-500 !border-red-500/35 !bg-red-500/10 hover:!bg-red-500/15"
            >
              {deleteAllowed ? <Trash2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{t('archive.physical_delete')}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <AppShell title={t('archive.title')}>
      {/* Header Banner & Retention Notice */}
      <div className="glass-panel-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Archive className="w-5 h-5 text-amber-500" />
              <span>{t('archive.title')}</span>
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
              {t('archive.subtitle', { days: data.retentionDays })}
            </p>
          </div>
          {canDeletePerm && (
            <button
              type="button"
              onClick={() => {
                setPurgeExpiredError('');
                setShowPurgeExpiredModal(true);
              }}
              className="glass-button !py-2 !px-3.5 text-xs whitespace-nowrap text-red-500 !border-red-500/35 !bg-red-500/10 hover:!bg-red-500/15"
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {t('archive.purge_expired')} ({data.summary.expiredCount})
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
          <div className="glass-card-subtle p-3">
            <div className="text-[11px] text-[var(--text-muted)]">{t('archive.kpi_total')}</div>
            <div className="text-xl font-extrabold text-[var(--primary)]">{data.summary.total}</div>
          </div>
          <div className="glass-card-subtle p-3">
            <div className="text-[11px] text-[var(--text-muted)]">{t('archive.tab_questions')}</div>
            <div className="text-xl font-extrabold">{data.summary.questions}</div>
          </div>
          <div className="glass-card-subtle p-3">
            <div className="text-[11px] text-[var(--text-muted)]">{t('archive.tab_groups')}</div>
            <div className="text-xl font-extrabold">{data.summary.groups}</div>
          </div>
          <div className="glass-card-subtle p-3">
            <div className="text-[11px] text-[var(--text-muted)]">{t('archive.tab_subjects')}</div>
            <div className="text-xl font-extrabold">{data.summary.subjects}</div>
          </div>
          <div className="glass-card-subtle p-3">
            <div className="text-[11px] text-[var(--text-muted)]">{t('archive.tab_fields')}</div>
            <div className="text-xl font-extrabold">{data.summary.fields}</div>
          </div>
          <div className="glass-card-subtle p-3">
            <div className="text-[11px] text-[var(--text-muted)]">{t('archive.kpi_expired')}</div>
            <div className="text-xl font-extrabold text-red-500">{data.summary.expiredCount}</div>
          </div>
        </div>

        {!user?.isAdmin && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-500 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{t('archive.designer_rule_note')}</span>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            ['all', t('archive.tab_all')],
            ['question', t('archive.tab_questions')],
            ['group', t('archive.tab_groups')],
            ['subject', t('archive.tab_subjects')],
            ['field', t('archive.tab_fields')],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTypeTab(key)}
              className={`glass-button !py-1.5 !px-3 text-xs ${typeTab === key ? 'primary' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <input
              type="text"
              className={`glass-input !w-48 sm:!w-64 !py-1.5 text-xs ${search ? '!pe-8' : ''}`}
              placeholder={t('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 -translate-y-1/2 end-2 p-0.5 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                aria-label={t('clear_filter')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {(typeTab !== 'all' || search.trim()) && (
            <button
              type="button"
              onClick={() => {
                setTypeTab('all');
                setSearch('');
              }}
              className="glass-button !py-1.5 !px-2.5 text-xs text-red-500 !border-red-500/35 !bg-red-500/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('clear_filter')}</span>
            </button>
          )}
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

      {/* Archived List */}
      <div className="glass-panel p-4 space-y-2.5">
        {loading ? (
          <div className="py-6 text-sm text-[var(--text-muted)]">{t('loading')}</div>
        ) : data.summary.total === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--text-muted)]">{t('archive.empty')}</div>
        ) : (
          <>
            {data.fields.map((item) => renderArchivedCard('field', item))}
            {data.subjects.map((item) => renderArchivedCard('subject', item))}
            {data.groups.map((item) => renderArchivedCard('group', item))}
            {data.questions.map((item) => renderArchivedCard('question', item))}
          </>
        )}
      </div>

      {/* Restore Modal */}
      <GlassModal
        open={Boolean(restoreTarget)}
        title={t('archive.restore_title')}
        onClose={() => {
          if (!busy) setRestoreTarget(null);
        }}
      >
        <div className="space-y-3">
          {restoreError && (
            <div dir="auto" className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {restoreError}
            </div>
          )}
          <div className="font-bold text-sm">{restoreTarget?.title}</div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{t('archive.restore_desc')}</p>
          {restoreTarget?.kind === 'question' && (
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-muted)]">{t('archive.restore_status')}</label>
              <select
                className="glass-input"
                value={restoreStatus}
                onChange={(e) => setRestoreStatus(e.target.value)}
              >
                <option value="PUBLISHED">{t('questions.status_published')}</option>
                <option value="DRAFT">{t('questions.status_draft')}</option>
              </select>
            </div>
          )}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setRestoreTarget(null)} className="glass-button">
              {t('cancel')}
            </button>
            <button type="button" disabled={busy} onClick={handleConfirmRestore} className="glass-button primary">
              <RotateCcw className="w-4 h-4" />
              <span>{t('archive.restore')}</span>
            </button>
          </div>
        </div>
      </GlassModal>

      {/* Physical Delete Final Warning Modal */}
      <GlassModal
        open={Boolean(purgeTarget)}
        title={t('archive.physical_delete_title')}
        onClose={() => {
          if (!busy) setPurgeTarget(null);
        }}
      >
        <div className="space-y-3">
          {purgeError && (
            <div dir="auto" className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {purgeError}
            </div>
          )}
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{t('archive.physical_delete_desc')}</span>
          </div>
          <div className="font-bold text-sm break-words">{purgeTarget?.title}</div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setPurgeTarget(null)} className="glass-button">
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmPurge}
              className="glass-button !bg-red-600 !text-white !border-red-500 hover:!bg-red-700"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t('archive.confirm_permanent_btn')}</span>
            </button>
          </div>
        </div>
      </GlassModal>

      {/* Purge Expired Confirm Modal */}
      <GlassModal
        open={showPurgeExpiredModal}
        title={t('archive.purge_expired')}
        onClose={() => {
          if (!busy) setShowPurgeExpiredModal(false);
        }}
      >
        <div className="space-y-3">
          {purgeExpiredError && (
            <div dir="auto" className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {purgeExpiredError}
            </div>
          )}
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            {t('archive.purge_expired_confirm')}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowPurgeExpiredModal(false)}
              className="glass-button"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handlePurgeExpired}
              className="glass-button !bg-red-600 !text-white !border-red-500 hover:!bg-red-700"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t('archive.confirm_permanent_btn')}</span>
            </button>
          </div>
        </div>
      </GlassModal>
    </AppShell>
  );
}
