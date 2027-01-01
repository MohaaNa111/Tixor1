import crypto from 'node:crypto';
import { getEncryptionKey } from './config.ts';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

export interface EncryptedSecret {
  ciphertext: string;
  iv: string;
  authTag: string;
  version: number;
}

/**
 * Encrypts sensitive credentials (e.g., Discord bot tokens) using AES-256-GCM.
 * Never logs or returns plain-text secrets.
 */
export function encryptSecret(plaintext: string): EncryptedSecret {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    version: 1,
  };
}

/**
 * Decrypts AES-256-GCM secrets strictly server-side in memory.
 */
export function decryptSecret(secret: EncryptedSecret): string {
  const key = getEncryptionKey();
  const iv = Buffer.from(secret.iv, 'base64');
  const authTag = Buffer.from(secret.authTag, 'base64');
  const ciphertext = Buffer.from(secret.ciphertext, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Computes a deterministic SHA-256 fingerprint for duplicate token detection
 * without ever exposing or storing the raw token in logs or lookup indexes.
 */
export function hashTokenFingerprint(token: string): string {
  return crypto.createHash('sha256').update(`tixora_bot_token:${token.trim()}`, 'utf8').digest('hex');
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

export function generateSecureId(prefix = ''): string {
  const rand = crypto.randomBytes(12).toString('hex');
  return prefix ? `${prefix}_${rand}` : rand;
}

export function generateApiKey(): { raw: string; prefix: string; hash: string } {
  const secret = crypto.randomBytes(24).toString('base64url');
  const raw = `tx_live_${secret}`;
  return {
    raw,
    prefix: raw.slice(0, 14),
    hash: hashApiKey(raw),
  };
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Extracts Discord account creation timestamp from a Discord Snowflake ID.
 */
export function discordSnowflakeToIso(snowflake: string): string {
  try {
    const discordEpoch = 1420070400000n;
    const ms = (BigInt(snowflake) >> 22n) + discordEpoch;
    return new Date(Number(ms)).toISOString();
  } catch {
    return new Date().toISOString();
  }
}
