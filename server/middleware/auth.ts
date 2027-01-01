import type { NextFunction, Request, Response } from 'express';
import { SESSION_COOKIE_NAME, isAllowedRequestOrigin } from '../oauthHelpers.ts';
import { isOwnerUser, resolveUserEntitlements, type EffectiveEntitlements } from '../entitlements.ts';
import { hashApiKey } from '../crypto.ts';
import { store } from '../store.ts';
import type { PlanFeatures, UserRecord } from '../types.ts';

export interface TixoraRequest extends Request {
  currentUser?: UserRecord;
  sessionId?: string;
  entitlements?: EffectiveEntitlements;
  isApiKeyAuth?: boolean;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(windowMs: number, maxRequests: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip}:${req.baseUrl}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Rate limit exceeded. Please slow down and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

export function requireAuth(req: TixoraRequest, res: Response, next: NextFunction): void {
  const db = store.read();

  // Check API key Authorization header first (for external integrations)
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer tx_live_')) {
    const rawKey = authHeader.slice('Bearer '.length).trim();
    const keyHash = hashApiKey(rawKey);
    const apiKey = Object.values(db.apiKeys).find((k) => !k.revoked && k.keyHash === keyHash);
    if (!apiKey) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const user = db.users[apiKey.ownerId];
    if (!user || user.isBanned) {
      res.status(403).json({ error: 'Account unavailable or banned.' });
      return;
    }
    const ent = resolveUserEntitlements(db, user.id);
    if (!ent.features.apiAccess) {
      res.status(403).json({ error: 'Your current plan does not include API access.' });
      return;
    }
    void store.transaction((draft) => {
      const k = draft.apiKeys[apiKey.id];
      if (k) {
        k.requestCount += 1;
        k.lastUsedAt = new Date().toISOString();
      }
      draft.globalSettings.apiRequestCount += 1;
    });
    req.currentUser = user;
    req.entitlements = ent;
    req.isApiKeyAuth = true;
    next();
    return;
  }

  // Standard HttpOnly SameSite=None Discord OAuth2 session cookie
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!sid) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Discord.' });
    return;
  }

  const session = db.sessions[sid];
  if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
    res.status(401).json({ error: 'Session expired. Please sign in with Discord again.' });
    return;
  }

  // CSRF defense for SameSite=None cookie mutations
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (isMutation) {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (!isAllowedRequestOrigin(origin, host)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
  }

  const user = db.users[session.userId];
  if (!user) {
    res.status(401).json({ error: 'User account not found.' });
    return;
  }
  if (user.isBanned) {
    res.status(403).json({ error: user.banReason || 'Your account has been suspended.' });
    return;
  }

  if (db.globalSettings.maintenanceMode && !isOwnerUser(user.id)) {
    res.status(503).json({ error: db.globalSettings.maintenanceMessage });
    return;
  }

  req.currentUser = user;
  req.sessionId = sid;
  req.entitlements = resolveUserEntitlements(db, user.id);
  next();
}

export function requireOwner(req: TixoraRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isOwnerUser(req.currentUser.id)) {
    void store.transaction((draft) => {
      store.addAuditLog(draft, {
        actorId: req.currentUser!.id,
        actorName: req.currentUser!.username,
        action: 'unauthorized_owner_access',
        targetType: 'route',
        targetId: req.originalUrl,
        result: 'denied',
        metadata: {},
      });
    });
    res.status(403).json({ error: 'Owner access required. Verified against OWNER_ID.' });
    return;
  }
  next();
}

export function requireFeature(feature: keyof PlanFeatures, upgradeMessage?: string) {
  return (req: TixoraRequest, res: Response, next: NextFunction): void => {
    const ent = req.entitlements;
    if (!ent || !ent.features[feature]) {
      res.status(403).json({
        error: upgradeMessage || `Your current plan (${ent?.planName || 'Free'}) does not include this feature. Upgrade to unlock it.`,
        requiredFeature: feature,
      });
      return;
    }
    next();
  };
}
