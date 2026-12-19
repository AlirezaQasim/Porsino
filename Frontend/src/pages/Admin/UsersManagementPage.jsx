import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GraduationCap, RotateCcw, Save, Search, X } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';

export default function UsersManagementPage() {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  const { isRtl } = useTheme();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [fields, setFields] = useState([]);
  const [search, setSearch] = useState('');
  const [editingUser, setEditingUser] = useState(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [selectedFieldId, setSelectedFieldId] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canAssignRoles = hasPermission('users.roles_assign');
  const canManageStatus = hasPermission('users.manage_status');

  const loadUsers = useCallback(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    apiRequest(`/api/rbac/users?${params.toString()}`)
      .then((res) => setUsers(res.users || []))
      .catch((err) => setError(err.message));
  }, [search]);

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
      setNotice('✓ ' + t('status'));
      loadUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  const openEditor = (u) => {
    setEditingUser(u);
    setSelectedRoleIds((u.roles || []).map((r) => r.id));
    setSelectedFieldId(u.fieldId ? String(u.fieldId) : '');
    setSelectedSpecialty(u.specialty || '');
  };

  const handleSaveUser = async () => {
    if (!editingUser) return;
    setError('');
    setNotice('');
    try {
      const tasks = [];
      if (canAssignRoles && selectedRoleIds.length > 0) {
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
      setError(err.message);
    }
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
        {search.trim() && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="glass-button !py-2 !px-3 text-xs whitespace-nowrap !border-red-500/35 !text-red-500 !bg-red-500/10 hover:!bg-red-500/15"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('clear_filter')}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {notice}
        </div>
      )}

      {editingUser && (
        <div className="glass-panel-elevated p-5 space-y-4">
          <div className="font-bold text-sm">
            {editingUser.fullName || editingUser.username} ({editingUser.email})
          </div>

          {canAssignRoles && (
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
          )}

          {canManageStatus && (
            <div className="grid sm:grid-cols-2 gap-3 max-w-xl">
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

          <div className="flex gap-2">
            <button type="button" onClick={handleSaveUser} className="glass-button primary">
              <Save className="w-4 h-4" />
              <span>{t('save')}</span>
            </button>
            <button type="button" onClick={() => setEditingUser(null)} className="glass-button">
              {t('cancel')}
            </button>
          </div>
        </div>
      )}

      <div className="glass-panel p-4 space-y-2.5">
        {users.length === 0 ? (
          <div className="py-6 flex flex-col items-center gap-3 text-sm text-[var(--text-muted)]">
            <span>{t('no_data')}</span>
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="glass-button !py-1.5 !px-3 text-xs whitespace-nowrap !border-red-500/35 !text-red-500 !bg-red-500/10"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('clear_filter')}</span>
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
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                    <option value="LOCKED">LOCKED</option>
                  </select>
                ) : (
                  <span className="glass-badge">{u.status}</span>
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
    </AppShell>
  );
}
