import { useEffect, useState, useCallback } from 'react';
import { Coins, Send, Search, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { EconomySettings, WalletData } from '../../types/index.ts';

interface TxItem {
  id: string;
  senderId: string | null;
  recipientId: string;
  senderName: string;
  recipientName: string;
  amount: number;
  transactionType: string;
  note: string;
  timestamp: string;
}

interface DirectoryUser {
  id: string;
  username: string;
  globalName: string;
}

interface EconomyViewProps {
  refreshSignal?: number;
  onWalletUpdated?: () => void;
}

export function EconomyView({ refreshSignal, onWalletUpdated }: EconomyViewProps) {
  const { notify } = useToast();
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [settings, setSettings] = useState<EconomySettings | null>(null);
  const [transactions, setTransactions] = useState<TxItem[]>([]);
  const [directory, setDirectory] = useState<DirectoryUser[]>([]);

  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResult, setLookupResult] = useState<{ user: { id: string; username: string; globalName: string }; balance: number } | null>(null);

  const [recipientQuery, setRecipientQuery] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    const [ov, dir] = await Promise.all([
      apiRequest<{ wallet: WalletData; settings: EconomySettings; transactions: TxItem[] }>('/api/economy/overview'),
      apiRequest<{ users: DirectoryUser[] }>('/api/economy/directory'),
    ]);
    setWallet(ov.wallet);
    setSettings(ov.settings);
    setTransactions(ov.transactions);
    setDirectory(dir.users);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, refreshSignal, notify]);

  const handleLookup = async () => {
    if (!lookupQuery.trim()) return;
    try {
      const res = await apiRequest<{ user: { id: string; username: string; globalName: string }; balance: number }>(
        `/api/economy/balance?user=${encodeURIComponent(lookupQuery.trim())}`,
      );
      setLookupResult(res);
    } catch (e) {
      setLookupResult(null);
      notify((e as Error).message, 'error');
    }
  };

  const handleTransfer = async () => {
    const numeric = Math.round(Number(amount));
    if (!recipientQuery.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      notify('Enter a valid recipient and positive amount.', 'error');
      return;
    }
    setSending(true);
    try {
      const idempotencyKey = `web_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await apiRequest<{ recipientName: string; senderBalance: number }>('/api/economy/transfer', {
        method: 'POST',
        body: JSON.stringify({
          recipientQuery: recipientQuery.trim(),
          amount: numeric,
          note: note.trim() || undefined,
          idempotencyKey,
        }),
      });
      notify(`Sent ${numeric.toLocaleString()} ${settings?.currencySymbol || 'TXC'} to ${res.recipientName}.`, 'success');
      setRecipientQuery('');
      setAmount('');
      setNote('');
      await load();
      onWalletUpdated?.();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setSending(false);
    }
  };

  const symbol = settings?.currencySymbol || 'TXC';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {settings?.currencyName || 'Tixora Coins'} ({symbol})
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Simple, atomic currency system for balances, daily rewards, transfers, and plan upgrades.
        </p>
      </div>

      {/* Wallet KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            <span>Current Balance</span>
            <Coins className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {(wallet?.balance ?? 0).toLocaleString()} {symbol}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500">Total Earned</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {(wallet?.totalEarned ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500">Total Received</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {(wallet?.totalReceived ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5">
          <div className="text-xs text-slate-500">Total Sent</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-700 dark:text-slate-200">
            {(wallet?.totalSent ?? 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Transfer & Lookup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4">
          <div className="font-display font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Send className="w-4 h-4 text-indigo-500" /> Transfer {symbol}
          </div>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">Recipient (Discord ID or Username)</label>
              <input
                value={recipientQuery}
                onChange={(e) => setRecipientQuery(e.target.value)}
                list="txc-users"
                placeholder="Username or 17-20 digit Discord ID"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
              />
              <datalist id="txc-users">
                {directory.map((u) => <option key={u.id} value={u.username}>{u.globalName}</option>)}
              </datalist>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">
                Amount ({settings?.minimumTransfer ?? 1} – {(settings?.maximumTransfer ?? 100000).toLocaleString()} {symbol})
              </label>
              <input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="250"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">Note (Optional)</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Thank you for the help!"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
              />
            </div>
            <button
              type="button"
              disabled={sending || !settings?.transfersEnabled}
              onClick={handleTransfer}
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              {sending ? 'Sending...' : `Send ${symbol}`}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4">
          <div className="font-display font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Search className="w-4 h-4 text-blue-500" /> Balance Lookup
          </div>
          <div className="flex gap-2 text-xs">
            <input
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Search Discord username or ID"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
            />
            <button
              type="button"
              onClick={handleLookup}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium cursor-pointer"
            >
              Lookup
            </button>
          </div>
          {lookupResult && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090F20] p-4 flex items-center justify-between">
              <div>
                <div className="font-semibold text-sm text-slate-900 dark:text-white">{lookupResult.user.globalName || lookupResult.user.username}</div>
                <div className="text-xs font-mono text-slate-500">{lookupResult.user.id}</div>
              </div>
              <div className="font-mono tabular-nums text-lg font-bold text-indigo-600 dark:text-indigo-400">
                {lookupResult.balance.toLocaleString()} {symbol}
              </div>
            </div>
          )}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 space-y-1">
            <div>Daily Reward: <span className="font-mono text-slate-800 dark:text-slate-200">{settings?.dailyAmount ?? 100} {symbol}</span> every {settings?.dailyCooldownHours ?? 24}h</div>
            <div>Transfers: <span className="font-mono text-slate-800 dark:text-slate-200">{settings?.transfersEnabled ? 'Enabled' : 'Disabled'}</span></div>
            <div>Plan Purchases: <span className="font-mono text-slate-800 dark:text-slate-200">{settings?.txcPurchaseEnabled ? 'Enabled' : 'Disabled'}</span></div>
          </div>
        </div>
      </div>

      {/* Transaction History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display font-semibold text-sm text-slate-900 dark:text-white">
          Transaction History
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-5 py-3 font-medium">Type</th>
              <th className="px-5 py-3 font-medium">From / To</th>
              <th className="px-5 py-3 font-medium">Note</th>
              <th className="px-5 py-3 font-medium text-right">Amount</th>
              <th className="px-5 py-3 font-medium text-right">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                  No TXC transactions recorded yet. Claim your daily reward to get started.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => {
                const isIncoming = tx.recipientId === wallet?.userId;
                return (
                  <tr key={tx.id}>
                    <td className="px-5 py-3 font-mono text-slate-600 dark:text-slate-300">
                      {isIncoming ? (
                        <ArrowDownLeft className="w-3.5 h-3.5 inline mr-1 text-emerald-500" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5 inline mr-1 text-rose-500" />
                      )}
                      {tx.transactionType}
                    </td>
                    <td className="px-5 py-3 text-slate-800 dark:text-slate-200">
                      {tx.senderName} → {tx.recipientName}
                    </td>
                    <td className="px-5 py-3 text-slate-500">{tx.note}</td>
                    <td className={`px-5 py-3 text-right font-mono tabular-nums font-semibold ${isIncoming ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {isIncoming ? '+' : '-'}{tx.amount.toLocaleString()} {symbol}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-400">
                      {tx.timestamp.slice(0, 16).replace('T', ' ')}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
