import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Clock, EyeOff, ShieldCheck } from 'lucide-react';
import GlassModal from './GlassModal';

export default function PrivacyNoticeModal({ open, onClose }) {
  const { t } = useTranslation();

  const items = [
    { icon: CheckCircle2, color: 'text-emerald-400', title: t('privacy.what_logged_title'), body: t('privacy.what_logged_body') },
    { icon: EyeOff, color: 'text-sky-400', title: t('privacy.what_not_logged_title'), body: t('privacy.what_not_logged_body') },
    { icon: Clock, color: 'text-amber-400', title: t('privacy.retention_title'), body: t('privacy.retention_body') },
    { icon: ShieldCheck, color: 'text-[var(--primary)]', title: t('privacy.access_title'), body: t('privacy.access_body') },
  ];

  return (
    <GlassModal open={open} title={t('privacy.modal_title')} onClose={onClose} maxWidthClass="max-w-xl">
      <div className="space-y-3">
        <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">{t('privacy.intro')}</p>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="glass-card-subtle p-3.5 flex items-start gap-3">
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${item.color}`} />
              <div className="space-y-0.5 text-xs sm:text-sm">
                <div className="font-bold">{item.title}</div>
                <p className="text-[var(--text-muted)] leading-relaxed text-xs">{item.body}</p>
              </div>
            </div>
          );
        })}
        <div className="flex justify-end pt-1">
          <button type="button" onClick={onClose} className="glass-button primary !py-1.5 !px-4 text-xs">
            {t('privacy.understood')}
          </button>
        </div>
      </div>
    </GlassModal>
  );
}
