import { getDiscordClientId, getDiscordRedirectUri, getMainBotToken, getOwnerId, isDiscordOAuthConfigured, isGeminiConfigured } from './config.ts';

export { getDiscordClientId, getDiscordRedirectUri, getOwnerId, isDiscordOAuthConfigured, isGeminiConfigured };

export function isMainBotTokenPresent(): boolean {
  return Boolean(getMainBotToken());
}
