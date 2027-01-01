import express from 'express';
import { z } from 'zod';
import { generateSecureId } from '../crypto.ts';
import { resolveUserEntitlements } from '../entitlements.ts';
import { getMainBotStatus } from '../bots/mainBot.ts';
import { store } from '../store.ts';
import { requireAuth, requireOwner, type TixoraRequest } from '../middleware/auth.ts';
import type { PlanRecord } from '../types.ts';

export const ownerRouter = express.Router();
ownerRouter.use(requireAuth);
ownerRouter.use(requireOwner);

// 17.1 Global Overview
ownerRouter.get('/overview', (_req, res) => {
  const db = store.read();
  const nowMs = Date.now();
  const tickets = Object.values(db.tickets);
  const subs = Object.values(db.subscriptions);
  const totalTxc = Object.values(db.wallets).reduce((acc, w) => acc + w.balance, 0);
  const emojis = Object.values(db.emojis);

  res.json({
    metrics: {
      totalUsers: Object.keys(db.users).length,
      totalServers: Object.keys(db.servers).length,
      totalTickets: tickets.length,
      openTickets: tickets.filter((t) => !['closed', 'merged'].includes(t.status)).length,
      closedTickets: tickets.filter((t) => t.status === 'closed').length,
      premiumUsers: Object.keys(db.users).filter((id) => resolveUserEntitlements(db, id).hasPremium).length,
      activeSubscriptions: subs.filter((s) => s.status === 'active' && new Date(s.expiresAt).getTime() > nowMs).length,
      expiredSubscriptions: subs.filter((s) => s.status === 'expired' || new Date(s.expiresAt).getTime() <= nowMs).length,
      pendingRequests: Object.values(db.subscriptionRequests).filter((r) => r.status === 'pending').length,
      totalTxcInCirculation: totalTxc,
      totalTransactions: db.transactions.length,
      totalEmojis: emojis.length,
      uploadedEmojis: emojis.filter((e) => e.uploadStatus === 'Successfully Uploaded to Discord').length,
      failedEmojiUploads: emojis.filter((e) => e.uploadStatus === 'Failed').length,
      apiRequests: db.globalSettings.apiRequestCount,
      systemErrors: db.globalSettings.systemErrorCount,
    },
    mainBot: getMainBotStatus(),
    memoryMb: Math.round((process.memoryUsage().rss / 1024 / 1024) * 10) / 10,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// 17.2 User Management
ownerRouter.get('/users', (req, res) => {
  const db = store.read();
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';
  let users = Object.values(db.users);
  if (q) {
    users = users.filter((u) => u.username.toLowerCase().includes(q) || u.id.includes(q));
  }
  const enriched = users.map((u) => ({
    ...u,
    wallet: db.wallets[u.id] || { balance: 0, totalEarned: 0, totalSent: 0, totalReceived: 0, totalDailyClaims: 0 },
    entitlements: resolveUserEntitlements(db, u.id),
    serversCount: Object.values(db.servers).filter((s) => s.ownerUserId === u.id).length,
  }));
  res.json({ users: enriched });
});

ownerRouter.post('/users/:userId/action', async (req: TixoraRequest, res) => {
  const targetUserId = String(req.params['userId']);
  const body = req.body as {
    action: 'ban' | 'unban' | 'change_plan' | 'grant_premium' | 'revoke_premium' | 'add_coins' | 'remove_coins' | 'set_balance' | 'reset_daily';
    reason?: string;
    planId?: string;
    durationDays?: number;
    amount?: number;
  };

  const result = await store.transaction((draft) => {
    const user = draft.users[targetUserId];
    if (!user) return { error: 'User not found.', status: 404 as const };
    const now = new Date();
    const nowIso = now.toISOString();

    switch (body.action) {
      case 'ban':
        user.isBanned = true;
        user.banReason = body.reason || 'Suspended by administrator.';
        break;
      case 'unban':
        user.isBanned = false;
        user.banReason = null;
        break;
      case 'change_plan': {
        const plan = body.planId ? draft.plans[body.planId] : null;
        if (!plan) return { error: 'Plan not found.', status: 404 as const };
        for (const s of Object.values(draft.subscriptions)) {
          if (s.userId === targetUserId && s.status === 'active') s.status = 'cancelled';
        }
        const subId = generateSecureId('sub');
        draft.subscriptions[subId] = {
          id: subId,
          userId: targetUserId,
          planId: plan.id,
          tier: plan.tier,
          status: 'active',
          startedAt: nowIso,
          expiresAt: new Date(now.getTime() + (body.durationDays || plan.durationDays) * 86400000).toISOString(),
          autoRenew: false,
          grantedBy: req.currentUser!.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        break;
      }
      case 'grant_premium': {
        const gid = generateSecureId('prm');
        draft.premiumGrants[gid] = {
          id: gid,
          targetType: 'user',
          targetId: targetUserId,
          customEntitlements: { aiAssistant: true, customBotCreation: true, premiumBadges: true },
          grantedBy: req.currentUser!.id,
          reason: body.reason || 'Granted from Control Center',
          expiresAt: new Date(now.getTime() + (body.durationDays || 30) * 86400000).toISOString(),
          active: true,
          createdAt: nowIso,
        };
        break;
      }
      case 'revoke_premium':
        for (const g of Object.values(draft.premiumGrants)) {
          if (g.targetType === 'user' && g.targetId === targetUserId) g.active = false;
        }
        break;
      case 'add_coins': {
        const amt = Math.max(1, Math.round(Number(body.amount || 0)));
        const w = store.ensureWallet(draft, targetUserId);
        w.balance += amt;
        w.totalEarned += amt;
        w.updatedAt = nowIso;
        draft.transactions.unshift({
          id: generateSecureId('tx'),
          senderId: null,
          recipientId: targetUserId,
          amount: amt,
          transactionType: 'owner_add',
          note: body.reason || 'Owner adjustment',
          idempotencyKey: null,
          status: 'completed',
          timestamp: nowIso,
        });
        break;
      }
      case 'remove_coins': {
        const amt = Math.max(1, Math.round(Number(body.amount || 0)));
        const w = store.ensureWallet(draft, targetUserId);
        w.balance = Math.max(0, w.balance - amt);
        w.updatedAt = nowIso;
        draft.transactions.unshift({
          id: generateSecureId('tx'),
          senderId: targetUserId,
          recipientId: 'platform',
          amount: amt,
          transactionType: 'owner_remove',
          note: body.reason || 'Owner deduction',
          idempotencyKey: null,
          status: 'completed',
          timestamp: nowIso,
        });
        break;
      }
      case 'set_balance': {
        const amt = Math.max(0, Math.round(Number(body.amount || 0)));
        const w = store.ensureWallet(draft, targetUserId);
        w.balance = amt;
        w.updatedAt = nowIso;
        draft.transactions.unshift({
          id: generateSecureId('tx'),
          senderId: null,
          recipientId: targetUserId,
          amount: amt,
          transactionType: 'owner_set',
          note: 'Owner balance override',
          idempotencyKey: null,
          status: 'completed',
          timestamp: nowIso,
        });
        break;
      }
      case 'reset_daily': {
        const w = store.ensureWallet(draft, targetUserId);
        w.lastDailyClaim = null;
        w.updatedAt = nowIso;
        break;
      }
      default:
        return { error: 'Unknown owner user action.', status: 400 as const };
    }

    store.addAuditLog(draft, {
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.username,
      action: `owner_user_${body.action}`,
      targetType: 'user',
      targetId: targetUserId,
      result: 'success',
      metadata: { amount: body.amount, planId: body.planId, durationDays: body.durationDays },
    });
    return { ok: true };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

// 17.3 Main Bot Status
ownerRouter.get('/main-bot', (_req, res) => {
  res.json({ mainBot: getMainBotStatus() });
});

// 17.4 Servers (with per-server Premium status)
ownerRouter.get('/servers', (_req, res) => {
  const db = store.read();
  const nowMs = Date.now();
  const servers = Object.values(db.servers).map((s) => {
    const serverGrant = Object.values(db.premiumGrants).find(
      (g) => g.active && g.targetType === 'server' && g.targetId === s.id && (!g.expiresAt || new Date(g.expiresAt).getTime() > nowMs),
    );
    return {
      ...s,
      ownerUsername: db.users[s.ownerUserId]?.username || s.ownerUserId,
      ticketCount: Object.values(db.tickets).filter((t) => t.guildId === s.id).length,
      hasServerPremium: Boolean(serverGrant),
      serverPremiumExpiresAt: serverGrant?.expiresAt || null,
    };
  });
  res.json({ servers });
});

// 17.5 Plan Management
ownerRouter.get('/plans', (_req, res) => {
  const db = store.read();
  res.json({ plans: Object.values(db.plans) });
});

ownerRouter.post('/plans', async (req: TixoraRequest, res) => {
  const b = req.body as Partial<PlanRecord>;
  if (!b.name || !b.tier) {
    res.status(400).json({ error: 'Plan name and tier are required.' });
    return;
  }
  const now = new Date().toISOString();
  const id = b.id || generateSecureId('plan');
  const plan: PlanRecord = {
    id,
    tier: b.tier,
    name: b.name,
    tagline: b.tagline || '',
    description: b.description || '',
    txcPrice: Math.max(0, Number(b.txcPrice || 0)),
    durationDays: Math.max(1, Number(b.durationDays || 30)),
    enabled: b.enabled !== false,
    isCustom: Boolean(b.isCustom),
    limits: b.limits || {
      maxServers: 5,
      maxBots: 2,
      maxTicketPanels: 10,
      maxCustomEmojis: 25,
      maxStaffPerServer: 25,
      maxAutomations: 10,
      maxApiKeys: 3,
      aiRequestsPerDay: 50,
    },
    features: b.features || {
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
    createdAt: b.createdAt || now,
    updatedAt: now,
  };
  await store.transaction((draft) => {
    draft.plans[id] = plan;
    store.addAuditLog(draft, {
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.username,
      action: 'upsert_plan',
      targetType: 'plan',
      targetId: id,
      result: 'success',
      metadata: { name: plan.name, txcPrice: plan.txcPrice },
    });
  });
  res.json({ plan });
});

ownerRouter.delete('/plans/:id', async (req, res) => {
  const id = String(req.params['id']);
  await store.transaction((draft) => {
    delete draft.plans[id];
  });
  res.json({ ok: true });
});

// 17.6 Subscription Requests
ownerRouter.get('/requests', (_req, res) => {
  const db = store.read();
  const requests = Object.values(db.subscriptionRequests)
    .map((r) => ({
      ...r,
      username: db.users[r.userId]?.username || r.userId,
      planName: db.plans[r.planId]?.name || r.planId,
    }))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ requests });
});

ownerRouter.post('/requests/:id/review', async (req: TixoraRequest, res) => {
  const id = String(req.params['id']);
  const { decision, reviewNote, durationDays } = req.body as {
    decision: 'approved' | 'rejected';
    reviewNote?: string;
    durationDays?: number;
  };
  const ok = await store.transaction((draft) => {
    const r = draft.subscriptionRequests[id];
    if (!r) return false;
    const now = new Date();
    const nowIso = now.toISOString();
    r.status = decision;
    r.reviewNote = reviewNote || null;
    r.reviewedBy = req.currentUser!.id;
    r.reviewedAt = nowIso;

    if (decision === 'approved') {
      const plan = draft.plans[r.planId];
      if (plan) {
        const subId = generateSecureId('sub');
        draft.subscriptions[subId] = {
          id: subId,
          userId: r.userId,
          planId: plan.id,
          tier: plan.tier,
          status: 'active',
          startedAt: nowIso,
          expiresAt: new Date(now.getTime() + (durationDays || r.requestedDurationDays || plan.durationDays) * 86400000).toISOString(),
          autoRenew: false,
          grantedBy: req.currentUser!.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      }
    }
    store.addNotification(
      draft,
      r.userId,
      'subscriptions',
      `Subscription Request ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
      reviewNote || `Your request has been ${decision}.`,
    );
    store.addAuditLog(draft, {
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.username,
      action: `subscription_request_${decision}`,
      targetType: 'subscription_request',
      targetId: id,
      result: 'success',
      metadata: { userId: r.userId, planId: r.planId },
    });
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Request not found.' });
    return;
  }
  res.json({ ok: true });
});

// 17.7 Premium Grants
ownerRouter.get('/premium', (_req, res) => {
  const db = store.read();
  res.json({ grants: Object.values(db.premiumGrants) });
});

ownerRouter.post('/premium', async (req: TixoraRequest, res) => {
  const parsed = z
    .object({
      targetType: z.enum(['user', 'server', 'bot']),
      targetId: z.string().trim().min(1).max(64),
      durationDays: z.number().int().min(1).max(3650).default(30),
      reason: z.string().max(240).default('Granted by Owner'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid grant details.' });
    return;
  }
  const grant = {
    id: generateSecureId('prm'),
    targetType: parsed.data.targetType,
    targetId: parsed.data.targetId,
    customEntitlements: { aiAssistant: true, customBotCreation: true, premiumBadges: true },
    grantedBy: req.currentUser!.id,
    reason: parsed.data.reason,
    expiresAt: new Date(Date.now() + parsed.data.durationDays * 86400000).toISOString(),
    active: true,
    createdAt: new Date().toISOString(),
  };
  await store.transaction((draft) => {
    draft.premiumGrants[grant.id] = grant;
    store.addAuditLog(draft, {
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.username,
      action: 'owner_premium_grant',
      targetType: grant.targetType,
      targetId: grant.targetId,
      result: 'success',
      metadata: { durationDays: parsed.data.durationDays },
    });
  });
  res.status(201).json({ grant });
});

// 17.8 Economy Settings
ownerRouter.get('/economy', (_req, res) => {
  const db = store.read();
  const wallets = Object.values(db.wallets);
  res.json({
    settings: db.economySettings,
    stats: {
      totalCirculation: wallets.reduce((a, w) => a + w.balance, 0),
      totalEarned: wallets.reduce((a, w) => a + w.totalEarned, 0),
      totalDailyClaims: wallets.reduce((a, w) => a + w.totalDailyClaims, 0),
      totalTransactions: db.transactions.length,
    },
    recentTransactions: db.transactions.slice(0, 100),
  });
});

ownerRouter.patch('/economy', async (req: TixoraRequest, res) => {
  const updated = await store.transaction((draft) => {
    Object.assign(draft.economySettings, req.body, { updatedAt: new Date().toISOString() });
    store.addAuditLog(draft, {
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.username,
      action: 'update_economy_settings',
      targetType: 'settings',
      targetId: 'economy',
      result: 'success',
      metadata: {},
    });
    return draft.economySettings;
  });
  res.json({ settings: updated });
});

// 17.10 Global Settings
ownerRouter.get('/settings', (_req, res) => {
  res.json({ settings: store.read().globalSettings });
});

ownerRouter.patch('/settings', async (req: TixoraRequest, res) => {
  const updated = await store.transaction((draft) => {
    const allowedKeys = [
      'platformName',
      'shortName',
      'tagline',
      'primaryColor',
      'accentColor',
      'communityUrl',
      'supportUrl',
      'registrationEnabled',
      'maintenanceMode',
      'maintenanceMessage',
      'botCreationEnabled',
      'emojiUploadsEnabled',
      'maxEmojiFileSizeKb',
    ];
    for (const k of allowedKeys) {
      if (k in req.body) {
        (draft.globalSettings as unknown as Record<string, unknown>)[k] = req.body[k];
      }
    }
    draft.globalSettings.updatedAt = new Date().toISOString();
    store.addAuditLog(draft, {
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.username,
      action: 'update_global_settings',
      targetType: 'settings',
      targetId: 'global',
      result: 'success',
      metadata: {},
    });
    return draft.globalSettings;
  });
  res.json({ settings: updated });
});

// 17.12 Audit Logs
ownerRouter.get('/audit-logs', (_req, res) => {
  const db = store.read();
  res.json({ logs: db.auditLogs.slice(0, 200) });
});

// 17.9 Global Emoji Stats
ownerRouter.get('/emojis', (_req, res) => {
  const db = store.read();
  const list = Object.values(db.emojis).map(({ imageDataBase64: _raw, ...rest }) => ({
    ...rest,
    imageUrl: `/api/public/emojis/${rest.id}/image`,
  }));
  const storageBytes = list.reduce((a, e) => a + e.fileSizeBytes, 0);
  res.json({
    emojis: list,
    stats: {
      total: list.length,
      uploaded: list.filter((e) => e.uploadStatus === 'Successfully Uploaded to Discord').length,
      failed: list.filter((e) => e.uploadStatus === 'Failed').length,
      animated: list.filter((e) => e.animated).length,
      staticCount: list.filter((e) => !e.animated).length,
      storageKb: Math.round((storageBytes / 1024) * 10) / 10,
    },
    history: db.emojiUploadHistory.slice(0, 100),
  });
});
