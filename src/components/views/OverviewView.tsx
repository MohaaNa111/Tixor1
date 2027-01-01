import { useEffect, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { ArrowRight, Bot, Coins, Sparkles, Ticket, Smile } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { DashboardRoute, PublicConfig, SessionState } from '../../types/index.ts';

interface OverviewViewProps {
  session: SessionState;
  config?: PublicConfig | null;
  onNavigate: (r: DashboardRoute) => void;
}

interface AnalyticsSummary {
  totals: {
    total: number;
    open: number;
    closed: number;
    avgResponseMinutes: number;
    avgResolutionMinutes: number;
    avgRating: number;
  };
  dailySeries: Array<{ date: string; opened: number; closed: number }>;
}

export function OverviewView({ session, config, onNavigate }: OverviewViewProps) {
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<AnalyticsSummary>('/api/tickets/analytics/summary')
      .then(setAnalytics)
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const symbol = session.economySettings.currencySymbol;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Welcome back, {session.user.globalName || session.user.username}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Plan: {session.entitlements.planName} · Status: {session.entitlements.subscriptionStatus}
            {session.entitlements.hasPremium ? ' · Premium Active' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('panels')}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            New Ticket Panel
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-assistant')}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
          >
            Open AI Assistant
          </button>
        </div>
      </div>

      {/* Real KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>{symbol} Balance</span>
            <Coins className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {session.wallet.balance.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {session.wallet.totalDailyClaims} daily claims
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Total Tickets</span>
            <Ticket className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {loading ? '—' : analytics?.totals.total ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {analytics?.totals.open ?? 0} open · {analytics?.totals.closed ?? 0} closed
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Connected Servers</span>
            <Bot className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {session.serversCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {config?.mainBotConfigured ? 'Main Bot connected' : 'Main Bot awaiting token'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>AI Quota Today</span>
            <Sparkles className="w-4 h-4 text-purple-500" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {session.entitlements.features['aiAssistant'] ? session.entitlements.aiRemainingToday : 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {session.entitlements.features['aiAssistant']
              ? `${session.entitlements.aiUsedToday} used / ${session.entitlements.limits['aiRequestsPerDay']} max`
              : 'Requires Premium plan'}
          </div>
        </div>
      </div>

      {/* Real 7-Day Ticket Activity Chart */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-display font-semibold text-slate-900 dark:text-white">
              7-Day Ticket Activity
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live opened vs. closed counts from your workspace database
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            Full Analytics <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={analytics?.dailySeries || []}>
              <defs>
                <linearGradient id="txOpened" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="txClosed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0E1528',
                  borderColor: 'rgba(148,163,184,0.2)',
                  borderRadius: 8,
                  color: '#F1F5F9',
                  fontSize: 12,
                }}
              />
              <Area type="monotone" dataKey="opened" name="Opened" stroke="#6366F1" strokeWidth={2} fillOpacity={1} fill="url(#txOpened)" />
              <Area type="monotone" dataKey="closed" name="Closed" stroke="#10B981" strokeWidth={2} fillOpacity={1} fill="url(#txClosed)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('emojis')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 hover:border-indigo-500/60 transition-colors cursor-pointer"
        >
          <Smile className="w-5 h-5 text-blue-500" />
          <div className="mt-3 font-semibold text-slate-900 dark:text-white text-sm">
            Upload Tixora Emoji Pack
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Push the 16 built-in custom PNG emojis straight to your Discord bot replies.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('servers')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 hover:border-indigo-500/60 transition-colors cursor-pointer"
        >
          <Bot className="w-5 h-5 text-indigo-500" />
          <div className="mt-3 font-semibold text-slate-900 dark:text-white text-sm">
            Configure Server &amp; Plans
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Apply ticket settings, welcome messages, AI auto-assist, and Premium directly to each server.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ai-assistant')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 hover:border-purple-500/60 transition-colors cursor-pointer"
        >
          <Sparkles className="w-5 h-5 text-purple-500" />
          <div className="mt-3 font-semibold text-slate-900 dark:text-white text-sm">
            AI Ticket Architect
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Generate complete ticket panels, enhance admin prompts, and assist live tickets.
          </p>
        </button>
      </div>
    </div>
  );
}
