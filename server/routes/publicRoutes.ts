import express from 'express';
import { getDiscordClientId, getDiscordRedirectUri, getOwnerId, isDiscordOAuthConfigured, isGeminiConfigured, isMainBotTokenPresent } from '../config-extra.ts';
import { getMainBotStatus } from '../bots/mainBot.ts';
import { store } from '../store.ts';

export const publicRouter = express.Router();

function buildMainBotInviteUrl(): string | null {
  const clientId = getDiscordClientId();
  if (!clientId) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    permissions: '8',
    scope: 'bot applications.commands',
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

publicRouter.get('/health', (_req, res) => {
  const db = store.read();
  res.json({
    status: 'ok',
    service: 'tixora-api',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: Math.round((process.memoryUsage().rss / 1024 / 1024) * 10) / 10,
    mainBot: getMainBotStatus(),
    maintenanceMode: db.globalSettings.maintenanceMode,
  });
});

publicRouter.get('/config', (_req, res) => {
  const db = store.read();
  res.json({
    platformName: db.globalSettings.platformName,
    shortName: db.globalSettings.shortName,
    tagline: db.globalSettings.tagline,
    communityUrl: db.globalSettings.communityUrl,
    supportUrl: db.globalSettings.supportUrl,
    currencyName: db.economySettings.currencyName,
    currencySymbol: db.economySettings.currencySymbol,
    maintenanceMode: db.globalSettings.maintenanceMode,
    oauthConfigured: isDiscordOAuthConfigured(),
    mainBotConfigured: isMainBotTokenPresent(),
    mainBotInviteUrl: buildMainBotInviteUrl(),
    geminiConfigured: isGeminiConfigured(),
    ownerIdConfigured: Boolean(getOwnerId()),
    redirectUri: getDiscordRedirectUri(),
  });
});

publicRouter.get('/plans', (_req, res) => {
  const db = store.read();
  const plans = Object.values(db.plans)
    .filter((p) => p.enabled)
    .sort((a, b) => a.txcPrice - b.txcPrice);
  res.json({
    plans,
    currencySymbol: db.economySettings.currencySymbol,
    txcPurchaseEnabled: db.economySettings.txcPurchaseEnabled,
    manualRequestEnabled: db.economySettings.manualRequestEnabled,
  });
});

publicRouter.get('/overview', (_req, res) => {
  const db = store.read();
  const main = getMainBotStatus();
  res.json({
    registeredUsers: Object.keys(db.users).length,
    connectedServers: Object.keys(db.servers).length,
    totalTickets: Object.keys(db.tickets).length,
    totalEmojis: Object.keys(db.emojis).length,
    mainBotStatus: main.status,
    mainBotGuilds: main.guildCount ?? 0,
  });
});

// Public emoji image serving for built-in Tixora pack & user-uploaded emojis (no secrets)
publicRouter.get('/emojis/:id/image', (req, res) => {
  const db = store.read();
  const emoji = db.emojis[String(req.params['id'] || '')];
  if (!emoji) {
    res.status(404).end();
    return;
  }
  const buf = Buffer.from(emoji.imageDataBase64, 'base64');
  res.setHeader('Content-Type', emoji.mimeType || 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(buf);
});

publicRouter.get('/emojis/builtin', (_req, res) => {
  const db = store.read();
  const list = Object.values(db.emojis)
    .filter((e) => e.isBuiltIn)
    .map(({ imageDataBase64: _img, ...rest }) => ({
      ...rest,
      imageUrl: `/api/public/emojis/${rest.id}/image`,
    }));
  res.json({ emojis: list });
});
