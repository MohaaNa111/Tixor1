import http from 'node:http';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { WebSocketServer } from 'ws';
import { getNodeEnv, getPort } from './server/config.ts';
import { isOwnerUser } from './server/entitlements.ts';
import { SESSION_COOKIE_NAME } from './server/oauthHelpers.ts';
import { attachWebSocketServer, registerWsClient } from './server/realtime.ts';
import { startMainBot, stopMainBot } from './server/bots/mainBot.ts';
import { store } from './server/store.ts';
import { rateLimit } from './server/middleware/auth.ts';
import { authRouter, oauthCallbackRouter } from './server/routes/authRoutes.ts';
import { publicRouter } from './server/routes/publicRoutes.ts';
import { economyRouter } from './server/routes/economyRoutes.ts';
import { emojiRouter } from './server/routes/emojiRoutes.ts';
import { ticketRouter } from './server/routes/ticketRoutes.ts';
import { aiRouter } from './server/routes/aiRoutes.ts';
import { subscriptionRouter } from './server/routes/subscriptionRoutes.ts';
import { userRouter } from './server/routes/userRoutes.ts';
import { ownerRouter } from './server/routes/ownerRoutes.ts';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

const app = express();
// Required so Express emits Secure cookies behind AI Studio's HTTPS reverse proxy
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// Basic security headers (no X-Frame-Options since AI Studio preview runs inside an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Mount OAuth callback on both /auth/callback and /auth/callback/
app.use(oauthCallbackRouter);

// Health check endpoint for container and free-tier cloud platforms (Render, Docker, Cloud Run)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'tixora',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api', rateLimit(60_000, 300));
app.use('/api/auth', authRouter);
app.use('/api/public', publicRouter);
app.use('/api/economy', economyRouter);
app.use('/api/emojis', emojiRouter);
app.use('/api/tickets', ticketRouter);
app.use('/api/ai', aiRouter);
app.use('/api/subscriptions', subscriptionRouter);
app.use('/api/user', userRouter);
app.use('/api/owner', ownerRouter);

// Global JSON error handler for multer / JSON parse errors
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!err) {
    next();
    return;
  }
  const msg = err instanceof Error ? err.message : 'Internal server error';
  void store.transaction((draft) => {
    draft.globalSettings.systemErrorCount += 1;
  });
  res.status(400).json({ error: msg });
});

async function startServer() {
  const port = getPort();
  const server = http.createServer(app);

  // Authenticated WebSocket server for real-time ticket, bot, and notification updates
  const wss = new WebSocketServer({ server, path: '/ws' });
  attachWebSocketServer(wss);

  wss.on('connection', (ws, req) => {
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies[SESSION_COOKIE_NAME];
    const db = store.read();
    const session = sid ? db.sessions[sid] : undefined;
    if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
      ws.close(1008, 'Unauthorized');
      return;
    }
    const unregister = registerWsClient(ws, session.userId, isOwnerUser(session.userId));
    ws.send(JSON.stringify({ event: 'connected', payload: { userId: session.userId } }));
    ws.on('close', unregister);
    ws.on('error', unregister);
  });

  if (getNodeEnv() !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`[Tixora] Server listening on http://0.0.0.0:${port}`);
    // Start Official Main Bot automatically if MAIN_BOT_TOKEN is configured
    void startMainBot();
  });

  const gracefulShutdown = async () => {
    console.log('[Tixora] Shutting down gracefully...');
    await stopMainBot();
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', () => {
    void gracefulShutdown();
  });
  process.on('SIGINT', () => {
    void gracefulShutdown();
  });
}

void startServer();
