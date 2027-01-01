import { useEffect, useState, useCallback } from 'react';
import { LifeBuoy, Send } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';

interface SupportReq {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  reply: string | null;
  createdAt: string;
}

export function SupportView() {
  const { notify } = useToast();
  const [requests, setRequests] = useState<SupportReq[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('General');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const res = await apiRequest<{ requests: SupportReq[] }>('/api/user/support');
    setRequests(res.requests);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, notify]);

  const submit = async () => {
    if (!subject.trim() || !message.trim()) {
      notify('Subject and message are required.', 'error');
      return;
    }
    try {
      await apiRequest('/api/user/support', {
        method: 'POST',
        body: JSON.stringify({ subject: subject.trim(), category, message: message.trim() }),
      });
      notify('Support request submitted.', 'success');
      setSubject('');
      setMessage('');
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Platform Support
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Contact the Tixora team directly for billing, bot setup, or account assistance.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]">
            <option value="General">General</option>
            <option value="Bot Setup">Bot Setup</option>
            <option value="Premium & Plans">Premium & Plans</option>
            <option value="Bug Report">Bug Report</option>
          </select>
        </div>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} placeholder="Describe how we can help..." className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
        <button type="button" onClick={submit} className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
          <Send className="w-3.5 h-3.5" /> Submit Request
        </button>
      </div>

      <div className="space-y-3">
        {requests.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-10 text-center text-sm text-slate-500">
            <LifeBuoy className="w-6 h-6 mx-auto mb-2 text-slate-400" />
            No support requests submitted yet.
          </div>
        ) : (
          requests.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-slate-900 dark:text-white">{r.subject}</span>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">{r.status}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{r.message}</p>
              {r.reply && <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-emerald-600 dark:text-emerald-400">Reply: {r.reply}</div>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
