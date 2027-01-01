import { useEffect, useState } from 'react';
import { Terminal } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { EmojiItem } from '../../types/index.ts';

interface CommandSpec {
  cmd: string;
  group: string;
  slot: string;
  description: string;
  ownerOnly?: boolean;
}

const COMMANDS: CommandSpec[] = [
  { cmd: '/register', group: 'Core', slot: 'success', description: 'Register your Discord account inside Tixora and initialize your TXC wallet.' },
  { cmd: '/help', group: 'Core', slot: 'info', description: 'Display available Tixora slash commands and quick links.' },
  { cmd: '/status', group: 'Core', slot: 'bot', description: 'Show Main Bot latency, uptime, and platform service health.' },
  { cmd: '/dashboard', group: 'Core', slot: 'ticket', description: 'Get your direct link to open the Tixora Dashboard.' },
  { cmd: '/profile', group: 'Identity', slot: 'info', description: 'View a member profile, plan tier, join date, and TXC stats.' },
  { cmd: '/balance', group: 'Economy (TXC)', slot: 'coin', description: 'Check your own or another user’s Tixora Coins (TXC) balance.' },
  { cmd: '/currency', group: 'Economy (TXC)', slot: 'coin', description: 'Display official TXC currency rules, daily reward amount, and transfer limits.' },
  { cmd: '/daily', group: 'Economy (TXC)', slot: 'daily', description: 'Claim your daily TXC reward with server-side cooldown enforcement.' },
  { cmd: '/transfer', group: 'Economy (TXC)', slot: 'transfer', description: 'Transfer TXC atomically to another registered Discord member.' },
  { cmd: '/subscription', group: 'Plans', slot: 'premium', description: 'Check your current plan tier, active limits, and expiration timestamp.' },
  { cmd: '/premium', group: 'Plans', slot: 'premium', description: 'View active Tixora Premium features including AI Assistant access.' },
  { cmd: '/servers', group: 'Workspace', slot: 'shield', description: 'List Discord servers connected to your account with per-server settings.' },
  { cmd: '/support', group: 'Core', slot: 'bell', description: 'Get official Tixora Community and Support portal links.' },
  { cmd: '/owner-stats', group: 'Owner Only', slot: 'shield', description: 'View global platform totals (users, servers, tickets, TXC circulation).', ownerOnly: true },
  { cmd: '/owner-coins', group: 'Owner Only', slot: 'coin', description: 'Add, remove, or set TXC balance for a specific Discord user ID.', ownerOnly: true },
  { cmd: '/owner-maintenance', group: 'Owner Only', slot: 'warning', description: 'Toggle platform-wide maintenance mode securely.', ownerOnly: true },
];

export function CommandsView() {
  const [emojis, setEmojis] = useState<EmojiItem[]>([]);

  useEffect(() => {
    apiRequest<{ emojis: EmojiItem[] }>('/api/public/emojis/builtin')
      .then((res) => setEmojis(res.emojis))
      .catch(() => undefined);
  }, []);

  const getEmoji = (slot: string) => emojis.find((e) => e.usageSlot === slot);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Discord Bot Commands
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Every slash command automatically injects your uploaded custom Tixora emojis in Discord replies.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Command</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Reply Emoji</th>
              <th className="px-4 py-3 font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {COMMANDS.map((c) => {
              const em = getEmoji(c.slot);
              return (
                <tr key={c.cmd}>
                  <td className="px-4 py-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                    <Terminal className="w-3.5 h-3.5 inline mr-1.5 text-slate-400" />
                    {c.cmd}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {c.group}
                  </td>
                  <td className="px-4 py-3">
                    {em ? (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                        <img src={em.imageUrl} alt={em.name} className="w-5 h-5" />
                        {em.discordSyntax || em.name}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-mono">{c.slot}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{c.description}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
