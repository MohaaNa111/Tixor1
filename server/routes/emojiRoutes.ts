import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getMainBotToken } from '../config.ts';
import { generateSecureId } from '../crypto.ts';
import {
  deleteDiscordApplicationEmoji,
  deleteDiscordGuildEmoji,
  uploadDiscordApplicationEmoji,
  uploadDiscordGuildEmoji,
  verifyDiscordBotToken,
} from '../discordApi.ts';
import { store } from '../store.ts';
import { requireAuth, type TixoraRequest } from '../middleware/auth.ts';
import type { EmojiCategoryId, EmojiRecord } from '../types.ts';

export const emojiRouter = express.Router();
emojiRouter.use(requireAuth);

const ALLOWED_MIMES = new Set(['image/png', 'image/gif', 'image/jpeg', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 256 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Only PNG, GIF, JPEG, and WEBP emoji files are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function sanitizeEmoji(e: EmojiRecord) {
  const { imageDataBase64: _raw, ...rest } = e;
  return {
    ...rest,
    imageUrl: `/api/public/emojis/${e.id}/image`,
  };
}

const VALID_CATEGORIES = z.enum([
  'General',
  'Success',
  'Error',
  'Warning',
  'Information',
  'Tickets',
  'Economy',
  'Currency',
  'Premium',
  'Administration',
  'Bots',
  'Notifications',
  'Custom',
]);

emojiRouter.get('/', (req: TixoraRequest, res) => {
  const db = store.read();
  const userId = req.currentUser!.id;
  const isOwner = req.entitlements!.isOwner;
  const list = Object.values(db.emojis)
    .filter((e) => e.ownerId === null || e.ownerId === userId || isOwner)
    .map(sanitizeEmoji);
  const ownedCount = list.filter((e) => e.ownerId === userId).length;
  const history = db.emojiUploadHistory
    .filter((h) => h.actorId === userId || isOwner)
    .slice(0, 50);

  res.json({
    emojis: list,
    ownedCount,
    maxCustomEmojis: req.entitlements!.limits.maxCustomEmojis,
    uploadsEnabled: db.globalSettings.emojiUploadsEnabled,
    history,
  });
});

// Upload custom emoji file to Tixora Storage
emojiRouter.post('/upload', upload.single('file'), async (req: TixoraRequest, res) => {
  const db = store.read();
  const ent = req.entitlements!;
  if (!db.globalSettings.emojiUploadsEnabled && !ent.isOwner) {
    res.status(503).json({ error: 'Emoji uploads are temporarily disabled by the administrator.' });
    return;
  }

  const ownedCount = Object.values(db.emojis).filter((e) => e.ownerId === req.currentUser!.id).length;
  if (ownedCount >= ent.limits.maxCustomEmojis) {
    res.status(403).json({
      error: `Custom emoji limit reached (${ent.limits.maxCustomEmojis}). Upgrade your plan for more slots.`,
    });
    return;
  }

  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Please select an emoji image (PNG, GIF, JPEG, or WEBP, max 256KB).' });
    return;
  }

  const nameRaw = String(req.body['name'] || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  if (nameRaw.length < 2 || nameRaw.length > 32) {
    res.status(400).json({ error: 'Emoji name must be 2-32 characters (letters, numbers, underscores).' });
    return;
  }

  const catParsed = VALID_CATEGORIES.safeParse(req.body['category'] || 'Custom');
  const category: EmojiCategoryId = catParsed.success ? catParsed.data : 'Custom';
  const usageSlot = typeof req.body['usageSlot'] === 'string' && req.body['usageSlot'].trim()
    ? req.body['usageSlot'].trim().slice(0, 32)
    : null;
  const fallbackUnicode = typeof req.body['fallbackUnicode'] === 'string' && req.body['fallbackUnicode'].trim()
    ? req.body['fallbackUnicode'].trim().slice(0, 8)
    : '✨';
  const makeGlobal = req.body['isGlobal'] === 'true' && ent.isOwner;

  const emoji: EmojiRecord = {
    id: generateSecureId('emj'),
    ownerId: makeGlobal ? null : req.currentUser!.id,
    isBuiltIn: false,
    name: nameRaw,
    category,
    usageSlot,
    animated: file.mimetype === 'image/gif',
    mimeType: file.mimetype,
    fileSizeBytes: file.size,
    imageDataBase64: file.buffer.toString('base64'),
    discordEmojiId: null,
    discordGuildId: null,
    discordAppId: null,
    discordCdnUrl: null,
    discordSyntax: null,
    fallbackUnicode,
    uploadStatus: 'Uploaded to Tixora Storage',
    lastUploadError: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await store.transaction((draft) => {
    draft.emojis[emoji.id] = emoji;
    draft.emojiUploadHistory.unshift({
      id: generateSecureId('ehst'),
      emojiId: emoji.id,
      emojiName: emoji.name,
      actorId: req.currentUser!.id,
      targetType: 'storage',
      targetId: makeGlobal ? 'global' : req.currentUser!.id,
      status: 'Uploaded to Tixora Storage',
      errorMessage: null,
      timestamp: emoji.createdAt,
    });
  });

  res.status(201).json({ emoji: sanitizeEmoji(emoji) });
});

// Resolve Main Tixora Bot token for uploading emojis directly to Discord API v10
async function resolveBotTokenForUpload(): Promise<{ token: string; label: string }> {
  const mainToken = getMainBotToken();
  if (!mainToken) {
    throw new Error('MAIN_BOT_TOKEN is not configured in Settings > Secrets.');
  }
  return { token: mainToken, label: 'Tixora Main Bot' };
}

const pushToDiscordSchema = z.object({
  targetType: z.enum(['application', 'guild']),
  guildId: z.string().trim().max(32).optional(),
});

// Upload a single emoji directly to Discord Bot Application OR Guild via real Discord REST API v10
emojiRouter.post('/:id/upload-discord', async (req: TixoraRequest, res) => {
  const parsed = pushToDiscordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upload target.' });
    return;
  }

  const emojiId = String(req.params['id']);
  const db = store.read();
  const emoji = db.emojis[emojiId];
  if (!emoji) {
    res.status(404).json({ error: 'Emoji not found.' });
    return;
  }
  if (emoji.ownerId !== null && emoji.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner) {
    res.status(403).json({ error: 'You do not have permission to upload this emoji.' });
    return;
  }

  if (parsed.data.targetType === 'guild' && !parsed.data.guildId) {
    res.status(400).json({ error: 'Please specify a Discord Server (Guild ID) for guild emoji upload.' });
    return;
  }

  try {
    const { token } = await resolveBotTokenForUpload();

    const result =
      parsed.data.targetType === 'application'
        ? await (async () => {
            const identity = await verifyDiscordBotToken(token);
            return uploadDiscordApplicationEmoji(token, identity.applicationId, emoji.name, emoji.mimeType, emoji.imageDataBase64);
          })()
        : await uploadDiscordGuildEmoji(token, parsed.data.guildId!, emoji.name, emoji.mimeType, emoji.imageDataBase64);

    const updated = await store.transaction((draft) => {
      const target = draft.emojis[emojiId];
      if (!target) return null;
      target.discordEmojiId = result.id;
      target.discordGuildId = result.guildId;
      target.discordAppId = result.applicationId;
      target.discordCdnUrl = result.cdnUrl;
      target.discordSyntax = result.syntax;
      target.uploadStatus = 'Successfully Uploaded to Discord';
      target.lastUploadError = null;
      target.updatedAt = new Date().toISOString();

      draft.emojiUploadHistory.unshift({
        id: generateSecureId('ehst'),
        emojiId: target.id,
        emojiName: target.name,
        actorId: req.currentUser!.id,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetType === 'guild' ? parsed.data.guildId! : result.applicationId || 'app',
        status: 'Successfully Uploaded to Discord',
        errorMessage: null,
        timestamp: target.updatedAt,
      });

      store.addAuditLog(draft, {
        actorId: req.currentUser!.id,
        actorName: req.currentUser!.username,
        action: 'discord_emoji_upload',
        targetType: parsed.data.targetType,
        targetId: target.id,
        result: 'success',
        metadata: { name: target.name, discordEmojiId: result.id, syntax: result.syntax },
      });
      return sanitizeEmoji(target);
    });

    res.json({ ok: true, emoji: updated, syntax: result.syntax });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Discord emoji upload failed.';
    await store.transaction((draft) => {
      const target = draft.emojis[emojiId];
      if (target) {
        target.uploadStatus = 'Failed';
        target.lastUploadError = errMsg;
        target.updatedAt = new Date().toISOString();
      }
      draft.emojiUploadHistory.unshift({
        id: generateSecureId('ehst'),
        emojiId,
        emojiName: emoji.name,
        actorId: req.currentUser!.id,
        targetType: parsed.data.targetType,
        targetId: parsed.data.guildId || 'app',
        status: 'Failed',
        errorMessage: errMsg,
        timestamp: new Date().toISOString(),
      });
    });
    res.status(400).json({ error: errMsg });
  }
});

// ONE-CLICK: Upload ALL 16 built-in Tixora custom emojis directly to a Bot's Application or Guild!
emojiRouter.post('/upload-pack', async (req: TixoraRequest, res) => {
  const parsed = pushToDiscordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upload target.' });
    return;
  }
  if (parsed.data.targetType === 'guild' && !parsed.data.guildId) {
    res.status(400).json({ error: 'Please select a Discord Server ID.' });
    return;
  }

  let token: string;
  let appId = '';
  try {
    const resolved = await resolveBotTokenForUpload();
    token = resolved.token;
    if (parsed.data.targetType === 'application') {
      const identity = await verifyDiscordBotToken(token);
      appId = identity.applicationId;
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Bot token unavailable.' });
    return;
  }

  const db = store.read();
  const builtIns = Object.values(db.emojis).filter((e) => e.isBuiltIn);
  const results: Array<{ id: string; name: string; status: string; syntax?: string; error?: string }> = [];

  for (const emoji of builtIns) {
    try {
      const uploaded =
        parsed.data.targetType === 'application'
          ? await uploadDiscordApplicationEmoji(token, appId, emoji.name, emoji.mimeType, emoji.imageDataBase64)
          : await uploadDiscordGuildEmoji(token, parsed.data.guildId!, emoji.name, emoji.mimeType, emoji.imageDataBase64);

      await store.transaction((draft) => {
        const target = draft.emojis[emoji.id];
        if (!target) return;
        target.discordEmojiId = uploaded.id;
        target.discordGuildId = uploaded.guildId;
        target.discordAppId = uploaded.applicationId;
        target.discordCdnUrl = uploaded.cdnUrl;
        target.discordSyntax = uploaded.syntax;
        target.uploadStatus = 'Successfully Uploaded to Discord';
        target.lastUploadError = null;
        target.updatedAt = new Date().toISOString();
      });
      results.push({ id: emoji.id, name: emoji.name, status: 'Successfully Uploaded to Discord', syntax: uploaded.syntax });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Upload failed';
      results.push({ id: emoji.id, name: emoji.name, status: 'Failed', error: errMsg });
    }
  }

  res.json({
    ok: true,
    uploadedCount: results.filter((r) => r.status === 'Successfully Uploaded to Discord').length,
    failedCount: results.filter((r) => r.status === 'Failed').length,
    results,
  });
});

emojiRouter.patch('/:id', async (req: TixoraRequest, res) => {
  const emojiId = String(req.params['id']);
  const nameRaw = typeof req.body?.name === 'string'
    ? req.body.name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
    : undefined;
  const catParsed = req.body?.category ? VALID_CATEGORIES.safeParse(req.body.category) : null;
  const usageSlot = typeof req.body?.usageSlot === 'string' ? req.body.usageSlot.trim().slice(0, 32) || null : undefined;

  const updated = await store.transaction((draft) => {
    const e = draft.emojis[emojiId];
    if (!e) return { error: 'Not found', status: 404 as const };
    if (e.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner) {
      return { error: 'Forbidden', status: 403 as const };
    }
    if (nameRaw && nameRaw.length >= 2) e.name = nameRaw;
    if (catParsed?.success) e.category = catParsed.data;
    if (usageSlot !== undefined) e.usageSlot = usageSlot;
    e.updatedAt = new Date().toISOString();
    return { emoji: sanitizeEmoji(e) };
  });

  if ('error' in updated) {
    res.status(updated.status ?? 400).json({ error: updated.error });
    return;
  }
  res.json(updated);
});

emojiRouter.delete('/:id', async (req: TixoraRequest, res) => {
  const emojiId = String(req.params['id']);
  const db = store.read();
  const emoji = db.emojis[emojiId];
  if (!emoji) {
    res.status(404).json({ error: 'Emoji not found.' });
    return;
  }
  if (emoji.isBuiltIn && !req.entitlements!.isOwner) {
    res.status(403).json({ error: 'Only the project owner can delete built-in Tixora emojis.' });
    return;
  }
  if (emoji.ownerId !== req.currentUser!.id && !req.entitlements!.isOwner) {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }

  // Attempt cleanup on Discord if linked
  if (emoji.discordEmojiId) {
    try {
      const mainToken = getMainBotToken();
      if (mainToken) {
        if (emoji.discordGuildId) {
          await deleteDiscordGuildEmoji(mainToken, emoji.discordGuildId, emoji.discordEmojiId);
        } else if (emoji.discordAppId) {
          await deleteDiscordApplicationEmoji(mainToken, emoji.discordAppId, emoji.discordEmojiId);
        }
      }
    } catch {
      // Proceed with local removal even if Discord emoji was already removed
    }
  }

  await store.transaction((draft) => {
    delete draft.emojis[emojiId];
  });
  res.json({ ok: true });
});
