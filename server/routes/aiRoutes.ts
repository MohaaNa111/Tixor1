import express from 'express';
import { z } from 'zod';
import { isGeminiConfigured } from '../config.ts';
import { generateSecureId } from '../crypto.ts';
import { assistOpenTicketWithAi, enhanceAdminPromptWithAi, generateTicketPanelWithAi } from '../aiAssistant.ts';
import { store } from '../store.ts';
import { requireAuth, requireFeature, type TixoraRequest } from '../middleware/auth.ts';

export const aiRouter = express.Router();
aiRouter.use(requireAuth);

function checkAndIncrementQuota(userId: string, maxPerDay: number): { ok: boolean; remaining: number } {
  const today = new Date().toISOString().slice(0, 10);
  const db = store.read();
  const current = db.globalSettings.aiDailyUsageCount[userId];
  const used = current && current.date === today ? current.count : 0;
  if (used >= maxPerDay) {
    return { ok: false, remaining: 0 };
  }
  return { ok: true, remaining: maxPerDay - used - 1 };
}

async function recordAiUsage(userId: string) {
  const today = new Date().toISOString().slice(0, 10);
  await store.transaction((draft) => {
    const cur = draft.globalSettings.aiDailyUsageCount[userId];
    if (!cur || cur.date !== today) {
      draft.globalSettings.aiDailyUsageCount[userId] = { date: today, count: 1 };
    } else {
      cur.count += 1;
    }
  });
}

aiRouter.get('/status', (req: TixoraRequest, res) => {
  const db = store.read();
  const ent = req.entitlements!;
  const templates = Object.values(db.aiTemplates)
    .filter((t) => t.ownerId === req.currentUser!.id)
    .slice(0, 30);

  res.json({
    enabled: ent.features.aiAssistant,
    configured: isGeminiConfigured(),
    planName: ent.planName,
    usedToday: ent.aiUsedToday,
    limitPerDay: ent.limits.aiRequestsPerDay,
    remainingToday: ent.aiRemainingToday,
    templates,
  });
});

// 1. AI Ticket System Architect (generates a full panel spec ready to save!)
aiRouter.post(
  '/ticket-builder',
  requireFeature('aiAssistant', 'Tixora AI Assistant is available on Premium, Business, and Custom plans.'),
  async (req: TixoraRequest, res) => {
    const parsed = z
      .object({
        prompt: z.string().trim().min(5).max(2000),
        language: z.enum(['en', 'ar']).default('en'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please describe the ticket system you want to build (5-2000 chars).' });
      return;
    }
    const quota = checkAndIncrementQuota(req.currentUser!.id, req.entitlements!.limits.aiRequestsPerDay);
    if (!quota.ok) {
      res.status(429).json({ error: `Daily AI request limit reached (${req.entitlements!.limits.aiRequestsPerDay}/day).` });
      return;
    }

    try {
      const spec = await generateTicketPanelWithAi(parsed.data.prompt, parsed.data.language);
      await recordAiUsage(req.currentUser!.id);
      await store.transaction((draft) => {
        const tplId = generateSecureId('ait');
        draft.aiTemplates[tplId] = {
          id: tplId,
          ownerId: req.currentUser!.id,
          kind: 'ticket_panel',
          title: spec.name,
          inputPrompt: parsed.data.prompt,
          outputContent: JSON.stringify(spec),
          createdAt: new Date().toISOString(),
        };
      });
      res.json({ spec, remainingToday: quota.remaining });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'AI generation failed.' });
    }
  },
);

// 2. Admin Prompt Enhancer (optimizes prompts, welcome messages, descriptions, replies)
aiRouter.post(
  '/enhance-prompt',
  requireFeature('aiAssistant', 'Prompt Enhancer requires a Premium, Business, or Custom plan.'),
  async (req: TixoraRequest, res) => {
    const parsed = z
      .object({
        prompt: z.string().trim().min(5).max(3000),
        purpose: z
          .enum(['ticket_system_prompt', 'welcome_message', 'panel_description', 'staff_reply', 'general'])
          .default('ticket_system_prompt'),
        language: z.enum(['en', 'ar']).default('en'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a prompt to enhance (5-3000 chars).' });
      return;
    }
    const quota = checkAndIncrementQuota(req.currentUser!.id, req.entitlements!.limits.aiRequestsPerDay);
    if (!quota.ok) {
      res.status(429).json({ error: 'Daily AI request limit reached.' });
      return;
    }

    try {
      const result = await enhanceAdminPromptWithAi(parsed.data.prompt, parsed.data.purpose, parsed.data.language);
      await recordAiUsage(req.currentUser!.id);
      await store.transaction((draft) => {
        const tplId = generateSecureId('ait');
        draft.aiTemplates[tplId] = {
          id: tplId,
          ownerId: req.currentUser!.id,
          kind: 'prompt_enhance',
          title: parsed.data.purpose.replace(/_/g, ' '),
          inputPrompt: parsed.data.prompt,
          outputContent: result.enhancedPrompt,
          createdAt: new Date().toISOString(),
        };
      });
      res.json({ ...result, remainingToday: quota.remaining });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Prompt enhancement failed.' });
    }
  },
);

// 3. Open-Ticket AI Support Copilot (reply, summary, sentiment, triage)
aiRouter.post(
  '/ticket-assist',
  requireFeature('aiAssistant', 'AI Ticket Assistant requires a Premium, Business, or Custom plan.'),
  async (req: TixoraRequest, res) => {
    const parsed = z
      .object({
        ticketId: z.string().trim().min(1).max(64),
        mode: z.enum(['reply', 'summary', 'triage']).default('reply'),
        customSystemPrompt: z.string().max(1500).optional(),
        language: z.enum(['en', 'ar']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI assist request.' });
      return;
    }
    const db = store.read();
    const ticket = db.tickets[parsed.data.ticketId];
    if (!ticket || (ticket.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner)) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    const quota = checkAndIncrementQuota(req.currentUser!.id, req.entitlements!.limits.aiRequestsPerDay);
    if (!quota.ok) {
      res.status(429).json({ error: 'Daily AI request limit reached.' });
      return;
    }

    const messages = db.ticketMessages.filter((m) => m.ticketId === ticket.id);
    const panel = ticket.panelId ? db.ticketPanels[ticket.panelId] : undefined;
    const kbSnippets = Object.values(db.knowledgeBase)
      .filter((k) => k.ownerId === ticket.ownerId)
      .slice(0, 6)
      .map((k) => `Q: ${k.question}\nA: ${k.answer}`);

    try {
      const result = await assistOpenTicketWithAi({
        ticketTitle: ticket.title,
        category: ticket.category,
        currentPriority: ticket.priority,
        messages,
        customSystemPrompt: parsed.data.customSystemPrompt || panel?.aiSystemPrompt || undefined,
        knowledgeBaseSnippets: kbSnippets,
        mode: parsed.data.mode,
        language: parsed.data.language,
      });

      await recordAiUsage(req.currentUser!.id);
      await store.transaction((draft) => {
        const t = draft.tickets[ticket.id];
        if (!t) return;
        t.aiSummary = result.summary;
        t.aiSuggestedReply = result.reply;
        t.sentiment = result.sentiment;
        t.updatedAt = new Date().toISOString();
      });

      res.json({ ...result, remainingToday: quota.remaining });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'AI ticket assist failed.' });
    }
  },
);
