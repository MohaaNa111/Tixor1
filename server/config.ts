import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const runtimeFallbackKeys = globalThis as typeof globalThis & {
  __tixoraSessionSecret?: string;
  __tixoraEncryptionKey?: Buffer;
};

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function getDiscordClientId(): string {
  return (process.env['DISCORD_CLIENT_ID'] || '').trim();
}

export function getDiscordClientSecret(): string {
  return (process.env['DISCORD_CLIENT_SECRET'] || '').trim();
}

export function getDiscordRedirectUri(): string {
  const explicit = (process.env['DISCORD_REDIRECT_URI'] || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  return `${getAppUrl()}/auth/callback`;
}

export function getMainBotToken(): string {
  return (process.env['MAIN_BOT_TOKEN'] || '').trim();
}

export function getOwnerId(): string {
  return (process.env['OWNER_ID'] || '').trim();
}

export function getSessionSecret(): string {
  const envVal = (process.env['SESSION_SECRET'] || '').trim();
  if (envVal.length >= 16) return envVal;
  if (!runtimeFallbackKeys.__tixoraSessionSecret) {
    runtimeFallbackKeys.__tixoraSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return runtimeFallbackKeys.__tixoraSessionSecret;
}

export function getEncryptionKey(): Buffer {
  const envVal = (process.env['ENCRYPTION_KEY'] || '').trim();
  if (envVal) {
    if (/^[0-9a-fA-F]{64}$/.test(envVal)) {
      return Buffer.from(envVal, 'hex');
    }
    return crypto.createHash('sha256').update(envVal, 'utf8').digest();
  }
  if (!runtimeFallbackKeys.__tixoraEncryptionKey) {
    runtimeFallbackKeys.__tixoraEncryptionKey = crypto.randomBytes(32);
  }
  return runtimeFallbackKeys.__tixoraEncryptionKey;
}

export function isDiscordOAuthConfigured(): boolean {
  return Boolean(getDiscordClientId() && getDiscordClientSecret());
}

export function isGeminiConfigured(): boolean {
  const key = (process.env['GEMINI_API_KEY'] || '').trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function getPort(): number {
  const p = Number(process.env['PORT'] || 3000);
  return Number.isFinite(p) && p > 0 ? p : 3000;
}

export function getNodeEnv(): string {
  return process.env['NODE_ENV'] || 'development';
}
