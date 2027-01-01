import fs from 'node:fs';
import path from 'node:path';
import { buildBuiltInTixoraEmojis } from './emojiPack.ts';
import { generateSecureId } from './crypto.ts';
import type {
  AuditLogRecord,
  NotificationRecord,
  PlanRecord,
  TixoraDatabase,
  UserRecord,
  UserWalletRecord,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'tixora-store.json');

function buildDefaultPlans(): Record<string, PlanRecord> {
  const now = new Date().toISOString();
  const plans: PlanRecord[] = [
    {
      id: 'plan_free',
      tier: 'FREE',
      name: 'Free',
      tagline: 'For new Discord communities',
      description: 'Basic ticket system, daily TXC rewards, currency commands, profile card, and built-in Tixora emojis.',
      txcPrice: 0,
      durationDays: 3650,
      enabled: true,
      isCustom: false,
      limits: {
        maxServers: 1,
        maxBots: 1,
        maxTicketPanels: 2,
        maxCustomEmojis: 5,
        maxStaffPerServer: 5,
        maxAutomations: 2,
        maxApiKeys: 0,
        aiRequestsPerDay: 0,
      },
      features: {
        basicTickets: true,
        advancedTickets: false,
        customEmbeds: false,
        customForms: false,
        automations: false,
        webhooks: false,
        advancedAnalytics: false,
        customBranding: false,
        customBotCreation: false,
        advancedEmojiManagement: false,
        aiAssistant: false,
        apiAccess: false,
        prioritySupport: false,
        premiumBadges: false,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plan_basic',
      tier: 'BASIC',
      name: 'Basic',
      tagline: 'For growing support teams',
      description: 'More ticket panels, custom embeds, expanded staff roles, additional custom emoji slots, and richer analytics.',
      txcPrice: 500,
      durationDays: 30,
      enabled: true,
      isCustom: false,
      limits: {
        maxServers: 3,
        maxBots: 1,
        maxTicketPanels: 6,
        maxCustomEmojis: 15,
        maxStaffPerServer: 15,
        maxAutomations: 6,
        maxApiKeys: 1,
        aiRequestsPerDay: 0,
      },
      features: {
        basicTickets: true,
        advancedTickets: true,
        customEmbeds: true,
        customForms: false,
        automations: false,
        webhooks: false,
        advancedAnalytics: true,
        customBranding: false,
        customBotCreation: false,
        advancedEmojiManagement: false,
        aiAssistant: false,
        apiAccess: false,
        prioritySupport: false,
        premiumBadges: false,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plan_pro',
      tier: 'PRO',
      name: 'Pro',
      tagline: 'For active multi-channel servers',
      description: 'Multi-step conditional forms, automations, webhooks, custom branding, advanced analytics, and full emoji manager.',
      txcPrice: 1200,
      durationDays: 30,
      enabled: true,
      isCustom: false,
      limits: {
        maxServers: 6,
        maxBots: 2,
        maxTicketPanels: 15,
        maxCustomEmojis: 35,
        maxStaffPerServer: 40,
        maxAutomations: 20,
        maxApiKeys: 3,
        aiRequestsPerDay: 15,
      },
      features: {
        basicTickets: true,
        advancedTickets: true,
        customEmbeds: true,
        customForms: true,
        automations: true,
        webhooks: true,
        advancedAnalytics: true,
        customBranding: true,
        customBotCreation: false,
        advancedEmojiManagement: true,
        aiAssistant: false,
        apiAccess: true,
        prioritySupport: false,
        premiumBadges: false,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plan_premium',
      tier: 'PREMIUM',
      name: 'Premium',
      tagline: 'For custom-branded Discord operations',
      description: 'Expanded per-server Main Bot configuration, AI Support Assistant (ticket architect, prompt enhancer & live ticket copilot), premium badge, and expanded emoji uploads.',
      txcPrice: 2500,
      durationDays: 30,
      enabled: true,
      isCustom: false,
      limits: {
        maxServers: 12,
        maxBots: 3,
        maxTicketPanels: 35,
        maxCustomEmojis: 75,
        maxStaffPerServer: 100,
        maxAutomations: 50,
        maxApiKeys: 10,
        aiRequestsPerDay: 150,
      },
      features: {
        basicTickets: true,
        advancedTickets: true,
        customEmbeds: true,
        customForms: true,
        automations: true,
        webhooks: true,
        advancedAnalytics: true,
        customBranding: true,
        customBotCreation: true,
        advancedEmojiManagement: true,
        aiAssistant: true,
        apiAccess: true,
        prioritySupport: true,
        premiumBadges: true,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plan_business',
      tier: 'BUSINESS',
      name: 'Business',
      tagline: 'For large organizations and networks',
      description: 'Multiple hosted custom bots, enterprise server management, high-quota AI Assistant, priority support, and organization emoji libraries.',
      txcPrice: 6000,
      durationDays: 30,
      enabled: true,
      isCustom: false,
      limits: {
        maxServers: 50,
        maxBots: 10,
        maxTicketPanels: 150,
        maxCustomEmojis: 250,
        maxStaffPerServer: 500,
        maxAutomations: 200,
        maxApiKeys: 50,
        aiRequestsPerDay: 1000,
      },
      features: {
        basicTickets: true,
        advancedTickets: true,
        customEmbeds: true,
        customForms: true,
        automations: true,
        webhooks: true,
        advancedAnalytics: true,
        customBranding: true,
        customBotCreation: true,
        advancedEmojiManagement: true,
        aiAssistant: true,
        apiAccess: true,
        prioritySupport: true,
        premiumBadges: true,
      },
      createdAt: now,
      updatedAt: now,
    },
  ];
  return Object.fromEntries(plans.map((p) => [p.id, p]));
}

function buildInitialDatabase(): TixoraDatabase {
  const now = new Date().toISOString();
  const builtInEmojis = buildBuiltInTixoraEmojis();
  const emojiMap = Object.fromEntries(builtInEmojis.map((e) => [e.id, e]));

  return {
    users: {},
    sessions: {},
    servers: {},
    bots: {},
    botLogs: [],
    plans: buildDefaultPlans(),
    subscriptions: {},
    subscriptionRequests: {},
    premiumGrants: {},
    wallets: {},
    transactions: [],
    economySettings: {
      currencyName: 'Tixora Coins',
      currencySymbol: 'TXC',
      dailyEnabled: true,
      dailyAmount: 100,
      dailyCooldownHours: 24,
      dailySuccessMessage: 'Daily Reward Claimed! You received {amount} {symbol}.',
      dailyCooldownMessage: 'You have already claimed your daily reward. Next reward available in {remaining}.',
      dailyRewardEmoji: 'daily',
      transfersEnabled: true,
      minimumTransfer: 1,
      maximumTransfer: 100000,
      txcPurchaseEnabled: true,
      manualRequestEnabled: true,
      updatedAt: now,
    },
    emojis: emojiMap,
    emojiUploadHistory: [],
    ticketPanels: {},
    tickets: {},
    ticketMessages: [],
    staffMembers: {},
    automations: {},
    notifications: [],
    auditLogs: [],
    apiKeys: {},
    webhooks: {},
    supportRequests: {},
    aiTemplates: {},
    ticketTemplates: {},
    knowledgeBase: {},
    globalSettings: {
      platformName: 'Tixora',
      shortName: 'TX',
      tagline: 'Your Discord Support, Reimagined.',
      primaryColor: '#6366F1',
      accentColor: '#3B82F6',
      communityUrl: 'https://discord.com',
      supportUrl: 'https://discord.com',
      registrationEnabled: true,
      maintenanceMode: false,
      maintenanceMessage: 'Tixora is currently performing scheduled maintenance. Please check back shortly.',
      botCreationEnabled: true,
      emojiUploadsEnabled: true,
      allowedEmojiFormats: ['image/png', 'image/gif', 'image/jpeg', 'image/webp'],
      maxEmojiFileSizeKb: 256,
      aiDailyUsageCount: {},
      apiRequestCount: 0,
      systemErrorCount: 0,
      updatedAt: now,
    },
    nextTicketNumber: 1,
  };
}

class TixoraStore {
  private db: TixoraDatabase | null = null;
  private txChain: Promise<unknown> = Promise.resolve();

  private ensureLoaded(): TixoraDatabase {
    if (this.db) return this.db;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<TixoraDatabase>;
        const defaults = buildInitialDatabase();
        this.db = {
          ...defaults,
          ...parsed,
          economySettings: { ...defaults.economySettings, ...(parsed.economySettings || {}) },
          globalSettings: { ...defaults.globalSettings, ...(parsed.globalSettings || {}) },
          plans: parsed.plans && Object.keys(parsed.plans).length > 0 ? parsed.plans : defaults.plans,
          emojis: { ...defaults.emojis, ...(parsed.emojis || {}) },
          ticketTemplates: parsed.ticketTemplates || {},
          knowledgeBase: parsed.knowledgeBase || {},
          aiTemplates: parsed.aiTemplates || {},
          nextTicketNumber: parsed.nextTicketNumber || 1,
        };
        return this.db;
      } catch (err) {
        console.error('Failed to parse tixora-store.json, starting fresh backup:', err);
        const backupPath = `${DB_FILE}.corrupt.${Date.now()}`;
        try {
          fs.copyFileSync(DB_FILE, backupPath);
        } catch {
          // ignore
        }
      }
    }
    this.db = buildInitialDatabase();
    this.persistSync();
    return this.db;
  }

  private persistSync(): void {
    if (!this.db) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  public read(): TixoraDatabase {
    return this.ensureLoaded();
  }

  /**
   * Serialized atomic transaction wrapper. Guarantees race-free TXC transfers,
   * daily claims, plan purchases, and ticket numbering.
   */
  public transaction<T>(fn: (db: TixoraDatabase) => T | Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const db = this.ensureLoaded();
      const result = await fn(db);
      this.persistSync();
      return result;
    };
    const next = this.txChain.then(run, run);
    this.txChain = next.catch(() => undefined);
    return next;
  }

  public ensureWallet(db: TixoraDatabase, userId: string): UserWalletRecord {
    const existing = db.wallets[userId];
    if (existing) return existing;
    const wallet: UserWalletRecord = {
      userId,
      balance: 0,
      totalEarned: 0,
      totalReceived: 0,
      totalSent: 0,
      totalDailyClaims: 0,
      lastDailyClaim: null,
      updatedAt: new Date().toISOString(),
    };
    db.wallets[userId] = wallet;
    return wallet;
  }

  public addNotification(
    db: TixoraDatabase,
    userId: string,
    category: NotificationRecord['category'],
    title: string,
    message: string,
  ): NotificationRecord {
    const notif: NotificationRecord = {
      id: generateSecureId('ntf'),
      userId,
      category,
      title,
      message,
      read: false,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(notif);
    if (db.notifications.length > 2000) db.notifications.length = 2000;
    return notif;
  }

  public addAuditLog(
    db: TixoraDatabase,
    entry: Omit<AuditLogRecord, 'id' | 'timestamp'>,
  ): AuditLogRecord {
    const log: AuditLogRecord = {
      id: generateSecureId('aud'),
      ...entry,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs.unshift(log);
    if (db.auditLogs.length > 5000) db.auditLogs.length = 5000;
    return log;
  }

  public sanitizeUser(user: UserRecord): Omit<UserRecord, 'notificationPrefs'> & { notificationPrefs: UserRecord['notificationPrefs'] } {
    return { ...user };
  }

  public resetForTest(): void {
    this.db = buildInitialDatabase();
  }
}

export const store = new TixoraStore();
