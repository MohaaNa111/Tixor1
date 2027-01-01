import { useEffect, useState } from 'react';
import { Sparkles, Wand2, LayoutTemplate, Copy, Check, ArrowRight } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { DashboardRoute, SessionState } from '../../types/index.ts';

interface GeneratedPanel {
  name: string;
  title: string;
  description: string;
  welcomeMessage: string;
  footerText: string;
  embedColor: string;
  categoryName: string;
  autoCloseHours: number;
  inactivityWarningHours: number;
  aiSystemPrompt: string;
  buttons: Array<{ label: string; category: string; style: 'primary' | 'secondary' | 'success' | 'danger'; emoji: string }>;
  formFields: Array<{ step: number; label: string; type: 'text' | 'number' | 'dropdown' | 'multiple_choice' | 'file' | 'paragraph'; placeholder: string; required: boolean; options?: string[] }>;
  recommendedAutomations: string[];
}

export function AiAssistantView({ session, onNavigate }: { session: SessionState; onNavigate: (r: DashboardRoute) => void }) {
  const { notify } = useToast();
  const [tab, setTab] = useState<'architect' | 'enhancer'>('architect');
  const [language, setLanguage] = useState<'en' | 'ar'>('en');
  const [prompt, setPrompt] = useState('');
  const [purpose, setPurpose] = useState<'ticket_system_prompt' | 'welcome_message' | 'panel_description' | 'staff_reply' | 'general'>('ticket_system_prompt');
  const [loading, setLoading] = useState(false);

  const [panelSpec, setPanelSpec] = useState<GeneratedPanel | null>(null);
  const [enhanced, setEnhanced] = useState<{ enhancedPrompt: string; improvements: string[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const [servers, setServers] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedGuildId, setSelectedGuildId] = useState('');

  useEffect(() => {
    apiRequest<{ servers: Array<{ id: string; name: string }> }>('/api/user/servers')
      .then((d) => {
        setServers(d.servers);
        if (d.servers[0]) setSelectedGuildId(d.servers[0].id);
      })
      .catch(() => undefined);
  }, []);

  const enabled = session.entitlements.features['aiAssistant'];

  if (!enabled) {
    return (
      <div className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-8 space-y-4">
        <Sparkles className="w-7 h-7 text-purple-500" />
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Tixora AI Assistant (Premium)
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Upgrade to <strong>Premium</strong>, <strong>Business</strong>, or <strong>Custom</strong> to unlock the AI Ticket System Architect, Admin Prompt Enhancer, and live In-Ticket Support Copilot.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('subscription')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
        >
          Upgrade Plan <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const handleGeneratePanel = async () => {
    if (prompt.trim().length < 5) {
      notify('Describe the ticket system you want to design.', 'warning');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ spec: GeneratedPanel }>('/api/ai/ticket-builder', {
        method: 'POST',
        body: JSON.stringify({ prompt, language }),
      });
      setPanelSpec(res.spec);
      notify('Complete ticket panel generated!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI generation failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyPanel = async () => {
    if (!panelSpec) return;
    if (!selectedGuildId) {
      notify('Connect a Discord server first in My Servers.', 'warning');
      return;
    }
    try {
      await apiRequest('/api/tickets/panels', {
        method: 'POST',
        body: JSON.stringify({
          guildId: selectedGuildId,
          name: panelSpec.name,
          title: panelSpec.title,
          description: panelSpec.description,
          welcomeMessage: panelSpec.welcomeMessage,
          footerText: panelSpec.footerText,
          embedColor: /^#[0-9a-fA-F]{6}$/.test(panelSpec.embedColor) ? panelSpec.embedColor : '#6366F1',
          categoryName: panelSpec.categoryName,
          autoCloseHours: Math.max(0, Math.min(720, Math.round(panelSpec.autoCloseHours || 48))),
          inactivityWarningHours: Math.max(0, Math.min(360, Math.round(panelSpec.inactivityWarningHours || 24))),
          aiAssistEnabled: true,
          aiSystemPrompt: panelSpec.aiSystemPrompt,
          language,
          buttons: panelSpec.buttons.map((b, i) => ({ id: `btn_${i}`, ...b })),
          formFields: panelSpec.formFields.map((f, i) => ({ id: `fld_${i}`, ...f })),
        }),
      });
      notify('Ticket panel saved directly to your Ticket Panels!', 'success');
      onNavigate('panels');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save panel.', 'error');
    }
  };

  const handleEnhance = async () => {
    if (prompt.trim().length < 5) {
      notify('Enter a rough prompt or message to enhance.', 'warning');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ enhancedPrompt: string; improvements: string[] }>('/api/ai/enhance-prompt', {
        method: 'POST',
        body: JSON.stringify({ prompt, purpose, language }),
      });
      setEnhanced(res);
      notify('Prompt enhanced successfully!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Enhancement failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-purple-500" /> Tixora AI Assistant
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Quota remaining today: <span className="font-mono tabular-nums">{session.entitlements.aiRemainingToday}</span> · Supports English &amp; Arabic
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setTab('architect')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${tab === 'architect' ? 'bg-white dark:bg-[#0E1528] text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Ticket System Architect
          </button>
          <button
            type="button"
            onClick={() => setTab('enhancer')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${tab === 'enhancer' ? 'bg-white dark:bg-[#0E1528] text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Prompt Enhancer
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'ar')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-xs"
          >
            <option value="en">Output: English</option>
            <option value="ar">Output: العربية (Arabic)</option>
          </select>

          {tab === 'enhancer' && (
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as typeof purpose)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-xs"
            >
              <option value="ticket_system_prompt">Purpose: Ticket AI System Prompt</option>
              <option value="welcome_message">Purpose: Welcome Message</option>
              <option value="panel_description">Purpose: Panel Description</option>
              <option value="staff_reply">Purpose: Staff Reply Template</option>
              <option value="general">Purpose: General Admin Prompt</option>
            </select>
          )}
        </div>

        <textarea
          rows={4}
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            tab === 'architect'
              ? 'Describe your server and support needs (e.g. "Gaming community support with billing, ban appeals, bug reports, and emergency raid help with Arabic welcome messages")...'
              : 'Paste your rough prompt or message and Tixora AI will optimize it for clarity, empathy, and Discord formatting...'
          }
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-4 py-3 text-sm"
        />

        <button
          type="button"
          disabled={loading}
          onClick={tab === 'architect' ? handleGeneratePanel : handleEnhance}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
        >
          {tab === 'architect' ? <LayoutTemplate className="w-4 h-4" /> : <Wand2 className="w-4 h-4" />}
          <span>{loading ? 'Thinking...' : tab === 'architect' ? 'Generate Optimized Ticket System' : 'Enhance Prompt'}</span>
        </button>
      </div>

      {tab === 'architect' && panelSpec && (
        <div className="rounded-xl border border-indigo-500/40 bg-white dark:bg-[#0E1528] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{panelSpec.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {panelSpec.name} · Category: {panelSpec.categoryName} · Auto-close: {panelSpec.autoCloseHours}h
              </p>
            </div>
            <div className="flex items-center gap-2">
              {servers.length > 0 && (
                <select
                  value={selectedGuildId}
                  onChange={(e) => setSelectedGuildId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-xs"
                >
                  {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
              <button
                type="button"
                onClick={handleApplyPanel}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                Save to Ticket Panels
              </button>
            </div>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{panelSpec.description}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-slate-900 dark:text-white">Category Buttons ({panelSpec.buttons.length})</div>
              {panelSpec.buttons.map((b, i) => (
                <div key={i} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between">
                  <span>{b.emoji} {b.label}</span>
                  <span className="text-slate-500">{b.category}</span>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <div className="font-semibold text-slate-900 dark:text-white">Multi-Step Form Fields ({panelSpec.formFields.length})</div>
              {panelSpec.formFields.map((f, i) => (
                <div key={i} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between">
                  <span>Step {f.step}: {f.label}</span>
                  <span className="font-mono text-slate-500">{f.type}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060A16] p-4 text-xs space-y-1">
            <div className="font-semibold text-purple-600 dark:text-purple-400">Generated In-Ticket AI System Prompt</div>
            <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{panelSpec.aiSystemPrompt}</p>
          </div>
        </div>
      )}

      {tab === 'enhancer' && enhanced && (
        <div className="rounded-xl border border-purple-500/40 bg-white dark:bg-[#0E1528] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 dark:text-white">Enhanced Prompt</h3>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(enhanced.enhancedPrompt);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy
            </button>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-[#060A16] border border-slate-200 dark:border-slate-800 p-4 text-sm whitespace-pre-wrap leading-relaxed">
            {enhanced.enhancedPrompt}
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Key Improvements</div>
            <ul className="text-xs text-slate-600 dark:text-slate-400 list-disc pl-5 space-y-1">
              {enhanced.improvements.map((imp, i) => <li key={i}>{imp}</li>)}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
