import express from 'express';
import { z } from 'zod';
import { generateSecureId } from '../crypto.ts';
import { broadcastToUser } from '../realtime.ts';
import { store } from '../store.ts';
import { requireAuth, type TixoraRequest } from '../middleware/auth.ts';
import type { TicketMessageRecord, TicketPanelRecord, TicketPriority, TicketRecord, TicketStatus } from '../types.ts';

export const ticketRouter = express.Router();
ticketRouter.use(requireAuth);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function addTimeline(ticket: TicketRecord, actorId: string, actorName: string, action: string, detail: string) {
  ticket.timeline.push({
    id: generateSecureId('tl'),
    action,
    actorId,
    actorName,
    detail,
    timestamp: new Date().toISOString(),
  });
}

const formFieldSchema = z.object({
  id: z.string().trim().min(1).max(40),
  step: z.number().int().min(1).max(5).default(1),
  label: z.string().trim().min(1).max(100),
  type: z.enum(['text', 'number', 'dropdown', 'multiple_choice', 'file', 'paragraph']).default('text'),
  placeholder: z.string().max(150).default(''),
  required: z.boolean().default(false),
  options: z.array(z.string().max(60)).max(20).optional(),
  conditionalFieldId: z.string().max(40).optional(),
  conditionalValue: z.string().max(60).optional(),
});

const buttonSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(60),
  category: z.string().trim().min(1).max(60),
  style: z.enum(['primary', 'secondary', 'success', 'danger']).default('primary'),
  emoji: z.string().max(64).default('🎫'),
});

const panelSchema = z.object({
  guildId: z.string().trim().min(1).max(32),
  botId: z.string().trim().max(64).nullable().optional(),
  name: z.string().trim().min(2).max(80),
  designTemplate: z.enum(['classic', 'minimal', 'banner', 'split', 'compact']).default('classic'),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).default(''),
  bannerUrl: z.string().trim().max(500).default(''),
  backgroundUrl: z.string().trim().max(500).default(''),
  thumbnailUrl: z.string().trim().max(500).default(''),
  embedColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default('#6366F1'),
  footerText: z.string().trim().max(160).default('Powered by Tixora'),
  welcomeMessage: z.string().trim().max(1500).default('Thank you for contacting support!'),
  language: z.enum(['en', 'ar']).default('en'),
  categoryName: z.string().trim().min(1).max(60).default('General'),
  isSensitive: z.boolean().default(false),
  supportRoleIds: z.array(z.string().max(32)).max(20).default([]),
  allowedRoleIds: z.array(z.string().max(32)).max(20).default([]),
  logChannelId: z.string().trim().max(32).default(''),
  ticketLimitPerUser: z.number().int().min(1).max(20).default(3),
  rateLimitPerMinute: z.number().int().min(1).max(30).default(3),
  autoCloseHours: z.number().int().min(0).max(720).default(48),
  inactivityWarningHours: z.number().int().min(0).max(360).default(24),
  scheduleStartAt: z.string().nullable().optional(),
  scheduleEndAt: z.string().nullable().optional(),
  useSelectMenu: z.boolean().default(false),
  buttons: z.array(buttonSchema).max(10).default([]),
  formFields: z.array(formFieldSchema).max(20).default([]),
  aiAssistEnabled: z.boolean().default(false),
  aiSystemPrompt: z.string().max(1500).default(''),
  autoRouteStaff: z.boolean().default(true),
  autoDetectPriority: z.boolean().default(true),
  duplicateDetection: z.boolean().default(true),
});

function detectPriorityFromText(text: string): TicketPriority {
  const lower = text.toLowerCase();
  if (/(emergency|hacked|breach|data loss|اختراق|طوارئ|عاجل جدا)/.test(lower)) return 'emergency';
  if (/(urgent|down|outage|critical|cannot login|معطل|عاجل|طارئ)/.test(lower)) return 'urgent';
  if (/(billing|payment|refund|bug|error|فواتير|دفع|مشكلة|خطأ)/.test(lower)) return 'high';
  return 'normal';
}

function interpolateVars(tpl: string, ticket: TicketRecord, staffName = 'Support Team', waitMinutes = 5): string {
  return tpl
    .replaceAll('{user}', ticket.creatorName)
    .replaceAll('{ticket_id}', `#${ticket.ticketNumber}`)
    .replaceAll('{category}', ticket.category)
    .replaceAll('{staff}', staffName)
    .replaceAll('{wait_time}', `${waitMinutes}m`);
}

// === PANELS ===
ticketRouter.get('/panels', (req: TixoraRequest, res) => {
  const db = store.read();
  const panels = Object.values(db.ticketPanels).filter(
    (p) => p.ownerId === req.currentUser!.id || req.entitlements!.isOwner,
  );
  res.json({
    panels,
    maxTicketPanels: req.entitlements!.limits.maxTicketPanels,
  });
});

ticketRouter.post('/panels', async (req: TixoraRequest, res) => {
  const db = store.read();
  const count = Object.values(db.ticketPanels).filter((p) => p.ownerId === req.currentUser!.id).length;
  if (count >= req.entitlements!.limits.maxTicketPanels) {
    res.status(403).json({
      error: `Ticket panel limit reached (${req.entitlements!.limits.maxTicketPanels}). Upgrade your plan for more panels.`,
    });
    return;
  }

  const parsed = panelSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid panel configuration.' });
    return;
  }

  const now = new Date().toISOString();
  const panel: TicketPanelRecord = {
    id: generateSecureId('pnl'),
    ownerId: req.currentUser!.id,
    ...parsed.data,
    botId: parsed.data.botId || null,
    scheduleStartAt: parsed.data.scheduleStartAt || null,
    scheduleEndAt: parsed.data.scheduleEndAt || null,
    viewsCount: 0,
    openedCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  await store.transaction((draft) => {
    draft.ticketPanels[panel.id] = panel;
    store.addAuditLog(draft, {
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.username,
      action: 'create_ticket_panel',
      targetType: 'panel',
      targetId: panel.id,
      result: 'success',
      metadata: { name: panel.name },
    });
  });

  res.status(201).json({ panel });
});

ticketRouter.patch('/panels/:id', async (req: TixoraRequest, res) => {
  const panelId = String(req.params['id']);
  const parsed = panelSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid panel update.' });
    return;
  }
  const updated = await store.transaction((draft) => {
    const p = draft.ticketPanels[panelId];
    if (!p) return null;
    if (p.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner) return 'forbidden';
    Object.assign(p, parsed.data);
    p.updatedAt = new Date().toISOString();
    return p;
  });
  if (!updated) {
    res.status(404).json({ error: 'Panel not found.' });
    return;
  }
  if (updated === 'forbidden') {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  res.json({ panel: updated });
});

ticketRouter.post('/panels/:id/duplicate', async (req: TixoraRequest, res) => {
  const panelId = String(req.params['id']);
  const db = store.read();
  const src = db.ticketPanels[panelId];
  if (!src || (src.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner)) {
    res.status(404).json({ error: 'Panel not found.' });
    return;
  }
  const count = Object.values(db.ticketPanels).filter((p) => p.ownerId === req.currentUser!.id).length;
  if (count >= req.entitlements!.limits.maxTicketPanels) {
    res.status(403).json({ error: `Ticket panel limit reached (${req.entitlements!.limits.maxTicketPanels}).` });
    return;
  }
  const now = new Date().toISOString();
  const copy: TicketPanelRecord = {
    ...src,
    id: generateSecureId('pnl'),
    ownerId: req.currentUser!.id,
    name: `${src.name} (Copy)`,
    viewsCount: 0,
    openedCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  await store.transaction((draft) => {
    draft.ticketPanels[copy.id] = copy;
  });
  res.status(201).json({ panel: copy });
});

ticketRouter.delete('/panels/:id', async (req: TixoraRequest, res) => {
  const panelId = String(req.params['id']);
  const ok = await store.transaction((draft) => {
    const p = draft.ticketPanels[panelId];
    if (!p || (p.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner)) return false;
    delete draft.ticketPanels[panelId];
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Panel not found.' });
    return;
  }
  res.json({ ok: true });
});

// === TICKETS ===
ticketRouter.get('/', (req: TixoraRequest, res) => {
  const db = store.read();
  const userId = req.currentUser!.id;
  const isOwner = req.entitlements!.isOwner;
  const search = typeof req.query['search'] === 'string' ? req.query['search'].trim().toLowerCase() : '';
  const statusFilter = typeof req.query['status'] === 'string' ? req.query['status'] : '';
  const priorityFilter = typeof req.query['priority'] === 'string' ? req.query['priority'] : '';
  const categoryFilter = typeof req.query['category'] === 'string' ? req.query['category'] : '';
  const bookmarkedOnly = req.query['bookmarked'] === 'true';

  let list = Object.values(db.tickets).filter(
    (t) =>
      t.ownerId === userId ||
      t.creatorId === userId ||
      t.participantIds.includes(userId) ||
      t.assignedStaffIds.includes(userId) ||
      isOwner,
  );

  if (statusFilter && statusFilter !== 'all') list = list.filter((t) => t.status === statusFilter);
  if (priorityFilter && priorityFilter !== 'all') list = list.filter((t) => t.priority === priorityFilter);
  if (categoryFilter && categoryFilter !== 'all') list = list.filter((t) => t.category === categoryFilter);
  if (bookmarkedOnly) list = list.filter((t) => t.bookmarkedByIds.includes(userId));
  if (search) {
    list = list.filter(
      (t) =>
        t.title.toLowerCase().includes(search) ||
        t.category.toLowerCase().includes(search) ||
        t.creatorName.toLowerCase().includes(search) ||
        String(t.ticketNumber).includes(search) ||
        t.tags.some((tg) => tg.toLowerCase().includes(search)),
    );
  }

  list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  // Compute waiting queue & estimated wait time from real open tickets & staff
  const openCount = list.filter((t) => ['open', 'pending', 'escalated'].includes(t.status)).length;
  const availableStaff = Object.values(db.staffMembers).filter(
    (s) => s.ownerId === userId && s.availability === 'online',
  ).length;
  const estimatedWaitMinutes = availableStaff > 0 ? Math.max(2, Math.round((openCount * 5) / availableStaff)) : openCount * 10;

  res.json({ tickets: list, queueCount: openCount, estimatedWaitMinutes });
});

ticketRouter.post('/', async (req: TixoraRequest, res) => {
  const schema = z.object({
    guildId: z.string().trim().min(1).max(32),
    panelId: z.string().trim().max(64).nullable().optional(),
    title: z.string().trim().min(2).max(120),
    category: z.string().trim().min(1).max(60).default('General'),
    initialMessage: z.string().trim().max(3000).optional(),
    priority: z.enum(['low', 'normal', 'high', 'urgent', 'emergency']).optional(),
    tags: z.array(z.string().max(32)).max(10).optional(),
    isEmergency: z.boolean().optional(),
    language: z.enum(['en', 'ar']).default('en'),
    formResponses: z.record(z.string(), z.string().max(1000)).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ticket request.' });
    return;
  }

  const user = req.currentUser!;
  const result = await store.transaction((draft) => {
    const panel = parsed.data.panelId ? draft.ticketPanels[parsed.data.panelId] : undefined;

    // Anti-spam check (per user ticket limit)
    const openByUser = Object.values(draft.tickets).filter(
      (t) => t.creatorId === user.id && t.guildId === parsed.data.guildId && !['closed', 'merged'].includes(t.status),
    );
    const limitPerUser = panel?.ticketLimitPerUser ?? 5;
    if (openByUser.length >= limitPerUser && !req.entitlements!.isOwner) {
      return { error: `Open ticket limit reached (${limitPerUser}) for this server.`, status: 429 as const };
    }

    // Smart duplicate detection
    const dupCandidate = panel?.duplicateDetection !== false
      ? openByUser.find(
          (t) =>
            t.category.toLowerCase() === parsed.data.category.toLowerCase() &&
            t.title.toLowerCase().includes(parsed.data.title.toLowerCase().slice(0, 12)),
        )
      : undefined;

    const autoPriority = parsed.data.isEmergency
      ? 'emergency'
      : parsed.data.priority ||
        (panel?.autoDetectPriority !== false
          ? detectPriorityFromText(`${parsed.data.title} ${parsed.data.initialMessage || ''}`)
          : 'normal');

    // Smart auto staff assignment (least-loaded online staff for this guild/category)
    const assignedStaff: string[] = [];
    if (panel?.autoRouteStaff !== false) {
      const candidates = Object.values(draft.staffMembers)
        .filter(
          (s) =>
            s.guildId === parsed.data.guildId &&
            s.availability === 'online' &&
            (s.allowedCategories.length === 0 || s.allowedCategories.includes(parsed.data.category)),
        )
        .map((s) => ({
          staff: s,
          activeCount: Object.values(draft.tickets).filter(
            (t) => t.assignedStaffIds.includes(s.discordUserId) && !['closed', 'merged'].includes(t.status),
          ).length,
        }))
        .filter((x) => x.activeCount < x.staff.maxActiveTickets)
        .sort((a, b) => a.activeCount - b.activeCount);
      if (candidates[0]) {
        assignedStaff.push(candidates[0].staff.discordUserId);
      }
    }

    const now = new Date().toISOString();
    const ticketId = generateSecureId('tkt');
    const ticketNumber = draft.nextTicketNumber++;
    const ticket: TicketRecord = {
      id: ticketId,
      ownerId: panel?.ownerId || user.id,
      guildId: parsed.data.guildId,
      panelId: panel?.id || null,
      channelId: null,
      ticketNumber,
      title: parsed.data.title,
      category: parsed.data.category,
      tags: parsed.data.tags || [],
      isSensitive: Boolean(panel?.isSensitive),
      isEmergency: Boolean(parsed.data.isEmergency || autoPriority === 'emergency'),
      isVipCustomer: req.entitlements!.hasPremium,
      isDuplicateOf: dupCandidate?.id || null,
      mergedIntoTicketId: null,
      splitFromTicketId: null,
      creatorId: user.id,
      creatorName: user.username,
      language: parsed.data.language,
      status: assignedStaff.length ? 'pending' : 'open',
      priority: autoPriority,
      sentiment: autoPriority === 'emergency' || autoPriority === 'urgent' ? 'urgent' : 'neutral',
      claimedById: null,
      assignedStaffIds: assignedStaff,
      participantIds: [user.id],
      watcherIds: [],
      bookmarkedByIds: [],
      locked: false,
      escalatedToRole: null,
      scheduledCloseAt: panel && panel.autoCloseHours > 0
        ? new Date(Date.now() + panel.autoCloseHours * 3600 * 1000).toISOString()
        : null,
      reopenHistory: [],
      accessHistory: [{ userId: user.id, username: user.username, timestamp: now }],
      timeline: [],
      rating: null,
      feedback: null,
      formResponses: parsed.data.formResponses || {},
      aiSummary: null,
      aiSuggestedReply: null,
      transcriptArchived: false,
      followUpSentAt: null,
      createdAt: now,
      firstResponseAt: null,
      closedAt: null,
      updatedAt: now,
    };

    addTimeline(ticket, user.id, user.username, 'opened', `Ticket #${ticketNumber} opened (${ticket.category}, ${ticket.priority})`);
    if (dupCandidate) {
      addTimeline(ticket, 'system', 'Tixora Smart Engine', 'duplicate_detected', `Potential duplicate of #${dupCandidate.ticketNumber}`);
    }
    if (panel) panel.openedCount += 1;
    draft.tickets[ticketId] = ticket;

    // Welcome message with variable interpolation
    const welcomeText = interpolateVars(
      panel?.welcomeMessage || 'Thank you for opening ticket {ticket_id}, {user}! Our team will reply shortly.',
      ticket,
    );
    draft.ticketMessages.push({
      id: generateSecureId('msg'),
      ticketId,
      authorId: 'system',
      authorName: 'Tixora',
      authorRole: 'system',
      content: welcomeText,
      isPrivateNote: false,
      isPinned: true,
      attachments: [],
      editedHistory: [],
      deleted: false,
      deletedAt: null,
      createdAt: now,
    });

    if (parsed.data.initialMessage) {
      draft.ticketMessages.push({
        id: generateSecureId('msg'),
        ticketId,
        authorId: user.id,
        authorName: user.username,
        authorRole: 'user',
        content: parsed.data.initialMessage,
        isPrivateNote: false,
        isPinned: false,
        attachments: [],
        editedHistory: [],
        deleted: false,
        deletedAt: null,
        createdAt: now,
      });
    }

    store.addNotification(draft, ticket.ownerId, 'tickets', `New Ticket #${ticketNumber}`, `${user.username} opened "${ticket.title}" (${ticket.priority}).`);
    return { ticket };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  broadcastToUser(result.ticket.ownerId, 'ticket_updated', { ticketId: result.ticket.id, action: 'created' });
  res.status(201).json(result);
});

ticketRouter.get('/:id', async (req: TixoraRequest, res) => {
  const ticketId = String(req.params['id']);
  const user = req.currentUser!;
  const db = store.read();
  const ticket = db.tickets[ticketId];
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  const canView =
    ticket.ownerId === user.id ||
    ticket.creatorId === user.id ||
    ticket.participantIds.includes(user.id) ||
    ticket.assignedStaffIds.includes(user.id) ||
    req.entitlements!.isOwner;
  if (!canView) {
    res.status(403).json({ error: 'Access denied to this ticket.' });
    return;
  }

  const isStaffOrOwner = ticket.ownerId === user.id || ticket.assignedStaffIds.includes(user.id) || req.entitlements!.isOwner;
  const messages = db.ticketMessages
    .filter((m) => m.ticketId === ticketId && (isStaffOrOwner || !m.isPrivateNote))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  // Record access history
  await store.transaction((draft) => {
    const t = draft.tickets[ticketId];
    if (t && !t.accessHistory.slice(-5).some((a) => a.userId === user.id)) {
      t.accessHistory.push({ userId: user.id, username: user.username, timestamp: new Date().toISOString() });
      if (t.accessHistory.length > 50) t.accessHistory.shift();
    }
  });

  const customerHistory = Object.values(db.tickets)
    .filter((t) => t.creatorId === ticket.creatorId && t.id !== ticket.id)
    .slice(0, 10)
    .map((t) => ({ id: t.id, ticketNumber: t.ticketNumber, title: t.title, status: t.status, rating: t.rating, createdAt: t.createdAt }));

  res.json({ ticket, messages, customerHistory });
});

ticketRouter.post('/:id/messages', async (req: TixoraRequest, res) => {
  const ticketId = String(req.params['id']);
  const schema = z.object({
    content: z.string().trim().min(1).max(3000),
    isPrivateNote: z.boolean().default(false),
    attachments: z.array(z.string().max(500)).max(5).default([]),
    authorRole: z.enum(['user', 'staff', 'ai']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Message cannot be empty.' });
    return;
  }

  const user = req.currentUser!;
  const outcome = await store.transaction((draft) => {
    const t = draft.tickets[ticketId];
    if (!t) return { error: 'Ticket not found.', status: 404 as const };
    const isStaff = t.ownerId === user.id || t.assignedStaffIds.includes(user.id) || req.entitlements!.isOwner;
    if (!isStaff && t.creatorId !== user.id && !t.participantIds.includes(user.id)) {
      return { error: 'Forbidden.', status: 403 as const };
    }
    if (t.locked && !isStaff) {
      return { error: 'This ticket is locked.', status: 403 as const };
    }
    const now = new Date().toISOString();
    const role = parsed.data.authorRole === 'ai' && isStaff ? 'ai' : isStaff ? 'staff' : 'user';
    const msg: TicketMessageRecord = {
      id: generateSecureId('msg'),
      ticketId,
      authorId: role === 'ai' ? 'tixora_ai' : user.id,
      authorName: role === 'ai' ? 'Tixora AI' : user.username,
      authorRole: role,
      content: parsed.data.content,
      isPrivateNote: isStaff ? parsed.data.isPrivateNote : false,
      isPinned: false,
      attachments: parsed.data.attachments,
      editedHistory: [],
      deleted: false,
      deletedAt: null,
      createdAt: now,
    };
    draft.ticketMessages.push(msg);
    if (!t.firstResponseAt && role !== 'user' && !msg.isPrivateNote) {
      t.firstResponseAt = now;
    }
    t.updatedAt = now;
    addTimeline(t, user.id, user.username, msg.isPrivateNote ? 'private_note' : 'message', msg.isPrivateNote ? 'Added internal staff note' : `${msg.authorName} sent a reply`);
    return { message: msg, ownerId: t.ownerId };
  });

  if ('error' in outcome) {
    res.status(outcome.status ?? 400).json({ error: outcome.error });
    return;
  }
  broadcastToUser(outcome.ownerId, 'ticket_message', { ticketId, message: outcome.message });
  res.status(201).json({ message: outcome.message });
});

ticketRouter.patch('/:id/messages/:msgId', async (req: TixoraRequest, res) => {
  const { id, msgId } = req.params;
  const { content, isPinned, deleted } = req.body as { content?: string; isPinned?: boolean; deleted?: boolean };
  const updated = await store.transaction((draft) => {
    const t = draft.tickets[String(id)];
    const m = draft.ticketMessages.find((x) => x.id === String(msgId) && x.ticketId === String(id));
    if (!t || !m) return null;
    if (m.authorId !== req.currentUser!.id && t.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner) {
      return 'forbidden';
    }
    if (typeof content === 'string' && content.trim() && content.trim() !== m.content) {
      m.editedHistory.push({ content: m.content, editedAt: new Date().toISOString() });
      m.content = content.trim().slice(0, 3000);
    }
    if (typeof isPinned === 'boolean') m.isPinned = isPinned;
    if (deleted === true) {
      m.deleted = true;
      m.deletedAt = new Date().toISOString();
    }
    t.updatedAt = new Date().toISOString();
    return m;
  });
  if (!updated) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  if (updated === 'forbidden') {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  res.json({ message: updated });
});

// Unified ticket control action endpoint (claim, unclaim, close, reopen, lock, unlock, rename, priority, status, tag, add/remove user, transfer, assign, escalate, bookmark, watch, schedule close, merge, split, rate, archive)
ticketRouter.post('/:id/action', async (req: TixoraRequest, res) => {
  const ticketId = String(req.params['id']);
  const user = req.currentUser!;
  const body = req.body as {
    action: string;
    value?: string;
    targetTicketId?: string;
    rating?: number;
    feedback?: string;
    reason?: string;
  };

  const result = await store.transaction((draft) => {
    const t = draft.tickets[ticketId];
    if (!t) return { error: 'Ticket not found.', status: 404 as const };
    const isStaff = t.ownerId === user.id || t.assignedStaffIds.includes(user.id) || req.entitlements!.isOwner;
    const isCreator = t.creatorId === user.id;
    const now = new Date().toISOString();

    if (['rate', 'bookmark', 'watch'].includes(body.action)) {
      if (body.action === 'bookmark') {
        t.bookmarkedByIds = t.bookmarkedByIds.includes(user.id)
          ? t.bookmarkedByIds.filter((x) => x !== user.id)
          : [...t.bookmarkedByIds, user.id];
      } else if (body.action === 'watch') {
        t.watcherIds = t.watcherIds.includes(user.id)
          ? t.watcherIds.filter((x) => x !== user.id)
          : [...t.watcherIds, user.id];
      } else if (body.action === 'rate' && (isCreator || isStaff)) {
        const r = Number(body.rating);
        if (!Number.isFinite(r) || r < 1 || r > 5) return { error: 'Rating must be between 1 and 5.', status: 400 as const };
        t.rating = Math.round(r);
        t.feedback = (body.feedback || '').slice(0, 500);
        addTimeline(t, user.id, user.username, 'rated', `Customer rated ${t.rating}/5 stars`);
      }
      t.updatedAt = now;
      return { ticket: t };
    }

    if (!isStaff && !(body.action === 'close' && isCreator)) {
      return { error: 'Insufficient permissions for this ticket action.', status: 403 as const };
    }

    switch (body.action) {
      case 'claim':
        t.claimedById = user.id;
        t.status = 'claimed';
        if (!t.assignedStaffIds.includes(user.id)) t.assignedStaffIds.push(user.id);
        addTimeline(t, user.id, user.username, 'claimed', `Claimed by ${user.username}`);
        break;
      case 'unclaim':
        t.claimedById = null;
        t.status = 'open';
        addTimeline(t, user.id, user.username, 'unclaimed', `Unclaimed by ${user.username}`);
        break;
      case 'close':
        t.status = 'closed';
        t.closedAt = now;
        addTimeline(t, user.id, user.username, 'closed', body.reason || `Closed by ${user.username}`);
        break;
      case 'reopen':
        t.status = 'open';
        t.closedAt = null;
        t.reopenHistory.push({ reopenedBy: user.username, reason: body.reason || 'Reopened from dashboard', timestamp: now });
        addTimeline(t, user.id, user.username, 'reopened', `Reopened by ${user.username}`);
        break;
      case 'lock':
        t.locked = true;
        addTimeline(t, user.id, user.username, 'locked', 'Ticket locked');
        break;
      case 'unlock':
        t.locked = false;
        addTimeline(t, user.id, user.username, 'unlocked', 'Ticket unlocked');
        break;
      case 'rename':
        if (body.value?.trim()) {
          t.title = body.value.trim().slice(0, 120);
          addTimeline(t, user.id, user.username, 'renamed', `Renamed to "${t.title}"`);
        }
        break;
      case 'priority':
        if (body.value && ['low', 'normal', 'high', 'urgent', 'emergency'].includes(body.value)) {
          t.priority = body.value as TicketPriority;
          t.isEmergency = t.priority === 'emergency';
          addTimeline(t, user.id, user.username, 'priority', `Priority set to ${t.priority}`);
        }
        break;
      case 'status':
        if (body.value && ['open', 'pending', 'claimed', 'escalated', 'closed', 'locked'].includes(body.value)) {
          t.status = body.value as TicketStatus;
          if (t.status === 'closed') t.closedAt = now;
          addTimeline(t, user.id, user.username, 'status', `Status set to ${t.status}`);
        }
        break;
      case 'add_tag':
        if (body.value?.trim()) {
          const tag = body.value.trim().toLowerCase().slice(0, 24);
          if (!t.tags.includes(tag) && t.tags.length < 10) t.tags.push(tag);
          addTimeline(t, user.id, user.username, 'tag', `Added tag "${tag}"`);
        }
        break;
      case 'remove_tag':
        t.tags = t.tags.filter((x) => x !== body.value);
        break;
      case 'add_user':
        if (body.value?.trim() && !t.participantIds.includes(body.value.trim())) {
          t.participantIds.push(body.value.trim());
          addTimeline(t, user.id, user.username, 'add_user', `Added user ${body.value.trim()}`);
        }
        break;
      case 'remove_user':
        t.participantIds = t.participantIds.filter((x) => x !== body.value);
        break;
      case 'assign_staff':
        if (body.value?.trim() && !t.assignedStaffIds.includes(body.value.trim())) {
          t.assignedStaffIds.push(body.value.trim());
          addTimeline(t, user.id, user.username, 'assigned', `Assigned staff ${body.value.trim()}`);
        }
        break;
      case 'transfer':
        if (body.value?.trim()) {
          t.claimedById = body.value.trim();
          if (!t.assignedStaffIds.includes(body.value.trim())) t.assignedStaffIds.push(body.value.trim());
          addTimeline(t, user.id, user.username, 'transferred', `Transferred to ${body.value.trim()}`);
        }
        break;
      case 'escalate':
        t.status = 'escalated';
        t.priority = t.priority === 'emergency' ? 'emergency' : 'urgent';
        t.escalatedToRole = body.value?.trim() || 'Senior Management';
        addTimeline(t, user.id, user.username, 'escalated', `Escalated to ${t.escalatedToRole}`);
        break;
      case 'schedule_close':
        t.scheduledCloseAt = body.value ? new Date(body.value).toISOString() : new Date(Date.now() + 24 * 3600 * 1000).toISOString();
        addTimeline(t, user.id, user.username, 'scheduled_close', `Scheduled close at ${t.scheduledCloseAt.slice(0, 16)}`);
        break;
      case 'archive_transcript':
        t.transcriptArchived = true;
        addTimeline(t, user.id, user.username, 'archived', 'Transcript archived');
        break;
      case 'follow_up':
        t.followUpSentAt = now;
        draft.ticketMessages.push({
          id: generateSecureId('msg'),
          ticketId: t.id,
          authorId: user.id,
          authorName: user.username,
          authorRole: 'staff',
          content: body.value || 'Hi! Checking in to see if there is anything else we can help you with.',
          isPrivateNote: false,
          isPinned: false,
          attachments: [],
          editedHistory: [],
          deleted: false,
          deletedAt: null,
          createdAt: now,
        });
        addTimeline(t, user.id, user.username, 'follow_up', 'Follow-up message sent');
        break;
      case 'merge': {
        const target = body.targetTicketId ? draft.tickets[body.targetTicketId] : null;
        if (!target || target.id === t.id) return { error: 'Valid target ticket ID required to merge.', status: 400 as const };
        t.status = 'merged';
        t.mergedIntoTicketId = target.id;
        t.closedAt = now;
        const msgs = draft.ticketMessages.filter((m) => m.ticketId === t.id && !m.isPrivateNote);
        for (const m of msgs) {
          draft.ticketMessages.push({ ...m, id: generateSecureId('msg'), ticketId: target.id });
        }
        addTimeline(t, user.id, user.username, 'merged', `Merged into #${target.ticketNumber}`);
        addTimeline(target, user.id, user.username, 'merged_in', `Merged messages from #${t.ticketNumber}`);
        break;
      }
      case 'split': {
        const newId = generateSecureId('tkt');
        const newNum = draft.nextTicketNumber++;
        const splitTicket: TicketRecord = {
          ...t,
          id: newId,
          ticketNumber: newNum,
          title: body.value?.trim() || `${t.title} (Split)`,
          splitFromTicketId: t.id,
          status: 'open',
          closedAt: null,
          timeline: [],
          reopenHistory: [],
          createdAt: now,
          updatedAt: now,
        };
        addTimeline(splitTicket, user.id, user.username, 'split', `Split from #${t.ticketNumber}`);
        addTimeline(t, user.id, user.username, 'split_out', `Created split ticket #${newNum}`);
        draft.tickets[newId] = splitTicket;
        break;
      }
      default:
        return { error: `Unknown ticket action: ${body.action}`, status: 400 as const };
    }

    t.updatedAt = now;
    store.addAuditLog(draft, {
      actorId: user.id,
      actorName: user.username,
      action: `ticket_${body.action}`,
      targetType: 'ticket',
      targetId: ticketId,
      result: 'success',
      metadata: { ticketNumber: t.ticketNumber },
    });
    return { ticket: t };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  broadcastToUser(result.ticket.ownerId, 'ticket_updated', { ticketId, action: body.action });
  res.json(result);
});

ticketRouter.delete('/:id', async (req: TixoraRequest, res) => {
  const ticketId = String(req.params['id']);
  const ok = await store.transaction((draft) => {
    const t = draft.tickets[ticketId];
    if (!t || (t.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner)) return false;
    delete draft.tickets[ticketId];
    draft.ticketMessages = draft.ticketMessages.filter((m) => m.ticketId !== ticketId);
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  res.json({ ok: true });
});

// HTML Transcript (safe escaping, printable to PDF)
ticketRouter.get('/:id/transcript', (req: TixoraRequest, res) => {
  const ticketId = String(req.params['id']);
  const db = store.read();
  const ticket = db.tickets[ticketId];
  if (!ticket || (ticket.ownerId !== req.currentUser!.id && ticket.creatorId !== req.currentUser!.id && !req.entitlements!.isOwner)) {
    res.status(404).send('Transcript not found.');
    return;
  }
  const messages = db.ticketMessages
    .filter((m) => m.ticketId === ticketId && !m.isPrivateNote)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const rowsHtml = messages
    .map(
      (m) => `
      <div class="msg ${m.authorRole}">
        <div class="meta"><strong>${escapeHtml(m.authorName)}</strong> · ${escapeHtml(m.authorRole)} · ${escapeHtml(m.createdAt.slice(0, 19).replace('T', ' '))}${m.deleted ? ' · <em>[Deleted]</em>' : ''}</div>
        <div class="body">${escapeHtml(m.content).replace(/\n/g, '<br/>')}</div>
        ${m.editedHistory.length ? `<div class="edits">Edited ${m.editedHistory.length}x</div>` : ''}
      </div>`,
    )
    .join('\n');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Tixora Transcript — Ticket #${ticket.ticketNumber}</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #060A16; color: #F1F5F9; padding: 32px; max-width: 860px; margin: 0 auto; }
    .header { border-bottom: 1px solid rgba(148,163,184,0.2); padding-bottom: 16px; margin-bottom: 24px; }
    .meta { font-size: 12px; color: #94A3B8; margin-bottom: 6px; }
    .msg { background: #0E1528; border: 1px solid rgba(148,163,184,0.14); border-radius: 10px; padding: 14px 16px; margin-bottom: 12px; }
    .msg.ai { border-color: rgba(168,85,247,0.4); }
    .msg.staff { border-color: rgba(59,130,246,0.35); }
    .body { line-height: 1.55; }
    .edits { font-size: 11px; color: #64748B; margin-top: 6px; }
    @media print { body { background: #fff; color: #0f172a; } .msg { background: #f8fafc; border-color: #cbd5e1; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(db.globalSettings.platformName)} — Ticket #${ticket.ticketNumber}</h1>
    <p>${escapeHtml(ticket.title)} · Category: ${escapeHtml(ticket.category)} · Status: ${escapeHtml(ticket.status)} · Priority: ${escapeHtml(ticket.priority)}</p>
  </div>
  ${rowsHtml}
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.query['download'] === '1') {
    res.setHeader('Content-Disposition', `attachment; filename="tixora-ticket-${ticket.ticketNumber}.html"`);
  }
  res.send(html);
});

// Real Ticket Analytics computed strictly from DB records
ticketRouter.get('/analytics/summary', (req: TixoraRequest, res) => {
  const db = store.read();
  const userId = req.currentUser!.id;
  const tickets = Object.values(db.tickets).filter(
    (t) => t.ownerId === userId || req.entitlements!.isOwner,
  );
  const total = tickets.length;
  const open = tickets.filter((t) => ['open', 'pending', 'claimed', 'escalated'].includes(t.status)).length;
  const closed = tickets.filter((t) => t.status === 'closed').length;

  const responseTimes = tickets
    .filter((t) => t.firstResponseAt)
    .map((t) => (new Date(t.firstResponseAt!).getTime() - new Date(t.createdAt).getTime()) / 60000);
  const avgResponseMinutes = responseTimes.length
    ? Math.round((responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length) * 10) / 10
    : 0;

  const resolutionTimes = tickets
    .filter((t) => t.closedAt)
    .map((t) => (new Date(t.closedAt!).getTime() - new Date(t.createdAt).getTime()) / 60000);
  const avgResolutionMinutes = resolutionTimes.length
    ? Math.round((resolutionTimes.reduce((a, b) => a + b, 0) / resolutionTimes.length) * 10) / 10
    : 0;

  const rated = tickets.filter((t) => typeof t.rating === 'number');
  const avgRating = rated.length
    ? Math.round((rated.reduce((a, b) => a + (b.rating || 0), 0) / rated.length) * 10) / 10
    : 0;

  // Group by category
  const byCategoryMap = new Map<string, number>();
  for (const t of tickets) byCategoryMap.set(t.category, (byCategoryMap.get(t.category) || 0) + 1);
  const byCategory = Array.from(byCategoryMap.entries()).map(([category, count]) => ({ category, count }));

  // Group by day (last 7 days from actual timestamps)
  const dayMap = new Map<string, { date: string; opened: number; closed: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    dayMap.set(d, { date: d.slice(5), opened: 0, closed: 0 });
  }
  for (const t of tickets) {
    const od = t.createdAt.slice(0, 10);
    if (dayMap.has(od)) dayMap.get(od)!.opened += 1;
    if (t.closedAt) {
      const cd = t.closedAt.slice(0, 10);
      if (dayMap.has(cd)) dayMap.get(cd)!.closed += 1;
    }
  }

  // Peak hours
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: `${String(h).padStart(2, '0')}:00`, count: 0 }));
  for (const t of tickets) {
    const h = new Date(t.createdAt).getUTCHours();
    hours[h]!.count += 1;
  }

  res.json({
    totals: { total, open, closed, avgResponseMinutes, avgResolutionMinutes, avgRating, ratedCount: rated.length },
    byCategory,
    dailySeries: Array.from(dayMap.values()),
    peakHours: hours,
  });
});

// CSV Export
ticketRouter.get('/export/csv', (req: TixoraRequest, res) => {
  const db = store.read();
  const tickets = Object.values(db.tickets).filter(
    (t) => t.ownerId === req.currentUser!.id || req.entitlements!.isOwner,
  );
  const header = 'TicketNumber,Title,Category,Status,Priority,Creator,Rating,CreatedAt,ClosedAt\n';
  const rows = tickets
    .map((t) =>
      [
        t.ticketNumber,
        `"${t.title.replace(/"/g, '""')}"`,
        `"${t.category.replace(/"/g, '""')}"`,
        t.status,
        t.priority,
        `"${t.creatorName.replace(/"/g, '""')}"`,
        t.rating ?? '',
        t.createdAt,
        t.closedAt ?? '',
      ].join(','),
    )
    .join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="tixora-tickets-export.csv"');
  res.send(header + rows);
});

// Ticket Templates & Knowledge Base
ticketRouter.get('/templates/list', (req: TixoraRequest, res) => {
  const db = store.read();
  const templates = Object.values(db.ticketTemplates).filter(
    (t) => t.ownerId === req.currentUser!.id || req.entitlements!.isOwner,
  );
  const kb = Object.values(db.knowledgeBase).filter(
    (k) => k.ownerId === req.currentUser!.id || req.entitlements!.isOwner,
  );
  res.json({ templates, knowledgeBase: kb });
});

ticketRouter.post('/templates', async (req: TixoraRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    category: z.string().trim().max(60).default('General'),
    language: z.enum(['en', 'ar']).default('en'),
    shortcut: z.string().trim().max(32).default('/reply'),
    content: z.string().trim().min(1).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid template data.' });
    return;
  }
  const tpl = {
    id: generateSecureId('tpl'),
    ownerId: req.currentUser!.id,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  await store.transaction((draft) => {
    draft.ticketTemplates[tpl.id] = tpl;
  });
  res.status(201).json({ template: tpl });
});

ticketRouter.post('/kb', async (req: TixoraRequest, res) => {
  const schema = z.object({
    title: z.string().trim().min(2).max(100),
    category: z.string().trim().max(60).default('General'),
    question: z.string().trim().min(2).max(300),
    answer: z.string().trim().min(2).max(2000),
    tags: z.array(z.string().max(24)).max(10).default([]),
    language: z.enum(['en', 'ar']).default('en'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid knowledge base article.' });
    return;
  }
  const entry = {
    id: generateSecureId('kb'),
    ownerId: req.currentUser!.id,
    ...parsed.data,
    useCount: 0,
    createdAt: new Date().toISOString(),
  };
  await store.transaction((draft) => {
    draft.knowledgeBase[entry.id] = entry;
  });
  res.status(201).json({ entry });
});
