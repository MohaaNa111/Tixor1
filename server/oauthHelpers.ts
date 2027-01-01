import crypto from 'node:crypto';
import { getExpectedOrigin } from './config.ts';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __tixoraOAuthStates?: Map<string, PendingStateEntry>;
};

const pendingStates = (globalStore.__tixoraOAuthStates ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'tixora_session';

export function isAllowedRequestOrigin(originHeader: string | undefined, hostHeader?: string): boolean {
  if (!originHeader) return false;
  const expected = getExpectedOrigin();
  if (originHeader === expected) return true;
  // Allow same-host reverse proxy origin when APP_URL isn't matched in local/preview tooling
  if (hostHeader) {
    try {
      const originUrl = new URL(originHeader);
      if (originUrl.host === hostHeader && (originUrl.protocol === 'https:' || originUrl.hostname === 'localhost')) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Discord authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Discord authentication successful. This window will close automatically.'
    : 'Discord authentication failed. You may close this window and try again.';

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Tixora Discord Auth</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #060A16; color: #F1F5F9; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; padding: 24px; }
      .card { background: #0E1528; border: 1px solid rgba(148,163,184,0.2); border-radius: 12px; padding: 24px 32px; max-width: 380px; }
    </style>
  </head>
  <body>
    <div class="card">
      <p>${statusText}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}
