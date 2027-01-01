import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard, Server, Ticket, LayoutTemplate, Sparkles, Users, BarChart3,
  Workflow, Terminal, Coins, Gift, User, Smile, CreditCard, Crown, Bell, Activity, Plug,
  Settings, BookOpen, LifeBuoy, ShieldAlert, Menu, X, Moon, Sun, LogOut,
} from 'lucide-react';
import { TixoraLogo } from './TixoraLogo.tsx';
import type { DashboardRoute, SessionState } from '../types/index.ts';

interface DashboardLayoutProps {
  session: SessionState;
  route: DashboardRoute;
  onNavigate: (r: DashboardRoute) => void;
  onLogout: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  children: ReactNode;
}

interface NavItem {
  id: DashboardRoute;
  label: string;
  icon: typeof LayoutDashboard;
  ownerOnly?: boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'servers', label: 'My Servers', icon: Server },
    ],
  },
  {
    title: 'Support & AI',
    items: [
      { id: 'tickets', label: 'Tickets', icon: Ticket },
      { id: 'panels', label: 'Ticket Panels', icon: LayoutTemplate },
      { id: 'ai-assistant', label: 'AI Assistant', icon: Sparkles },
      { id: 'staff', label: 'Staff Management', icon: Users },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'automations', label: 'Automations', icon: Workflow },
      { id: 'commands', label: 'Commands', icon: Terminal },
    ],
  },
  {
    title: 'Economy & Identity',
    items: [
      { id: 'economy', label: 'Economy', icon: Coins },
      { id: 'daily', label: 'Daily Rewards', icon: Gift },
      { id: 'profile', label: 'Profile', icon: User },
      { id: 'emojis', label: 'Custom Emojis', icon: Smile },
    ],
  },
  {
    title: 'Account & System',
    items: [
      { id: 'subscription', label: 'Subscription', icon: CreditCard },
      { id: 'premium', label: 'Premium', icon: Crown },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'activity', label: 'Activity Logs', icon: Activity },
      { id: 'integrations', label: 'Integrations', icon: Plug },
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'wiki', label: 'Documentation', icon: BookOpen },
      { id: 'support', label: 'Support', icon: LifeBuoy },
      { id: 'owner', label: 'Control Center', icon: ShieldAlert, ownerOnly: true },
    ],
  },
];

export function DashboardLayout({
  session,
  route,
  onNavigate,
  onLogout,
  theme,
  onToggleTheme,
  children,
}: DashboardLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === route)?.label || 'Overview';

  const handleSelect = (id: DashboardRoute) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#090F20] border-r border-slate-200 dark:border-slate-800/80">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 shrink-0">
        <button type="button" onClick={() => handleSelect('overview')} className="cursor-pointer">
          <TixoraLogo size={26} />
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-slate-400 hover:text-slate-700 dark:hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((i) => !i.ownerOnly || session.entitlements.isOwner);
          if (!items.length) return null;
          return (
            <div key={group.title}>
              <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-500">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-indigo-600/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                          : item.ownerOnly
                          ? 'text-purple-700 dark:text-purple-400 hover:bg-purple-500/10'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {item.id === 'notifications' && session.unreadNotifications > 0 && (
                        <span className="ml-auto font-mono text-[11px] text-indigo-600 dark:text-indigo-300 tabular-nums">
                          {session.unreadNotifications}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center gap-3 px-2 py-2">
          {session.user.avatar ? (
            <img
              src={session.user.avatar}
              alt={session.user.username}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-300 dark:border-slate-700"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-indigo-600 text-white flex items-center justify-center font-semibold text-sm shrink-0">
              {session.user.username.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {session.user.globalName || session.user.username}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
              {session.entitlements.planName} · {session.wallet.balance.toLocaleString()} {session.economySettings.currencySymbol}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="text-slate-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#060A16] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-slate-950/60 backdrop-blur-xs"
            aria-label="Close menu overlay"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#060A16]/85 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden text-slate-600 dark:text-slate-300"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">Tixora</span>
              <span className="text-slate-400 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {activeLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {session.unreadNotifications > 0 && (
                <span className="sr-only">{session.unreadNotifications} unread</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('daily')}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Claim Daily
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
