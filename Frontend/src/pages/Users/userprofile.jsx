import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, ShieldCheck, UserCog } from 'lucide-react';
import AppShell from '../../components/layout/AppShell';
import PrivacyNoticeModal from '../../components/common/PrivacyNoticeModal';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/themecontext';
import { apiRequest } from '../../services/api';

export default function UserProfilePage() {
  const { t } = useTranslation();
  const { user, updateProfile, changePassword } = useAuth();
  const { isRtl } = useTheme();

  const [fields, setFields] = useState([]);
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [preferredLang, setPreferredLang] = useState(user?.preferredLang || 'fa');
  const [fieldId, setFieldId] = useState(user?.fieldId ? String(user.fieldId) : '');
  const [specialty, setSpecialty] = useState(user?.specialty || '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    apiRequest('/api/exams/taxonomy')
      .then((res) => setFields(res.fields || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName || '');
    setUsername(user.username || '');
    setPreferredLang(user.preferredLang || 'fa');
    setFieldId(user.fieldId ? String(user.fieldId) : '');
    setSpecialty(user.specialty || '');
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await updateProfile({
        fullName,
        username,
        preferredLang,
        fieldId: fieldId ? Number(fieldId) : null,
        specialty: specialty.trim() || null,
      });
      setMessage('✓ ' + t('save'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (newPassword !== confirmPassword) {
      setError(t('auth.password_mismatch'));
      return;
    }
    setBusy(true);
    try {
      await changePassword({ currentPassword: currentPassword || undefined, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('✓ ' + t('auth.reset_success'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title={t('profile.title')}>
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 text-sm">{error}</div>
      )}
      {message && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-sm">
          {message}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <form onSubmit={handleSaveProfile} className="glass-panel p-5 sm:p-6 space-y-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <UserCog className="w-4 h-4 text-[var(--primary)]" />
            <span>{t('profile.update_info')}</span>
          </h2>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('auth.full_name')}</label>
            <input
              type="text"
              className="glass-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('auth.username')}</label>
            <input
              type="text"
              dir="ltr"
              className="glass-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('auth.email')}</label>
            <input type="email" dir="ltr" className="glass-input opacity-70" value={user?.email || ''} disabled />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('profile.field_label')}</label>
            <select
              className="glass-input"
              value={fieldId}
              onChange={(e) => setFieldId(e.target.value)}
            >
              <option value="">{user?.isAdmin ? t('profile.all_fields') : '—'}</option>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {isRtl ? f.nameFa : f.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('profile.specialty_label')}</label>
            <input
              type="text"
              className="glass-input"
              placeholder={t('profile.specialty_placeholder')}
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('language')}</label>
            <select
              className="glass-input"
              value={preferredLang}
              onChange={(e) => setPreferredLang(e.target.value)}
            >
              <option value="fa">{t('persian')}</option>
              <option value="en">{t('english')}</option>
            </select>
          </div>

          <button type="submit" disabled={busy} className="glass-button primary">
            {t('save')}
          </button>
        </form>

        <form onSubmit={handlePasswordChange} className="glass-panel p-5 sm:p-6 space-y-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--primary)]" />
            <span>{t('profile.change_password')}</span>
          </h2>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('auth.current_password')}</label>
            <input
              type="password"
              className="glass-input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('auth.new_password')}</label>
            <input
              type="password"
              className="glass-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[var(--text-muted)]">{t('auth.confirm_password')}</label>
            <input
              type="password"
              className="glass-input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>

          <button type="submit" disabled={busy} className="glass-button primary">
            {t('profile.change_password')}
          </button>
        </form>
      </div>

      <div className="glass-panel p-5 sm:p-6 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
          <span>{t('profile.my_roles')}</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          {user?.roles?.map((r) => (
            <span key={r.id} className="glass-badge">
              {isRtl ? r.nameFa : r.nameEn} ({r.code})
            </span>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-2">
          {user?.permissions?.map((perm) => (
            <code
              key={perm}
              dir="ltr"
              className="text-[11px] px-2 py-0.5 rounded-md bg-slate-500/15 border border-[var(--glass-border-strong)]"
            >
              {perm}
            </code>
          ))}
        </div>
      </div>

      <div className="glass-panel p-5 sm:p-6 space-y-3 border border-sky-500/25">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-base flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            <span>{t('privacy.modal_title')}</span>
          </h2>
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="glass-button !py-1.5 !px-3 text-xs"
          >
            {t('privacy.view_details')}
          </button>
        </div>
        <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
          {t('privacy.candidate_short_notice')}
        </p>
      </div>
      <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </AppShell>
  );
}
