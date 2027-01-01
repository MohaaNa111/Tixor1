import { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, Clock, Trophy } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';

interface StaffMember {
  id: string;
  guildId: string;
  discordUserId: string;
  username: string;
  roleName: string;
  availability: 'online' | 'busy' | 'break' | 'offline';
  shiftStart: string;
  shiftEnd: string;
  maxActiveTickets: number;
  allowedCategories: string[];
  ticketsClaimed: number;
  ticketsClosed: number;
  avgResponseMinutes: number;
  privateNote: string;
}

interface ServerItem { id: string; name: string; }

const AVAIL_COLOR: Record<string, string> = {
  online: 'text-emerald-600 dark:text-emerald-400',
  busy: 'text-amber-600 dark:text-amber-400',
  break: 'text-blue-600 dark:text-blue-400',
  offline: 'text-slate-500 dark:text-slate-400',
};

export function StaffView() {
  const { notify } = useToast();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [form, setForm] = useState({
    guildId: '',
    discordUserId: '',
    username: '',
    roleName: 'Support Agent',
    shiftStart: '09:00',
    shiftEnd: '17:00',
    maxActiveTickets: 10,
    allowedCategories: '',
    privateNote: '',
  });

  const load = useCallback(async () => {
    const [stRes, svRes] = await Promise.all([
      apiRequest<{ staff: StaffMember[] }>('/api/user/staff'),
      apiRequest<{ servers: ServerItem[] }>('/api/user/servers'),
    ]);
    setStaff(stRes.staff);
    setServers(svRes.servers);
    if (svRes.servers[0]) setForm((f) => ({ ...f, guildId: f.guildId || svRes.servers[0]!.id }));
  }, []);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, notify]);

  const addStaff = async () => {
    if (!form.guildId || !form.discordUserId || !form.username) {
      notify('Server ID, Discord User ID, and username are required.', 'error');
      return;
    }
    try {
      await apiRequest('/api/user/staff', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          allowedCategories: form.allowedCategories.split(',').map((x) => x.trim()).filter(Boolean),
        }),
      });
      notify('Staff member added.', 'success');
      setForm((f) => ({ ...f, discordUserId: '', username: '', allowedCategories: '', privateNote: '' }));
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const updateMember = async (id: string, body: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/user/staff/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const removeMember = async (id: string) => {
    try {
      await apiRequest(`/api/user/staff/${id}`, { method: 'DELETE' });
      notify('Staff member removed.', 'success');
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const leaderboard = [...staff].sort((a, b) => b.ticketsClosed - a.ticketsClosed || b.ticketsClaimed - a.ticketsClaimed);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Staff Management
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage availability status, shifts, assignment limits, category scopes, and team workload.
        </p>
      </div>

      {/* Add Staff Form */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-4">
        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white">Add Support Staff Member</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            value={form.guildId}
            onChange={(e) => setForm((f) => ({ ...f, guildId: e.target.value }))}
            list="staff-servers"
            placeholder="Server ID"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono"
          />
          <datalist id="staff-servers">
            {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </datalist>
          <input
            value={form.discordUserId}
            onChange={(e) => setForm((f) => ({ ...f, discordUserId: e.target.value }))}
            placeholder="Discord User ID"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono"
          />
          <input
            value={form.username}
            onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
            placeholder="Username"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
          />
          <input
            value={form.roleName}
            onChange={(e) => setForm((f) => ({ ...f, roleName: e.target.value }))}
            placeholder="Role (e.g. Support Agent)"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
          />
          <input
            type="time"
            value={form.shiftStart}
            onChange={(e) => setForm((f) => ({ ...f, shiftStart: e.target.value }))}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
          />
          <input
            type="time"
            value={form.shiftEnd}
            onChange={(e) => setForm((f) => ({ ...f, shiftEnd: e.target.value }))}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
          />
          <input
            type="number"
            min={1}
            max={100}
            value={form.maxActiveTickets}
            onChange={(e) => setForm((f) => ({ ...f, maxActiveTickets: Number(e.target.value) || 10 }))}
            placeholder="Max Active Tickets"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono"
          />
          <input
            value={form.allowedCategories}
            onChange={(e) => setForm((f) => ({ ...f, allowedCategories: e.target.value }))}
            placeholder="Categories (Billing, Tech)"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={form.privateNote}
            onChange={(e) => setForm((f) => ({ ...f, privateNote: e.target.value }))}
            placeholder="Private manager note..."
            className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-xs"
          />
          <button
            type="button"
            onClick={addStaff}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Add Staff
          </button>
        </div>
      </div>

      {/* Staff Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Staff Member</th>
              <th className="px-4 py-3 font-medium">Availability</th>
              <th className="px-4 py-3 font-medium">Shift</th>
              <th className="px-4 py-3 font-medium">Max Tickets</th>
              <th className="px-4 py-3 font-medium">Categories</th>
              <th className="px-4 py-3 font-medium">Performance</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {staff.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No staff members configured yet. Add agents above to enable smart auto-routing.
                </td>
              </tr>
            ) : (
              staff.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{m.username}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{m.roleName} · {m.discordUserId}</div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={m.availability}
                      onChange={(e) => updateMember(m.id, { availability: e.target.value })}
                      className={`px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-medium ${AVAIL_COLOR[m.availability]}`}
                    >
                      <option value="online">Online</option>
                      <option value="busy">Busy</option>
                      <option value="break">Break</option>
                      <option value="offline">Offline</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <Clock className="w-3 h-3 inline mr-1 text-slate-400" />
                    {m.shiftStart}–{m.shiftEnd}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums">{m.maxActiveTickets}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {m.allowedCategories.length ? m.allowedCategories.join(', ') : 'All'}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {m.ticketsClaimed} claimed · {m.ticketsClosed} closed
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => removeMember(m.id)}
                      className="text-rose-500 hover:text-rose-400 cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 className="w-4 h-4 inline" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Leaderboard */}
      {leaderboard.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-3">
          <div className="font-display font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" /> Staff Leaderboard
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
            {leaderboard.slice(0, 5).map((m, idx) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-400 w-5">#{idx + 1}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{m.username}</span>
                  <span className="text-slate-500">{m.roleName}</span>
                </div>
                <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {m.ticketsClosed} closed · {m.ticketsClaimed} claimed
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
