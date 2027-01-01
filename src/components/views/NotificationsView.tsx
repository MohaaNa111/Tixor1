import { useEffect, useState, useCallback } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';

interface NotificationItem {
  id: string;
  category: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

interface NotificationsViewProps {
  onReadAll?: () => void;
}

export function NotificationsView({ onReadAll }: NotificationsViewProps) {
  const { notify } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = useCallback(async () => {
    const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/user/notifications');
    setItems(res.notifications);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, notify]);

  const markAllRead = async () => {
    try {
      await apiRequest('/api/user/notifications/read-all', { method: 'POST' });
      notify('All notifications marked as read.', 'success');
      await load();
      onReadAll?.();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Notifications
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time alerts for tickets, TXC transfers, subscriptions, bots, and emoji uploads.
          </p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <CheckCheck className="w-3.5 h-3.5" /> Mark all read
        </button>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528]">
        {items.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <Bell className="w-7 h-7 mx-auto mb-2 text-slate-400" />
            You have no notifications yet.
          </div>
        ) : (
          items.map((n) => (
            <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.read ? 'opacity-70' : ''}`}>
              <div>
                <div className="text-xs font-mono text-indigo-600 dark:text-indigo-400">{n.category}{n.read ? '' : ' · New'}</div>
                <div className="mt-0.5 font-semibold text-sm text-slate-900 dark:text-white">{n.title}</div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
              </div>
              <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                {n.createdAt.slice(0, 16).replace('T', ' ')}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
