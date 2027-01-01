const DISCORD_API_BASE = 'https://discord.com/api/v10';

export interface DiscordUserPayload {
  id: string;
  username: string;
  global_name?: string | null;
  avatar: string | null;
  banner?: string | null;
}

export interface DiscordGuildPayload {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
  approximate_member_count?: number;
}

export function discordAvatarUrl(userId: string, avatarHash: string | null): string | null {
  if (!avatarHash) return null;
  const ext = avatarHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/avatars/${userId}/${avatarHash}.${ext}?size=256`;
}

export function discordGuildIconUrl(guildId: string, iconHash: string | null): string | null {
  if (!iconHash) return null;
  const ext = iconHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/icons/${guildId}/${iconHash}.${ext}?size=128`;
}

export async function fetchDiscordOAuthUser(accessToken: string): Promise<DiscordUserPayload> {
  const resp = await fetch(`${DISCORD_API_BASE}/users/@me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    throw new Error(`Discord user fetch failed (${resp.status})`);
  }
  return (await resp.json()) as DiscordUserPayload;
}

export async function fetchDiscordOAuthGuilds(accessToken: string): Promise<DiscordGuildPayload[]> {
  const resp = await fetch(`${DISCORD_API_BASE}/users/@me/guilds`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    throw new Error(`Discord guilds fetch failed (${resp.status})`);
  }
  return (await resp.json()) as DiscordGuildPayload[];
}

export interface VerifiedBotIdentity {
  id: string;
  username: string;
  discriminator: string;
  avatarUrl: string | null;
  applicationId: string;
}

/**
 * Validates a customer or main Discord bot token against Discord REST API v10.
 * Never logs or echoes the token.
 */
export async function verifyDiscordBotToken(botToken: string): Promise<VerifiedBotIdentity> {
  const clean = botToken.trim();
  const meResp = await fetch(`${DISCORD_API_BASE}/users/@me`, {
    headers: { Authorization: `Bot ${clean}` },
  });
  if (!meResp.ok) {
    throw new Error(`Discord rejected bot token (HTTP ${meResp.status}). Verify the token in Discord Developer Portal.`);
  }
  const me = (await meResp.json()) as DiscordUserPayload & { discriminator?: string };
  let appId = me.id;
  try {
    const appResp = await fetch(`${DISCORD_API_BASE}/oauth2/applications/@me`, {
      headers: { Authorization: `Bot ${clean}` },
    });
    if (appResp.ok) {
      const appData = (await appResp.json()) as { id?: string };
      if (appData.id) appId = appData.id;
    }
  } catch {
    // Keep bot user ID as fallback application ID
  }
  return {
    id: me.id,
    username: me.username,
    discriminator: me.discriminator || '0',
    avatarUrl: discordAvatarUrl(me.id, me.avatar),
    applicationId: appId,
  };
}

export interface DiscordEmojiUploadResult {
  id: string;
  name: string;
  animated: boolean;
  cdnUrl: string;
  syntax: string;
  guildId: string | null;
  applicationId: string | null;
}

/**
 * Uploads a custom emoji directly to a Discord Bot's Application Emoji library.
 * Discord API v10: POST /applications/{application_id}/emojis
 */
export async function uploadDiscordApplicationEmoji(
  botToken: string,
  applicationId: string,
  name: string,
  mimeType: string,
  base64Data: string,
): Promise<DiscordEmojiUploadResult> {
  const dataUri = `data:${mimeType};base64,${base64Data}`;
  const resp = await fetch(`${DISCORD_API_BASE}/applications/${encodeURIComponent(applicationId)}/emojis`, {
    method: 'POST',
    headers: {
      Authorization: `Bot ${botToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name, image: dataUri }),
  });

  if (!resp.ok) {
    let reason = `HTTP ${resp.status}`;
    try {
      const errBody = (await resp.json()) as { message?: string };
      if (errBody.message) reason = errBody.message;
    } catch {
      // keep HTTP status
    }
    throw new Error(`Discord Application Emoji upload failed: ${reason}`);
  }

  const emoji = (await resp.json()) as { id: string; name: string; animated?: boolean };
  const animated = Boolean(emoji.animated);
  const ext = animated ? 'gif' : 'png';
  return {
    id: emoji.id,
    name: emoji.name,
    animated,
    cdnUrl: `https://cdn.discordapp.com/emojis/${emoji.id}.${ext}`,
    syntax: animated ? `<a:${emoji.name}:${emoji.id}>` : `<:${emoji.name}:${emoji.id}>`,
    guildId: null,
    applicationId,
  };
}

/**
 * Uploads a custom emoji directly to a Discord Guild (server) where the bot has Manage Expressions.
 * Discord API v10: POST /guilds/{guild_id}/emojis
 */
export async function uploadDiscordGuildEmoji(
  botToken: string,
  guildId: string,
  name: string,
  mimeType: string,
  base64Data: string,
): Promise<DiscordEmojiUploadResult> {
  const dataUri = `data:${mimeType};base64,${base64Data}`;
  const resp = await fetch(`${DISCORD_API_BASE}/guilds/${encodeURIComponent(guildId)}/emojis`, {
    method: 'POST',
    headers: {
      Authorization: `Bot ${botToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name, image: dataUri }),
  });

  if (!resp.ok) {
    let reason = `HTTP ${resp.status}`;
    try {
      const errBody = (await resp.json()) as { message?: string };
      if (errBody.message) reason = errBody.message;
    } catch {
      // keep HTTP status
    }
    throw new Error(`Discord Guild Emoji upload failed: ${reason}`);
  }

  const emoji = (await resp.json()) as { id: string; name: string; animated?: boolean };
  const animated = Boolean(emoji.animated);
  const ext = animated ? 'gif' : 'png';
  return {
    id: emoji.id,
    name: emoji.name,
    animated,
    cdnUrl: `https://cdn.discordapp.com/emojis/${emoji.id}.${ext}`,
    syntax: animated ? `<a:${emoji.name}:${emoji.id}>` : `<:${emoji.name}:${emoji.id}>`,
    guildId,
    applicationId: null,
  };
}

export async function deleteDiscordGuildEmoji(
  botToken: string,
  guildId: string,
  emojiId: string,
): Promise<void> {
  await fetch(
    `${DISCORD_API_BASE}/guilds/${encodeURIComponent(guildId)}/emojis/${encodeURIComponent(emojiId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bot ${botToken.trim()}` },
    },
  );
}

export async function deleteDiscordApplicationEmoji(
  botToken: string,
  applicationId: string,
  emojiId: string,
): Promise<void> {
  await fetch(
    `${DISCORD_API_BASE}/applications/${encodeURIComponent(applicationId)}/emojis/${encodeURIComponent(emojiId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bot ${botToken.trim()}` },
    },
  );
}

export function canManageGuild(permissionsStr: string, isOwner: boolean): boolean {
  if (isOwner) return true;
  try {
    const perms = BigInt(permissionsStr);
    const ADMINISTRATOR = 0x8n;
    const MANAGE_GUILD = 0x20n;
    return (perms & ADMINISTRATOR) !== 0n || (perms & MANAGE_GUILD) !== 0n;
  } catch {
    return false;
  }
}

export function isValidDiscordSnowflake(id: string): boolean {
  return /^\d{17,20}$/.test(id.trim());
}
