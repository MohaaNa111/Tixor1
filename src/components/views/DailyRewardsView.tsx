import { useEffect, useState, useCallback } from 'react';
import { Gift, Clock, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { EconomySettings, WalletData } from '../../types/index.ts';

interface DailyStatus {
  enabled: boolean;
  canClaim: boolean;
  nextClaimAt: string | null;
  remainingMs: number;
}

interface DailyRewardsViewProps {
  onWalletUpdated?: () => void;
}

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function DailyRewardsView({ onWalletUpdated }: DailyRewardsViewProps) {
  const { notify } = useToast();
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [settings, setSettings] = useState<EconomySettings | null>(null);
  const [daily, setDaily] = useState<DailyStatus | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(async () => {
    const res = await apiRequest<{ wallet: WalletData; settings: EconomySettings; dailyStatus: DailyStatus }>('/api/economy/overview');
    setWallet(res.wallet);
    setSettings(res.settings);
    setDaily(res.dailyStatus);
    setRemaining(res.dailyStatus.remainingMs);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, notify]);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => {
      setRemaining((r) => Math.max(0, r - 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [remaining > 0]);

  const claim = async () => {
    setClaiming(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/economy/daily', { method: 'POST' });
      notify(res.message, 'success');
      await load();
      onWalletUpdated?.();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setClaiming(false);
    }
  };

  const symbol = settings?.currencySymbol || 'TXC';
  const canClaimNow = Boolean(daily?.enabled && remaining <= 0);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Daily Rewards
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Claim your {settings?.dailyAmount ?? 100} {symbol} reward once every {settings?.dailyCooldownHours ?? 24} hours. Cooldowns are enforced server-side.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-8 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-600/15 text-indigo-500 flex items-center justify-center">
          <Gift className="w-7 h-7" />
        </div>

        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wider font-medium">Available Reward</div>
          <div className="mt-1 font-mono tabular-nums text-4xl font-bold text-slate-900 dark:text-white">
            {settings?.dailyAmount ?? 100} {symbol}
          </div>
        </div>

        {canClaimNow ? (
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" /> Ready to claim now
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <Clock className="w-4 h-4" /> Next claim in {formatMs(remaining)}
          </div>
        )}

        <div>
          <button
            type="button"
            disabled={!canClaimNow || claiming}
            onClick={claim}
            className="px-8 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
          >
            {claiming ? 'Claiming...' : canClaimNow ? `Claim ${settings?.dailyAmount ?? 100} ${symbol}` : 'Cooldown Active'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Current Balance</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
            {(wallet?.balance ?? 0).toLocaleString()} {symbol}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Total Daily Claims</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
            {wallet?.totalDailyClaims ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Total Earned</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
            {(wallet?.totalEarned ?? 0).toLocaleString()} {symbol}
          </div>
        </div>
      </div>
    </div>
  );
}
