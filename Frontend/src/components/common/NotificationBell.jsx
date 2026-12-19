import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCheck } from 'lucide-react';
import { useTheme } from '../../context/themecontext';
import { useNavigate } from '../../lib/router';
import { apiRequest } from '../../services/api';

export function emitNotificationsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('porsino:notifications-updated'));
  }
}

export default function NotificationBell() {
  const { t } = useTranslation();
  const { isRtl } = useTheme();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef(null);

  const loadNotifications = useCallback(() => {
    apiRequest('/api/notifications?limit=20')
      .then((res) => {
        setItems(res.items || []);
        setUnreadCount(Number(res.unreadCount || 0));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadNotifications();
    const handler = () => loadNotifications();
    window.addEventListener('porsino:notifications-updated', handler);
    return () => window.removeEventListener('porsino:notifications-updated', handler);
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const handleMarkRead = async (item) => {
    if (!item.isRead) {
      await apiRequest(`/api/notifications/${item.id}/read`, { method: 'PATCH' }).catch(() => {});
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, isRead: true } : x)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
    if (item.link) {
      setOpen(false);
      navigate(item.link);
    }
  };

  const handleMarkAll = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'PATCH' }).catch(() => {});
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    setUnreadCount(0);
  };

  return (
    <div className="sm:relative z-50" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((s) => !s);
          if (!open) loadNotifications();
        }}
        className="glass-button !py-1.5 !px-2.5 relative"
        aria-label={t('notifications.title')}
        aria-expanded={open}
      >
        <Bell className="w-4 h-4 text-[var(--primary)]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow animate-pulse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute top-full end-0 start-0 sm:start-auto mt-2.5 sm:w-96 glass-popover p-3.5 z-[60] space-y-2.5 animate-popover">
          <div className="flex items-center justify-between gap-2 px-1 pb-2 border-b border-[var(--glass-border-strong)]">
            <span className="font-bold text-sm">{t('notifications.title')}</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="text-[11px] font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{t('notifications.mark_all_read')}</span>
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pe-1">
            {items.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                {t('notifications.empty')}
              </div>
            ) : (
              items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => handleMarkRead(item)}
                  className={`w-full text-start p-3 rounded-xl border transition-all cursor-pointer space-y-1 ${
                    item.isRead
                      ? 'border-[var(--glass-border-strong)] bg-slate-500/5 hover:bg-slate-500/10 opacity-80'
                      : 'border-[var(--primary)]/45 bg-[var(--primary-soft)] hover:brightness-105'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs">{isRtl ? item.titleFa : item.titleEn}</span>
                    {!item.isRead && <span className="w-2 h-2 rounded-full bg-[var(--primary)] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    {isRtl ? item.bodyFa : item.bodyEn}
                  </p>
                  <div className="text-[10px] text-[var(--text-soft)]" dir="ltr">
                    {new Date(item.createdAt).toLocaleString(isRtl ? 'fa-IR' : 'en-US')}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
