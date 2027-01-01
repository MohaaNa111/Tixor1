import { Crown, Check, X } from 'lucide-react';
import type { DashboardRoute, SessionState } from '../../types/index.ts';

interface PremiumViewProps {
  session: SessionState;
  onNavigate: (r: DashboardRoute) => void;
}

const FEATURE_LABELS: Record<string, string> = {
  basicTickets: 'Core Ticket System',
  advancedTickets: 'Advanced Controls (Merge/Split/Forms)',
  customEmbeds: 'Custom Embed Designer',
  customForms: 'Multi-Step Conditional Forms',
  automations: 'Ticket Automations Engine',
  webhooks: 'HTTPS Webhooks',
  advancedAnalytics: 'Analytics & CSV Exports',
  customBranding: 'Custom Transcript Branding',
  advancedEmojiManagement: 'Discord Emoji Manager & Uploads',
  aiAssistant: 'Gemini AI Assistant & Copilot',
  apiAccess: 'REST API Keys',
  prioritySupport: 'Priority Support',
  premiumBadges: 'Premium Identity Badges',
};

export function PremiumView({ session, onNavigate }: PremiumViewProps) {
  const ent = session.entitlements;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="rounded-xl border border-indigo-500/30 bg-gradient-to-br from-indigo-950/80 via-[#0E1528] to-purple-950/50 text-white p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
            <Crown className="w-4 h-4" /> Tixora Premium Entitlements
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold">
            {ent.planName} ({ent.planTier})
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            Status: {ent.subscriptionStatus}
            {ent.expiresAt ? ` · Active until ${ent.expiresAt.slice(0, 10)}` : ''}
            {ent.isOwner ? ' · Owner Full Access Override' : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('subscription')}
          className="px-5 py-2.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          Manage Plan
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Max Servers</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">{ent.limits['maxServers']}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Max Ticket Panels</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">{ent.limits['maxTicketPanels']}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">AI Requests / Day</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">{ent.limits['aiRequestsPerDay']}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4">
          <div className="text-xs text-slate-500">Max Custom Emojis</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">{ent.limits['maxCustomEmojis']}</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white mb-4">Feature Matrix</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {Object.entries(FEATURE_LABELS).map(([key, label]) => {
            const enabled = Boolean(ent.features[key]);
            return (
              <div key={key} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800/80">
                <span className="text-slate-700 dark:text-slate-200">{label}</span>
                {enabled ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" /> Enabled
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <X className="w-3.5 h-3.5" /> Locked
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
