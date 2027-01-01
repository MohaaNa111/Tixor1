import { useState } from 'react';
import { Save, Crown } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { SessionState } from '../../types/index.ts';

interface ProfileViewProps {
  session: SessionState;
  onUpdated: () => void;
}

export function ProfileView({ session, onUpdated }: ProfileViewProps) {
  const { notify } = useToast();
  const [bio, setBio] = useState(session.user.bio || '');
  const [visibility, setVisibility] = useState<'public' | 'private'>(session.user.profileVisibility);
  const [language, setLanguage] = useState<'en' | 'ar'>(session.user.language);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ bio, profileVisibility: visibility, language }),
      });
      notify('Profile updated.', 'success');
      onUpdated();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-hidden">
        <div
          className="h-32 bg-gradient-to-r from-[#0B1228] via-indigo-900/60 to-purple-900/50"
          style={session.user.banner ? { backgroundImage: `url(${session.user.banner})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
        />
        <div className="px-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 -mt-10">
            {session.user.avatar ? (
              <img
                src={session.user.avatar}
                alt={session.user.username}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-full border-4 border-white dark:border-[#0E1528] object-cover shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-full border-4 border-white dark:border-[#0E1528] bg-indigo-600 text-white text-2xl font-bold flex items-center justify-center shrink-0">
                {session.user.username.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1 pb-1">
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {session.user.globalName || session.user.username}
                {session.entitlements.hasPremium && <Crown className="w-4 h-4 text-amber-400" />}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                @{session.user.username} · ID {session.user.id} · {session.entitlements.planName}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div>
              <div className="text-slate-500">{session.economySettings.currencySymbol} Balance</div>
              <div className="mt-1 font-mono tabular-nums font-bold text-base text-slate-900 dark:text-white">{session.wallet.balance.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-slate-500">Daily Claims</div>
              <div className="mt-1 font-mono tabular-nums font-bold text-base text-slate-900 dark:text-white">{session.wallet.totalDailyClaims}</div>
            </div>
            <div>
              <div className="text-slate-500">Discord Account</div>
              <div className="mt-1 font-mono text-slate-700 dark:text-slate-300">{session.user.accountCreatedAt.slice(0, 10)}</div>
            </div>
            <div>
              <div className="text-slate-500">Joined Tixora</div>
              <div className="mt-1 font-mono text-slate-700 dark:text-slate-300">{session.user.joinedAt.slice(0, 10)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 text-xs">
        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white">Edit Profile Preferences</div>
        <div>
          <label className="block text-slate-600 dark:text-slate-300 mb-1">Bio (max 240 chars)</label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={240}
            rows={3}
            placeholder="Tell your community about yourself..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-600 dark:text-slate-300 mb-1">Profile Visibility</label>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'private')} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]">
              <option value="public">Public (visible in lookup & /profile)</option>
              <option value="private">Private</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-300 mb-1">Preferred Language</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'ar')} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]">
              <option value="en">English</option>
              <option value="ar">العربية (Arabic)</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </div>
    </div>
  );
}
