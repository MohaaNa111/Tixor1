import { useEffect, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { apiRequest } from './lib/api.ts';
import { ToastProvider, useToast } from './components/Toast.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { DashboardLayout } from './components/DashboardLayout.tsx';
import { OverviewView } from './components/views/OverviewView.tsx';
import { ServersView } from './components/views/ServersView.tsx';
import { TicketsView } from './components/views/TicketsView.tsx';
import { TicketPanelsView } from './components/views/TicketPanelsView.tsx';
import { AiAssistantView } from './components/views/AiAssistantView.tsx';
import { StaffView } from './components/views/StaffView.tsx';
import { AnalyticsView } from './components/views/AnalyticsView.tsx';
import { AutomationsView } from './components/views/AutomationsView.tsx';
import { CommandsView } from './components/views/CommandsView.tsx';
import { EconomyView } from './components/views/EconomyView.tsx';
import { DailyRewardsView } from './components/views/DailyRewardsView.tsx';
import { ProfileView } from './components/views/ProfileView.tsx';
import { EmojisView } from './components/views/EmojisView.tsx';
import { SubscriptionView } from './components/views/SubscriptionView.tsx';
import { PremiumView } from './components/views/PremiumView.tsx';
import { NotificationsView } from './components/views/NotificationsView.tsx';
import { ActivityLogsView } from './components/views/ActivityLogsView.tsx';
import { IntegrationsView } from './components/views/IntegrationsView.tsx';
import { SettingsView } from './components/views/SettingsView.tsx';
import { WikiView } from './components/views/WikiView.tsx';
import { SupportView } from './components/views/SupportView.tsx';
import { OwnerControlCenter } from './components/views/OwnerControlCenter.tsx';
import type { DashboardRoute, PublicConfig, SessionState } from './types/index.ts';

function TixoraApp() {
  const { notify } = useToast();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [booting, setBooting] = useState(true);
  const [mode, setMode] = useState<'landing' | 'wiki' | 'dashboard'>('landing');
  const [route, setRoute] = useState<DashboardRoute>('overview');
  const [authOpen, setAuthOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('tixora_theme') : null;
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('tixora_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const data = await apiRequest<SessionState>('/api/auth/me');
      setSession(data);
      return data;
    } catch {
      setSession(null);
      return null;
    }
  }, []);

  useEffect(() => {
    Promise.all([
      apiRequest<PublicConfig>('/api/public/config').then(setConfig).catch(() => undefined),
      loadSession(),
    ]).finally(() => setBooting(false));
  }, [loadSession]);

  // Authenticated WebSocket for real-time updates
  useEffect(() => {
    if (!session) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { event?: string };
        if (['wallet_updated', 'ticket_updated', 'ticket_message', 'bot_updated', 'notification'].includes(msg.event || '')) {
          setRefreshSignal((s) => s + 1);
          if (msg.event === 'wallet_updated' || msg.event === 'notification') {
            loadSession().catch(() => undefined);
          }
        }
      } catch {
        // ignore malformed frames
      }
    };
    return () => ws.close();
  }, [session?.user.id, loadSession]);

  const handleAuthSuccess = async () => {
    setAuthOpen(false);
    const data = await loadSession();
    if (data) {
      notify(`Welcome to Tixora, ${data.user.globalName || data.user.username}!`, 'success');
      setMode('dashboard');
      setRoute('overview');
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear locally regardless
    }
    setSession(null);
    setMode('landing');
    notify('Signed out of Tixora.', 'info');
  };

  const handleNavigate = (r: DashboardRoute) => {
    if (r === 'owner' && !session?.entitlements.isOwner) {
      notify('Owner permissions required.', 'error');
      return;
    }
    setRoute(r);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#060A16] text-slate-500 dark:text-slate-400 text-sm">
        Loading Tixora...
      </div>
    );
  }

  if (mode === 'wiki' && !session) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#060A16] text-slate-900 dark:text-slate-100 p-6 sm:p-10">
        <WikiView onBack={() => setMode('landing')} />
      </div>
    );
  }

  if (!session || mode === 'landing') {
    return (
      <>
        <LandingPage
          config={config}
          onLoginClick={() => setAuthOpen(true)}
          onOpenWiki={() => setMode('wiki')}
          theme={theme}
          onToggleTheme={toggleTheme}
          isAuthenticated={Boolean(session)}
          onEnterDashboard={() => setMode('dashboard')}
        />
        <AuthModal
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          onSuccess={handleAuthSuccess}
          config={config}
        />
      </>
    );
  }

  const renderView = () => {
    switch (route) {
      case 'overview':
        return <OverviewView session={session} config={config} onNavigate={handleNavigate} />;
      case 'servers':
        return <ServersView config={config} onNavigate={handleNavigate} />;
      case 'tickets':
        return <TicketsView session={session} onNavigate={handleNavigate} refreshSignal={refreshSignal} />;
      case 'panels':
        return <TicketPanelsView onNavigate={handleNavigate} />;
      case 'ai-assistant':
        return <AiAssistantView session={session} onNavigate={handleNavigate} />;
      case 'staff':
        return <StaffView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'automations':
        return <AutomationsView />;
      case 'commands':
        return <CommandsView />;
      case 'economy':
        return <EconomyView refreshSignal={refreshSignal} onWalletUpdated={() => void loadSession()} />;
      case 'daily':
        return <DailyRewardsView onWalletUpdated={() => void loadSession()} />;
      case 'profile':
        return <ProfileView session={session} onUpdated={() => void loadSession()} />;
      case 'emojis':
        return <EmojisView />;
      case 'subscription':
        return <SubscriptionView onUpdated={() => void loadSession()} />;
      case 'premium':
        return <PremiumView session={session} onNavigate={handleNavigate} />;
      case 'notifications':
        return <NotificationsView onReadAll={() => void loadSession()} />;
      case 'activity':
        return <ActivityLogsView />;
      case 'integrations':
        return <IntegrationsView />;
      case 'settings':
        return <SettingsView session={session} config={config} theme={theme} onToggleTheme={toggleTheme} onUpdated={() => void loadSession()} />;
      case 'wiki':
        return <WikiView />;
      case 'support':
        return <SupportView />;
      case 'owner':
        return session.entitlements.isOwner ? <OwnerControlCenter /> : <OverviewView session={session} config={config} onNavigate={handleNavigate} />;
      default:
        return <OverviewView session={session} config={config} onNavigate={handleNavigate} />;
    }
  };

  return (
    <DashboardLayout
      session={session}
      route={route}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
      theme={theme}
      onToggleTheme={toggleTheme}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={route}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
        >
          {renderView()}
        </motion.div>
      </AnimatePresence>
    </DashboardLayout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <TixoraApp />
    </ToastProvider>
  );
}
