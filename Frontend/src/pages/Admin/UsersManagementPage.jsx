import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GraduationCap, RotateCcw, Save, Search, X } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import GlassModal from '../../components/common/GlassModal';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';

export default function UsersManagementPage() {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  const { isRtl } = useTheme();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [fields, setFields] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [editingUser, setEditingUser] = useState(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [selectedFieldId, setSelectedFieldId] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('');
  const [modalError, setModalError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canAssignRoles = hasPermission('users.roles_assign');
  const canManageStatus = hasPermission('users.manage_status');

  const loadUsers = useCallback(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (roleFilter) params.set('role', roleFilter);
    apiRequest(`/api/rbac/users?${params.toString()}`)
      .then((res) => setUsers(res.users || []))
      .catch((err) => setError(translateApiError(err, t)));
  }, [search, roleFilter, t]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    apiRequest('/api/exams/taxonomy')
      .then((res) => setFields(res.fields || []))
      .catch(() => {});
    if (canAssignRoles) {
      apiRequest('/api/rbac/roles')
        .then((res) => setRoles(res.roles || []))
        .catch(() => {});
    }
  }, [canAssignRoles]);

  const handleStatusChange = async (userId, status) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/rbac/users/${userId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      setNotice('✓ ' + t(`rbac.user_status_${status}`, { defaultValue: status }));
      loadUsers();
    } catch (err) {
      setError(translateApiError(err, t));
    }
  };

  const openEditor = (u) => {
    setModalError('');
    setEditingUser(u);
    setSelectedRoleIds((u.roles || []).map((r) => r.id));
    setSelectedFieldId(u.fieldId ? String(u.fieldId) : '');
    setSelectedSpecialty(u.specialty || '');
  };

  const handleSaveUser = async () => {
    if (!editingUser || busy) return;
    setModalError('');
    if (canAssignRoles && selectedRoleIds.length === 0) {
      setModalError(t('rbac.min_one_role'));
      return;
    }
    setBusy(true);
    try {
      const tasks = [];
      if (canAssignRoles) {
        tasks.push(
          apiRequest(`/api/rbac/users/${editingUser.id}/roles`, {
            method: 'PUT',
            body: { roleIds: selectedRoleIds },
          }),
        );
      }
      if (canManageStatus) {
        tasks.push(
          apiRequest(`/api/rbac/users/${editingUser.id}/field`, {
            method: 'PATCH',
            body: {
              fieldId: selectedFieldId ? Number(selectedFieldId) : null,
              specialty: selectedSpecialty.trim() || null,
            },
          }),
        );
      }
      await Promise.all(tasks);
      setEditingUser(null);
      setNotice('✓ ' + t('save'));
      loadUsers();
    } catch (err) {
      setModalError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const hasFilters = Boolean(search.trim() || roleFilter);
  const clearFilters = () => {
    setSearch('');
    setRoleFilter('');
  };

  return (
    <AppShell title={t('rbac.users_title')}>
      <div className="glass-panel p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--text-soft)]" />
          <input
            className={`glass-input !ps-10 ${search ? '!pe-9' : ''}`}
            placeholder={t('search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('clear_filter')}
              className="absolute top-1/2 -translate-y-1/2 end-2.5 p-0.5 rounded-md text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {roles.length > 0 && (
          <select
            className="glass-input !w-auto"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="">{t('rbac.all_roles')}</option>
            {roles.map((r) => (
              <option key={r.id} value={r.code}>
                {isRtl ? r.nameFa : r.nameEn}
              </option>
            ))}
          </select>
        )}

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="glass-button !py-2 !px-3 text-xs whitespace-nowrap !border-red-500/35 !text-red-500 !bg-red-500/10 hover:!bg-red-500/15"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('clear_filters')}</span>
          </button>
        )}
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

      <div className="glass-panel p-4 space-y-2.5">
        {users.length === 0 ? (
          <div className="py-6 flex flex-col items-center gap-3 text-sm text-[var(--text-muted)]">
            <span>{t('no_data')}</span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap !border-red-500/35 !text-red-500 !bg-red-500/10"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('clear_filters')}</span>
              </button>
            )}
          </div>
        ) : (
          users.map((u) => (
            <div
              key={u.id}
              className="glass-card-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="font-bold text-sm">
                  {u.fullName || u.username}{' '}
                  <span className="text-xs font-normal text-[var(--text-muted)]" dir="ltr">
                    @{u.username} • {u.email}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {u.roles?.map((r) => (
                    <span key={r.id} className="glass-badge text-[11px]">
                      {isRtl ? r.nameFa : r.nameEn}
                    </span>
                  ))}
                  {u.field && (
                    <span className="glass-badge !bg-sky-500/15 !text-sky-400 text-[11px]">
                      <GraduationCap className="w-3 h-3" />
                      {isRtl ? u.field.nameFa : u.field.nameEn}
                      {u.specialty ? ` • ${u.specialty}` : ''}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canManageStatus ? (
                  <select
                    className="glass-input !w-auto !py-1.5 text-xs"
                    value={u.status}
                    onChange={(e) => handleStatusChange(u.id, e.target.value)}
                  >
                    <option value="ACTIVE">{t('rbac.user_status_ACTIVE')}</option>
                    <option value="SUSPENDED">{t('rbac.user_status_SUSPENDED')}</option>
                    <option value="LOCKED">{t('rbac.user_status_LOCKED')}</option>
                  </select>
                ) : (
                  <span className="glass-badge">
                    {t(`rbac.user_status_${u.status}`, { defaultValue: u.status })}
                  </span>
                )}

                {(canAssignRoles || canManageStatus) && (
                  <button type="button" onClick={() => openEditor(u)} className="glass-button !py-1.5 text-xs">
                    {t('edit')}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <GlassModal
        open={Boolean(editingUser)}
        title={editingUser ? `${editingUser.fullName || editingUser.username}` : ''}
        onClose={() => {
          if (!busy) setEditingUser(null);
        }}
      >
        <div className="space-y-4">
          {modalError && (
            <div dir="auto" className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-xs">
              {modalError}
            </div>
          )}

          {editingUser && (
            <div className="text-xs text-[var(--text-muted)]" dir="ltr">
              @{editingUser.username} • {editingUser.email}
            </div>
          )}

          {canAssignRoles && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-muted)]">{t('rbac.assign_roles')}</div>
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => {
                  const active = selectedRoleIds.includes(r.id);
                  return (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() =>
                        setSelectedRoleIds((prev) =>
                          prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                        )
                      }
                      className={`glass-button !py-1.5 text-xs ${active ? 'primary' : ''}`}
                    >
                      {isRtl ? r.nameFa : r.nameEn}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {canManageStatus && (
            <div className="space-y-2.5">
              <select
                className="glass-input"
                value={selectedFieldId}
                onChange={(e) => setSelectedFieldId(e.target.value)}
              >
                <option value="">{t('profile.all_fields')}</option>
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {isRtl ? f.nameFa : f.nameEn}
                  </option>
                ))}
              </select>
              <input
                className="glass-input"
                placeholder={t('profile.specialty_placeholder')}
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setEditingUser(null)} className="glass-button">
              {t('cancel')}
            </button>
            <button type="button" disabled={busy} onClick={handleSaveUser} className="glass-button primary">
              <Save className="w-4 h-4" />
              <span>{t('save')}</span>
            </button>
          </div>
        </div>
      </GlassModal>
    </AppShell>
  );
}
