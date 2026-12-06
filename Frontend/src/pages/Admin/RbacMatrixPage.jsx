import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';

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
  const [newRole, setNewRole] = useState({ code: '', nameFa: '', nameEn: '' });
  const [showCreate, setShowCreate] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectRole = useCallback((role) => {
    setSelectedRoleId(role.id);
    setSelectedMenuKeys([...(role.menuKeys || [])]);
    setSelectedPermKeys([...(role.permissionKeys || [])]);
  }, []);

  const loadMatrix = useCallback(() => {
    Promise.all([apiRequest('/api/rbac/roles'), apiRequest('/api/rbac/catalog')])
      .then(([rolesRes, catRes]) => {
        const list = rolesRes.roles || [];
        setRoles(list);
        setPermissions(catRes.permissions || []);
        setMenus(catRes.menus || []);
        const current = list.find((r) => r.id === selectedRoleId) || list[0];
        if (current) selectRole(current);
      })
      .catch((err) => setError(err.message));
  }, [selectedRoleId, selectRole]);

  useEffect(() => {
    loadMatrix();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const activeRole = roles.find((r) => r.id === selectedRoleId);

  const toggleMenu = (key) => {
    setSelectedMenuKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const togglePerm = (key) => {
    setSelectedPermKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSaveMatrix = async () => {
    if (!activeRole) return;
    setError('');
    setNotice('');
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
      loadMatrix();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/rbac/roles', { method: 'POST', body: newRole });
      setNewRole({ code: '', nameFa: '', nameEn: '' });
      setShowCreate(false);
      loadMatrix();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRole = async (id) => {
    setError('');
    try {
      await apiRequest(`/api/rbac/roles/${id}`, { method: 'DELETE' });
      setSelectedRoleId(null);
      loadMatrix();
    } catch (err) {
      setError(err.message);
    }
  };

  const groupedModules = [...new Set(permissions.map((p) => p.module))];

  return (
    <AppShell title={t('rbac.title')}>
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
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
            <button type="button" onClick={() => setShowCreate((s) => !s)} className="glass-button !p-1.5">
              <Plus className="w-4 h-4" />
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
              <button type="submit" className="glass-button primary w-full !py-1.5 text-xs">
                {t('rbac.create_role')}
              </button>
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
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{isRtl ? r.nameFa : r.nameEn}</div>
                  <div className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                    {r.code} ({r.userCount})
                  </div>
                </div>
                {!r.isSystem && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteRole(r.id);
                    }}
                    className="text-red-500 p-1 hover:bg-red-500/10 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Access Matrix (Jaino style: Pages/Menus + Actions tabs) */}
        <div className="lg:col-span-3 glass-panel-elevated p-5 space-y-5">
          {activeRole && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--glass-border-strong)]">
                <div>
                  <h2 className="font-extrabold text-lg flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[var(--primary)]" />
                    <span>{isRtl ? activeRole.nameFa : activeRole.nameEn}</span>
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {isRtl ? activeRole.descriptionFa : activeRole.descriptionEn}
                  </p>
                </div>

                <button type="button" onClick={handleSaveMatrix} className="glass-button primary">
                  <Save className="w-4 h-4" />
                  <span>{t('rbac.save_matrix')}</span>
                </button>
              </div>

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

              {tab === 'menus' ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {menus.map((m) => {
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
              ) : (
                <div className="space-y-4">
                  {groupedModules.map((mod) => (
                    <div key={mod} className="glass-card-subtle p-4 space-y-3">
                      <div className="font-bold text-xs uppercase tracking-wider text-[var(--primary)]" dir="ltr">
                        {mod}
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {permissions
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
                                <input type="checkbox" checked={checked} readOnly className="mt-1 accent-[var(--primary)]" />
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
    </AppShell>
  );
}
