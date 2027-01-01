import { useEffect, useState, type FormEvent } from 'react';
import { Server, Plus, Save, Crown, ExternalLink, LayoutTemplate, Ticket, Users, Sparkles, Workflow } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { DashboardRoute, PublicConfig } from '../../types/index.ts';

interface ServerItem {
  id: string;
  name: string;
  icon: string | null;
  memberCount: number;
  logChannelId: string;
  ticketCategoryId: string;
  welcomeMessage: string;
  aiAutoAssist: boolean;
  aiSystemPrompt: string;
  inactivityCloseHours: number;
  hasServerPremium?: boolean;
  serverPremiumExpiresAt?: string | null;
  ticketCount?: number;
  panelCount?: number;
  staffCount?: number;
}

interface ServersViewProps {
  config?: PublicConfig | null;
  onNavigate?: (r: DashboardRoute) => void;
}

export function ServersView({ config, onNavigate }: ServersViewProps) {
  const { notify } = useToast();
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [maxServers, setMaxServers] = useState(1);
  const [selected, setSelected] = useState<ServerItem | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ id: '', name: '', logChannelId: '', ticketCategoryId: '' });

  const load = () => {
    apiRequest<{ servers: ServerItem[]; maxServers: number }>('/api/user/servers')
      .then((d) => {
        setServers(d.servers);
        setMaxServers(d.maxServers);
        setSelected((prev) => {
          if (prev) return d.servers.find((s) => s.id === prev.id) || d.servers[0] || null;
          return d.servers[0] || null;
        });
      })
      .catch((err) => notify(err.message, 'error'));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/user/servers', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      notify('Discord server connected successfully.', 'success');
      setShowAdd(false);
      setForm({ id: '', name: '', logChannelId: '', ticketCategoryId: '' });
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add server.', 'error');
    }
  };

  const handleSaveSelected = async () => {
    if (!selected) return;
    try {
      await apiRequest(`/api/user/servers/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify(selected),
      });
      notify(`Saved Main Bot settings for ${selected.name}.`, 'success');
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            My Servers &amp; Bot Settings
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {servers.length} / {maxServers} server slots used · One Main Tixora Bot powers every server with isolated settings and plans
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {config?.mainBotInviteUrl && (
            <a
              href={config.mainBotInviteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-indigo-500/40 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/10 text-xs font-semibold whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Invite Main Bot
            </a>
          )}
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Connect Server
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            required
            placeholder="Guild ID (17-20 digits)"
            value={form.id}
            onChange={(e) => setForm({ ...form, id: e.target.value })}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm font-mono"
          />
          <input
            required
            placeholder="Server Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm"
          />
          <input
            placeholder="Log Channel ID (optional)"
            value={form.logChannelId}
            onChange={(e) => setForm({ ...form, logChannelId: e.target.value })}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm font-mono"
          />
          <button type="submit" className="rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-4 py-2 cursor-pointer">
            Save Server
          </button>
        </form>
      )}

      {servers.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-12 text-center">
          <Server className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">No servers connected yet</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Servers you manage sync automatically when you sign in with Discord. Invite the Main Tixora Bot to your server or connect it by Guild ID above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-2">
            {servers.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelected(s)}
                className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  selected?.id === s.id
                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">{s.name}</span>
                  {s.hasServerPremium && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                </div>
                <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                  {s.id}
                </div>
                <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {s.ticketCount ?? 0} tickets · {s.panelCount ?? 0} panels · {s.staffCount ?? 0} staff
                </div>
              </button>
            ))}
          </div>

          {selected && (
            <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                    {selected.name}
                    {selected.hasServerPremium && <Crown className="w-4 h-4 text-amber-400" />}
                  </h3>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Plan: {selected.hasServerPremium ? 'Premium Active' : 'Free Tier'}
                    {selected.serverPremiumExpiresAt ? ` · Expires ${selected.serverPremiumExpiresAt.slice(0, 10)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveSelected}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" /> Save Settings
                </button>
              </div>

              {/* Per-server Quick Modules */}
              {onNavigate && (
                <div className="flex flex-wrap gap-2 text-xs">
                  <button type="button" onClick={() => onNavigate('panels')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                    <LayoutTemplate className="w-3.5 h-3.5 text-indigo-500" /> Panels
                  </button>
                  <button type="button" onClick={() => onNavigate('tickets')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                    <Ticket className="w-3.5 h-3.5 text-blue-500" /> Tickets
                  </button>
                  <button type="button" onClick={() => onNavigate('staff')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                    <Users className="w-3.5 h-3.5 text-emerald-500" /> Staff
                  </button>
                  <button type="button" onClick={() => onNavigate('automations')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                    <Workflow className="w-3.5 h-3.5 text-amber-500" /> Automations
                  </button>
                  <button type="button" onClick={() => onNavigate('ai-assistant')} className="px-3 py-1.5 rounded-lg border border-purple-500/40 text-purple-600 dark:text-purple-300 hover:bg-purple-500/10 inline-flex items-center gap-1.5 cursor-pointer">
                    <Sparkles className="w-3.5 h-3.5" /> AI Setup
                  </button>
                  <button type="button" onClick={() => onNavigate('subscription')} className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-600 dark:text-amber-300 hover:bg-amber-500/10 inline-flex items-center gap-1.5 cursor-pointer">
                    <Crown className="w-3.5 h-3.5" /> Upgrade Server
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="text-xs space-y-1">
                  <span className="text-slate-500 dark:text-slate-400">Log Channel ID</span>
                  <input
                    value={selected.logChannelId}
                    onChange={(e) => setSelected({ ...selected, logChannelId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="text-slate-500 dark:text-slate-400">Ticket Category ID</span>
                  <input
                    value={selected.ticketCategoryId}
                    onChange={(e) => setSelected({ ...selected, ticketCategoryId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="text-slate-500 dark:text-slate-400">Inactivity Auto-Close (hours)</span>
                  <input
                    type="number"
                    min={0}
                    max={720}
                    value={selected.inactivityCloseHours}
                    onChange={(e) => setSelected({ ...selected, inactivityCloseHours: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2.5 text-sm pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selected.aiAutoAssist}
                    onChange={(e) => setSelected({ ...selected, aiAutoAssist: e.target.checked })}
                    className="rounded border-slate-400"
                  />
                  <span>Enable AI Auto-Assist in open tickets</span>
                </label>
              </div>
              <label className="block text-xs space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Default Welcome Message</span>
                <textarea
                  rows={2}
                  value={selected.welcomeMessage}
                  onChange={(e) => setSelected({ ...selected, welcomeMessage: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Server AI Support System Prompt</span>
                <textarea
                  rows={3}
                  value={selected.aiSystemPrompt}
                  onChange={(e) => setSelected({ ...selected, aiSystemPrompt: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm"
                />
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
