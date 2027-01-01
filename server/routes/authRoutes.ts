import crypto from 'node:crypto';
import express from 'express';
import {
  getDiscordClientId,
  getDiscordClientSecret,
  getDiscordRedirectUri,
  getOwnerId,
  isDiscordOAuthConfigured,
  isGeminiConfigured,
} from '../config.ts';
import { discordSnowflakeToIso, encryptSecret, generateSecureId } from '../crypto.ts';
import {
  canManageGuild,
  discordAvatarUrl,
  discordGuildIconUrl,
  fetchDiscordOAuthGuilds,
  fetchDiscordOAuthUser,
} from '../discordApi.ts';
import { resolveUserEntitlements } from '../entitlements.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
} from '../oauthHelpers.ts';
import { store } from '../store.ts';
import { requireAuth, type TixoraRequest } from '../middleware/auth.ts';

const DISCORD_AUTHORIZE_URL = 'https://discord.com/api/oauth2/authorize';
const DISCORD_TOKEN_URL = 'https://discord.com/api/oauth2/token';
const DISCORD_SCOPE = 'identify guilds';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

export const authRouter = express.Router();
export const oauthCallbackRouter = express.Router();

// 1. Provide Discord OAuth2 authorization URL directly for popup opening
authRouter.get('/url', (_req, res) => {
  const clientId = getDiscordClientId();
  if (!clientId || !getDiscordClientSecret()) {
    res.status(503).json({
      error: 'Discord OAuth2 is not configured yet. Add DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in Settings > Secrets.',
      configured: false,
      redirectUri: getDiscordRedirectUri(),
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_OPTIONS,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getDiscordRedirectUri(),
    response_type: 'code',
    scope: DISCORD_SCOPE,
    state,
    prompt: 'consent',
  });

  res.json({
    url: `${DISCORD_AUTHORIZE_URL}?${params.toString()}`,
    redirectUri: getDiscordRedirectUri(),
  });
});

// 2. Callback handler registered on BOTH /auth/callback and /auth/callback/
oauthCallbackRouter.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_OPTIONS);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state'));
    return;
  }

  try {
    const tokenResp = await fetch(DISCORD_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        client_id: getDiscordClientId(),
        client_secret: getDiscordClientSecret(),
        grant_type: 'authorization_code',
        code,
        redirect_uri: getDiscordRedirectUri(),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Discord token exchange failed');
    }

    const discordUser = await fetchDiscordOAuthUser(tokenData.access_token);
    let guilds: Awaited<ReturnType<typeof fetchDiscordOAuthGuilds>> = [];
    try {
      guilds = await fetchDiscordOAuthGuilds(tokenData.access_token);
    } catch {
      guilds = [];
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    const now = new Date().toISOString();
    const sessionExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const tokenExpiry = tokenData.expires_in
      ? new Date(Date.now() + tokenData.expires_in * 1000).toISOString()
      : null;

    await store.transaction((draft) => {
      const existing = draft.users[discordUser.id];
      const avatar = discordAvatarUrl(discordUser.id, discordUser.avatar);
      if (!existing) {
        if (!draft.globalSettings.registrationEnabled && discordUser.id !== getOwnerId()) {
          throw new Error('New registrations are currently closed.');
        }
        draft.users[discordUser.id] = {
          id: discordUser.id,
          username: discordUser.username,
          globalName: discordUser.global_name || discordUser.username,
          avatar,
          banner: discordUser.banner
            ? `https://cdn.discordapp.com/banners/${discordUser.id}/${discordUser.banner}.png?size=600`
            : null,
          accountCreatedAt: discordSnowflakeToIso(discordUser.id),
          joinedAt: now,
          lastLoginAt: now,
          isBanned: false,
          banReason: null,
          profileVisibility: 'public',
          bio: '',
          language: 'en',
          theme: 'dark',
          customAccent: '#6366F1',
          notificationPrefs: {
            tickets: true,
            economy: true,
            subscriptions: true,
            bots: true,
            emojis: true,
            system: true,
            discordDm: false,
          },
        };
        store.addNotification(
          draft,
          discordUser.id,
          'system',
          'Welcome to Tixora',
          'Your Discord account is now linked. Claim your daily TXC reward or set up your first ticket panel.',
        );
      } else {
        existing.username = discordUser.username;
        existing.globalName = discordUser.global_name || discordUser.username;
        existing.avatar = avatar;
        existing.lastLoginAt = now;
      }

      store.ensureWallet(draft, discordUser.id);

      // Sync manageable Discord servers
      for (const g of guilds) {
        const manageable = canManageGuild(g.permissions, g.owner);
        if (!manageable) continue;
        const existingServer = draft.servers[g.id];
        if (!existingServer) {
          draft.servers[g.id] = {
            id: g.id,
            ownerUserId: discordUser.id,
            name: g.name,
            icon: discordGuildIconUrl(g.id, g.icon),
            memberCount: g.approximate_member_count || 0,
            emojiLimit: 50,
            connectedBotId: null,
            logChannelId: '',
            ticketCategoryId: '',
            supportRoleIds: [],
            welcomeMessage: 'Thank you for opening a ticket! A support specialist will assist you shortly.',
            aiAutoAssist: false,
            aiSystemPrompt: 'Be concise, polite, and accurate when assisting community members.',
            inactivityCloseHours: 48,
            isManageable: true,
            createdAt: now,
            updatedAt: now,
          };
        } else if (existingServer.ownerUserId === discordUser.id) {
          existingServer.name = g.name;
          existingServer.icon = discordGuildIconUrl(g.id, g.icon);
          existingServer.updatedAt = now;
        }
      }

      draft.sessions[sessionId] = {
        id: sessionId,
        userId: discordUser.id,
        createdAt: now,
        expiresAt: sessionExpiry,
        encryptedDiscordAccessToken: tokenData.access_token ? encryptSecret(tokenData.access_token) : null,
        tokenExpiresAt: tokenExpiry,
      };

      store.addAuditLog(draft, {
        actorId: discordUser.id,
        actorName: discordUser.username,
        action: 'discord_oauth_login',
        targetType: 'session',
        targetId: generateSecureId('ses'),
        result: 'success',
        metadata: { guildsSynced: guilds.filter((g) => canManageGuild(g.permissions, g.owner)).length },
      });
    });

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('[Discord OAuth] Callback error:', err);
    const msg = err instanceof Error ? err.message : 'Token exchange failed';
    // Avoid 502/503/504 (intercepted by AI Studio Nginx warmup.html)
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, msg));
  }
});

authRouter.get('/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const db = store.read();
  const session = sid ? db.sessions[sid] : undefined;
  const valid = Boolean(session && new Date(session.expiresAt).getTime() > Date.now() && db.users[session.userId]);
  res.json({
    connected: valid,
    oauthConfigured: isDiscordOAuthConfigured(),
    geminiConfigured: isGeminiConfigured(),
    ownerIdConfigured: Boolean(getOwnerId()),
    redirectUri: getDiscordRedirectUri(),
  });
});

authRouter.get('/me', requireAuth, (req: TixoraRequest, res) => {
  const db = store.read();
  const user = req.currentUser!;
  const wallet = store.ensureWallet(db, user.id);
  const entitlements = resolveUserEntitlements(db, user.id);
  const unreadNotifications = db.notifications.filter((n) => n.userId === user.id && !n.read).length;
  const serversCount = Object.values(db.servers).filter((s) => s.ownerUserId === user.id).length;
  res.json({
    user,
    wallet,
    entitlements,
    unreadNotifications,
    serversCount,
    economySettings: db.economySettings,
    platform: {
      name: db.globalSettings.platformName,
      shortName: db.globalSettings.shortName,
      tagline: db.globalSettings.tagline,
      maintenanceMode: db.globalSettings.maintenanceMode,
      geminiConfigured: isGeminiConfigured(),
    },
  });
});

authRouter.post('/logout', (req, res) => {
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!isAllowedRequestOrigin(origin, host)) {
    res.status(403).json({ error: 'Forbidden origin.' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (sid) {
    void store.transaction((draft) => {
      delete draft.sessions[sid];
    });
  }
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});
