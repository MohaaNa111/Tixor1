import express from 'express';
import { z } from 'zod';
import { generateSecureId } from '../crypto.ts';
import { resolveEmojiSyntax } from '../emojiPack.ts';
import { resolveUserEntitlements } from '../entitlements.ts';
import { broadcastToUser } from '../realtime.ts';
import { store } from '../store.ts';
import { requireAuth, type TixoraRequest } from '../middleware/auth.ts';

export const economyRouter = express.Router();
economyRouter.use(requireAuth);

const transferSchema = z.object({
  recipientQuery: z.string().trim().min(1).max(64),
  amount: z.number().int().positive().max(1_000_000_000),
  note: z.string().trim().max(120).optional(),
  idempotencyKey: z.string().trim().max(64).optional(),
});

// STRICTLY SIMPLE TXC ECONOMY: Daily, Balance, Currency, Transfer, Profile only.

economyRouter.get('/overview', (req: TixoraRequest, res) => {
  const db = store.read();
  const userId = req.currentUser!.id;
  const wallet = store.ensureWallet(db, userId);
  const settings = db.economySettings;
  const cooldownMs = settings.dailyCooldownHours * 3600 * 1000;
  const lastClaimMs = wallet.lastDailyClaim ? new Date(wallet.lastDailyClaim).getTime() : 0;
  const nextClaimMs = lastClaimMs ? lastClaimMs + cooldownMs : 0;
  const canClaimDaily = settings.dailyEnabled && Date.now() >= nextClaimMs;
  const remainingMs = Math.max(0, nextClaimMs - Date.now());

  const transactions = db.transactions
    .filter((t) => t.senderId === userId || t.recipientId === userId)
    .slice(0, 100)
    .map((t) => ({
      ...t,
      senderName: t.senderId ? db.users[t.senderId]?.username || t.senderId : 'Tixora System',
      recipientName: db.users[t.recipientId]?.username || t.recipientId,
    }));

  res.json({
    wallet,
    settings,
    dailyStatus: {
      enabled: settings.dailyEnabled,
      canClaim: canClaimDaily,
      nextClaimAt: nextClaimMs ? new Date(nextClaimMs).toISOString() : null,
      remainingMs,
    },
    transactions,
    emojiSyntax: {
      coin: resolveEmojiSyntax(db.emojis, 'coin', userId),
      daily: resolveEmojiSyntax(db.emojis, 'daily', userId),
      transfer: resolveEmojiSyntax(db.emojis, 'transfer', userId),
    },
  });
});

// /balance & /currency lookup (self or another user by Discord ID or username)
economyRouter.get('/balance', (req: TixoraRequest, res) => {
  const db = store.read();
  const query = typeof req.query['user'] === 'string' ? req.query['user'].trim() : '';
  const targetUser = query
    ? Object.values(db.users).find(
        (u) => u.id === query || u.username.toLowerCase() === query.toLowerCase(),
      )
    : req.currentUser;

  if (!targetUser) {
    res.status(404).json({ error: 'User not found in Tixora.' });
    return;
  }

  const wallet = db.wallets[targetUser.id];
  res.json({
    user: {
      id: targetUser.id,
      username: targetUser.username,
      globalName: targetUser.globalName,
      avatar: targetUser.avatar,
    },
    currencyName: db.economySettings.currencyName,
    currencySymbol: db.economySettings.currencySymbol,
    balance: wallet?.balance ?? 0,
  });
});

// /daily claim (server-side time verification + atomic transaction)
economyRouter.post('/daily', async (req: TixoraRequest, res) => {
  const userId = req.currentUser!.id;
  const result = await store.transaction((draft) => {
    const settings = draft.economySettings;
    if (!settings.dailyEnabled) {
      return { ok: false as const, status: 403, error: 'Daily rewards are currently disabled.' };
    }
    const wallet = store.ensureWallet(draft, userId);
    const nowMs = Date.now();
    const cooldownMs = settings.dailyCooldownHours * 3600 * 1000;
    if (wallet.lastDailyClaim) {
      const nextMs = new Date(wallet.lastDailyClaim).getTime() + cooldownMs;
      if (nextMs > nowMs) {
        const rem = nextMs - nowMs;
        const h = Math.floor(rem / 3600000);
        const m = Math.floor((rem % 3600000) / 60000);
        return {
          ok: false as const,
          status: 429,
          error: settings.dailyCooldownMessage.replace('{remaining}', `${h}h ${m}m`),
          nextClaimAt: new Date(nextMs).toISOString(),
          remainingMs: rem,
        };
      }
    }

    const nowIso = new Date(nowMs).toISOString();
    wallet.balance += settings.dailyAmount;
    wallet.totalEarned += settings.dailyAmount;
    wallet.totalDailyClaims += 1;
    wallet.lastDailyClaim = nowIso;
    wallet.updatedAt = nowIso;

    const tx = {
      id: generateSecureId('tx'),
      senderId: null,
      recipientId: userId,
      amount: settings.dailyAmount,
      transactionType: 'daily_reward' as const,
      note: 'Daily TXC reward claim',
      idempotencyKey: null,
      status: 'completed' as const,
      timestamp: nowIso,
    };
    draft.transactions.unshift(tx);
    store.addNotification(
      draft,
      userId,
      'economy',
      'Daily Reward Claimed',
      `You received ${settings.dailyAmount} ${settings.currencySymbol}. New balance: ${wallet.balance.toLocaleString()} ${settings.currencySymbol}.`,
    );

    return {
      ok: true as const,
      amount: settings.dailyAmount,
      wallet: { ...wallet },
      nextClaimAt: new Date(nowMs + cooldownMs).toISOString(),
      message: settings.dailySuccessMessage
        .replace('{amount}', String(settings.dailyAmount))
        .replace('{symbol}', settings.currencySymbol),
    };
  });

  if (!result.ok) {
    res.status(result.status).json(result);
    return;
  }
  broadcastToUser(userId, 'wallet_updated', { balance: result.wallet.balance });
  res.json(result);
});

// /transfer atomic transaction
economyRouter.post('/transfer', async (req: TixoraRequest, res) => {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transfer request.' });
    return;
  }

  const senderId = req.currentUser!.id;
  const { recipientQuery, amount, note, idempotencyKey } = parsed.data;

  const outcome = await store.transaction((draft) => {
    const settings = draft.economySettings;
    if (!settings.transfersEnabled) {
      return { ok: false as const, status: 403, error: 'TXC transfers are currently disabled.' };
    }
    if (amount < settings.minimumTransfer || amount > settings.maximumTransfer) {
      return {
        ok: false as const,
        status: 400,
        error: `Amount must be between ${settings.minimumTransfer} and ${settings.maximumTransfer} ${settings.currencySymbol}.`,
      };
    }

    if (idempotencyKey && draft.transactions.some((t) => t.idempotencyKey === idempotencyKey && t.senderId === senderId)) {
      return { ok: false as const, status: 409, error: 'Duplicate transfer request blocked.' };
    }

    const recipient = Object.values(draft.users).find(
      (u) => u.id === recipientQuery || u.username.toLowerCase() === recipientQuery.toLowerCase(),
    );
    if (!recipient) {
      return { ok: false as const, status: 404, error: 'Recipient user not found. Ask them to sign in to Tixora or run /register first.' };
    }
    if (recipient.id === senderId) {
      return { ok: false as const, status: 400, error: 'Self-transfers are not allowed.' };
    }

    const senderWallet = store.ensureWallet(draft, senderId);
    if (senderWallet.balance < amount) {
      return {
        ok: false as const,
        status: 400,
        error: `Insufficient balance (${senderWallet.balance.toLocaleString()} ${settings.currencySymbol} available).`,
      };
    }

    const recipientWallet = store.ensureWallet(draft, recipient.id);
    const now = new Date().toISOString();
    senderWallet.balance -= amount;
    senderWallet.totalSent += amount;
    senderWallet.updatedAt = now;

    recipientWallet.balance += amount;
    recipientWallet.totalReceived += amount;
    recipientWallet.updatedAt = now;

    const tx = {
      id: generateSecureId('tx'),
      senderId,
      recipientId: recipient.id,
      amount,
      transactionType: 'transfer' as const,
      note: note || `Transfer to ${recipient.username}`,
      idempotencyKey: idempotencyKey || null,
      status: 'completed' as const,
      timestamp: now,
    };
    draft.transactions.unshift(tx);

    store.addNotification(
      draft,
      recipient.id,
      'economy',
      'TXC Transfer Received',
      `You received ${amount.toLocaleString()} ${settings.currencySymbol} from ${req.currentUser!.username}.`,
    );
    store.addAuditLog(draft, {
      actorId: senderId,
      actorName: req.currentUser!.username,
      action: 'txc_transfer',
      targetType: 'user',
      targetId: recipient.id,
      result: 'success',
      metadata: { amount, transactionId: tx.id },
    });

    return {
      ok: true as const,
      transaction: tx,
      senderBalance: senderWallet.balance,
      recipientName: recipient.username,
      recipientId: recipient.id,
    };
  });

  if (!outcome.ok) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  broadcastToUser(senderId, 'wallet_updated', { balance: outcome.senderBalance });
  broadcastToUser(outcome.recipientId, 'wallet_updated', {});
  res.json(outcome);
});

// /profile public lookup (never exposes private fields)
economyRouter.get('/profile/:userId', (req: TixoraRequest, res) => {
  const db = store.read();
  const targetId = String(req.params['userId'] || req.currentUser!.id);
  const user = db.users[targetId];
  if (!user) {
    res.status(404).json({ error: 'Profile not found.' });
    return;
  }
  const isSelf = targetId === req.currentUser!.id;
  if (user.profileVisibility === 'private' && !isSelf && !req.entitlements?.isOwner) {
    res.status(403).json({ error: 'This user profile is private.' });
    return;
  }
  const wallet = db.wallets[user.id];
  const ent = resolveUserEntitlements(db, user.id);
  res.json({
    id: user.id,
    username: user.username,
    globalName: user.globalName,
    avatar: user.avatar,
    banner: user.banner,
    bio: user.bio,
    accountCreatedAt: user.accountCreatedAt,
    joinedAt: user.joinedAt,
    planName: ent.planName,
    planTier: ent.planTier,
    hasPremium: ent.hasPremium,
    balance: wallet?.balance ?? 0,
    totalDailyClaims: wallet?.totalDailyClaims ?? 0,
    totalReceived: wallet?.totalReceived ?? 0,
    totalSent: wallet?.totalSent ?? 0,
    connectedServers: Object.values(db.servers).filter((s) => s.ownerUserId === user.id).length,
    connectedBots: Object.values(db.bots).filter((b) => b.ownerId === user.id).length,
  });
});

// Known users list for transfer autocomplete
economyRouter.get('/directory', (req: TixoraRequest, res) => {
  const db = store.read();
  const list = Object.values(db.users)
    .filter((u) => u.id !== req.currentUser!.id && u.profileVisibility === 'public')
    .slice(0, 50)
    .map((u) => ({ id: u.id, username: u.username, globalName: u.globalName, avatar: u.avatar }));
  res.json({ users: list });
});
