import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, Plus, RotateCcw, Save, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import GlassModal from '../../components/common/GlassModal';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';
import { translateApiError } from '../../utils/errorMessages';

export default function RbacMatrixPage() {
  const { t } = useTranslation();
  const { isRtl } = useTheme();

  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [menus, setMenus] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [selectedMenuKeys, setSelectedMenuKeys] = useState([]);
  const [selectedPermKeys, setSelectedPermKeys] = useState([]);
  const [tab, setTab] = useState('menus');
  const [filterText, setFilterText] = useState('');
  const [newRole, setNewRole] = useState({ code: '', nameFa: '', nameEn: '' });
  const [showCreate, setShowCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectRole = useCallback((role) => {
    setSelectedRoleId(role.id);
    setSelectedMenuKeys([...(role.menuKeys || [])]);
    setSelectedPermKeys([...(role.permissionKeys || [])]);
  }, []);

  const loadMatrix = useCallback(
    (preferredRoleId = null) =>
      Promise.all([apiRequest('/api/rbac/roles'), apiRequest('/api/rbac/catalog')])
        .then(([rolesRes, catRes]) => {
          const list = rolesRes.roles || [];
          setRoles(list);
          setPermissions(catRes.permissions || []);
          setMenus(catRes.menus || []);
          const targetId = preferredRoleId === 'FIRST' ? null : preferredRoleId;
          const current =
            (targetId && list.find((r) => r.id === targetId)) ||
            list[0] ||
            null;
          if (current) selectRole(current);
          else setSelectedRoleId(null);
        })
        .catch((err) => setError(translateApiError(err, t))),
    [selectRole, t],
  );

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  const activeRole = roles.find((r) => r.id === selectedRoleId);

  const toggleMenu = (key) => {
    setSelectedMenuKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const togglePerm = (key) => {
    setSelectedPermKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSaveMatrix = async () => {
    if (!activeRole || busy) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await Promise.all([
        apiRequest(`/api/rbac/roles/${activeRole.id}/menus`, {
          method: 'PUT',
          body: { menuKeys: selectedMenuKeys },
        }),
        apiRequest(`/api/rbac/roles/${activeRole.id}/permissions`, {
          method: 'PUT',
          body: { permissionKeys: selectedPermKeys },
        }),
      ]);
      setNotice('✓ ' + t('rbac.save_matrix'));
      await loadMatrix(activeRole.id);
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest('/api/rbac/roles', { method: 'POST', body: newRole });
      setNewRole({ code: '', nameFa: '', nameEn: '' });
      setShowCreate(false);
      setNotice('✓ ' + t('rbac.create_role'));
      await loadMatrix(res.role?.id || 'FIRST');
    } catch (err) {
      setError(translateApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteRole = async () => {
    if (!deleteTarget || busy) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await apiRequest(`/api/rbac/roles/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      setNotice('✓ ' + t('delete'));
      await loadMatrix('FIRST');
    } catch (err) {
      setError(translateApiError(err, t));
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const needle = filterText.trim().toLowerCase();
  const visibleMenus = needle
    ? menus.filter(
        (m) =>
          m.labelFa.toLowerCase().includes(needle) ||
          m.labelEn.toLowerCase().includes(needle) ||
          m.key.toLowerCase().includes(needle),
      )
    : menus;

  const visiblePermissions = needle
    ? permissions.filter(
        (p) =>
          p.labelFa.toLowerCase().includes(needle) ||
          p.labelEn.toLowerCase().includes(needle) ||
          p.key.toLowerCase().includes(needle) ||
          p.module.toLowerCase().includes(needle),
      )
    : permissions;

  const groupedModules = [...new Set(visiblePermissions.map((p) => p.module))];

  return (
    <AppShell title={t('rbac.title')}>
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

      <div className="grid lg:grid-cols-4 gap-4">
        {/* Roles List */}
        <div className="glass-panel p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-sm">{t('rbac.roles_list')}</h2>
            <button
              type="button"
              onClick={() => setShowCreate((s) => !s)}
              className="glass-button !p-1.5"
              title={t('rbac.create_role')}
            >
              <Plus className="w-4 h-4 text-[var(--primary)]" />
            </button>
          </div>

          {showCreate && (
            <form onSubmit={handleCreateRole} className="glass-card-subtle p-3 space-y-2">
              <input
                dir="ltr"
                className="glass-input !py-1.5 text-xs"
                placeholder="CODE_NAME"
                value={newRole.code}
                onChange={(e) => setNewRole({ ...newRole, code: e.target.value.toUpperCase() })}
                required
              />
              <input
                className="glass-input !py-1.5 text-xs"
                placeholder="نام فارسی نقش"
                value={newRole.nameFa}
                onChange={(e) => setNewRole({ ...newRole, nameFa: e.target.value })}
                required
              />
              <input
                dir="ltr"
                className="glass-input !py-1.5 text-xs"
                placeholder="English Role Name"
                value={newRole.nameEn}
                onChange={(e) => setNewRole({ ...newRole, nameEn: e.target.value })}
                required
              />
              <div className="flex gap-1.5">
                <button type="submit" disabled={busy} className="glass-button primary flex-1 !py-1.5 text-xs">
                  {t('rbac.create_role')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="glass-button !py-1.5 !px-2.5 text-xs"
                >
                  {t('cancel')}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {roles.map((r) => (
              <div
                key={r.id}
                onClick={() => selectRole(r)}
                className={`glass-card-subtle p-3 cursor-pointer flex items-center justify-between gap-2 ${
                  selectedRoleId === r.id ? 'ring-2 ring-[var(--primary)] bg-[var(--primary-soft)]' : ''
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-sm truncate flex items-center gap-1.5">
                    <span className="truncate">{isRtl ? r.nameFa : r.nameEn}</span>
                    {r.isSystem && <Lock className="w-3 h-3 text-[var(--text-soft)] shrink-0" />}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                    {r.code} ({r.userCount})
                  </div>
                </div>
                {!r.isSystem && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(r);
                    }}
                    className="text-red-500 p-1.5 hover:bg-red-500/10 rounded-lg cursor-pointer"
                    title={t('delete')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Access Matrix */}
        <div className="lg:col-span-3 glass-panel-elevated p-5 space-y-5">
          {activeRole && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--glass-border-strong)]">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-extrabold text-lg flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[var(--primary)]" />
                      <span>{isRtl ? activeRole.nameFa : activeRole.nameEn}</span>
                    </h2>
                    {activeRole.isSystem && (
                      <span className="glass-badge text-[10px] !bg-sky-500/15 !text-sky-400">
                        <Lock className="w-3 h-3" />
                        <span>{t('rbac.system_role')}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {isRtl ? activeRole.descriptionFa : activeRole.descriptionEn}
                  </p>
                </div>

                <button type="button" disabled={busy} onClick={handleSaveMatrix} className="glass-button primary">
                  <Save className="w-4 h-4" />
                  <span>{t('rbac.save_matrix')}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('menus')}
                    className={`glass-button !py-2 text-xs sm:text-sm ${tab === 'menus' ? 'primary' : ''}`}
                  >
                    {t('rbac.tab_menus')} ({selectedMenuKeys.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('actions')}
                    className={`glass-button !py-2 text-xs sm:text-sm ${tab === 'actions' ? 'primary' : ''}`}
                  >
                    {t('rbac.tab_actions')} ({selectedPermKeys.length})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 text-[var(--text-soft)]" />
                    <input
                      type="text"
                      className={`glass-input !py-1.5 !ps-8 !w-48 sm:!w-60 text-xs ${filterText ? '!pe-7' : ''}`}
                      placeholder={t('rbac.search_permissions')}
                      value={filterText}
                      onChange={(e) => setFilterText(e.target.value)}
                    />
                    {filterText && (
                      <button
                        type="button"
                        onClick={() => setFilterText('')}
                        className="absolute top-1/2 -translate-y-1/2 end-2 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        aria-label={t('clear_filter')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {filterText && (
                    <button
                      type="button"
                      onClick={() => setFilterText('')}
                      className="glass-button !py-1.5 !px-2.5 text-xs text-red-500 !border-red-500/35 !bg-red-500/10"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {tab === 'menus' ? (
                visibleMenus.length === 0 ? (
                  <div className="py-6 text-center text-sm text-[var(--text-muted)]">{t('no_data')}</div>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {visibleMenus.map((m) => {
                      const checked = selectedMenuKeys.includes(m.key);
                      return (
                        <button
                          type="button"
                          key={m.key}
                          onClick={() => toggleMenu(m.key)}
                          className={`glass-card-subtle p-3.5 flex items-center justify-between gap-2 text-start cursor-pointer ${
                            checked ? 'ring-2 ring-[var(--primary)] bg-[var(--primary-soft)]' : ''
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-sm">{isRtl ? m.labelFa : m.labelEn}</div>
                            <div className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                              {m.route}
                            </div>
                          </div>
                          <input type="checkbox" checked={checked} readOnly className="accent-[var(--primary)]" />
                        </button>
                      );
                    })}
                  </div>
                )
              ) : groupedModules.length === 0 ? (
                <div className="py-6 text-center text-sm text-[var(--text-muted)]">{t('no_data')}</div>
              ) : (
                <div className="space-y-4">
                  {groupedModules.map((mod) => (
                    <div key={mod} className="glass-card-subtle p-4 space-y-3">
                      <div className="font-bold text-xs uppercase tracking-wider text-[var(--primary)]" dir="ltr">
                        {mod}
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {visiblePermissions
                          .filter((p) => p.module === mod)
                          .map((perm) => {
                            const checked = selectedPermKeys.includes(perm.key);
                            return (
                              <button
                                type="button"
                                key={perm.key}
                                onClick={() => togglePerm(perm.key)}
                                className={`p-3 rounded-xl border text-start flex items-start justify-between gap-2 cursor-pointer transition-all ${
                                  checked
                                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                                    : 'border-[var(--glass-border-strong)] bg-slate-500/5'
                                }`}
                              >
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-xs sm:text-sm">
                                    {isRtl ? perm.labelFa : perm.labelEn}
                                  </div>
                                  <div className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                                    {perm.key} • Risk L{perm.riskLevel}
                                  </div>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  readOnly
                                  className="mt-1 accent-[var(--primary)]"
                                />
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <GlassModal
        open={Boolean(deleteTarget)}
        title={t('delete')}
        onClose={() => {
          if (!busy) setDeleteTarget(null);
        }}
      >
        <p className="text-sm text-[var(--text-muted)]">
          {t('rbac.confirm_delete_role', {
            name: deleteTarget ? (isRtl ? deleteTarget.nameFa : deleteTarget.nameEn) : '',
          })}
        </p>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button type="button" disabled={busy} onClick={() => setDeleteTarget(null)} className="glass-button">
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirmDeleteRole}
            className="glass-button !bg-red-600 !text-white !border-red-500 hover:!bg-red-700"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t('delete')}</span>
          </button>
        </div>
      </GlassModal>
    </AppShell>
  );
}
