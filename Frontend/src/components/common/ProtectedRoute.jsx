import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Link, useNavigate } from '../../lib/router';

export default function ProtectedRoute({ requiredPermissions = [], requiredMenu = null, children }) {
  const { t } = useTranslation();
  const { isLoading, isLoggedIn, hasAnyPermission, hasMenu } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && !isLoggedIn) {
      navigate('/login');
    }
  }, [isLoading, isLoggedIn, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel px-8 py-6 text-sm font-medium">{t('loading')}</div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return null;
  }

  const missingPerm = requiredPermissions.length > 0 && !hasAnyPermission(...requiredPermissions);
  const missingMenu = Boolean(requiredMenu && !hasMenu(requiredMenu));

  if (missingPerm || missingMenu) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel max-w-md w-full p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold">403 — Forbidden</h2>
          <p className="text-sm text-[var(--text-muted)]">
            {t('rbac.title')}
          </p>
          <Link to="/dashboard" className="glass-button primary inline-flex">
            {t('menu.dashboard')}
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
