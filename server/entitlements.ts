import { getOwnerId } from './config.ts';
import type { PlanFeatures, PlanLimits, PlanRecord, TixoraDatabase } from './types.ts';

export interface EffectiveEntitlements {
  userId: string;
  isOwner: boolean;
  planId: string;
  planTier: PlanRecord['tier'];
  planName: string;
  subscriptionStatus: 'active' | 'expired' | 'free';
  expiresAt: string | null;
  hasPremium: boolean;
  features: PlanFeatures;
  limits: PlanLimits;
  aiUsedToday: number;
  aiRemainingToday: number;
}

const DEFAULT_FREE_LIMITS: PlanLimits = {
  maxServers: 1,
  maxBots: 1,
  maxTicketPanels: 2,
  maxCustomEmojis: 5,
  maxStaffPerServer: 5,
  maxAutomations: 2,
  maxApiKeys: 0,
  aiRequestsPerDay: 0,
};

const DEFAULT_FREE_FEATURES: PlanFeatures = {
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
};

export function isOwnerUser(userId: string): boolean {
  const configured = getOwnerId();
  return Boolean(configured && userId === configured);
}

/**
 * Centralized Entitlement Engine.
 * Evaluates active subscription, expiration date, premium grants (user/server/bot),
 * custom overrides, and OWNER_ID status strictly on the server.
 */
export function resolveUserEntitlements(db: TixoraDatabase, userId: string): EffectiveEntitlements {
  const isOwner = isOwnerUser(userId);
  const nowMs = Date.now();
  const todayStr = new Date().toISOString().slice(0, 10);

  const userSubs = Object.values(db.subscriptions)
    .filter((s) => s.userId === userId)
    .sort((a, b) => new Date(b.expiresAt).getTime() - new Date(a.expiresAt).getTime());

  const activeSub = userSubs.find(
    (s) => s.status === 'active' && new Date(s.expiresAt).getTime() > nowMs,
  );
  const latestExpiredSub = !activeSub
    ? userSubs.find((s) => s.status === 'expired' || new Date(s.expiresAt).getTime() <= nowMs)
    : undefined;

  const freePlan = Object.values(db.plans).find((p) => p.tier === 'FREE') || Object.values(db.plans)[0];
  const basePlan = activeSub ? db.plans[activeSub.planId] || freePlan : freePlan;

  const features: PlanFeatures = basePlan
    ? { ...basePlan.features }
    : { ...DEFAULT_FREE_FEATURES };
  const limits: PlanLimits = basePlan
    ? { ...basePlan.limits }
    : { ...DEFAULT_FREE_LIMITS };

  let hasPremium = Boolean(basePlan && ['PREMIUM', 'BUSINESS', 'CUSTOM'].includes(basePlan.tier));

  // Apply active Premium Grants targeting this user
  const activeGrants = Object.values(db.premiumGrants).filter(
    (g) =>
      g.active &&
      g.targetType === 'user' &&
      g.targetId === userId &&
      (!g.expiresAt || new Date(g.expiresAt).getTime() > nowMs),
  );

  for (const grant of activeGrants) {
    hasPremium = true;
    features.premiumBadges = true;
    features.aiAssistant = true;
    features.customBotCreation = true;
    features.advancedTickets = true;
    features.advancedAnalytics = true;
    features.advancedEmojiManagement = true;
    limits.aiRequestsPerDay = Math.max(limits.aiRequestsPerDay, 150);
    limits.maxBots = Math.max(limits.maxBots, 3);
    limits.maxCustomEmojis = Math.max(limits.maxCustomEmojis, 75);
    for (const [k, v] of Object.entries(grant.customEntitlements || {})) {
      if (typeof v === 'boolean' && k in features) {
        features[k as keyof PlanFeatures] = v;
      }
    }
  }

  // Project Owner has unrestricted platform capabilities
  if (isOwner) {
    hasPremium = true;
    (Object.keys(features) as Array<keyof PlanFeatures>).forEach((k) => {
      features[k] = true;
    });
    limits.maxServers = 9999;
    limits.maxBots = 999;
    limits.maxTicketPanels = 9999;
    limits.maxCustomEmojis = 9999;
    limits.maxStaffPerServer = 9999;
    limits.maxAutomations = 9999;
    limits.maxApiKeys = 999;
    limits.aiRequestsPerDay = 9999;
  }

  const aiUsage = db.globalSettings.aiDailyUsageCount[userId];
  const aiUsedToday = aiUsage && aiUsage.date === todayStr ? aiUsage.count : 0;

  return {
    userId,
    isOwner,
    planId: basePlan?.id || 'plan_free',
    planTier: isOwner && !activeSub ? 'CUSTOM' : basePlan?.tier || 'FREE',
    planName: isOwner && !activeSub ? 'Owner Unlimited' : basePlan?.name || 'Free',
    subscriptionStatus: activeSub ? 'active' : latestExpiredSub ? 'expired' : 'free',
    expiresAt: activeSub?.expiresAt || latestExpiredSub?.expiresAt || null,
    hasPremium,
    features,
    limits,
    aiUsedToday,
    aiRemainingToday: Math.max(0, limits.aiRequestsPerDay - aiUsedToday),
  };
}

export function isBotOrServerPremium(
  db: TixoraDatabase,
  targetType: 'server' | 'bot',
  targetId: string,
): boolean {
  const nowMs = Date.now();
  return Object.values(db.premiumGrants).some(
    (g) =>
      g.active &&
      g.targetType === targetType &&
      g.targetId === targetId &&
      (!g.expiresAt || new Date(g.expiresAt).getTime() > nowMs),
  );
}
