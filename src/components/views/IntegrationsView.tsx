import { useEffect, useState, useCallback } from 'react';
import { Key, Webhook, Copy, Trash2, Plus } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  revoked: boolean;
  createdAt: string;
}

interface WebhookItem {
  id: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
}

export function IntegrationsView() {
  const { notify } = useToast();
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [canUseApi, setCanUseApi] = useState(false);
  const [maxApiKeys, setMaxApiKeys] = useState(0);

  const [keyName, setKeyName] = useState('');
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');

  const load = useCallback(async () => {
    const res = await apiRequest<{
      apiKeys: ApiKeyItem[];
      webhooks: WebhookItem[];
      canUseApi: boolean;
      maxApiKeys: number;
    }>('/api/user/integrations');
    setApiKeys(res.apiKeys);
    setWebhooks(res.webhooks);
    setCanUseApi(res.canUseApi);
    setMaxApiKeys(res.maxApiKeys);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, notify]);

  const createKey = async () => {
    if (!keyName.trim()) return;
    try {
      const res = await apiRequest<{ rawKey: string }>('/api/user/integrations/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name: keyName.trim() }),
      });
      setRevealedKey(res.rawKey);
      setKeyName('');
      notify('API key created. Copy it now — it will not be shown again.', 'success');
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const revokeKey = async (id: string) => {
    try {
      await apiRequest(`/api/user/integrations/api-keys/${id}`, { method: 'DELETE' });
      notify('API key revoked.', 'success');
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const createWebhook = async () => {
    if (!whName.trim() || !whUrl.trim().startsWith('https://')) {
      notify('Provide a name and a valid HTTPS URL.', 'error');
      return;
    }
    try {
      await apiRequest('/api/user/integrations/webhooks', {
        method: 'POST',
        body: JSON.stringify({ name: whName.trim(), url: whUrl.trim(), events: ['ticket.created', 'ticket.closed'] }),
      });
      setWhName('');
      setWhUrl('');
      notify('Webhook registered.', 'success');
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          API Keys & Webhooks
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Authenticate external automation scripts using Bearer tokens ({maxApiKeys} key limit). Raw keys are hashed with SHA-256 and shown once.
        </p>
      </div>

      {/* API Keys */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4">
        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <Key className="w-4 h-4 text-indigo-500" /> REST API Keys
        </div>

        <div className="flex flex-col sm:flex-row gap-2 text-xs">
          <input
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Key label (e.g. Status Monitor)"
            className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
          />
          <button
            type="button"
            disabled={!canUseApi}
            onClick={createKey}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Generate Key
          </button>
        </div>

        {!canUseApi && (
          <p className="text-xs text-amber-600 dark:text-amber-400">API key generation requires Pro, Premium, or Business plan.</p>
        )}

        {revealedKey && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 flex items-center justify-between gap-3 text-xs">
            <code className="font-mono break-all text-emerald-700 dark:text-emerald-300">{revealedKey}</code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(revealedKey);
                notify('Copied API key.', 'success');
              }}
              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium shrink-0 inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
          {apiKeys.length === 0 ? (
            <div className="py-4 text-slate-500">No API keys created yet.</div>
          ) : (
            apiKeys.map((k) => (
              <div key={k.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{k.name}</div>
                  <div className="font-mono text-slate-500">{k.prefix}... · {k.revoked ? 'Revoked' : 'Active'}</div>
                </div>
                {!k.revoked && (
                  <button type="button" onClick={() => revokeKey(k.id)} className="text-rose-500 hover:text-rose-400 cursor-pointer" title="Revoke">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Webhooks */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4">
        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <Webhook className="w-4 h-4 text-blue-500" /> Outgoing HTTPS Webhooks
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <input value={whName} onChange={(e) => setWhName(e.target.value)} placeholder="Webhook name" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
          <input value={whUrl} onChange={(e) => setWhUrl(e.target.value)} placeholder="https://example.com/hook" className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
        </div>
        <button type="button" onClick={createWebhook} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer">
          Register Webhook
        </button>

        <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
          {webhooks.map((w) => (
            <div key={w.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{w.name}</div>
                <div className="font-mono text-slate-500">{w.url}</div>
              </div>
              <span className="font-mono text-emerald-600 dark:text-emerald-400">{w.active ? 'Active' : 'Paused'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
