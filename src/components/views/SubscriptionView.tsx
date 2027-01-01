import { useEffect, useState, useCallback } from 'react';
import { Check, Send } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { EconomySettings, EntitlementsData, PlanItem } from '../../types/index.ts';

interface SubRequest {
  id: string;
  planId: string;
  notes: string;
  status: string;
  requestedDurationDays: number;
  reviewNote: string | null;
  createdAt: string;
}

interface SubscriptionViewProps {
  onUpdated: () => void;
}

export function SubscriptionView({ onUpdated }: SubscriptionViewProps) {
  const { notify } = useToast();
  const [entitlements, setEntitlements] = useState<EntitlementsData | null>(null);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [requests, setRequests] = useState<SubRequest[]>([]);
  const [txcBalance, setTxcBalance] = useState(0);
  const [settings, setSettings] = useState<EconomySettings | null>(null);

  const [reqPlanId, setReqPlanId] = useState('');
  const [reqDays, setReqDays] = useState(30);
  const [reqNotes, setReqNotes] = useState('');

  const load = useCallback(async () => {
    const res = await apiRequest<{
      entitlements: EntitlementsData;
      plans: PlanItem[];
      requests: SubRequest[];
      txcBalance: number;
      economySettings: EconomySettings;
    }>('/api/subscriptions/me');
    setEntitlements(res.entitlements);
    setPlans(res.plans);
    setRequests(res.requests);
    setTxcBalance(res.txcBalance);
    setSettings(res.economySettings);
    if (!reqPlanId && res.plans.find((p) => p.txcPrice > 0)) {
      setReqPlanId(res.plans.find((p) => p.txcPrice > 0)!.id);
    }
  }, [reqPlanId]);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, notify]);

  const purchase = async (planId: string) => {
    try {
      await apiRequest('/api/subscriptions/purchase', { method: 'POST', body: JSON.stringify({ planId }) });
      notify('Plan activated successfully using TXC.', 'success');
      await load();
      onUpdated();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const submitRequest = async () => {
    try {
      await apiRequest('/api/subscriptions/request', {
        method: 'POST',
        body: JSON.stringify({ planId: reqPlanId, requestedDurationDays: reqDays, notes: reqNotes }),
      });
      notify('Subscription request submitted for owner approval.', 'success');
      setReqNotes('');
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const symbol = settings?.currencySymbol || 'TXC';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Plans & Subscription
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Active plan: <span className="font-semibold text-slate-900 dark:text-white">{entitlements?.planName || 'Free'}</span>
            {entitlements?.expiresAt ? ` · Expires ${entitlements.expiresAt.slice(0, 10)}` : ''}
          </p>
        </div>
        <div className="font-mono tabular-nums text-sm font-semibold text-indigo-600 dark:text-indigo-400">
          Wallet: {txcBalance.toLocaleString()} {symbol}
        </div>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {plans.map((p) => {
          const isCurrent = entitlements?.planId === p.id;
          return (
            <div key={p.id} className={`rounded-xl border p-6 flex flex-col justify-between gap-5 ${isCurrent ? 'border-indigo-500 bg-indigo-500/5' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528]'}`}>
              <div>
                <div className="text-xs font-mono text-indigo-600 dark:text-indigo-400">{p.tier}</div>
                <div className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">{p.name}</div>
                <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                  {p.txcPrice === 0 ? 'Free' : `${p.txcPrice.toLocaleString()} ${symbol}`}
                  {p.txcPrice > 0 && <span className="text-xs font-normal text-slate-500"> / {p.durationDays}d</span>}
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{p.tagline || p.description}</p>
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <div><Check className="w-3.5 h-3.5 inline mr-1.5 text-emerald-500" />{p.limits['maxServers']} servers · {p.limits['maxBots']} custom bots</div>
                  <div><Check className="w-3.5 h-3.5 inline mr-1.5 text-emerald-500" />{p.limits['maxTicketPanels']} ticket panels · {p.limits['maxCustomEmojis']} emojis</div>
                  {p.features['aiAssistant'] && (
                    <div><Check className="w-3.5 h-3.5 inline mr-1.5 text-purple-500" />AI Assistant ({p.limits['aiRequestsPerDay']}/day)</div>
                  )}
                  <div><Check className="w-3.5 h-3.5 inline mr-1.5 text-indigo-500" />{p.limits['maxStaffPerServer']} staff / server · {p.limits['maxAutomations']} automations</div>
                </div>
              </div>
              {p.txcPrice > 0 ? (
                <button
                  type="button"
                  disabled={!settings?.txcPurchaseEnabled || txcBalance < p.txcPrice}
                  onClick={() => purchase(p.id)}
                  className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {isCurrent ? 'Renew with TXC' : `Upgrade with ${p.txcPrice.toLocaleString()} ${symbol}`}
                </button>
              ) : (
                <div className="text-center text-xs text-slate-500 py-2">
                  {isCurrent ? 'Current Plan' : 'Included by Default'}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Manual Request Workflow */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4">
        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white">
          Submit Manual Plan Request (Owner Approval)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <select value={reqPlanId} onChange={(e) => setReqPlanId(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]">
            {plans.filter((p) => p.txcPrice > 0).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input type="number" min={1} max={365} value={reqDays} onChange={(e) => setReqDays(Number(e.target.value) || 30)} placeholder="Duration (days)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
          <input value={reqNotes} onChange={(e) => setReqNotes(e.target.value)} placeholder="Notes or server link..." className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
        </div>
        <button type="button" onClick={submitRequest} className="px-4 py-2 rounded-lg border border-indigo-500/50 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/10 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
          <Send className="w-3.5 h-3.5" /> Submit Request
        </button>

        {requests.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            {requests.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-1.5">
                <span className="text-slate-700 dark:text-slate-300">{r.planId} · {r.requestedDurationDays}d {r.notes ? `— ${r.notes}` : ''}</span>
                <span className="font-mono text-slate-500">{r.status}{r.reviewNote ? ` (${r.reviewNote})` : ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
