import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';

interface AuditLogItem {
  id: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  result: string;
  timestamp: string;
}

export function ActivityLogsView() {
  const { notify } = useToast();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);

  useEffect(() => {
    apiRequest<{ logs: AuditLogItem[] }>('/api/user/activity')
      .then((res) => setLogs(res.logs))
      .catch((e: Error) => notify(e.message, 'error'));
  }, [notify]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Activity Logs
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Security audit trail of actions performed on your account, tickets, bots, and TXC wallet.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Target</th>
              <th className="px-4 py-3 font-medium">Result</th>
              <th className="px-4 py-3 font-medium text-right">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                  <Activity className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                  No activity recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-mono font-medium text-slate-900 dark:text-white">{l.action}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{l.actorName}</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{l.targetType}:{l.targetId.slice(0, 14)}</td>
                  <td className={`px-4 py-3 font-mono ${l.result === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>{l.result}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-400">{l.timestamp.slice(0, 19).replace('T', ' ')}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
