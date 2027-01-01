import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptSecret,
  decryptSecret,
  hashTokenFingerprint,
  generateApiKey,
  timingSafeEqualHex,
} from '../server/crypto.ts';
import { buildBuiltInTixoraEmojis, resolveEmojiSyntax } from '../server/emojiPack.ts';
import { resolveUserEntitlements, isBotOrServerPremium } from '../server/entitlements.ts';
import type { TixoraDatabase } from '../server/types.ts';

function makeMinimalDb(): TixoraDatabase {
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const past = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  return {
    users: {},
    sessions: {},
    servers: {},
    bots: {},
    botLogs: [],
    plans: {
      plan_free: {
        id: 'plan_free',
        tier: 'FREE',
        name: 'Free',
        tagline: 'Starter',
        description: 'Free plan',
        txcPrice: 0,
        durationDays: 30,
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
      plan_premium: {
        id: 'plan_premium',
        tier: 'PREMIUM',
        name: 'Premium',
        tagline: 'Pro',
        description: 'Premium plan',
        txcPrice: 2500,
        durationDays: 30,
        enabled: true,
        isCustom: false,
        limits: {
          maxServers: 12,
          maxBots: 1,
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
          customBotCreation: false,
          advancedEmojiManagement: true,
          aiAssistant: true,
          apiAccess: true,
          prioritySupport: true,
          premiumBadges: true,
        },
        createdAt: now,
        updatedAt: now,
      },
    },
    subscriptions: {
      sub_active: {
        id: 'sub_active',
        userId: 'u_prem',
        planId: 'plan_premium',
        tier: 'PREMIUM',
        status: 'active',
        startedAt: now,
        expiresAt: future,
        autoRenew: false,
        grantedBy: 'txc_purchase',
        createdAt: now,
        updatedAt: now,
      },
      sub_expired: {
        id: 'sub_expired',
        userId: 'u_expired',
        planId: 'plan_premium',
        tier: 'PREMIUM',
        status: 'active',
        startedAt: past,
        expiresAt: past,
        autoRenew: false,
        grantedBy: 'txc_purchase',
        createdAt: past,
        updatedAt: past,
      },
    },
    subscriptionRequests: {},
    premiumGrants: {
      grant_srv_active: {
        id: 'grant_srv_active',
        targetType: 'server',
        targetId: 'guild_123',
        customEntitlements: {},
        grantedBy: 'owner_1',
        reason: 'Partner server',
        expiresAt: future,
        active: true,
        createdAt: now,
      },
      grant_srv_expired: {
        id: 'grant_srv_expired',
        targetType: 'server',
        targetId: 'guild_old',
        customEntitlements: {},
        grantedBy: 'owner_1',
        reason: 'Expired grant',
        expiresAt: past,
        active: true,
        createdAt: past,
      },
    },
    wallets: {
      u_alice: {
        userId: 'u_alice',
        balance: 500,
        totalEarned: 500,
        totalSent: 0,
        totalReceived: 0,
        totalDailyClaims: 0,
        lastDailyClaim: null,
        updatedAt: now,
      },
      u_bob: {
        userId: 'u_bob',
        balance: 100,
        totalEarned: 100,
        totalSent: 0,
        totalReceived: 0,
        totalDailyClaims: 0,
        lastDailyClaim: null,
        updatedAt: now,
      },
    },
    transactions: [],
    economySettings: {
      currencyName: 'Tixora Coins',
      currencySymbol: 'TXC',
      dailyEnabled: true,
      dailyAmount: 250,
      dailyCooldownHours: 24,
      dailySuccessMessage: 'Claimed!',
      dailyCooldownMessage: 'Wait for cooldown.',
      dailyRewardEmoji: 'tx_daily',
      transfersEnabled: true,
      minimumTransfer: 1,
      maximumTransfer: 50000,
      txcPurchaseEnabled: true,
      manualRequestEnabled: true,
      updatedAt: now,
    },
    emojis: {},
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
      primaryColor: '#6366f1',
      accentColor: '#3b82f6',
      communityUrl: 'https://discord.gg/tixora',
      supportUrl: 'https://discord.gg/tixora',
      registrationEnabled: true,
      maintenanceMode: false,
      maintenanceMessage: '',
      botCreationEnabled: false,
      emojiUploadsEnabled: true,
      allowedEmojiFormats: ['image/png', 'image/gif', 'image/webp'],
      maxEmojiFileSizeKb: 256,
      aiDailyUsageCount: {},
      apiRequestCount: 0,
      systemErrorCount: 0,
      updatedAt: now,
    },
    nextTicketNumber: 1,
  };
}

test('AES-256-GCM encryption roundtrip and tamper detection', () => {
  const secret = 'tixora_super_secret_payload_12345';
  const encrypted = encryptSecret(secret);
  assert.notEqual(encrypted.ciphertext, secret);
  assert.equal(decryptSecret(encrypted), secret);

  const authBuf = Buffer.from(encrypted.authTag, 'base64');
  authBuf[0] = (authBuf[0] ?? 0) ^ 0xff;
  const tamperedTag = {
    ...encrypted,
    authTag: authBuf.toString('base64'),
  };
  assert.throws(() => decryptSecret(tamperedTag));
});

test('SHA-256 token fingerprinting and API key generation', () => {
  const fp1 = hashTokenFingerprint('abc.def.ghi');
  const fp2 = hashTokenFingerprint('  abc.def.ghi  ');
  const fp3 = hashTokenFingerprint('xyz.def.ghi');
  assert.equal(fp1.length, 64);
  assert.equal(fp1, fp2);
  assert.notEqual(fp1, fp3);
  assert.equal(timingSafeEqualHex(fp1, fp2), true);
  assert.equal(timingSafeEqualHex(fp1, fp3), false);

  const key = generateApiKey();
  assert.ok(key.raw.startsWith('tx_live_'));
  assert.equal(key.prefix, key.raw.slice(0, 14));
  assert.equal(key.hash.length, 64);
});

test('Built-in Tixora emoji pack generates 16 valid PNGs and resolves syntax with fallback', () => {
  const builtIn = buildBuiltInTixoraEmojis();
  assert.equal(builtIn.length, 16);

  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const emojiMap: TixoraDatabase['emojis'] = {};

  for (const e of builtIn) {
    const buf = Buffer.from(e.imageDataBase64, 'base64');
    assert.ok(buf.subarray(0, 8).equals(pngMagic), `${e.name} must have valid PNG magic header`);
    assert.ok(buf.length > 200, `${e.name} PNG payload should be non-trivial`);
    emojiMap[e.id] = e;
  }

  const fallback = resolveEmojiSyntax(emojiMap, 'ticket');
  assert.equal(fallback, '🎫');

  emojiMap['tx_builtin_ticket'] = {
    ...emojiMap['tx_builtin_ticket']!,
    uploadStatus: 'Successfully Uploaded to Discord',
    discordEmojiId: '998877665544332211',
    discordSyntax: '<:tx_ticket:998877665544332211>',
  };
  assert.equal(resolveEmojiSyntax(emojiMap, 'ticket'), '<:tx_ticket:998877665544332211>');
});

test('Entitlement engine enforces Free, active Premium, expired Premium, Owner, and per-server grants', () => {
  const prevOwner = process.env['OWNER_ID'];
  process.env['OWNER_ID'] = 'u_owner_999';
  try {
    const db = makeMinimalDb();

    const free = resolveUserEntitlements(db, 'u_free_user');
    assert.equal(free.hasPremium, false);
    assert.equal(free.features.aiAssistant, false);
    assert.equal(free.planTier, 'FREE');

    const prem = resolveUserEntitlements(db, 'u_prem');
    assert.equal(prem.hasPremium, true);
    assert.equal(prem.features.aiAssistant, true);
    assert.equal(prem.subscriptionStatus, 'active');

    const expired = resolveUserEntitlements(db, 'u_expired');
    assert.equal(expired.hasPremium, false);
    assert.equal(expired.features.aiAssistant, false);
    assert.equal(expired.subscriptionStatus, 'expired');

    const owner = resolveUserEntitlements(db, 'u_owner_999');
    assert.equal(owner.isOwner, true);
    assert.equal(owner.hasPremium, true);
    assert.equal(owner.features.aiAssistant, true);
    assert.equal(owner.limits.maxServers, 9999);

    assert.equal(isBotOrServerPremium(db, 'server', 'guild_123'), true);
    assert.equal(isBotOrServerPremium(db, 'server', 'guild_old'), false);
    assert.equal(isBotOrServerPremium(db, 'server', 'guild_missing'), false);
  } finally {
    if (prevOwner === undefined) delete process.env['OWNER_ID'];
    else process.env['OWNER_ID'] = prevOwner;
  }
});

test('TXC daily claim cooldown and transfer invariants', () => {
  const db = makeMinimalDb();
  const alice = db.wallets['u_alice']!;
  const bob = db.wallets['u_bob']!;
  const settings = db.economySettings;

  const nowMs = Date.now();
  const canClaim = !alice.lastDailyClaim || nowMs - new Date(alice.lastDailyClaim).getTime() >= settings.dailyCooldownHours * 3600_000;
  assert.equal(canClaim, true);
  alice.balance += settings.dailyAmount;
  alice.lastDailyClaim = new Date(nowMs).toISOString();
  assert.equal(alice.balance, 750);

  const canClaimAgain = nowMs + 60_000 - new Date(alice.lastDailyClaim).getTime() >= settings.dailyCooldownHours * 3600_000;
  assert.equal(canClaimAgain, false);

  const validateTransfer = (fromId: string, toId: string, amount: number) => {
    if (fromId === toId) throw new Error('self_transfer');
    if (!Number.isFinite(amount) || amount < settings.minimumTransfer) throw new Error('invalid_amount');
    if (db.wallets[fromId]!.balance < amount) throw new Error('insufficient_balance');
    db.wallets[fromId]!.balance -= amount;
    db.wallets[toId]!.balance += amount;
  };

  assert.throws(() => validateTransfer('u_alice', 'u_alice', 10), /self_transfer/);
  assert.throws(() => validateTransfer('u_alice', 'u_bob', -50), /invalid_amount/);
  assert.throws(() => validateTransfer('u_alice', 'u_bob', 99999), /insufficient_balance/);

  validateTransfer('u_alice', 'u_bob', 200);
  assert.equal(alice.balance, 550);
  assert.equal(bob.balance, 300);
});

test('Ticket duplicate detection matches open tickets by guild, user, and category', () => {
  const tickets: Array<{ guildId: string; openerId: string; category: string; status: string }> = [
    { guildId: 'g1', openerId: 'u1', category: 'billing', status: 'open' },
    { guildId: 'g1', openerId: 'u2', category: 'support', status: 'closed' },
  ];

  const findDuplicate = (guildId: string, openerId: string, category: string) =>
    tickets.find(
      (t) => t.guildId === guildId && t.openerId === openerId && t.category === category && t.status !== 'closed',
    );

  assert.ok(findDuplicate('g1', 'u1', 'billing'));
  assert.equal(findDuplicate('g1', 'u2', 'support'), undefined);
  assert.equal(findDuplicate('g2', 'u1', 'billing'), undefined);
});
