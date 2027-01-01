import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, ChevronDown, ShieldCheck, Cpu, Ticket, Coins, Smile, Sparkles, Moon, Sun } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { TixoraLogo } from './TixoraLogo.tsx';
import type { EmojiItem, PlanItem, PublicConfig } from '../types/index.ts';

interface LandingPageProps {
  config: PublicConfig | null;
  onLoginClick: () => void;
  onOpenWiki: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  isAuthenticated: boolean;
  onEnterDashboard: () => void;
}

const FAQS = [
  {
    q: 'How do I sign in to Tixora?',
    a: 'Tixora authenticates exclusively through Discord OAuth2 (scopes: identify, guilds). No email password or Google sign-in is required.',
  },
  {
    q: 'Do I need to create or host my own separate Discord bot?',
    a: 'No. One official Tixora Main Bot handles all commands and tickets. Simply invite it to your Discord server and configure every panel, welcome message, AI prompt, emoji pack, and subscription plan directly per server.',
  },
  {
    q: 'What is included in the Tixora Coins (TXC) economy?',
    a: 'Tixora keeps the economy intentionally simple and clean: Daily Rewards, Balance & Currency checks, secure atomic Transfers, and User Profiles—plus purchasing eligible subscription plans.',
  },
  {
    q: 'How do custom Discord emojis work?',
    a: 'Tixora generates 16 ready-to-use branded PNG emojis and accepts PNG, GIF, JPEG, and WEBP uploads. You can push them straight to your bot application or Discord server via the real Discord API and use them automatically in bot replies.',
  },
  {
    q: 'What does the Premium AI Assistant do?',
    a: 'It helps admins architect complete ticket panels from a short description, enhances rough prompts and welcome messages, and assists both staff and users inside open tickets with instant replies, summaries, and triage.',
  },
];

export function LandingPage({
  config,
  onLoginClick,
  onOpenWiki,
  theme,
  onToggleTheme,
  isAuthenticated,
  onEnterDashboard,
}: LandingPageProps) {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [builtInEmojis, setBuiltInEmojis] = useState<EmojiItem[]>([]);
  const [overview, setOverview] = useState<{
    registeredUsers: number;
    connectedServers: number;
    totalTickets: number;
    totalEmojis: number;
    mainBotGuilds?: number;
  } | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    apiRequest<{ plans: PlanItem[] }>('/api/public/plans').then((d) => setPlans(d.plans)).catch(() => undefined);
    apiRequest<{ emojis: EmojiItem[] }>('/api/public/emojis/builtin').then((d) => setBuiltInEmojis(d.emojis)).catch(() => undefined);
    apiRequest<typeof overview>('/api/public/overview').then((d) => setOverview(d)).catch(() => undefined);
  }, []);

  const primaryCta = isAuthenticated ? onEnterDashboard : onLoginClick;
  const primaryLabel = isAuthenticated ? 'Open Dashboard' : 'Sign in with Discord';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#060A16] dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#060A16]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="whitespace-nowrap shrink-0">
            <TixoraLogo size={28} />
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a href="#capabilities" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#main-bot" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Main Bot
            </a>
            <a href="#emojis" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Emojis
            </a>
            <a href="#plans" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Plans
            </a>
            <button
              type="button"
              onClick={onOpenWiki}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Wiki
            </button>
          </nav>

          <button
            type="button"
            onClick={primaryCta}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {primaryLabel}
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800/70">
          <div className="absolute inset-0 pointer-events-none">
            <img
              src="/src/assets/images/tixora_hero_backdrop_1798764503233.jpg"
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-20 dark:opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-slate-50/70 via-slate-50/85 to-slate-50 dark:from-[#060A16]/60 dark:via-[#060A16]/75 dark:to-[#060A16]" />
          </div>

          <div className="relative max-w-6xl mx-auto px-6 py-24 lg:py-32">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-3xl"
            >
              <p className="text-xs font-medium tracking-wide text-indigo-600 dark:text-indigo-400">
                Enterprise Discord Support Ecosystem · Multi-Bot Runtime · Discord OAuth2 Only
              </p>
              <h1 className="mt-4 font-display text-[clamp(2.4rem,4.5vw,3.9rem)] font-bold leading-[1.08] tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                Your Discord Support, Reimagined.
              </h1>
              <p className="mt-6 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                One official Tixora Main Bot powers every Discord server with isolated ticket panels, custom emojis, clean TXC economy, per-server plans, and a Premium AI support assistant.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={primaryCta}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-6 py-3 text-sm transition-colors cursor-pointer"
                >
                  <span>{primaryLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#plans"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 text-slate-800 dark:text-slate-200 font-medium px-5 py-3 text-sm transition-colors"
                >
                  Compare Plans
                </a>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white px-2 py-2 cursor-pointer"
                  aria-label="Toggle light and dark theme"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
                </button>
              </div>
            </motion.div>

            {/* Real Live Platform Counters from Backend (never fake numbers) */}
            {overview && (
              <div className="mt-16 pt-8 border-t border-slate-200 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-8">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Registered Accounts</div>
                  <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
                    {overview.registeredUsers.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Connected Servers</div>
                  <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
                    {overview.connectedServers.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Support Tickets</div>
                  <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
                    {overview.totalTickets.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Library Emojis</div>
                  <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
                    {overview.totalEmojis.toLocaleString()}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Core Capabilities Asymmetric Grid */}
        <section id="capabilities" className="max-w-6xl mx-auto px-6 py-24">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Built for real Discord operations
            </h2>
            <p className="mt-3 text-slate-600 dark:text-slate-400">
              Every module shares a single backend, strict multi-tenant isolation, and server-side entitlement checks.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-6 gap-5">
            <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-hidden flex flex-col">
              <div className="relative h-48 w-full overflow-hidden">
                <img
                  src="/src/assets/images/tixora_ticket_banner_1798764504308.jpg"
                  alt="Tixora Ticket Engine banner"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0E1528] via-[#0E1528]/40 to-transparent" />
              </div>
              <div className="p-6 flex-1">
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium">
                  <Ticket className="w-4 h-4" />
                  <span>01. Advanced Ticket Engine</span>
                </div>
                <h3 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                  Multi-step forms, smart routing, transcripts, and escalations
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Build unlimited panel designs with conditional inputs, duplicate detection, VIP priority queues, staff shift limits, merge/split controls, pinned messages, edit/delete histories, and exportable HTML/PDF transcripts.
                </p>
              </div>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 text-xs font-medium">
                  <Sparkles className="w-4 h-4" />
                  <span>02. Premium AI Assistant</span>
                </div>
                <h3 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                  Architect panels, enhance prompts, assist tickets
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Describe your support workflow in English or Arabic and let Tixora generate complete ticket panels, polish admin prompts, summarize conversations, detect sentiment, and draft replies inside open tickets.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                Available on Premium, Business, and Custom plans
              </div>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 text-xs font-medium">
                <Coins className="w-4 h-4" />
                <span>03. Simple TXC Economy</span>
              </div>
              <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                Clean, atomic Tixora Coins
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Strictly focused on five essentials: Daily Rewards, Balance, Currency lookup, atomic Transfers, and User Profiles. Zero gambling, zero bloat.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
                <ShieldCheck className="w-4 h-4" />
                <span>04. Owner Control Center</span>
              </div>
              <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                Full platform governance
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Dedicated <span className="font-mono text-xs">OWNER_ID</span>-verified console covering users, bots, servers, custom plans, approvals, premium grants, TXC economy, emojis, monitoring, and audit logs.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium">
                <Cpu className="w-4 h-4" />
                <span>05. Per-Server Architecture</span>
              </div>
              <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                One bot, isolated server rules
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Every Discord server gets independent ticket panels, channels, welcome messages, inactivity timers, staff shifts, AI system prompts, and Premium entitlements.
              </p>
            </div>
          </div>
        </section>

        {/* Main Bot Per-Server Split Showcase */}
        <section id="main-bot" className="border-y border-slate-200 dark:border-slate-800/70 bg-white dark:bg-[#090F20]">
          <div className="max-w-6xl mx-auto px-6 py-24 grid grid-cols-1 lg:grid-cols-2 gap-12 items-stretch">
            <div className="flex flex-col justify-center">
              <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">Tixora Main Bot</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                One unified bot, customized for every server
              </h2>
              <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                No tokens to paste or bots to host yourself. Invite the official Tixora Main Bot once, and manage every server&apos;s panels, automations, staff roles, custom emojis, and subscription plan right inside your dashboard.
              </p>
              <ol className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li>01. Sign in exclusively with Discord OAuth2</li>
                <li>02. Invite the official Tixora Main Bot to your server</li>
                <li>03. Configure channels, welcome text, and auto-close timers</li>
                <li>04. Push the 16 custom Tixora PNG emojis to Discord replies</li>
                <li>05. Activate AI Assistant and Premium plans per server</li>
              </ol>
              <div className="mt-8">
                <button
                  type="button"
                  onClick={primaryCta}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-5 py-2.5 text-sm transition-colors cursor-pointer"
                >
                  Configure Your Server
                </button>
              </div>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <img
                src="/src/assets/images/tixora_bot_studio_1798764503830.jpg"
                alt="Tixora Main Bot per-server infrastructure"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover min-h-[280px]"
              />
            </div>
          </div>
        </section>

        {/* Custom Emoji Library Showcase */}
        <section id="emojis" className="max-w-6xl mx-auto px-6 py-24 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 order-2 lg:order-1">
            <img
              src="/src/assets/images/tixora_emoji_showcase_1798764504826.jpg"
              alt="Tixora Custom Emoji Manager icon vault"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="order-1 lg:order-2">
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 text-xs font-medium">
              <Smile className="w-4 h-4" />
              <span>Tixora Emoji Manager</span>
            </div>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Custom emojis uploaded straight to your Discord bot
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Every Tixora workspace ships with 16 custom-rendered PNG icons for tickets, daily claims, transfers, alerts, AI, and premium replies. Push the entire pack to Discord in one click and automatically embed live <span className="font-mono text-xs">&lt;:name:id&gt;</span> syntax in every bot command.
            </p>
            {builtInEmojis.length > 0 && (
              <div className="mt-6 grid grid-cols-8 gap-2">
                {builtInEmojis.slice(0, 16).map((emoji) => (
                  <div
                    key={emoji.id}
                    title={`:${emoji.name}:`}
                    className="aspect-square rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-1.5 flex items-center justify-center"
                  >
                    <img
                      src={emoji.imageUrl}
                      alt={emoji.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Subscription Plans */}
        <section id="plans" className="border-t border-slate-200 dark:border-slate-800/70 bg-white dark:bg-[#090F20]">
          <div className="max-w-6xl mx-auto px-6 py-24">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Transparent plans controlled by server entitlements
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-400">
                Purchase eligible tiers directly with Tixora Coins ({config?.currencySymbol || 'TXC'}) or submit a manual request for owner approval.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
              {plans.map((plan) => {
                const isHighlight = plan.tier === 'PREMIUM';
                return (
                  <div
                    key={plan.id}
                    className={`rounded-xl border p-5 flex flex-col ${
                      isHighlight
                        ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/25'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1528]'
                    }`}
                  >
                    <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">{plan.tagline}</div>
                    <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{plan.name}</h3>
                    <div className="mt-3 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                      {plan.txcPrice === 0 ? 'Free' : `${plan.txcPrice.toLocaleString()} ${config?.currencySymbol || 'TXC'}`}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {plan.txcPrice === 0 ? 'Forever' : `Per ${plan.durationDays} days`}
                    </div>

                    <ul className="mt-5 space-y-2 text-xs text-slate-700 dark:text-slate-300 flex-1">
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" /><span>{plan.limits['maxServers']} servers on Main Bot</span></li>
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" /><span>{plan.limits['maxTicketPanels']} ticket panels</span></li>
                      <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" /><span>{plan.limits['maxCustomEmojis']} custom emoji slots</span></li>
                      {plan.tier !== 'FREE' && (
                        <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-indigo-500 shrink-0" /><span>Per-server configuration &amp; limits</span></li>
                      )}
                      {plan.features['aiAssistant'] && (
                        <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-purple-500 shrink-0" /><span>AI Assistant ({plan.limits['aiRequestsPerDay']}/day)</span></li>
                      )}
                      {plan.features['automations'] && (
                        <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-blue-500 shrink-0" /><span>Automations &amp; Webhooks</span></li>
                      )}
                    </ul>

                    <button
                      type="button"
                      onClick={primaryCta}
                      className={`mt-6 w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        isHighlight
                          ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {plan.txcPrice === 0 ? 'Start Free' : 'Get Started'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="max-w-4xl mx-auto px-6 py-24">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Frequently asked questions
          </h2>
          <div className="mt-8 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left text-sm sm:text-base font-medium text-slate-900 dark:text-white cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <p className="pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#060A16]">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <TixoraLogo size={22} />
          <div className="flex items-center gap-6">
            <button type="button" onClick={onOpenWiki} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
              Documentation &amp; Wiki
            </button>
            <a href={config?.communityUrl || 'https://discord.com'} target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
              Community
            </a>
            <a href={config?.supportUrl || 'https://discord.com'} target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
              Support
            </a>
          </div>
          <span>&copy; {new Date().getFullYear()} Tixora. All rights reserved.</span>
        </div>
      </footer>
    </div>
  );
}
