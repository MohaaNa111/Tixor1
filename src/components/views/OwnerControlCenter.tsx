import { useEffect, useState, useCallback } from 'react';
import {
  ShieldAlert, Users, Bot, Server, CreditCard, FileCheck, Crown,
  Coins, Smile, Settings, Activity, ScrollText, RefreshCw, Plus, Trash2,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { EconomySettings, EmojiItem, PlanItem } from '../../types/index.ts';

type OwnerTab =
  | 'overview' | 'users' | 'bots' | 'servers' | 'plans'
  | 'requests' | 'premium' | 'economy' | 'emojis' | 'settings'
  | 'monitoring' | 'audit';

interface OwnerOverview {
  metrics: Record<string, number>;
  mainBot: { configured: boolean; status: string; username?: string | null; guildCount?: number; pingMs?: number; lastError?: string | null };
  memoryMb: number;
  uptimeSeconds: number;
}

interface OwnerUser {
  id: string;
  username: string;
  globalName: string;
  isBanned?: boolean;
  wallet: { balance: number; totalDailyClaims: number };
  entitlements: { planName: string; planTier: string; hasPremium: boolean };
  serversCount: number;
}

interface OwnerServer {
  id: string;
  name: string;
  ownerUsername: string;
  memberCount: number;
  ticketCount: number;
  hasServerPremium?: boolean;
  serverPremiumExpiresAt?: string | null;
}

interface OwnerRequest {
  id: string;
  username: string;
  planName: string;
  requestedDurationDays: number;
  notes: string;
  status: string;
  createdAt: string;
}

interface PremiumGrant {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  expiresAt: string;
  active: boolean;
}

interface AuditLog {
  id: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  result: string;
  timestamp: string;
}

export function OwnerControlCenter() {
  const { notify } = useToast();
  const [tab, setTab] = useState<OwnerTab>('overview');
  const [overview, setOverview] = useState<OwnerOverview | null>(null);
  const [users, setUsers] = useState<OwnerUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [bots, setBots] = useState<{ mainBot: OwnerOverview['mainBot']; bots: Array<{ id: string }> } | null>(null);
  const [servers, setServers] = useState<OwnerServer[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [requests, setRequests] = useState<OwnerRequest[]>([]);
  const [grants, setGrants] = useState<PremiumGrant[]>([]);
  const [economy, setEconomy] = useState<{ settings: EconomySettings; stats: Record<string, number> } | null>(null);
  const [emojiStats, setEmojiStats] = useState<{ emojis: EmojiItem[]; stats: Record<string, number> } | null>(null);
  const [globalSettings, setGlobalSettings] = useState<Record<string, unknown> | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  const [grantForm, setGrantForm] = useState({ targetType: 'user' as 'user' | 'server' | 'bot', targetId: '', durationDays: 30, reason: 'Granted from Control Center' });
  const [newPlan, setNewPlan] = useState({ name: '', tier: 'CUSTOM', txcPrice: 1000, durationDays: 30, tagline: '' });
  const [coinAmountMap, setCoinAmountMap] = useState<Record<string, string>>({});

  const loadTab = useCallback(async (active: OwnerTab) => {
    try {
      if (active === 'overview' || active === 'monitoring') {
        setOverview(await apiRequest<OwnerOverview>('/api/owner/overview'));
      } else if (active === 'users') {
        const res = await apiRequest<{ users: OwnerUser[] }>(`/api/owner/users?q=${encodeURIComponent(userSearch)}`);
        setUsers(res.users);
      } else if (active === 'bots') {
        const res = await apiRequest<{ mainBot: OwnerOverview['mainBot'] }>('/api/owner/main-bot');
        setBots({ mainBot: res.mainBot, bots: [] });
      } else if (active === 'servers') {
        const res = await apiRequest<{ servers: OwnerServer[] }>('/api/owner/servers');
        setServers(res.servers);
      } else if (active === 'plans') {
        const res = await apiRequest<{ plans: PlanItem[] }>('/api/owner/plans');
        setPlans(res.plans);
      } else if (active === 'requests') {
        const res = await apiRequest<{ requests: OwnerRequest[] }>('/api/owner/requests');
        setRequests(res.requests);
      } else if (active === 'premium') {
        const res = await apiRequest<{ grants: PremiumGrant[] }>('/api/owner/premium');
        setGrants(res.grants);
      } else if (active === 'economy') {
        setEconomy(await apiRequest('/api/owner/economy'));
      } else if (active === 'emojis') {
        setEmojiStats(await apiRequest('/api/owner/emojis'));
      } else if (active === 'settings') {
        const res = await apiRequest<{ settings: Record<string, unknown> }>('/api/owner/settings');
        setGlobalSettings(res.settings);
      } else if (active === 'audit') {
        const res = await apiRequest<{ logs: AuditLog[] }>('/api/owner/audit-logs');
        setLogs(res.logs);
      }
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  }, [userSearch, notify]);

  useEffect(() => {
    loadTab(tab);
  }, [tab, loadTab]);

  const userAction = async (userId: string, action: string, extra: Record<string, unknown> = {}) => {
    try {
      await apiRequest(`/api/owner/users/${userId}/action`, { method: 'POST', body: JSON.stringify({ action, ...extra }) });
      notify(`User action "${action}" completed.`, 'success');
      await loadTab('users');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const grantServerPremium = async (guildId: string) => {
    try {
      await apiRequest('/api/owner/premium', {
        method: 'POST',
        body: JSON.stringify({ targetType: 'server', targetId: guildId, durationDays: 30, reason: 'Granted from Servers tab' }),
      });
      notify('Granted 30-day Premium to server.', 'success');
      await loadTab('servers');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const reviewRequest = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      await apiRequest(`/api/owner/requests/${id}/review`, { method: 'POST', body: JSON.stringify({ decision }) });
      notify(`Request ${decision}.`, 'success');
      await loadTab('requests');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const createGrant = async () => {
    try {
      await apiRequest('/api/owner/premium', { method: 'POST', body: JSON.stringify(grantForm) });
      notify('Premium grant created.', 'success');
      setGrantForm((f) => ({ ...f, targetId: '' }));
      await loadTab('premium');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const createPlan = async () => {
    if (!newPlan.name.trim()) return;
    try {
      await apiRequest('/api/owner/plans', { method: 'POST', body: JSON.stringify({ ...newPlan, isCustom: true }) });
      notify('Plan saved.', 'success');
      setNewPlan({ name: '', tier: 'CUSTOM', txcPrice: 1000, durationDays: 30, tagline: '' });
      await loadTab('plans');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const deletePlan = async (id: string) => {
    try {
      await apiRequest(`/api/owner/plans/${id}`, { method: 'DELETE' });
      notify('Plan deleted.', 'success');
      await loadTab('plans');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const saveEconomy = async () => {
    if (!economy) return;
    try {
      await apiRequest('/api/owner/economy', { method: 'PATCH', body: JSON.stringify(economy.settings) });
      notify('Economy settings updated.', 'success');
      await loadTab('economy');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const saveGlobalSettings = async () => {
    if (!globalSettings) return;
    try {
      await apiRequest('/api/owner/settings', { method: 'PATCH', body: JSON.stringify(globalSettings) });
      notify('Global platform settings saved.', 'success');
      await loadTab('settings');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const TABS: Array<{ id: OwnerTab; label: string; icon: typeof ShieldAlert }> = [
    { id: 'overview', label: 'Overview', icon: ShieldAlert },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'bots', label: 'Main Bot', icon: Bot },
    { id: 'servers', label: 'Servers', icon: Server },
    { id: 'plans', label: 'Plans', icon: CreditCard },
    { id: 'requests', label: 'Requests', icon: FileCheck },
    { id: 'premium', label: 'Grants', icon: Crown },
    { id: 'economy', label: 'Economy', icon: Coins },
    { id: 'emojis', label: 'Emojis', icon: Smile },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'monitoring', label: 'System', icon: Activity },
    { id: 'audit', label: 'Audit Logs', icon: ScrollText },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-purple-500" /> Tixora Control Center
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Owner-restricted platform governance verified strictly against server-side OWNER_ID.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadTab(tab)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 pb-0">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2.5 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-purple-500 text-purple-600 dark:text-purple-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. Overview */}
      {tab === 'overview' && overview && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Object.entries(overview.metrics).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
              <div className="text-[11px] text-slate-500 font-mono">{k}</div>
              <div className="mt-1.5 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">
                {Number(v).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 2. Users */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search Discord username or ID..."
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1528] text-xs"
            />
            <button type="button" onClick={() => loadTab('users')} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer">
              Search
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">TXC Balance</th>
                  <th className="px-4 py-3">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{u.username}{u.isBanned ? ' · BANNED' : ''}</div>
                      <div className="font-mono text-[11px] text-slate-500">{u.id}</div>
                    </td>
                    <td className="px-4 py-3 font-mono">{u.entitlements.planName}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{u.wallet.balance.toLocaleString()} TXC</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="number"
                          placeholder="TXC"
                          value={coinAmountMap[u.id] || ''}
                          onChange={(e) => setCoinAmountMap((m) => ({ ...m, [u.id]: e.target.value }))}
                          className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono"
                        />
                        <button type="button" onClick={() => userAction(u.id, 'add_coins', { amount: Number(coinAmountMap[u.id] || 100) })} className="px-2 py-1 rounded bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 cursor-pointer">+TXC</button>
                        <button type="button" onClick={() => userAction(u.id, 'remove_coins', { amount: Number(coinAmountMap[u.id] || 100) })} className="px-2 py-1 rounded bg-rose-600/15 text-rose-600 dark:text-rose-400 cursor-pointer">-TXC</button>
                        <button type="button" onClick={() => userAction(u.id, 'grant_premium', { durationDays: 30 })} className="px-2 py-1 rounded bg-purple-600/15 text-purple-600 dark:text-purple-400 cursor-pointer">+30d Prem</button>
                        <button type="button" onClick={() => userAction(u.id, 'reset_daily')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Reset Daily</button>
                        <button type="button" onClick={() => userAction(u.id, u.isBanned ? 'unban' : 'ban')} className="px-2 py-1 rounded border border-rose-500/40 text-rose-500 cursor-pointer">{u.isBanned ? 'Unban' : 'Ban'}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Main Bot Status */}
      {tab === 'bots' && bots && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-3 text-xs">
          <div className="font-semibold text-base text-slate-900 dark:text-white">Official Tixora Main Bot</div>
          <p className="text-slate-500 dark:text-slate-400">
            One unified bot serves every Discord server with isolated per-server settings, ticket panels, automations, and Premium entitlements.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 font-mono">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-slate-500">Token</div>
              <div className="mt-1 font-bold text-slate-900 dark:text-white">{bots.mainBot.configured ? 'Configured' : 'Missing'}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-slate-500">Status</div>
              <div className="mt-1 font-bold text-slate-900 dark:text-white">{bots.mainBot.status}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-slate-500">Guilds</div>
              <div className="mt-1 font-bold text-slate-900 dark:text-white">{bots.mainBot.guildCount ?? 0}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-slate-500">Ping</div>
              <div className="mt-1 font-bold text-slate-900 dark:text-white">{bots.mainBot.pingMs ?? 0} ms</div>
            </div>
          </div>
          {bots.mainBot.lastError && (
            <div className="text-rose-500 font-mono">Error: {bots.mainBot.lastError}</div>
          )}
        </div>
      )}

      {/* 4. Servers */}
      {tab === 'servers' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3">Server</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Members</th>
                <th className="px-4 py-3">Tickets</th>
                <th className="px-4 py-3">Server Plan</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {servers.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{s.name} <span className="font-mono text-slate-500 font-normal ml-1">{s.id}</span></td>
                  <td className="px-4 py-3">{s.ownerUsername}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{s.memberCount.toLocaleString()}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{s.ticketCount}</td>
                  <td className="px-4 py-3 font-mono">{s.hasServerPremium ? 'Premium' : 'Free'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => grantServerPremium(s.id)} className="px-2.5 py-1 rounded bg-purple-600/15 text-purple-600 dark:text-purple-400 cursor-pointer">+30d Server Prem</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. Plans */}
      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input value={newPlan.name} onChange={(e) => setNewPlan((p) => ({ ...p, name: e.target.value }))} placeholder="Plan Name" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            <input value={newPlan.tier} onChange={(e) => setNewPlan((p) => ({ ...p, tier: e.target.value.toUpperCase() }))} placeholder="Tier" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
            <input type="number" value={newPlan.txcPrice} onChange={(e) => setNewPlan((p) => ({ ...p, txcPrice: Number(e.target.value) }))} placeholder="TXC Price" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
            <input type="number" value={newPlan.durationDays} onChange={(e) => setNewPlan((p) => ({ ...p, durationDays: Number(e.target.value) }))} placeholder="Days" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
            <button type="button" onClick={createPlan} className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add Plan</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] text-xs">
            {plans.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{p.name} ({p.tier})</div>
                  <div className="font-mono text-slate-500">{p.txcPrice.toLocaleString()} TXC · {p.durationDays} days · AI: {p.features['aiAssistant'] ? 'Yes' : 'No'}</div>
                </div>
                <button type="button" onClick={() => deletePlan(p.id)} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Requests */}
      {tab === 'requests' && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] text-xs">
          {requests.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No subscription requests pending.</div>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{r.username} → {r.planName} ({r.requestedDurationDays}d)</div>
                  <div className="text-slate-500">{r.notes || 'No notes'} · Status: {r.status}</div>
                </div>
                {r.status === 'pending' && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => reviewRequest(r.id, 'approved')} className="px-3 py-1 rounded bg-emerald-600 text-white font-medium cursor-pointer">Approve</button>
                    <button type="button" onClick={() => reviewRequest(r.id, 'rejected')} className="px-3 py-1 rounded bg-rose-600 text-white font-medium cursor-pointer">Reject</button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* 7. Premium Grants */}
      {tab === 'premium' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <select value={grantForm.targetType} onChange={(e) => setGrantForm((f) => ({ ...f, targetType: e.target.value as 'user' | 'server' | 'bot' }))} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]">
              <option value="user">User</option>
              <option value="server">Server</option>
              <option value="bot">Bot</option>
            </select>
            <input value={grantForm.targetId} onChange={(e) => setGrantForm((f) => ({ ...f, targetId: e.target.value }))} placeholder="Target ID" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
            <input type="number" value={grantForm.durationDays} onChange={(e) => setGrantForm((f) => ({ ...f, durationDays: Number(e.target.value) }))} placeholder="Days" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
            <input value={grantForm.reason} onChange={(e) => setGrantForm((f) => ({ ...f, reason: e.target.value }))} placeholder="Reason" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            <button type="button" onClick={createGrant} className="px-4 py-2 rounded-lg bg-purple-600 text-white font-semibold cursor-pointer">Grant</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] text-xs">
            {grants.map((g) => (
              <div key={g.id} className="p-4 flex items-center justify-between">
                <span className="font-mono">{g.targetType}:{g.targetId} · {g.reason}</span>
                <span className="font-mono text-slate-500">{g.active ? 'Active' : 'Revoked'} · Exp {g.expiresAt.slice(0, 10)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. Economy Settings */}
      {tab === 'economy' && economy && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
            <div>Circulation: <strong className="text-slate-900 dark:text-white">{economy.stats['totalCirculation']?.toLocaleString()}</strong></div>
            <div>Earned: <strong className="text-slate-900 dark:text-white">{economy.stats['totalEarned']?.toLocaleString()}</strong></div>
            <div>Daily Claims: <strong className="text-slate-900 dark:text-white">{economy.stats['totalDailyClaims']}</strong></div>
            <div>Transactions: <strong className="text-slate-900 dark:text-white">{economy.stats['totalTransactions']}</strong></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <label className="space-y-1">
              <span className="text-slate-500">Daily Reward Amount</span>
              <input type="number" value={economy.settings.dailyAmount} onChange={(e) => setEconomy((ec) => ec ? { ...ec, settings: { ...ec.settings, dailyAmount: Number(e.target.value) } } : ec)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Cooldown Hours</span>
              <input type="number" value={economy.settings.dailyCooldownHours} onChange={(e) => setEconomy((ec) => ec ? { ...ec, settings: { ...ec.settings, dailyCooldownHours: Number(e.target.value) } } : ec)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Max Transfer</span>
              <input type="number" value={economy.settings.maximumTransfer} onChange={(e) => setEconomy((ec) => ec ? { ...ec, settings: { ...ec.settings, maximumTransfer: Number(e.target.value) } } : ec)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
            </label>
          </div>
          <button type="button" onClick={saveEconomy} className="px-5 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Save Economy Rules</button>
        </div>
      )}

      {/* 9. Emojis */}
      {tab === 'emojis' && emojiStats && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {Object.entries(emojiStats.stats).map(([k, v]) => (
              <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
                <div className="text-slate-500 font-mono">{k}</div>
                <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">{v}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {emojiStats.emojis.map((em) => (
              <div key={em.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-3 text-center text-xs">
                <img src={em.imageUrl} alt={em.name} className="w-10 h-10 mx-auto mb-2" />
                <div className="font-mono truncate">{em.name}</div>
                <div className="text-[10px] text-slate-500 truncate">{em.uploadStatus}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 10. Global Settings */}
      {tab === 'settings' && globalSettings && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="text-slate-500">Platform Name</span>
              <input value={String(globalSettings['platformName'] || '')} onChange={(e) => setGlobalSettings((g) => g ? { ...g, platformName: e.target.value } : g)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Tagline</span>
              <input value={String(globalSettings['tagline'] || '')} onChange={(e) => setGlobalSettings((g) => g ? { ...g, tagline: e.target.value } : g)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            </label>
          </div>
          <div className="flex flex-wrap gap-5 pt-2">
            {['maintenanceMode', 'registrationEnabled', 'botCreationEnabled', 'emojiUploadsEnabled'].map((key) => (
              <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(globalSettings[key])}
                  onChange={(e) => setGlobalSettings((g) => g ? { ...g, [key]: e.target.checked } : g)}
                />
                {key}
              </label>
            ))}
          </div>
          <button type="button" onClick={saveGlobalSettings} className="px-5 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">
            Save Global Settings
          </button>
        </div>
      )}

      {/* 11. System Monitoring */}
      {tab === 'monitoring' && overview && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
            <div className="text-slate-500">Process RSS Memory</div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">{overview.memoryMb} MB</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
            <div className="text-slate-500">Uptime</div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">{overview.uptimeSeconds}s</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
            <div className="text-slate-500">Main Bot Gateway</div>
            <div className="mt-2 font-mono text-lg font-bold text-slate-900 dark:text-white">
              {overview.mainBot.status === 'online' ? 'Online' : overview.mainBot.configured ? overview.mainBot.status : 'No Token'}
            </div>
          </div>
        </div>
      )}

      {/* 12. Audit Logs */}
      {tab === 'audit' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-mono font-medium text-slate-900 dark:text-white">{l.action}</td>
                  <td className="px-4 py-3">{l.actorName}</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{l.targetType}:{l.targetId}</td>
                  <td className="px-4 py-3 text-right font-mono text-slate-400">{l.timestamp.slice(0, 19).replace('T', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
