# Tixora — Discord SaaS Ecosystem

**"Your Discord Support, Reimagined."**

Tixora runs as **one official Main Discord Bot** (`MAIN_BOT_TOKEN`) serving every connected guild, paired with a full-stack React + Express + WebSocket control dashboard. Every Discord server gets isolated settings, ticket panels, automations, staff rosters, AI prompts, custom emoji packs, and server-level plan grants—with **no custom bot creation or per-user bot tokens**.

---

## Core Architecture

- **Single Main Bot (`server/bots/mainBot.ts`)**: Hosts all slash commands globally via `discord.js` v14.
- **Per-Server Configuration & Plans**: Each guild stores its own ticket categories, panels, forms, staff schedule, automations, welcome settings, emoji usage slots, AI system prompt, and optional server Premium grant.
- **Discord-Only Authentication**: OAuth2 (`identify guilds`) with HMAC-signed state and HttpOnly cookies. No Google login or passwords.
- **Simple TXC Economy**: `Daily`, `Balance`, `Currency`, `Transfer`, and `Profile` (+ buying eligible plans with TXC).
- **Tixora Emoji Manager**: 16 built-in 96×96 PNG emojis pushed via Discord API v10 using `MAIN_BOT_TOKEN` to the Application or a selected guild, then automatically injected as `<:name:id>` (with Unicode fallback) in slash command replies.
- **Premium AI Support Assistant**: Server-side Gemini integration for ticket panel architecting (EN/AR), prompt enhancement, and in-ticket replies/summaries/triage—gated by `aiAssistant` entitlement.
- **Tixora Control Center**: Owner-only console (`OWNER_ID`) for managing users, plans, per-server Premium grants, TXC economy parameters, requests, global settings, and Main Bot status.

---

## Required Environment Variables

Configure these in your host environment or `.env` (never commit real secrets):

| Variable | Purpose |
| --- | --- |
| `DISCORD_CLIENT_ID` | Discord Application Client ID for OAuth2 login and Main Bot invite link |
| `DISCORD_CLIENT_SECRET` | Discord Application Client Secret for OAuth2 token exchange |
| `MAIN_BOT_TOKEN` | Official Tixora Main Bot token (gateway + slash commands + emoji uploads) |
| `OWNER_ID` | Discord User ID granted unrestricted Project Owner Control Center access |
| `APP_URL` | Public HTTPS base URL (used for OAuth callback verification) |
| `GEMINI_API_KEY` | Server-side Gemini API key for Premium AI Assistant |
| `SESSION_SECRET` | Optional explicit secret for HMAC-signed sessions/OAuth state |
| `ENCRYPTION_KEY` | Optional 32-byte key for AES-256-GCM encryption helpers |

### Discord OAuth2 Redirect URL

Add your deployed callback URL in the **Discord Developer Portal → OAuth2 → Redirects**:

```text
<APP_URL>/auth/callback
```

---

## Local Development & Verification

```bash
npm install
npm run lint     # TypeScript check
npm test         # Automated unit test suite
npm run build    # Production Vite build
npm run dev      # Express + Vite + Main Bot gateway on port 3000
```

---

## Always-On Deployment (Docker)

> **Important**: Maintaining a 24/7 live Discord gateway connection for the Main Bot requires an always-on host (Docker on a VPS, Railway/Fly.io, or Cloud Run with `min-instances=1`). Serverless sleep modes will disconnect the gateway until the next request.

```bash
docker compose up -d --build
```

Persistent operational data is stored in the `tixora_data` volume (`/app/data/tixora-store.json`) with atomic write-rename and mutex locking.
