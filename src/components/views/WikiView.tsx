import { useState } from 'react';
import { BookOpen, Search, ArrowLeft } from 'lucide-react';

interface WikiArticle {
  id: string;
  section: string;
  title: string;
  body: string;
}

const ARTICLES: WikiArticle[] = [
  {
    id: 'discord-oauth',
    section: 'Getting Started',
    title: 'Configuring Discord-Only Login (OAuth2)',
    body: 'Tixora authenticates exclusively via Discord OAuth2 (identify + guilds scopes). Add DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in your environment Secrets, then register both your Development and Shared /auth/callback URLs inside Discord Developer Portal → OAuth2 → Redirects.',
  },
  {
    id: 'main-bot',
    section: 'Main Bot',
    title: 'Connecting the Main Tixora Discord Bot',
    body: 'Set MAIN_BOT_TOKEN and OWNER_ID in your server Secrets. One official Tixora Main Bot handles every command (/register, /balance, /daily, /transfer, /profile, /status, /subscription, /premium, /servers) while applying isolated settings, ticket panels, automations, and plans per Discord server.',
  },
  {
    id: 'custom-emojis',
    section: 'Emoji Manager',
    title: 'Uploading the 16 Custom Tixora Emojis',
    body: 'Open Custom Emojis in your dashboard. Tixora generates 16 crisp 96×96 PNG icons (tx_coin, tx_daily, tx_transfer, tx_ticket, tx_ai, tx_premium, etc.). Click "Upload All 16 to Main Bot" to push them via Discord REST API v10 straight to the Main Bot Application Emojis or a specific server. Once uploaded, replies immediately switch from Unicode fallbacks to <:name:id> syntax.',
  },
  {
    id: 'per-server-config',
    section: 'Servers',
    title: 'Per-Server Settings, AI & Plan Entitlements',
    body: 'In My Servers, invite the Main Bot and configure each server independently: log channel, ticket category, welcome message, auto-close inactivity timer, AI auto-assist toggle, AI system prompt, staff roster, and Premium grants.',
  },
  {
    id: 'ai-assistant',
    section: 'Premium AI',
    title: 'Using Tixora AI Assistant & Ticket Copilot',
    body: 'Powered server-side by Gemini via the Interactions API (store: false). Admins on Premium/Business plans can architect full ticket panels from plain English or Arabic descriptions, polish rough rules/messages, and invoke Draft Reply, Summarize, or Triage & Sentiment directly inside any open ticket.',
  },
  {
    id: 'txc-economy',
    section: 'Economy (TXC)',
    title: 'Simple TXC Currency Rules',
    body: 'Tixora Coins (TXC) uses a clean, atomic ledger strictly for Daily rewards, Balances, Peer Transfers, User Profiles, and Plan upgrades. Every transfer and daily claim runs inside a serialized transaction mutex with server-side cooldowns and idempotency checks.',
  },
  {
    id: 'tickets',
    section: 'Support System',
    title: 'Advanced Ticket Workflows & Transcripts',
    body: 'Panels support buttons or dropdown menus, multi-step forms, variable interpolation ({user}, {ticket_id}, {category}), duplicate detection, smart staff auto-routing, merge/split, tags, internal staff notes, message edit/pin/delete history, CSAT ratings, CSV export, and printable HTML/PDF transcripts.',
  },
  {
    id: 'owner-panel',
    section: 'Administration',
    title: 'Tixora Control Center (OWNER_ID)',
    body: 'Access to /api/owner/* and the Control Center view is strictly verified against the server-side OWNER_ID environment variable matching your authenticated Discord user ID. Manage users, plans, manual subscription approvals, bots, premium grants, economy parameters, maintenance mode, and audit logs.',
  },
];

interface WikiViewProps {
  onBack?: () => void;
}

export function WikiView({ onBack }: WikiViewProps) {
  const [query, setQuery] = useState('');
  const filtered = ARTICLES.filter(
    (a) =>
      !query.trim() ||
      a.title.toLowerCase().includes(query.toLowerCase()) ||
      a.section.toLowerCase().includes(query.toLowerCase()) ||
      a.body.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          )}
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-indigo-500" /> Tixora Wiki
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Official setup guides, Discord API reference, and architecture notes.
          </p>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search documentation (OAuth, Emoji, Main Bot, Per-Server, AI, TXC)..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1528] text-sm"
        />
      </div>

      <div className="space-y-4">
        {filtered.map((a) => (
          <article key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-2">
            <div className="text-xs font-mono text-indigo-600 dark:text-indigo-400">{a.section}</div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{a.title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{a.body}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
