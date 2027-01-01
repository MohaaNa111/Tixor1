export interface UserProfile {
  id: string;
  username: string;
  globalName: string;
  avatar: string | null;
  banner: string | null;
  accountCreatedAt: string;
  joinedAt: string;
  lastLoginAt: string;
  profileVisibility: 'public' | 'private';
  bio: string;
  language: 'en' | 'ar';
  theme: 'dark' | 'light';
  customAccent: string;
  notificationPrefs: {
    tickets: boolean;
    economy: boolean;
    subscriptions: boolean;
    bots: boolean;
    emojis: boolean;
    system: boolean;
    discordDm: boolean;
  };
}

export interface WalletData {
  userId: string;
  balance: number;
  totalEarned: number;
  totalReceived: number;
  totalSent: number;
  totalDailyClaims: number;
  lastDailyClaim: string | null;
}

export interface EntitlementsData {
  userId: string;
  isOwner: boolean;
  planId: string;
  planTier: 'FREE' | 'BASIC' | 'PRO' | 'PREMIUM' | 'BUSINESS' | 'CUSTOM';
  planName: string;
  subscriptionStatus: 'active' | 'expired' | 'free';
  expiresAt: string | null;
  hasPremium: boolean;
  features: Record<string, boolean>;
  limits: Record<string, number>;
  aiUsedToday: number;
  aiRemainingToday: number;
}

export interface EconomySettings {
  currencyName: string;
  currencySymbol: string;
  dailyEnabled: boolean;
  dailyAmount: number;
  dailyCooldownHours: number;
  dailySuccessMessage: string;
  dailyCooldownMessage: string;
  transfersEnabled: boolean;
  minimumTransfer: number;
  maximumTransfer: number;
  txcPurchaseEnabled: boolean;
  manualRequestEnabled: boolean;
}

export interface SessionState {
  user: UserProfile;
  wallet: WalletData;
  entitlements: EntitlementsData;
  unreadNotifications: number;
  serversCount: number;
  economySettings: EconomySettings;
  platform: {
    name: string;
    shortName: string;
    tagline: string;
    maintenanceMode: boolean;
    geminiConfigured: boolean;
  };
}

export interface PlanItem {
  id: string;
  tier: string;
  name: string;
  tagline: string;
  description: string;
  txcPrice: number;
  durationDays: number;
  enabled: boolean;
  limits: Record<string, number>;
  features: Record<string, boolean>;
}

export interface EmojiItem {
  id: string;
  ownerId: string | null;
  isBuiltIn: boolean;
  name: string;
  category: string;
  usageSlot: string | null;
  animated: boolean;
  mimeType: string;
  fileSizeBytes: number;
  imageUrl: string;
  discordEmojiId: string | null;
  discordGuildId: string | null;
  discordAppId: string | null;
  discordCdnUrl: string | null;
  discordSyntax: string | null;
  fallbackUnicode: string;
  uploadStatus: string;
  lastUploadError: string | null;
}

export interface PublicConfig {
  platformName: string;
  shortName: string;
  tagline: string;
  communityUrl: string;
  supportUrl: string;
  currencyName: string;
  currencySymbol: string;
  maintenanceMode: boolean;
  oauthConfigured: boolean;
  mainBotConfigured: boolean;
  mainBotInviteUrl: string | null;
  geminiConfigured: boolean;
  ownerIdConfigured: boolean;
  redirectUri: string;
}

export type DashboardRoute =
  | 'overview'
  | 'servers'
  | 'tickets'
  | 'panels'
  | 'ai-assistant'
  | 'staff'
  | 'analytics'
  | 'automations'
  | 'commands'
  | 'economy'
  | 'daily'
  | 'profile'
  | 'emojis'
  | 'subscription'
  | 'premium'
  | 'notifications'
  | 'activity'
  | 'integrations'
  | 'settings'
  | 'wiki'
  | 'support'
  | 'owner';
