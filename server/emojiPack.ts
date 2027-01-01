import zlib from 'node:zlib';
import type { EmojiCategoryId, EmojiRecord } from './types.ts';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function hexToRgba(hex: string, alpha = 255): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b, alpha];
}

function blendPixel(
  buf: Buffer,
  size: number,
  x: number,
  y: number,
  rgba: [number, number, number, number],
) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const idx = (y * size + x) * 4;
  const sa = rgba[3] / 255;
  const da = (buf[idx + 3] ?? 0) / 255;
  const outA = sa + da * (1 - sa);
  if (outA === 0) return;
  buf[idx] = Math.round((rgba[0] * sa + (buf[idx] ?? 0) * da * (1 - sa)) / outA);
  buf[idx + 1] = Math.round((rgba[1] * sa + (buf[idx + 1] ?? 0) * da * (1 - sa)) / outA);
  buf[idx + 2] = Math.round((rgba[2] * sa + (buf[idx + 2] ?? 0) * da * (1 - sa)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

type GlyphType =
  | 'coin'
  | 'daily'
  | 'ticket'
  | 'lock'
  | 'unlock'
  | 'claim'
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'premium'
  | 'bot'
  | 'transfer'
  | 'shield'
  | 'spark'
  | 'bell';

function drawRoundedHexBg(
  buf: Buffer,
  size: number,
  topHex: string,
  bottomHex: string,
  borderHex: string,
) {
  const cTop = hexToRgba(topHex);
  const cBot = hexToRgba(bottomHex);
  const cBorder = hexToRgba(borderHex, 255);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;
  const cr = size * 0.14;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Rounded square SDF
      const dx = Math.abs(x - cx) - (r - cr);
      const dy = Math.abs(y - cy) - (r - cr);
      const dist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - cr;

      if (dist <= 0.8) {
        const t = Math.max(0, Math.min(1, y / size));
        const aa = Math.max(0, Math.min(1, 0.8 - dist));
        if (dist > -3.5) {
          blendPixel(buf, size, x, y, [cBorder[0], cBorder[1], cBorder[2], Math.round(aa * 230)]);
        } else {
          const rr = Math.round(cTop[0] + (cBot[0] - cTop[0]) * t);
          const gg = Math.round(cTop[1] + (cBot[1] - cTop[1]) * t);
          const bb = Math.round(cTop[2] + (cBot[2] - cTop[2]) * t);
          blendPixel(buf, size, x, y, [rr, gg, bb, Math.round(aa * 255)]);
        }
      }
    }
  }
}

function drawCircle(buf: Buffer, size: number, cx: number, cy: number, r: number, color: [number, number, number, number], strokeOnly = 0) {
  const minX = Math.max(0, Math.floor(cx - r - 2));
  const maxX = Math.min(size - 1, Math.ceil(cx + r + 2));
  const minY = Math.max(0, Math.floor(cy - r - 2));
  const maxY = Math.min(size - 1, Math.ceil(cy + r + 2));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (strokeOnly > 0) {
        const edge = Math.abs(d - r);
        if (edge <= strokeOnly) {
          const aa = Math.max(0, Math.min(1, strokeOnly + 0.7 - edge));
          blendPixel(buf, size, x, y, [color[0], color[1], color[2], Math.round(color[3] * aa)]);
        }
      } else if (d <= r + 0.7) {
        const aa = Math.max(0, Math.min(1, r + 0.7 - d));
        blendPixel(buf, size, x, y, [color[0], color[1], color[2], Math.round(color[3] * aa)]);
      }
    }
  }
}

function drawRect(buf: Buffer, size: number, x0: number, y0: number, w: number, h: number, radius: number, color: [number, number, number, number]) {
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;
  const hw = w / 2;
  const hh = h / 2;
  for (let y = Math.max(0, Math.floor(y0 - 1)); y <= Math.min(size - 1, Math.ceil(y0 + h + 1)); y++) {
    for (let x = Math.max(0, Math.floor(x0 - 1)); x <= Math.min(size - 1, Math.ceil(x0 + w + 1)); x++) {
      const dx = Math.abs(x - cx) - (hw - radius);
      const dy = Math.abs(y - cy) - (hh - radius);
      const dist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
      if (dist <= 0.7) {
        const aa = Math.max(0, Math.min(1, 0.7 - dist));
        blendPixel(buf, size, x, y, [color[0], color[1], color[2], Math.round(color[3] * aa)]);
      }
    }
  }
}

function drawLine(buf: Buffer, size: number, x1: number, y1: number, x2: number, y2: number, thickness: number, color: [number, number, number, number]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 1;
  const minX = Math.max(0, Math.floor(Math.min(x1, x2) - thickness - 2));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(x1, x2) + thickness + 2));
  const minY = Math.max(0, Math.floor(Math.min(y1, y2) - thickness - 2));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(y1, y2) + thickness + 2));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lenSq));
      const px = x1 + t * dx;
      const py = y1 + t * dy;
      const dist = Math.hypot(x - px, y - py);
      if (dist <= thickness + 0.7) {
        const aa = Math.max(0, Math.min(1, thickness + 0.7 - dist));
        blendPixel(buf, size, x, y, [color[0], color[1], color[2], Math.round(color[3] * aa)]);
      }
    }
  }
}

function generateEmojiPng(
  glyph: GlyphType,
  topHex: string,
  bottomHex: string,
  borderHex: string,
  fgHex: string,
): Buffer {
  const size = 96;
  const buf = Buffer.alloc(size * size * 4, 0);
  drawRoundedHexBg(buf, size, topHex, bottomHex, borderHex);
  const fg = hexToRgba(fgHex);
  const white: [number, number, number, number] = [248, 250, 252, 255];

  switch (glyph) {
    case 'coin':
      drawCircle(buf, size, 48, 48, 24, fg, 0);
      drawCircle(buf, size, 48, 48, 17, hexToRgba(topHex, 190), 0);
      drawLine(buf, size, 38, 39, 58, 39, 3.2, fg);
      drawLine(buf, size, 48, 39, 48, 60, 3.2, fg);
      break;
    case 'daily':
      drawRect(buf, size, 26, 36, 44, 34, 6, fg);
      drawRect(buf, size, 24, 30, 48, 10, 4, white);
      drawRect(buf, size, 45, 30, 6, 40, 2, hexToRgba(bottomHex));
      drawCircle(buf, size, 40, 25, 6, white, 2.5);
      drawCircle(buf, size, 56, 25, 6, white, 2.5);
      break;
    case 'ticket':
      drawRect(buf, size, 20, 31, 56, 34, 7, fg);
      drawCircle(buf, size, 20, 48, 6, hexToRgba(bottomHex));
      drawCircle(buf, size, 76, 48, 6, hexToRgba(bottomHex));
      drawLine(buf, size, 36, 43, 60, 43, 2.8, white);
      drawLine(buf, size, 36, 53, 52, 53, 2.8, white);
      break;
    case 'lock':
      drawCircle(buf, size, 48, 36, 12, white, 4);
      drawRect(buf, size, 30, 42, 36, 28, 7, fg);
      drawCircle(buf, size, 48, 54, 4, hexToRgba(bottomHex));
      drawLine(buf, size, 48, 56, 48, 63, 2.5, hexToRgba(bottomHex));
      break;
    case 'unlock':
      drawCircle(buf, size, 56, 34, 11, white, 4);
      drawRect(buf, size, 30, 42, 36, 28, 7, fg);
      drawCircle(buf, size, 48, 55, 4, hexToRgba(bottomHex));
      break;
    case 'claim':
      drawCircle(buf, size, 48, 48, 22, fg, 4);
      drawLine(buf, size, 48, 34, 48, 49, 3.5, white);
      drawLine(buf, size, 48, 49, 58, 54, 3.5, white);
      break;
    case 'success':
      drawCircle(buf, size, 48, 48, 24, fg, 0);
      drawLine(buf, size, 36, 49, 45, 58, 4.2, white);
      drawLine(buf, size, 45, 58, 62, 39, 4.2, white);
      break;
    case 'error':
      drawCircle(buf, size, 48, 48, 24, fg, 0);
      drawLine(buf, size, 38, 38, 58, 58, 4.2, white);
      drawLine(buf, size, 58, 38, 38, 58, 4.2, white);
      break;
    case 'warning':
      drawLine(buf, size, 48, 25, 24, 67, 5, fg);
      drawLine(buf, size, 48, 25, 72, 67, 5, fg);
      drawLine(buf, size, 24, 67, 72, 67, 5, fg);
      drawLine(buf, size, 48, 39, 48, 53, 3.5, white);
      drawCircle(buf, size, 48, 61, 3, white);
      break;
    case 'info':
      drawCircle(buf, size, 48, 48, 24, fg, 0);
      drawCircle(buf, size, 48, 34, 3.5, white);
      drawLine(buf, size, 48, 44, 48, 62, 3.8, white);
      break;
    case 'premium':
      drawLine(buf, size, 48, 24, 70, 42, 4.2, fg);
      drawLine(buf, size, 70, 42, 48, 72, 4.2, fg);
      drawLine(buf, size, 48, 72, 26, 42, 4.2, fg);
      drawLine(buf, size, 26, 42, 48, 24, 4.2, fg);
      drawCircle(buf, size, 48, 46, 8, white, 0);
      break;
    case 'bot':
      drawRect(buf, size, 25, 32, 46, 36, 10, fg);
      drawLine(buf, size, 48, 21, 48, 32, 3.5, white);
      drawCircle(buf, size, 48, 20, 4.5, white);
      drawCircle(buf, size, 39, 49, 5, hexToRgba(bottomHex));
      drawCircle(buf, size, 57, 49, 5, hexToRgba(bottomHex));
      drawRect(buf, size, 39, 59, 18, 3.5, 1.5, white);
      break;
    case 'transfer':
      drawLine(buf, size, 28, 39, 64, 39, 3.8, fg);
      drawLine(buf, size, 55, 30, 66, 39, 3.8, fg);
      drawLine(buf, size, 55, 48, 66, 39, 3.8, fg);
      drawLine(buf, size, 68, 58, 32, 58, 3.8, white);
      drawLine(buf, size, 41, 49, 30, 58, 3.8, white);
      drawLine(buf, size, 41, 67, 30, 58, 3.8, white);
      break;
    case 'shield':
      drawRect(buf, size, 29, 25, 38, 30, 8, fg);
      drawLine(buf, size, 29, 50, 48, 72, 6, fg);
      drawLine(buf, size, 67, 50, 48, 72, 6, fg);
      drawLine(buf, size, 40, 48, 46, 54, 3.5, white);
      drawLine(buf, size, 46, 54, 58, 40, 3.5, white);
      break;
    case 'spark':
      drawLine(buf, size, 48, 22, 48, 74, 4, fg);
      drawLine(buf, size, 22, 48, 74, 48, 4, fg);
      drawLine(buf, size, 32, 32, 64, 64, 2.5, white);
      drawLine(buf, size, 64, 32, 32, 64, 2.5, white);
      drawCircle(buf, size, 48, 48, 8, white);
      break;
    case 'bell':
      drawCircle(buf, size, 48, 44, 16, fg, 0);
      drawRect(buf, size, 29, 44, 38, 16, 4, fg);
      drawRect(buf, size, 25, 58, 46, 6, 3, white);
      drawCircle(buf, size, 48, 69, 5, white);
      break;
  }

  // Encode raw RGBA rows with filter byte 0 into PNG
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    buf.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

interface EmojiBlueprint {
  id: string;
  name: string;
  category: EmojiCategoryId;
  usageSlot: string;
  glyph: GlyphType;
  topHex: string;
  bottomHex: string;
  borderHex: string;
  fgHex: string;
  fallbackUnicode: string;
}

const TIXORA_EMOJI_BLUEPRINTS: EmojiBlueprint[] = [
  { id: 'tx_builtin_coin', name: 'tx_coin', category: 'Currency', usageSlot: 'coin', glyph: 'coin', topHex: '#131C36', bottomHex: '#0A1024', borderHex: '#3B82F6', fgHex: '#60A5FA', fallbackUnicode: '🪙' },
  { id: 'tx_builtin_daily', name: 'tx_daily', category: 'Economy', usageSlot: 'daily', glyph: 'daily', topHex: '#1A1638', bottomHex: '#0C0D22', borderHex: '#8B5CF6', fgHex: '#A78BFA', fallbackUnicode: '🎁' },
  { id: 'tx_builtin_transfer', name: 'tx_transfer', category: 'Economy', usageSlot: 'transfer', glyph: 'transfer', topHex: '#111E38', bottomHex: '#0A1224', borderHex: '#38BDF8', fgHex: '#7DD3FC', fallbackUnicode: '↔️' },
  { id: 'tx_builtin_ticket', name: 'tx_ticket', category: 'Tickets', usageSlot: 'ticket', glyph: 'ticket', topHex: '#161B38', bottomHex: '#0B1024', borderHex: '#6366F1', fgHex: '#818CF8', fallbackUnicode: '🎫' },
  { id: 'tx_builtin_lock', name: 'tx_lock', category: 'Tickets', usageSlot: 'lock', glyph: 'lock', topHex: '#25192E', bottomHex: '#120D1B', borderHex: '#F59E0B', fgHex: '#FBBF24', fallbackUnicode: '🔒' },
  { id: 'tx_builtin_unlock', name: 'tx_unlock', category: 'Tickets', usageSlot: 'unlock', glyph: 'unlock', topHex: '#0F2429', bottomHex: '#08151A', borderHex: '#10B981', fgHex: '#34D399', fallbackUnicode: '🔓' },
  { id: 'tx_builtin_claim', name: 'tx_claim', category: 'Tickets', usageSlot: 'claim', glyph: 'claim', topHex: '#131F3A', bottomHex: '#0B1224', borderHex: '#3B82F6', fgHex: '#93C5FD', fallbackUnicode: '✋' },
  { id: 'tx_builtin_success', name: 'tx_success', category: 'Success', usageSlot: 'success', glyph: 'success', topHex: '#0D2621', bottomHex: '#071714', borderHex: '#10B981', fgHex: '#10B981', fallbackUnicode: '✅' },
  { id: 'tx_builtin_error', name: 'tx_error', category: 'Error', usageSlot: 'error', glyph: 'error', topHex: '#29121C', bottomHex: '#170A10', borderHex: '#F43F5E', fgHex: '#F43F5E', fallbackUnicode: '❌' },
  { id: 'tx_builtin_warning', name: 'tx_warning', category: 'Warning', usageSlot: 'warning', glyph: 'warning', topHex: '#261D0D', bottomHex: '#140F06', borderHex: '#F59E0B', fgHex: '#F59E0B', fallbackUnicode: '⚠️' },
  { id: 'tx_builtin_info', name: 'tx_info', category: 'Information', usageSlot: 'info', glyph: 'info', topHex: '#101E38', bottomHex: '#091124', borderHex: '#3B82F6', fgHex: '#3B82F6', fallbackUnicode: 'ℹ️' },
  { id: 'tx_builtin_premium', name: 'tx_premium', category: 'Premium', usageSlot: 'premium', glyph: 'premium', topHex: '#1D153B', bottomHex: '#0F0B24', borderHex: '#7C3AED', fgHex: '#A78BFA', fallbackUnicode: '💎' },
  { id: 'tx_builtin_bot', name: 'tx_bot', category: 'Bots', usageSlot: 'bot', glyph: 'bot', topHex: '#111E3A', bottomHex: '#091122', borderHex: '#6366F1', fgHex: '#60A5FA', fallbackUnicode: '🤖' },
  { id: 'tx_builtin_shield', name: 'tx_shield', category: 'Administration', usageSlot: 'shield', glyph: 'shield', topHex: '#121E36', bottomHex: '#0A1020', borderHex: '#6366F1', fgHex: '#818CF8', fallbackUnicode: '🛡️' },
  { id: 'tx_builtin_ai', name: 'tx_ai', category: 'Premium', usageSlot: 'ai', glyph: 'spark', topHex: '#1D1438', bottomHex: '#0D0A22', borderHex: '#A855F7', fgHex: '#C084FC', fallbackUnicode: '✦' },
  { id: 'tx_builtin_bell', name: 'tx_bell', category: 'Notifications', usageSlot: 'bell', glyph: 'bell', topHex: '#131D36', bottomHex: '#0A1020', borderHex: '#38BDF8', fgHex: '#38BDF8', fallbackUnicode: '🔔' },
];

export function buildBuiltInTixoraEmojis(): EmojiRecord[] {
  const now = new Date().toISOString();
  return TIXORA_EMOJI_BLUEPRINTS.map((bp) => {
    const png = generateEmojiPng(bp.glyph, bp.topHex, bp.bottomHex, bp.borderHex, bp.fgHex);
    return {
      id: bp.id,
      ownerId: null,
      isBuiltIn: true,
      name: bp.name,
      category: bp.category,
      usageSlot: bp.usageSlot,
      animated: false,
      mimeType: 'image/png',
      fileSizeBytes: png.length,
      imageDataBase64: png.toString('base64'),
      discordEmojiId: null,
      discordGuildId: null,
      discordAppId: null,
      discordCdnUrl: null,
      discordSyntax: null,
      fallbackUnicode: bp.fallbackUnicode,
      uploadStatus: 'Uploaded to Tixora Storage',
      lastUploadError: null,
      createdAt: now,
      updatedAt: now,
    };
  });
}

/**
 * Resolves a Tixora usage slot (e.g., 'coin', 'daily', 'ticket', 'success')
 * to the real uploaded Discord emoji syntax (<:name:id> or <a:name:id>),
 * gracefully falling back to Unicode if not yet uploaded to Discord.
 */
export function resolveEmojiSyntax(
  emojis: Record<string, EmojiRecord>,
  slot: string,
  ownerId?: string | null,
): string {
  const list = Object.values(emojis);
  const ownedUploaded = ownerId
    ? list.find((e) => e.ownerId === ownerId && e.usageSlot === slot && e.uploadStatus === 'Successfully Uploaded to Discord' && e.discordSyntax)
    : undefined;
  if (ownedUploaded?.discordSyntax) return ownedUploaded.discordSyntax;

  const globalUploaded = list.find(
    (e) => e.ownerId === null && e.usageSlot === slot && e.uploadStatus === 'Successfully Uploaded to Discord' && e.discordSyntax,
  );
  if (globalUploaded?.discordSyntax) return globalUploaded.discordSyntax;

  const fallback = list.find((e) => e.usageSlot === slot);
  return fallback?.fallbackUnicode || '';
}
