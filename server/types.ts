import type { EncryptedSecret } from './crypto.ts';

export type PlanTier = 'FREE' | 'BASIC' | 'PRO' | 'PREMIUM' | 'BUSINESS' | 'CUSTOM';

export type EmojiCategoryId =
  | 'General'
  | 'Success'
  | 'Error'
  | 'Warning'
  | 'Information'
  | 'Tickets'
  | 'Economy'
  | 'Currency'
  | 'Premium'
  | 'Administration'
  | 'Bots'
  | 'Notifications'
  | 'Custom';

export interface UserRecord {
  id: string; // Discord user ID
  username: string;
  globalName: string;
  avatar: string | null;
  banner: string | null;
  accountCreatedAt: string;
  joinedAt: string;
  lastLoginAt: string;
  isBanned: boolean;
  banReason: string | null;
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

export interface SessionRecord {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  encryptedDiscordAccessToken: EncryptedSecret | null;
  tokenExpiresAt: string | null;
}

export interface DiscordServerRecord {
  id: string; // Guild ID
  ownerUserId: string;
  name: string;
  icon: string | null;
  memberCount: number;
  emojiLimit: number;
  connectedBotId: string | null;
  logChannelId: string;
  ticketCategoryId: string;
  supportRoleIds: string[];
  welcomeMessage: string;
  aiAutoAssist: boolean;
  aiSystemPrompt: string;
  inactivityCloseHours: number;
  isManageable: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BotStatus = 'online' | 'offline' | 'starting' | 'stopping' | 'error' | 'disabled';

export interface BotFeaturesConfig {
  ticketSystem: boolean;
  slashCommands: boolean;
  logging: boolean;
  welcomeMessages: boolean;
  autoResponses: boolean;
  customEmbeds: boolean;
  moderationIntegration: boolean;
  notificationSystem: boolean;
  aiTicketAssist: boolean;
}

export interface BotRecord {
  id: string;
  ownerId: string;
  isMainBot: boolean;
  name: string;
  description: string;
  discordBotId: string;
  discordUsername: string;
  avatarUrl: string | null;
  tokenFingerprint: string | null; // SHA-256 fingerprint for duplicate detection
  encryptedToken: EncryptedSecret | null;
  status: BotStatus;
  pid: number | null;
  pingMs: number;
  uptimeStartedAt: string | null;
  guildCount: number;
  memoryMb: number;
  cpuPercent: number;
  language: 'en' | 'ar';
  timezone: string;
  defaultPermissions: string;
  logChannelId: string;
  aiSystemPrompt: string;
  features: BotFeaturesConfig;
  lastError: string | null;
  disabledByOwner: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BotLogRecord {
  id: string;
  botId: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
}

export interface PlanLimits {
  maxServers: number;
  maxBots: number;
  maxTicketPanels: number;
  maxCustomEmojis: number;
  maxStaffPerServer: number;
  maxAutomations: number;
  maxApiKeys: number;
  aiRequestsPerDay: number;
}

export interface PlanFeatures {
  basicTickets: boolean;
  advancedTickets: boolean;
  customEmbeds: boolean;
  customForms: boolean;
  automations: boolean;
  webhooks: boolean;
  advancedAnalytics: boolean;
  customBranding: boolean;
  customBotCreation: boolean;
  advancedEmojiManagement: boolean;
  aiAssistant: boolean;
  apiAccess: boolean;
  prioritySupport: boolean;
  premiumBadges: boolean;
}

export interface PlanRecord {
  id: string;
  tier: PlanTier;
  name: string;
  tagline: string;
  description: string;
  txcPrice: number;
  durationDays: number;
  enabled: boolean;
  isCustom: boolean;
  limits: PlanLimits;
  features: PlanFeatures;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  planId: string;
  tier: PlanTier;
  status: 'active' | 'expired' | 'cancelled';
  startedAt: string;
  expiresAt: string;
  autoRenew: boolean;
  grantedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRequestRecord {
  id: string;
  userId: string;
  planId: string;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedDurationDays: number;
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface PremiumGrantRecord {
  id: string;
  targetType: 'user' | 'server' | 'bot';
  targetId: string;
  customEntitlements: Partial<PlanFeatures>;
  grantedBy: string;
  reason: string;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
}

/**
 * Simple TXC Economy ONLY: Daily, Balance, Currency, Transfer, Profile.
 * Strictly NO Work, Rob, Gambling, Betting, XP, Levels, Missions, Achievements, Inventory, or Economy Shop.
 */
export interface UserWalletRecord {
  userId: string;
  balance: number;
  totalEarned: number;
  totalReceived: number;
  totalSent: number;
  totalDailyClaims: number;
  lastDailyClaim: string | null;
  updatedAt: string;
}

export interface CurrencyTransactionRecord {
  id: string;
  senderId: string | null; // null for system/daily/owner grants
  recipientId: string;
  amount: number;
  transactionType: 'daily_reward' | 'transfer' | 'plan_purchase' | 'owner_add' | 'owner_remove' | 'owner_set';
  note: string;
  idempotencyKey: string | null;
  status: 'completed' | 'failed';
  timestamp: string;
}

export interface EconomySettingsRecord {
  currencyName: string;
  currencySymbol: string;
  dailyEnabled: boolean;
  dailyAmount: number;
  dailyCooldownHours: number;
  dailySuccessMessage: string;
  dailyCooldownMessage: string;
  dailyRewardEmoji: string;
  transfersEnabled: boolean;
  minimumTransfer: number;
  maximumTransfer: number;
  txcPurchaseEnabled: boolean;
  manualRequestEnabled: boolean;
  updatedAt: string;
}

export type EmojiUploadStatus =
  | 'Uploaded to Tixora Storage'
  | 'Successfully Uploaded to Discord'
  | 'Pending'
  | 'Failed';

export interface EmojiRecord {
  id: string;
  ownerId: string | null; // null = global Tixora library
  isBuiltIn: boolean;
  name: string;
  category: EmojiCategoryId;
  usageSlot: string | null; // e.g., 'daily', 'coin', 'ticket', 'success', 'error', etc.
  animated: boolean;
  mimeType: string;
  fileSizeBytes: number;
  imageDataBase64: string; // Stored strictly on server; served via /api/emojis/:id/image
  discordEmojiId: string | null;
  discordGuildId: string | null;
  discordAppId: string | null;
  discordCdnUrl: string | null;
  discordSyntax: string | null; // <:name:id> or <a:name:id>
  fallbackUnicode: string;
  uploadStatus: EmojiUploadStatus;
  lastUploadError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmojiUploadHistoryRecord {
  id: string;
  emojiId: string;
  emojiName: string;
  actorId: string;
  targetType: 'application' | 'guild' | 'storage';
  targetId: string;
  status: EmojiUploadStatus;
  errorMessage: string | null;
  timestamp: string;
}

export interface TicketPanelButton {
  id: string;
  label: string;
  category: string;
  style: 'primary' | 'secondary' | 'success' | 'danger';
  emoji: string;
}

export interface TicketFormField {
  id: string;
  step: number;
  label: string;
  type: 'text' | 'number' | 'dropdown' | 'multiple_choice' | 'file' | 'paragraph';
  placeholder: string;
  required: boolean;
  options?: string[];
  conditionalFieldId?: string;
  conditionalValue?: string;
  style?: 'short' | 'paragraph';
}

export interface TicketPanelRecord {
  id: string;
  ownerId: string;
  guildId: string;
  botId: string | null;
  name: string;
  designTemplate: 'classic' | 'minimal' | 'banner' | 'split' | 'compact';
  title: string;
  description: string;
  bannerUrl: string;
  backgroundUrl: string;
  thumbnailUrl: string;
  embedColor: string;
  footerText: string;
  welcomeMessage: string;
  language: 'en' | 'ar';
  categoryName: string;
  isSensitive: boolean;
  supportRoleIds: string[];
  allowedRoleIds: string[];
  logChannelId: string;
  ticketLimitPerUser: number;
  rateLimitPerMinute: number;
  autoCloseHours: number;
  inactivityWarningHours: number;
  scheduleStartAt: string | null;
  scheduleEndAt: string | null;
  useSelectMenu: boolean;
  buttons: TicketPanelButton[];
  formFields: TicketFormField[];
  aiAssistEnabled: boolean;
  aiSystemPrompt: string;
  autoRouteStaff: boolean;
  autoDetectPriority: boolean;
  duplicateDetection: boolean;
  viewsCount: number;
  openedCount: number;
  createdAt: string;
  updatedAt: string;
}

export type TicketStatus = 'open' | 'pending' | 'claimed' | 'escalated' | 'closed' | 'locked' | 'merged';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent' | 'emergency';
export type TicketSentiment = 'positive' | 'neutral' | 'frustrated' | 'urgent' | 'unknown';

export interface TicketMessageEditEntry {
  content: string;
  editedAt: string;
}

export interface TicketMessageRecord {
  id: string;
  ticketId: string;
  authorId: string;
  authorName: string;
  authorRole: 'user' | 'staff' | 'ai' | 'system';
  content: string;
  isPrivateNote: boolean;
  isPinned: boolean;
  attachments: string[];
  editedHistory: TicketMessageEditEntry[];
  deleted: boolean;
  deletedAt: string | null;
  createdAt: string;
}

export interface TicketTimelineEntry {
  id: string;
  action: string;
  actorId: string;
  actorName: string;
  detail: string;
  timestamp: string;
}

export interface TicketRecord {
  id: string;
  ownerId: string;
  guildId: string;
  panelId: string | null;
  channelId: string | null;
  ticketNumber: number;
  title: string;
  category: string;
  tags: string[];
  isSensitive: boolean;
  isEmergency: boolean;
  isVipCustomer: boolean;
  isDuplicateOf: string | null;
  mergedIntoTicketId: string | null;
  splitFromTicketId: string | null;
  creatorId: string;
  creatorName: string;
  language: 'en' | 'ar';
  status: TicketStatus;
  priority: TicketPriority;
  sentiment: TicketSentiment;
  claimedById: string | null;
  assignedStaffIds: string[];
  participantIds: string[];
  watcherIds: string[];
  bookmarkedByIds: string[];
  locked: boolean;
  escalatedToRole: string | null;
  scheduledCloseAt: string | null;
  reopenHistory: Array<{ reopenedBy: string; reason: string; timestamp: string }>;
  accessHistory: Array<{ userId: string; username: string; timestamp: string }>;
  timeline: TicketTimelineEntry[];
  rating: number | null;
  feedback: string | null;
  formResponses: Record<string, string>;
  aiSummary: string | null;
  aiSuggestedReply: string | null;
  transcriptArchived: boolean;
  followUpSentAt: string | null;
  createdAt: string;
  firstResponseAt: string | null;
  closedAt: string | null;
  updatedAt: string;
}

export type StaffAvailability = 'online' | 'busy' | 'break' | 'offline';

export interface StaffMemberRecord {
  id: string;
  ownerId: string;
  guildId: string;
  discordUserId: string;
  username: string;
  roleName: string;
  availability: StaffAvailability;
  shiftStart: string;
  shiftEnd: string;
  maxActiveTickets: number;
  allowedCategories: string[];
  permissions: string[];
  ticketsClaimed: number;
  ticketsClosed: number;
  avgResponseMinutes: number;
  privateNote: string;
  addedAt: string;
}

export interface TicketTemplateRecord {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  language: 'en' | 'ar';
  shortcut: string; // e.g., /billing
  content: string;
  createdAt: string;
}

export interface KnowledgeBaseEntry {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  question: string;
  answer: string;
  tags: string[];
  language: 'en' | 'ar';
  useCount: number;
  createdAt: string;
}

export interface AutomationRecord {
  id: string;
  ownerId: string;
  guildId: string;
  botId: string | null;
  name: string;
  type: 'auto_close' | 'inactivity_reminder' | 'welcome_message' | 'auto_response' | 'ai_auto_assist' | 'webhook_event';
  trigger: string;
  action: string;
  enabled: boolean;
  lastTriggeredAt: string | null;
  executionCount: number;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  category: 'tickets' | 'economy' | 'subscriptions' | 'bots' | 'emojis' | 'system' | 'admin';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  result: 'success' | 'denied' | 'error';
  metadata: Record<string, unknown>;
  timestamp: string;
}

export interface ApiKeyRecord {
  id: string;
  ownerId: string;
  name: string;
  prefix: string;
  keyHash: string;
  scopes: string[];
  requestCount: number;
  lastUsedAt: string | null;
  revoked: boolean;
  createdAt: string;
}

export interface WebhookRecord {
  id: string;
  ownerId: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
}

export interface SupportRequestRecord {
  id: string;
  userId: string;
  username: string;
  subject: string;
  category: string;
  message: string;
  status: 'open' | 'answered' | 'closed';
  reply: string | null;
  createdAt: string;
}

export interface AiTemplateRecord {
  id: string;
  ownerId: string;
  kind: 'ticket_panel' | 'prompt_enhance' | 'ticket_reply';
  title: string;
  inputPrompt: string;
  outputContent: string;
  createdAt: string;
}

export interface GlobalSettingsRecord {
  platformName: string;
  shortName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  communityUrl: string;
  supportUrl: string;
  registrationEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  botCreationEnabled: boolean;
  emojiUploadsEnabled: boolean;
  allowedEmojiFormats: string[];
  maxEmojiFileSizeKb: number;
  aiDailyUsageCount: Record<string, { date: string; count: number }>;
  apiRequestCount: number;
  systemErrorCount: number;
  updatedAt: string;
}

export interface TixoraDatabase {
  users: Record<string, UserRecord>;
  sessions: Record<string, SessionRecord>;
  servers: Record<string, DiscordServerRecord>;
  bots: Record<string, BotRecord>;
  botLogs: BotLogRecord[];
  plans: Record<string, PlanRecord>;
  subscriptions: Record<string, SubscriptionRecord>;
  subscriptionRequests: Record<string, SubscriptionRequestRecord>;
  premiumGrants: Record<string, PremiumGrantRecord>;
  wallets: Record<string, UserWalletRecord>;
  transactions: CurrencyTransactionRecord[];
  economySettings: EconomySettingsRecord;
  emojis: Record<string, EmojiRecord>;
  emojiUploadHistory: EmojiUploadHistoryRecord[];
  ticketPanels: Record<string, TicketPanelRecord>;
  tickets: Record<string, TicketRecord>;
  ticketMessages: TicketMessageRecord[];
  staffMembers: Record<string, StaffMemberRecord>;
  automations: Record<string, AutomationRecord>;
  notifications: NotificationRecord[];
  auditLogs: AuditLogRecord[];
  apiKeys: Record<string, ApiKeyRecord>;
  webhooks: Record<string, WebhookRecord>;
  supportRequests: Record<string, SupportRequestRecord>;
  aiTemplates: Record<string, AiTemplateRecord>;
  ticketTemplates: Record<string, TicketTemplateRecord>;
  knowledgeBase: Record<string, KnowledgeBaseEntry>;
  globalSettings: GlobalSettingsRecord;
  nextTicketNumber: number;
}
