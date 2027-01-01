import { useEffect, useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { Download } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';

interface AnalyticsData {
  totals: {
    total: number;
    open: number;
    closed: number;
    avgResponseMinutes: number;
    avgResolutionMinutes: number;
    avgRating: number;
    ratedCount: number;
  };
  byCategory: Array<{ category: string; count: number }>;
  dailySeries: Array<{ date: string; opened: number; closed: number }>;
  peakHours: Array<{ hour: string; count: number }>;
}

export function AnalyticsView() {
  const { notify } = useToast();
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    apiRequest<AnalyticsData>('/api/tickets/analytics/summary')
      .then(setData)
      .catch((e: Error) => notify(e.message, 'error'));
  }, [notify]);

  const totals = data?.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Support Analytics
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real metrics computed strictly from your workspace ticket database.
          </p>
        </div>
        <a
          href="/api/tickets/export/csv"
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV Report
        </a>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Tickets</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">{totals?.total ?? 0}</div>
          <div className="mt-1 text-xs font-mono text-slate-500">{totals?.open ?? 0} open · {totals?.closed ?? 0} closed</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Avg First Response</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">{totals?.avgResponseMinutes ?? 0}m</div>
          <div className="mt-1 text-xs text-slate-500">Minutes to first staff reply</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Avg Resolution Time</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">{totals?.avgResolutionMinutes ?? 0}m</div>
          <div className="mt-1 text-xs text-slate-500">Minutes from open to close</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Customer CSAT</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">{totals?.avgRating ?? 0} / 5</div>
          <div className="mt-1 text-xs font-mono text-slate-500">{totals?.ratedCount ?? 0} ratings submitted</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
          <h3 className="font-display font-semibold text-slate-900 dark:text-white text-sm mb-4">7-Day Ticket Volume</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.dailySeries || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0E1528', borderColor: 'rgba(148,163,184,0.2)', borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="opened" name="Opened" stroke="#6366F1" fill="#6366F1" fillOpacity={0.2} strokeWidth={2} />
                <Area type="monotone" dataKey="closed" name="Closed" stroke="#10B981" fill="#10B981" fillOpacity={0.18} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
          <h3 className="font-display font-semibold text-slate-900 dark:text-white text-sm mb-4">Volume by Category</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.byCategory || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="category" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0E1528', borderColor: 'rgba(148,163,184,0.2)', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" name="Tickets" fill="#3B82F6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Peak Hours */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
        <h3 className="font-display font-semibold text-slate-900 dark:text-white text-sm mb-4">Peak Ticket Hours (UTC)</h3>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.peakHours || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="hour" tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: '#0E1528', borderColor: 'rgba(148,163,184,0.2)', borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="count" name="Tickets" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
