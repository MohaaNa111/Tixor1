import {
  Client,
  EmbedBuilder,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js';
import { getAppUrl, getMainBotToken, getOwnerId } from '../config.ts';
import { resolveEmojiSyntax } from '../emojiPack.ts';
import { isOwnerUser, resolveUserEntitlements } from '../entitlements.ts';
import { generateSecureId } from '../crypto.ts';
import { store } from '../store.ts';
import { broadcastToOwners, broadcastToUser } from '../realtime.ts';

let mainClient: Client | null = null;
let mainBotState: {
  status: 'online' | 'offline' | 'starting' | 'error';
  username: string | null;
  id: string | null;
  guildCount: number;
  pingMs: number;
  uptimeStartedAt: string | null;
  lastError: string | null;
  registeredCommands: number;
} = {
  status: 'offline',
  username: null,
  id: null,
  guildCount: 0,
  pingMs: 0,
  uptimeStartedAt: null,
  lastError: null,
  registeredCommands: 0,
};

export function getMainBotStatus() {
  return {
    ...mainBotState,
    configured: Boolean(getMainBotToken()),
    pingMs: mainClient ? Math.max(0, mainClient.ws.ping) : 0,
    guildCount: mainClient ? mainClient.guilds.cache.size : 0,
  };
}

function buildSlashCommands() {
  return [
    new SlashCommandBuilder().setName('register').setDescription('Register your Tixora account'),
    new SlashCommandBuilder().setName('help').setDescription('View all Tixora bot commands'),
    new SlashCommandBuilder().setName('status').setDescription('Check Tixora platform and bot status'),
    new SlashCommandBuilder().setName('dashboard').setDescription('Get the Tixora Dashboard URL'),
    new SlashCommandBuilder()
      .setName('profile')
      .setDescription('View a Tixora user profile')
      .addUserOption((o) => o.setName('user').setDescription('Target Discord user').setRequired(false)),
    new SlashCommandBuilder()
      .setName('balance')
      .setDescription('Check TXC balance')
      .addUserOption((o) => o.setName('user').setDescription('Target Discord user').setRequired(false)),
    new SlashCommandBuilder()
      .setName('currency')
      .setDescription('Check TXC currency balance')
      .addUserOption((o) => o.setName('user').setDescription('Target Discord user').setRequired(false)),
    new SlashCommandBuilder().setName('daily').setDescription('Claim your daily Tixora Coins (TXC) reward'),
    new SlashCommandBuilder()
      .setName('transfer')
      .setDescription('Transfer TXC to another Discord user')
      .addUserOption((o) => o.setName('user').setDescription('Recipient user').setRequired(true))
      .addIntegerOption((o) => o.setName('amount').setDescription('Amount of TXC').setRequired(true).setMinValue(1)),
    new SlashCommandBuilder().setName('subscription').setDescription('View your current Tixora subscription plan'),
    new SlashCommandBuilder().setName('premium').setDescription('Check your Tixora Premium status and perks'),
    new SlashCommandBuilder().setName('support').setDescription('Get Tixora support links'),
    new SlashCommandBuilder().setName('servers').setDescription('List your connected Discord servers'),
    // Owner-only commands (strictly guarded by OWNER_ID)
    new SlashCommandBuilder().setName('owner').setDescription('[Owner] Open Tixora Owner overview'),
    new SlashCommandBuilder().setName('owner-stats').setDescription('[Owner] View global platform statistics'),
    new SlashCommandBuilder()
      .setName('owner-user')
      .setDescription('[Owner] Inspect a Tixora user')
      .addUserOption((o) => o.setName('user').setDescription('Target user').setRequired(true)),
    new SlashCommandBuilder()
      .setName('owner-plan')
      .setDescription('[Owner] View configured subscription plans'),
    new SlashCommandBuilder()
      .setName('owner-premium')
      .setDescription('[Owner] Grant 30-day Premium to a user')
      .addUserOption((o) => o.setName('user').setDescription('Target user').setRequired(true)),
    new SlashCommandBuilder()
      .setName('owner-economy')
      .setDescription('[Owner] Add TXC coins to a user')
      .addUserOption((o) => o.setName('user').setDescription('Target user').setRequired(true))
      .addIntegerOption((o) => o.setName('amount').setDescription('TXC amount to add').setRequired(true)),
    new SlashCommandBuilder().setName('owner-emojis').setDescription('[Owner] Inspect global Tixora emoji status'),
    new SlashCommandBuilder()
      .setName('owner-maintenance')
      .setDescription('[Owner] Toggle maintenance mode')
      .addBooleanOption((o) => o.setName('enabled').setDescription('Enable maintenance mode').setRequired(true)),
  ].map((c) => c.toJSON());
}

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  return `${h}h ${m}m`;
}

async function handleSlashCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const db = store.read();
  const em = (slot: string) => resolveEmojiSyntax(db.emojis, slot, interaction.user.id);
  const symbol = db.economySettings.currencySymbol || 'TXC';
  const color = 0x6366f1;
  const cmd = interaction.commandName;

  // Enforce OWNER_ID on all owner commands
  if (cmd.startsWith('owner') && !isOwnerUser(interaction.user.id)) {
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xf43f5e)
          .setTitle(`${em('error')} Access Denied`)
          .setDescription('This command is restricted to the configured Tixora project owner (`OWNER_ID`).'),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'register') {
    await store.transaction((draft) => {
      const now = new Date().toISOString();
      if (!draft.users[interaction.user.id]) {
        draft.users[interaction.user.id] = {
          id: interaction.user.id,
          username: interaction.user.username,
          globalName: interaction.user.globalName || interaction.user.username,
          avatar: interaction.user.displayAvatarURL({ size: 256 }),
          banner: null,
          accountCreatedAt: interaction.user.createdAt.toISOString(),
          joinedAt: now,
          lastLoginAt: now,
          isBanned: false,
          banReason: null,
          profileVisibility: 'public',
          bio: '',
          language: 'en',
          theme: 'dark',
          customAccent: '#6366F1',
          notificationPrefs: {
            tickets: true,
            economy: true,
            subscriptions: true,
            bots: true,
            emojis: true,
            system: true,
            discordDm: false,
          },
        };
      }
      store.ensureWallet(draft, interaction.user.id);
    });
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x10b981)
          .setTitle(`${em('success')} Account Registered`)
          .setDescription(`Welcome to **Tixora**, ${interaction.user.username}!\n${em('info')} Open the dashboard at ${getAppUrl()}`),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'help') {
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`${em('info')} Tixora Command Reference`)
          .setDescription(
            [
              `${em('ticket')} **Core**: \`/register\`, \`/dashboard\`, \`/status\`, \`/support\`, \`/servers\``,
              `${em('coin')} **Simple Economy (${symbol})**: \`/daily\`, \`/balance\`, \`/currency\`, \`/transfer\`, \`/profile\``,
              `${em('premium')} **Plans**: \`/subscription\`, \`/premium\``,
              `${em('shield')} **Owner Only**: \`/owner\`, \`/owner-stats\`, \`/owner-user\`, \`/owner-plan\`, \`/owner-premium\`, \`/owner-economy\`, \`/owner-emojis\`, \`/owner-maintenance\``,
            ].join('\n\n'),
          ),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'dashboard' || cmd === 'support') {
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`${em('bot')} ${cmd === 'dashboard' ? 'Tixora Dashboard' : 'Tixora Support'}`)
          .setDescription(`${em('info')} ${cmd === 'dashboard' ? getAppUrl() : db.globalSettings.supportUrl || getAppUrl()}`),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'status') {
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x10b981)
          .setTitle(`${em('shield')} Tixora Platform Status`)
          .addFields(
            { name: 'Main Bot Ping', value: `${Math.max(0, mainClient?.ws.ping || 0)} ms`, inline: true },
            { name: 'Connected Guilds', value: `${mainClient?.guilds.cache.size ?? 0}`, inline: true },
            { name: 'Maintenance Mode', value: db.globalSettings.maintenanceMode ? 'Enabled' : 'Disabled', inline: true },
          ),
      ],
    });
    return;
  }

  if (cmd === 'daily') {
    const outcome = await store.transaction((draft) => {
      const econ = draft.economySettings;
      if (!econ.dailyEnabled) {
        return { ok: false as const, message: `${em('warning')} Daily rewards are currently disabled by the administrator.` };
      }
      const wallet = store.ensureWallet(draft, interaction.user.id);
      const cooldownMs = econ.dailyCooldownHours * 3600 * 1000;
      const nowMs = Date.now();
      if (wallet.lastDailyClaim) {
        const nextClaimMs = new Date(wallet.lastDailyClaim).getTime() + cooldownMs;
        if (nextClaimMs > nowMs) {
          const remaining = formatDurationMs(nextClaimMs - nowMs);
          return {
            ok: false as const,
            message: econ.dailyCooldownMessage.replace('{remaining}', remaining),
          };
        }
      }
      wallet.balance += econ.dailyAmount;
      wallet.totalEarned += econ.dailyAmount;
      wallet.totalDailyClaims += 1;
      wallet.lastDailyClaim = new Date(nowMs).toISOString();
      wallet.updatedAt = wallet.lastDailyClaim;
      draft.transactions.unshift({
        id: generateSecureId('tx'),
        senderId: null,
        recipientId: interaction.user.id,
        amount: econ.dailyAmount,
        transactionType: 'daily_reward',
        note: 'Discord /daily claim',
        idempotencyKey: null,
        status: 'completed',
        timestamp: wallet.lastDailyClaim,
      });
      store.addNotification(
        draft,
        interaction.user.id,
        'economy',
        'Daily Reward Claimed',
        `You received ${econ.dailyAmount} ${symbol}.`,
      );
      return { ok: true as const, amount: econ.dailyAmount, balance: wallet.balance };
    });

    if (!outcome.ok) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xf59e0b).setTitle(`${em('warning')} Daily Cooldown`).setDescription(outcome.message)],
        ephemeral: true,
      });
      return;
    }

    broadcastToUser(interaction.user.id, 'wallet_updated', { balance: outcome.balance });
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x10b981)
          .setTitle(`${em('daily')} Daily Reward Claimed!`)
          .setDescription(
            `${em('coin')} You received: **${outcome.amount.toLocaleString()} ${symbol}**\nYour Balance: **${outcome.balance.toLocaleString()} ${symbol}**`,
          ),
      ],
    });
    return;
  }

  if (cmd === 'balance' || cmd === 'currency') {
    const target = interaction.options.getUser('user') || interaction.user;
    const wallet = db.wallets[target.id];
    const balance = wallet?.balance ?? 0;
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`${em('coin')} ${db.economySettings.currencyName}`)
          .setThumbnail(target.displayAvatarURL({ size: 128 }))
          .setDescription(`User: **${target.username}**\nBalance: **${balance.toLocaleString()} ${symbol}**`),
      ],
    });
    return;
  }

  if (cmd === 'transfer') {
    const recipient = interaction.options.getUser('user', true);
    const amount = interaction.options.getInteger('amount', true);
    if (recipient.bot) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xf43f5e).setDescription(`${em('error')} You cannot transfer ${symbol} to a bot.`)],
        ephemeral: true,
      });
      return;
    }
    if (recipient.id === interaction.user.id) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xf43f5e).setDescription(`${em('error')} You cannot transfer ${symbol} to yourself.`)],
        ephemeral: true,
      });
      return;
    }
    const res = await store.transaction((draft) => {
      const econ = draft.economySettings;
      if (!econ.transfersEnabled) {
        return { ok: false as const, error: 'Transfers are currently disabled.' };
      }
      if (amount < econ.minimumTransfer || amount > econ.maximumTransfer) {
        return {
          ok: false as const,
          error: `Transfer amount must be between ${econ.minimumTransfer} and ${econ.maximumTransfer} ${symbol}.`,
        };
      }
      const senderW = store.ensureWallet(draft, interaction.user.id);
      if (senderW.balance < amount) {
        return { ok: false as const, error: `Insufficient balance. You have ${senderW.balance.toLocaleString()} ${symbol}.` };
      }
      const recipientW = store.ensureWallet(draft, recipient.id);
      const now = new Date().toISOString();
      senderW.balance -= amount;
      senderW.totalSent += amount;
      senderW.updatedAt = now;
      recipientW.balance += amount;
      recipientW.totalReceived += amount;
      recipientW.updatedAt = now;
      draft.transactions.unshift({
        id: generateSecureId('tx'),
        senderId: interaction.user.id,
        recipientId: recipient.id,
        amount,
        transactionType: 'transfer',
        note: 'Discord /transfer command',
        idempotencyKey: null,
        status: 'completed',
        timestamp: now,
      });
      return { ok: true as const, remaining: senderW.balance };
    });

    if (!res.ok) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xf43f5e).setTitle(`${em('error')} Transfer Failed`).setDescription(res.error)],
        ephemeral: true,
      });
      return;
    }
    broadcastToUser(interaction.user.id, 'wallet_updated', { balance: res.remaining });
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x10b981)
          .setTitle(`${em('transfer')} Transfer Successful!`)
          .setDescription(
            `Sender: **${interaction.user.username}**\nRecipient: **${recipient.username}**\nAmount: **${amount.toLocaleString()} ${symbol}**\nRemaining Balance: **${res.remaining.toLocaleString()} ${symbol}**`,
          ),
      ],
    });
    return;
  }

  if (cmd === 'profile') {
    const target = interaction.options.getUser('user') || interaction.user;
    const ent = resolveUserEntitlements(db, target.id);
    const wallet = db.wallets[target.id];
    const userRec = db.users[target.id];
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`${ent.hasPremium ? em('premium') : em('info')} ${target.username}'s Tixora Profile`)
          .setThumbnail(target.displayAvatarURL({ size: 256 }))
          .addFields(
            { name: 'User ID', value: target.id, inline: true },
            { name: 'Plan', value: ent.planName, inline: true },
            { name: 'Premium', value: ent.hasPremium ? 'Active' : 'Inactive', inline: true },
            { name: `${symbol} Balance`, value: `${(wallet?.balance ?? 0).toLocaleString()} ${symbol}`, inline: true },
            { name: 'Daily Claims', value: `${wallet?.totalDailyClaims ?? 0}`, inline: true },
            { name: 'Total Sent / Received', value: `${wallet?.totalSent ?? 0} / ${wallet?.totalReceived ?? 0} ${symbol}`, inline: true },
            { name: 'Account Created', value: target.createdAt.toISOString().slice(0, 10), inline: true },
            { name: 'Tixora Joined', value: userRec ? userRec.joinedAt.slice(0, 10) : 'Not registered', inline: true },
          ),
      ],
    });
    return;
  }

  if (cmd === 'subscription' || cmd === 'premium') {
    const ent = resolveUserEntitlements(db, interaction.user.id);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(ent.hasPremium ? 0x7c3aed : color)
          .setTitle(`${ent.hasPremium ? em('premium') : em('info')} Subscription Status`)
          .setDescription(
            `Plan: **${ent.planName}**\nStatus: **${ent.subscriptionStatus}**\nAI Assistant: **${ent.features.aiAssistant ? 'Enabled' : 'Upgrade to Premium'}**\nServer Limit: **${ent.limits.maxServers}**`,
          ),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'servers') {
    const servers = Object.values(db.servers).filter((s) => s.ownerUserId === interaction.user.id);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`${em('shield')} Connected Servers (${servers.length})`)
          .setDescription(
            servers.length > 0
              ? servers.slice(0, 15).map((s) => `• **${s.name}** (\`${s.id}\`)`).join('\n')
              : 'No servers connected yet. Sign in to Tixora Dashboard to sync your servers.',
          ),
      ],
      ephemeral: true,
    });
    return;
  }

  // Owner commands
  if (cmd === 'owner' || cmd === 'owner-stats') {
    const totalTxc = Object.values(db.wallets).reduce((acc, w) => acc + w.balance, 0);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x7c3aed)
          .setTitle(`${em('shield')} Tixora Control Center Overview`)
          .addFields(
            { name: 'Users', value: `${Object.keys(db.users).length}`, inline: true },
            { name: 'Servers', value: `${Object.keys(db.servers).length}`, inline: true },
            { name: 'Tickets', value: `${Object.keys(db.tickets).length}`, inline: true },
            { name: 'TXC Circulation', value: `${totalTxc.toLocaleString()} ${symbol}`, inline: true },
            { name: 'Emojis', value: `${Object.keys(db.emojis).length}`, inline: true },
          ),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'owner-user') {
    const target = interaction.options.getUser('user', true);
    const wallet = db.wallets[target.id];
    const ent = resolveUserEntitlements(db, target.id);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x7c3aed)
          .setTitle(`${em('shield')} User Audit: ${target.username}`)
          .setDescription(`ID: \`${target.id}\`\nPlan: **${ent.planName}**\nBalance: **${wallet?.balance ?? 0} ${symbol}**`),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'owner-plan') {
    const plans = Object.values(db.plans);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x7c3aed)
          .setTitle(`${em('premium')} Configured Plans`)
          .setDescription(plans.map((p) => `• **${p.name}** (${p.tier}) — ${p.txcPrice} ${symbol}`).join('\n')),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'owner-premium') {
    const target = interaction.options.getUser('user', true);
    await store.transaction((draft) => {
      const id = generateSecureId('prm');
      const exp = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
      draft.premiumGrants[id] = {
        id,
        targetType: 'user',
        targetId: target.id,
        customEntitlements: { aiAssistant: true, customBotCreation: true, premiumBadges: true },
        grantedBy: interaction.user.id,
        reason: 'Granted via /owner-premium',
        expiresAt: exp,
        active: true,
        createdAt: new Date().toISOString(),
      };
      store.addAuditLog(draft, {
        actorId: interaction.user.id,
        actorName: interaction.user.username,
        action: 'grant_premium',
        targetType: 'user',
        targetId: target.id,
        result: 'success',
        metadata: { via: 'slash_command', days: 30 },
      });
    });
    await interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x10b981).setDescription(`${em('premium')} Granted 30-day Premium to **${target.username}**.`)],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'owner-economy') {
    const target = interaction.options.getUser('user', true);
    const amount = interaction.options.getInteger('amount', true);
    const nextBalance = await store.transaction((draft) => {
      const wallet = store.ensureWallet(draft, target.id);
      wallet.balance = Math.max(0, wallet.balance + amount);
      if (amount > 0) wallet.totalEarned += amount;
      wallet.updatedAt = new Date().toISOString();
      draft.transactions.unshift({
        id: generateSecureId('tx'),
        senderId: null,
        recipientId: target.id,
        amount: Math.abs(amount),
        transactionType: amount >= 0 ? 'owner_add' : 'owner_remove',
        note: 'Discord /owner-economy adjustment',
        idempotencyKey: null,
        status: 'completed',
        timestamp: wallet.updatedAt,
      });
      return wallet.balance;
    });
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x10b981)
          .setDescription(`${em('coin')} Updated **${target.username}** balance to **${nextBalance.toLocaleString()} ${symbol}**.`),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'owner-emojis') {
    const all = Object.values(db.emojis);
    const uploaded = all.filter((e) => e.uploadStatus === 'Successfully Uploaded to Discord').length;
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x7c3aed)
          .setTitle(`${em('info')} Global Emoji Library`)
          .setDescription(`Total Emojis: **${all.length}**\nUploaded to Discord: **${uploaded}**\nPending/Storage: **${all.length - uploaded}**`),
      ],
      ephemeral: true,
    });
    return;
  }

  if (cmd === 'owner-maintenance') {
    const enabled = interaction.options.getBoolean('enabled', true);
    await store.transaction((draft) => {
      draft.globalSettings.maintenanceMode = enabled;
      draft.globalSettings.updatedAt = new Date().toISOString();
    });
    broadcastToOwners('settings_updated', { maintenanceMode: enabled });
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(enabled ? 0xf59e0b : 0x10b981)
          .setDescription(`${em('shield')} Maintenance mode is now **${enabled ? 'ENABLED' : 'DISABLED'}**.`),
      ],
      ephemeral: true,
    });
  }
}

export async function startMainBot(): Promise<void> {
  const token = getMainBotToken();
  if (!token) {
    mainBotState = { ...mainBotState, status: 'offline', lastError: null };
    return;
  }

  if (mainClient) return;
  mainBotState.status = 'starting';

  try {
    const client = new Client({
      intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
    });
    mainClient = client;

    client.once('ready', async () => {
      mainBotState = {
        status: 'online',
        username: client.user?.username || 'Tixora',
        id: client.user?.id || null,
        guildCount: client.guilds.cache.size,
        pingMs: Math.max(0, client.ws.ping),
        uptimeStartedAt: new Date().toISOString(),
        lastError: null,
        registeredCommands: 0,
      };
      console.log(`[Tixora Main Bot] Connected as ${client.user?.tag} (OWNER_ID configured: ${Boolean(getOwnerId())})`);

      if (client.user?.id) {
        try {
          const rest = new REST({ version: '10' }).setToken(token);
          const body = buildSlashCommands();
          await rest.put(Routes.applicationCommands(client.user.id), { body });
          mainBotState.registeredCommands = body.length;
        } catch (err) {
          console.error('[Tixora Main Bot] Slash command registration failed:', err);
        }
      }
      broadcastToOwners('main_bot_status', getMainBotStatus());
    });

    client.on('interactionCreate', async (interaction) => {
      if (!interaction.isChatInputCommand()) return;
      try {
        await handleSlashCommand(interaction);
      } catch (err) {
        console.error('[Tixora Main Bot] Command error:', err);
        const msg = 'An unexpected error occurred while processing this command.';
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp({ content: msg, ephemeral: true }).catch(() => undefined);
        } else {
          await interaction.reply({ content: msg, ephemeral: true }).catch(() => undefined);
        }
      }
    });

    await client.login(token);
  } catch (err) {
    mainClient = null;
    mainBotState.status = 'error';
    mainBotState.lastError = err instanceof Error ? err.message : 'Failed to connect Main Bot';
    console.error('[Tixora Main Bot] Login failed:', mainBotState.lastError);
  }
}

export async function stopMainBot(): Promise<void> {
  if (mainClient) {
    await mainClient.destroy().catch(() => undefined);
    mainClient = null;
  }
  mainBotState.status = 'offline';
  mainBotState.uptimeStartedAt = null;
}
