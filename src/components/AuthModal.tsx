import { useEffect, useRef, useState } from 'react';
import { X, Copy, Check, ExternalLink, AlertCircle } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin.ts';
import { TixoraLogo } from './TixoraLogo.tsx';
import type { PublicConfig } from '../types/index.ts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  config: PublicConfig | null;
}

export function AuthModal({ open, onClose, onSuccess, config }: AuthModalProps) {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopPolling();
      setConnecting(false);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(null);
        onSuccess();
        onClose();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(String(event.data.error || 'Discord authentication failed.'));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onSuccess, onClose]);

  if (!open) return null;

  const callbackUrl = `${window.location.origin}/auth/callback`;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleDiscordLogin = async () => {
    setError(null);
    setConnecting(true);
    try {
      const data = await apiRequest<{ url: string }>('/api/auth/url');
      const popup = window.open(data.url, 'tixora_discord_oauth', 'width=520,height=720');
      if (!popup) {
        setConnecting(false);
        setError('Popup was blocked by your browser. Please allow popups and try again.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        try {
          const status = await apiRequest<{ connected: boolean }>('/api/auth/status');
          if (status.connected) {
            onSuccess();
            onClose();
          }
        } catch {
          // ignore
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Unable to start Discord sign-in.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
          aria-label="Close sign in dialog"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-6">
          <TixoraLogo size={32} />
          <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Sign in with Discord
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Tixora uses Discord OAuth2 exclusively. No separate email or Google account is used.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDiscordLogin}
          disabled={connecting}
          className="w-full flex items-center justify-center gap-3 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-60 text-white font-semibold py-3 px-4 transition-colors cursor-pointer"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
          </svg>
          <span>{connecting ? 'Waiting for Discord...' : 'Continue with Discord'}</span>
        </button>

        {error && (
          <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-600 dark:text-slate-400 space-y-2">
          <div className="flex items-center justify-between">
            <span>Scopes requested</span>
            <span className="font-mono text-slate-800 dark:text-slate-200">identify · guilds</span>
          </div>
          {!config?.oauthConfigured && (
            <div className="pt-2 space-y-2">
              <p className="text-amber-600 dark:text-amber-400">
                To enable live login, add <span className="font-mono">DISCORD_CLIENT_ID</span> and{' '}
                <span className="font-mono">DISCORD_CLIENT_SECRET</span> in Settings &gt; Secrets, then register this redirect URI:
              </p>
              <div className="flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060A16] px-2.5 py-1.5">
                <code className="flex-1 truncate text-[11px] font-mono text-slate-800 dark:text-slate-200">
                  {callbackUrl}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(callbackUrl, 'cb')}
                  className="text-slate-500 hover:text-indigo-500 shrink-0"
                  aria-label="Copy redirect URI"
                >
                  {copiedKey === 'cb' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <a
                href="https://discord.com/developers/applications"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Open Discord Developer Portal <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
