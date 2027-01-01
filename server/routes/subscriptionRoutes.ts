import express from 'express';
import { z } from 'zod';
import { generateSecureId } from '../crypto.ts';
import { resolveUserEntitlements } from '../entitlements.ts';
import { broadcastToOwners, broadcastToUser } from '../realtime.ts';
import { store } from '../store.ts';
import { requireAuth, type TixoraRequest } from '../middleware/auth.ts';

export const subscriptionRouter = express.Router();
subscriptionRouter.use(requireAuth);

subscriptionRouter.get('/me', (req: TixoraRequest, res) => {
  const db = store.read();
  const userId = req.currentUser!.id;
  const ent = resolveUserEntitlements(db, userId);
  const plans = Object.values(db.plans).filter((p) => p.enabled).sort((a, b) => a.txcPrice - b.txcPrice);
  const requests = Object.values(db.subscriptionRequests)
    .filter((r) => r.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const grants = Object.values(db.premiumGrants).filter(
    (g) => g.targetType === 'user' && g.targetId === userId,
  );
  res.json({
    entitlements: ent,
    plans,
    requests,
    grants,
    txcBalance: db.wallets[userId]?.balance ?? 0,
    economySettings: db.economySettings,
  });
});

// Atomic TXC Subscription Purchase
subscriptionRouter.post('/purchase', async (req: TixoraRequest, res) => {
  const parsed = z.object({ planId: z.string().trim().min(1).max(64) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid plan selected.' });
    return;
  }
  const userId = req.currentUser!.id;

  const outcome = await store.transaction((draft) => {
    if (!draft.economySettings.txcPurchaseEnabled) {
      return { ok: false as const, status: 403, error: 'TXC plan purchases are currently disabled by the owner.' };
    }
    const plan = draft.plans[parsed.data.planId];
    if (!plan || !plan.enabled) {
      return { ok: false as const, status: 404, error: 'Plan not found or unavailable.' };
    }
    if (plan.txcPrice <= 0) {
      return { ok: false as const, status: 400, error: 'Free plan does not require purchase.' };
    }
    const wallet = store.ensureWallet(draft, userId);
    if (wallet.balance < plan.txcPrice) {
      return {
        ok: false as const,
        status: 400,
        error: `Insufficient ${draft.economySettings.currencySymbol} balance. Required: ${plan.txcPrice.toLocaleString()}, Available: ${wallet.balance.toLocaleString()}.`,
      };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + plan.durationDays * 86400 * 1000).toISOString();

    wallet.balance -= plan.txcPrice;
    wallet.updatedAt = nowIso;

    // Deactivate previous active subscriptions for clean upgrade
    for (const s of Object.values(draft.subscriptions)) {
      if (s.userId === userId && s.status === 'active') {
        s.status = 'cancelled';
        s.updatedAt = nowIso;
      }
    }

    const subId = generateSecureId('sub');
    draft.subscriptions[subId] = {
      id: subId,
      userId,
      planId: plan.id,
      tier: plan.tier,
      status: 'active',
      startedAt: nowIso,
      expiresAt,
      autoRenew: false,
      grantedBy: 'txc_purchase',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    draft.transactions.unshift({
      id: generateSecureId('tx'),
      senderId: userId,
      recipientId: 'platform',
      amount: plan.txcPrice,
      transactionType: 'plan_purchase',
      note: `Purchased ${plan.name} plan (${plan.durationDays} days)`,
      idempotencyKey: null,
      status: 'completed',
      timestamp: nowIso,
    });

    store.addNotification(
      draft,
      userId,
      'subscriptions',
      `${plan.name} Plan Activated`,
      `Your ${plan.name} subscription is now active until ${expiresAt.slice(0, 10)}.`,
    );
    store.addAuditLog(draft, {
      actorId: userId,
      actorName: req.currentUser!.username,
      action: 'purchase_plan',
      targetType: 'plan',
      targetId: plan.id,
      result: 'success',
      metadata: { txcPrice: plan.txcPrice, expiresAt },
    });

    return {
      ok: true as const,
      subscription: draft.subscriptions[subId],
      newBalance: wallet.balance,
      entitlements: resolveUserEntitlements(draft, userId),
    };
  });

  if (!outcome.ok) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  broadcastToUser(userId, 'wallet_updated', { balance: outcome.newBalance });
  res.json(outcome);
});

// Manual Subscription Request (Owner approval workflow)
subscriptionRouter.post('/request', async (req: TixoraRequest, res) => {
  const parsed = z
    .object({
      planId: z.string().trim().min(1).max(64),
      notes: z.string().trim().max(500).default(''),
      requestedDurationDays: z.number().int().min(1).max(365).default(30),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid subscription request.' });
    return;
  }
  const db = store.read();
  if (!db.economySettings.manualRequestEnabled) {
    res.status(403).json({ error: 'Manual subscription requests are currently disabled.' });
    return;
  }
  if (!db.plans[parsed.data.planId]) {
    res.status(404).json({ error: 'Selected plan does not exist.' });
    return;
  }

  const reqRec = {
    id: generateSecureId('sreq'),
    userId: req.currentUser!.id,
    planId: parsed.data.planId,
    notes: parsed.data.notes,
    status: 'pending' as const,
    requestedDurationDays: parsed.data.requestedDurationDays,
    reviewedBy: null,
    reviewNote: null,
    createdAt: new Date().toISOString(),
    reviewedAt: null,
  };

  await store.transaction((draft) => {
    draft.subscriptionRequests[reqRec.id] = reqRec;
    store.addNotification(
      draft,
      req.currentUser!.id,
      'subscriptions',
      'Subscription Request Submitted',
      'Your plan request is awaiting owner review.',
    );
  });

  broadcastToOwners('subscription_request', reqRec);
  res.status(201).json({ request: reqRec });
});
