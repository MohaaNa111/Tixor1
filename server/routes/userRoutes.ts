import express from 'express';
import { z } from 'zod';
import { generateApiKey, generateSecureId } from '../crypto.ts';
import { store } from '../store.ts';
import { requireAuth, requireFeature, type TixoraRequest } from '../middleware/auth.ts';

export const userRouter = express.Router();
userRouter.use(requireAuth);

// === SERVERS ===
userRouter.get('/servers', (req: TixoraRequest, res) => {
  const db = store.read();
  const nowMs = Date.now();
  const servers = Object.values(db.servers)
    .filter((s) => s.ownerUserId === req.currentUser!.id || req.entitlements!.isOwner)
    .map((s) => {
      const serverGrant = Object.values(db.premiumGrants).find(
        (g) => g.active && g.targetType === 'server' && g.targetId === s.id && (!g.expiresAt || new Date(g.expiresAt).getTime() > nowMs),
      );
      return {
        ...s,
        hasServerPremium: Boolean(serverGrant) || req.entitlements!.hasPremium,
        serverPremiumExpiresAt: serverGrant?.expiresAt || req.entitlements!.expiresAt,
        ticketCount: Object.values(db.tickets).filter((t) => t.guildId === s.id).length,
        panelCount: Object.values(db.ticketPanels).filter((p) => p.guildId === s.id).length,
        staffCount: Object.values(db.staffMembers).filter((m) => m.guildId === s.id).length,
      };
    });
  res.json({ servers, maxServers: req.entitlements!.limits.maxServers });
});

userRouter.post('/servers', async (req: TixoraRequest, res) => {
  const schema = z.object({
    id: z.string().trim().regex(/^\d{17,20}$/, 'Discord Server ID must be a 17-20 digit snowflake.'),
    name: z.string().trim().min(2).max(100),
    memberCount: z.number().int().min(0).max(50_000_000).default(0),
    logChannelId: z.string().trim().max(32).default(''),
    ticketCategoryId: z.string().trim().max(32).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid server data.' });
    return;
  }
  const db = store.read();
  const count = Object.values(db.servers).filter((s) => s.ownerUserId === req.currentUser!.id).length;
  if (count >= req.entitlements!.limits.maxServers) {
    res.status(403).json({ error: `Server limit reached (${req.entitlements!.limits.maxServers}).` });
    return;
  }
  const now = new Date().toISOString();
  const server = {
    id: parsed.data.id,
    ownerUserId: req.currentUser!.id,
    name: parsed.data.name,
    icon: null,
    memberCount: parsed.data.memberCount,
    emojiLimit: 50,
    connectedBotId: null,
    logChannelId: parsed.data.logChannelId,
    ticketCategoryId: parsed.data.ticketCategoryId,
    supportRoleIds: [],
    welcomeMessage: 'Thank you for opening a ticket!',
    aiAutoAssist: false,
    aiSystemPrompt: 'Assist community members politely and accurately.',
    inactivityCloseHours: 48,
    isManageable: true,
    createdAt: now,
    updatedAt: now,
  };
  await store.transaction((draft) => {
    draft.servers[server.id] = server;
  });
  res.status(201).json({ server });
});

userRouter.patch('/servers/:id', async (req: TixoraRequest, res) => {
  const guildId = String(req.params['id']);
  const updated = await store.transaction((draft) => {
    const s = draft.servers[guildId];
    if (!s || (s.ownerUserId !== req.currentUser!.id && !req.entitlements!.isOwner)) return null;
    const b = req.body as Record<string, unknown>;
    if (typeof b['connectedBotId'] === 'string' || b['connectedBotId'] === null) s.connectedBotId = b['connectedBotId'] as string | null;
    if (typeof b['logChannelId'] === 'string') s.logChannelId = b['logChannelId'].slice(0, 32);
    if (typeof b['ticketCategoryId'] === 'string') s.ticketCategoryId = b['ticketCategoryId'].slice(0, 32);
    if (typeof b['welcomeMessage'] === 'string') s.welcomeMessage = b['welcomeMessage'].slice(0, 1000);
    if (typeof b['aiAutoAssist'] === 'boolean') s.aiAutoAssist = b['aiAutoAssist'];
    if (typeof b['aiSystemPrompt'] === 'string') s.aiSystemPrompt = b['aiSystemPrompt'].slice(0, 1500);
    if (typeof b['inactivityCloseHours'] === 'number') s.inactivityCloseHours = Math.max(0, Math.min(720, Math.round(b['inactivityCloseHours'])));
    s.updatedAt = new Date().toISOString();
    return s;
  });
  if (!updated) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  res.json({ server: updated });
});

// === STAFF MANAGEMENT ===
userRouter.get('/staff', (req: TixoraRequest, res) => {
  const db = store.read();
  const list = Object.values(db.staffMembers).filter(
    (s) => s.ownerId === req.currentUser!.id || req.entitlements!.isOwner,
  );
  res.json({ staff: list });
});

userRouter.post('/staff', async (req: TixoraRequest, res) => {
  const parsed = z
    .object({
      guildId: z.string().trim().min(1).max(32),
      discordUserId: z.string().trim().min(1).max(32),
      username: z.string().trim().min(1).max(64),
      roleName: z.string().trim().min(1).max(40).default('Support Agent'),
      shiftStart: z.string().max(10).default('09:00'),
      shiftEnd: z.string().max(10).default('17:00'),
      maxActiveTickets: z.number().int().min(1).max(100).default(10),
      allowedCategories: z.array(z.string().max(40)).max(10).default([]),
      permissions: z.array(z.string().max(40)).max(20).default(['claim', 'reply', 'close']),
      privateNote: z.string().max(500).default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid staff member data.' });
    return;
  }
  const member = {
    id: generateSecureId('stf'),
    ownerId: req.currentUser!.id,
    ...parsed.data,
    availability: 'online' as const,
    ticketsClaimed: 0,
    ticketsClosed: 0,
    avgResponseMinutes: 0,
    addedAt: new Date().toISOString(),
  };
  await store.transaction((draft) => {
    draft.staffMembers[member.id] = member;
  });
  res.status(201).json({ member });
});

userRouter.patch('/staff/:id', async (req: TixoraRequest, res) => {
  const staffId = String(req.params['id']);
  const updated = await store.transaction((draft) => {
    const s = draft.staffMembers[staffId];
    if (!s || (s.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner)) return null;
    const b = req.body as Record<string, unknown>;
    if (typeof b['availability'] === 'string' && ['online', 'busy', 'break', 'offline'].includes(b['availability'])) {
      s.availability = b['availability'] as typeof s.availability;
    }
    if (typeof b['roleName'] === 'string') s.roleName = b['roleName'].slice(0, 40);
    if (typeof b['privateNote'] === 'string') s.privateNote = b['privateNote'].slice(0, 500);
    if (typeof b['maxActiveTickets'] === 'number') s.maxActiveTickets = Math.max(1, Math.min(100, Math.round(b['maxActiveTickets'])));
    if (typeof b['shiftStart'] === 'string') s.shiftStart = b['shiftStart'].slice(0, 10);
    if (typeof b['shiftEnd'] === 'string') s.shiftEnd = b['shiftEnd'].slice(0, 10);
    return s;
  });
  if (!updated) {
    res.status(404).json({ error: 'Staff member not found.' });
    return;
  }
  res.json({ member: updated });
});

userRouter.delete('/staff/:id', async (req: TixoraRequest, res) => {
  const staffId = String(req.params['id']);
  const ok = await store.transaction((draft) => {
    const s = draft.staffMembers[staffId];
    if (!s || (s.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner)) return false;
    delete draft.staffMembers[staffId];
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  res.json({ ok: true });
});

// === AUTOMATIONS ===
userRouter.get('/automations', (req: TixoraRequest, res) => {
  const db = store.read();
  const list = Object.values(db.automations).filter(
    (a) => a.ownerId === req.currentUser!.id || req.entitlements!.isOwner,
  );
  res.json({ automations: list, maxAutomations: req.entitlements!.limits.maxAutomations });
});

userRouter.post('/automations', requireFeature('automations', 'Automations require Pro, Premium, or Business plan.'), async (req: TixoraRequest, res) => {
  const parsed = z
    .object({
      guildId: z.string().trim().min(1).max(32),
      botId: z.string().trim().max(64).nullable().optional(),
      name: z.string().trim().min(2).max(80),
      type: z.enum(['auto_close', 'inactivity_reminder', 'welcome_message', 'auto_response', 'ai_auto_assist', 'webhook_event']),
      trigger: z.string().trim().min(1).max(200),
      action: z.string().trim().min(1).max(400),
      enabled: z.boolean().default(true),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid automation rule.' });
    return;
  }
  const auto = {
    id: generateSecureId('aut'),
    ownerId: req.currentUser!.id,
    ...parsed.data,
    botId: parsed.data.botId || null,
    lastTriggeredAt: null,
    executionCount: 0,
    createdAt: new Date().toISOString(),
  };
  await store.transaction((draft) => {
    draft.automations[auto.id] = auto;
  });
  res.status(201).json({ automation: auto });
});

userRouter.patch('/automations/:id', async (req: TixoraRequest, res) => {
  const id = String(req.params['id']);
  const updated = await store.transaction((draft) => {
    const a = draft.automations[id];
    if (!a || (a.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner)) return null;
    if (typeof req.body?.enabled === 'boolean') a.enabled = req.body.enabled;
    return a;
  });
  if (!updated) {
    res.status(404).json({ error: 'Automation not found.' });
    return;
  }
  res.json({ automation: updated });
});

userRouter.delete('/automations/:id', async (req: TixoraRequest, res) => {
  const id = String(req.params['id']);
  const ok = await store.transaction((draft) => {
    const a = draft.automations[id];
    if (!a || (a.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner)) return false;
    delete draft.automations[id];
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  res.json({ ok: true });
});

// === NOTIFICATIONS & ACTIVITY LOGS ===
userRouter.get('/notifications', (req: TixoraRequest, res) => {
  const db = store.read();
  const list = db.notifications.filter((n) => n.userId === req.currentUser!.id).slice(0, 100);
  res.json({ notifications: list });
});

userRouter.post('/notifications/read-all', async (req: TixoraRequest, res) => {
  await store.transaction((draft) => {
    for (const n of draft.notifications) {
      if (n.userId === req.currentUser!.id) n.read = true;
    }
  });
  res.json({ ok: true });
});

userRouter.get('/activity', (req: TixoraRequest, res) => {
  const db = store.read();
  const logs = db.auditLogs
    .filter((l) => l.actorId === req.currentUser!.id || l.targetId === req.currentUser!.id)
    .slice(0, 100);
  res.json({ logs });
});

// === API KEYS & WEBHOOKS ===
userRouter.get('/integrations', (req: TixoraRequest, res) => {
  const db = store.read();
  const apiKeys = Object.values(db.apiKeys)
    .filter((k) => k.ownerId === req.currentUser!.id)
    .map(({ keyHash: _h, ...safe }) => safe);
  const webhooks = Object.values(db.webhooks).filter((w) => w.ownerId === req.currentUser!.id);
  res.json({
    apiKeys,
    webhooks,
    canUseApi: req.entitlements!.features.apiAccess,
    maxApiKeys: req.entitlements!.limits.maxApiKeys,
  });
});

userRouter.post('/integrations/api-keys', requireFeature('apiAccess', 'API access requires Pro, Premium, or Business plan.'), async (req: TixoraRequest, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';
  if (!name) {
    res.status(400).json({ error: 'API key name is required.' });
    return;
  }
  const db = store.read();
  const activeCount = Object.values(db.apiKeys).filter((k) => k.ownerId === req.currentUser!.id && !k.revoked).length;
  if (activeCount >= req.entitlements!.limits.maxApiKeys) {
    res.status(403).json({ error: `API key limit reached (${req.entitlements!.limits.maxApiKeys}).` });
    return;
  }
  const generated = generateApiKey();
  const record = {
    id: generateSecureId('key'),
    ownerId: req.currentUser!.id,
    name,
    prefix: generated.prefix,
    keyHash: generated.hash,
    scopes: ['tickets:read', 'economy:read', 'bots:read'],
    requestCount: 0,
    lastUsedAt: null,
    revoked: false,
    createdAt: new Date().toISOString(),
  };
  await store.transaction((draft) => {
    draft.apiKeys[record.id] = record;
  });
  const { keyHash: _h, ...safe } = record;
  res.status(201).json({ apiKey: safe, rawKey: generated.raw });
});

userRouter.delete('/integrations/api-keys/:id', async (req: TixoraRequest, res) => {
  const id = String(req.params['id']);
  await store.transaction((draft) => {
    const k = draft.apiKeys[id];
    if (k && k.ownerId === req.currentUser!.id) k.revoked = true;
  });
  res.json({ ok: true });
});

userRouter.post('/integrations/webhooks', requireFeature('webhooks', 'Webhooks require Pro, Premium, or Business plan.'), async (req: TixoraRequest, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(60),
      url: z.string().trim().url().max(300),
      events: z.array(z.string().max(40)).max(15).default(['ticket.created', 'ticket.closed']),
    })
    .safeParse(req.body);
  if (!parsed.success || !parsed.data.url.startsWith('https://')) {
    res.status(400).json({ error: 'Provide a valid HTTPS webhook URL.' });
    return;
  }
  const wh = {
    id: generateSecureId('wh'),
    ownerId: req.currentUser!.id,
    ...parsed.data,
    active: true,
    createdAt: new Date().toISOString(),
  };
  await store.transaction((draft) => {
    draft.webhooks[wh.id] = wh;
  });
  res.status(201).json({ webhook: wh });
});

// === PROFILE & SETTINGS ===
userRouter.patch('/profile', async (req: TixoraRequest, res) => {
  const parsed = z
    .object({
      bio: z.string().max(240).optional(),
      profileVisibility: z.enum(['public', 'private']).optional(),
      language: z.enum(['en', 'ar']).optional(),
      theme: z.enum(['dark', 'light']).optional(),
      customAccent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      notificationPrefs: z
        .object({
          tickets: z.boolean().optional(),
          economy: z.boolean().optional(),
          subscriptions: z.boolean().optional(),
          bots: z.boolean().optional(),
          emojis: z.boolean().optional(),
          system: z.boolean().optional(),
          discordDm: z.boolean().optional(),
        })
        .optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile update.' });
    return;
  }
  const updated = await store.transaction((draft) => {
    const u = draft.users[req.currentUser!.id];
    if (!u) return null;
    if (parsed.data.bio !== undefined) u.bio = parsed.data.bio;
    if (parsed.data.profileVisibility) u.profileVisibility = parsed.data.profileVisibility;
    if (parsed.data.language) u.language = parsed.data.language;
    if (parsed.data.theme) u.theme = parsed.data.theme;
    if (parsed.data.customAccent) u.customAccent = parsed.data.customAccent;
    if (parsed.data.notificationPrefs) u.notificationPrefs = { ...u.notificationPrefs, ...parsed.data.notificationPrefs };
    return u;
  });
  res.json({ user: updated });
});

// === PLATFORM SUPPORT ===
userRouter.get('/support', (req: TixoraRequest, res) => {
  const db = store.read();
  const requests = Object.values(db.supportRequests).filter(
    (r) => r.userId === req.currentUser!.id || req.entitlements!.isOwner,
  );
  res.json({ requests });
});

userRouter.post('/support', async (req: TixoraRequest, res) => {
  const parsed = z
    .object({
      subject: z.string().trim().min(3).max(120),
      category: z.string().trim().max(40).default('General'),
      message: z.string().trim().min(5).max(2000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete subject and message fields.' });
    return;
  }
  const record = {
    id: generateSecureId('sup'),
    userId: req.currentUser!.id,
    username: req.currentUser!.username,
    ...parsed.data,
    status: 'open' as const,
    reply: null,
    createdAt: new Date().toISOString(),
  };
  await store.transaction((draft) => {
    draft.supportRequests[record.id] = record;
  });
  res.status(201).json({ request: record });
});

// === BACKUP & RESTORE (User's own ticket panels/templates/KB) ===
userRouter.get('/backup', (req: TixoraRequest, res) => {
  const db = store.read();
  const userId = req.currentUser!.id;
  const payload = {
    exportedAt: new Date().toISOString(),
    version: 1,
    ticketPanels: Object.values(db.ticketPanels).filter((p) => p.ownerId === userId),
    ticketTemplates: Object.values(db.ticketTemplates).filter((t) => t.ownerId === userId),
    knowledgeBase: Object.values(db.knowledgeBase).filter((k) => k.ownerId === userId),
    automations: Object.values(db.automations).filter((a) => a.ownerId === userId),
  };
  res.setHeader('Content-Disposition', 'attachment; filename="tixora-backup.json"');
  res.json(payload);
});
