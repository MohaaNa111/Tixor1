import { useState } from 'react';
import { Download, Copy, Save } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { PublicConfig, SessionState } from '../../types/index.ts';

interface SettingsViewProps {
  session: SessionState;
  config: PublicConfig | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onUpdated: () => void;
}

export function SettingsView({ session, config, theme, onToggleTheme, onUpdated }: SettingsViewProps) {
  const { notify } = useToast();
  const [language, setLanguage] = useState<'en' | 'ar'>(session.user.language);
  const [prefs, setPrefs] = useState(session.user.notificationPrefs);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ language, theme, notificationPrefs: prefs }),
      });
      notify('Settings saved.', 'success');
      onUpdated();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure appearance, language, notification preferences, and workspace data backups.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-5 text-xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="font-semibold text-sm text-slate-900 dark:text-white">Color Theme</div>
            <div className="text-slate-500">Switch between deep navy dark mode and clean daylight mode.</div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
          >
            {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>

        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="font-semibold text-sm text-slate-900 dark:text-white">Default Language</div>
            <div className="text-slate-500">Used for AI prompts and ticket panel defaults.</div>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'ar')}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
          >
            <option value="en">English</option>
            <option value="ar">العربية (Arabic)</option>
          </select>
        </div>

        <div className="space-y-2.5">
          <div className="font-semibold text-sm text-slate-900 dark:text-white">Notification Channels</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {Object.entries(prefs).map(([key, val]) => (
              <label key={key} className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer capitalize">
                <input
                  type="checkbox"
                  checked={val}
                  onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                />
                {key}
              </label>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </div>

      {/* Workspace Backup & OAuth Callback */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 text-xs">
        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white">Backup & Discord OAuth Redirect</div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/api/user/backup"
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Download JSON Backup
          </a>
        </div>
        {config?.redirectUri && (
          <div className="pt-2">
            <div className="text-slate-500 mb-1">Discord OAuth2 Callback URL (Register in Discord Developer Portal)</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090F20] font-mono break-all">
                {config.redirectUri}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(config.redirectUri);
                  notify('Redirect URI copied.', 'success');
                }}
                className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Copy URI"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
