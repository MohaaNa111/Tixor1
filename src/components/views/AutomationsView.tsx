import { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, Workflow, BookOpen, FileText } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';

interface AutomationItem {
  id: string;
  guildId: string;
  name: string;
  type: 'auto_close' | 'inactivity_reminder' | 'welcome_message' | 'auto_response' | 'ai_auto_assist' | 'webhook_event';
  trigger: string;
  action: string;
  enabled: boolean;
  executionCount: number;
}

interface TemplateItem { id: string; name: string; category: string; shortcut: string; content: string; language: string; }
interface KbItem { id: string; title: string; category: string; question: string; answer: string; language: string; }
interface ServerItem { id: string; name: string; }

export function AutomationsView() {
  const { notify } = useToast();
  const [tab, setTab] = useState<'rules' | 'templates' | 'kb'>('rules');
  const [automations, setAutomations] = useState<AutomationItem[]>([]);
  const [maxAuto, setMaxAuto] = useState(5);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [kb, setKb] = useState<KbItem[]>([]);
  const [servers, setServers] = useState<ServerItem[]>([]);

  const [ruleForm, setRuleForm] = useState({ guildId: '', name: '', type: 'auto_close' as AutomationItem['type'], trigger: '', action: '' });
  const [tplForm, setTplForm] = useState({ name: '', category: 'General', shortcut: '/thanks', content: '', language: 'en' as 'en' | 'ar' });
  const [kbForm, setKbForm] = useState({ title: '', category: 'General', question: '', answer: '', tags: '', language: 'en' as 'en' | 'ar' });

  const load = useCallback(async () => {
    const [aRes, tRes, sRes] = await Promise.all([
      apiRequest<{ automations: AutomationItem[]; maxAutomations: number }>('/api/user/automations'),
      apiRequest<{ templates: TemplateItem[]; knowledgeBase: KbItem[] }>('/api/tickets/templates/list'),
      apiRequest<{ servers: ServerItem[] }>('/api/user/servers'),
    ]);
    setAutomations(aRes.automations);
    setMaxAuto(aRes.maxAutomations);
    setTemplates(tRes.templates);
    setKb(tRes.knowledgeBase);
    setServers(sRes.servers);
    if (sRes.servers[0]) setRuleForm((f) => ({ ...f, guildId: f.guildId || sRes.servers[0]!.id }));
  }, []);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, notify]);

  const addRule = async () => {
    try {
      await apiRequest('/api/user/automations', { method: 'POST', body: JSON.stringify(ruleForm) });
      notify('Automation rule created.', 'success');
      setRuleForm((f) => ({ ...f, name: '', trigger: '', action: '' }));
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const toggleRule = async (a: AutomationItem) => {
    try {
      await apiRequest(`/api/user/automations/${a.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !a.enabled }) });
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const deleteRule = async (id: string) => {
    try {
      await apiRequest(`/api/user/automations/${id}`, { method: 'DELETE' });
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const addTemplate = async () => {
    try {
      await apiRequest('/api/tickets/templates', { method: 'POST', body: JSON.stringify(tplForm) });
      notify('Reply template saved.', 'success');
      setTplForm({ name: '', category: 'General', shortcut: '/reply', content: '', language: 'en' });
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const addKb = async () => {
    try {
      await apiRequest('/api/tickets/kb', {
        method: 'POST',
        body: JSON.stringify({ ...kbForm, tags: kbForm.tags.split(',').map((t) => t.trim()).filter(Boolean) }),
      });
      notify('Knowledge base entry added.', 'success');
      setKbForm({ title: '', category: 'General', question: '', answer: '', tags: '', language: 'en' });
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Automations, Templates & Knowledge Base
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Automate ticket workflows and maintain FAQ snippets that power your live ticket copilot.
        </p>
      </div>

      <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'rules', label: `Automation Rules (${automations.length}/${maxAuto})`, icon: Workflow },
          { id: 'templates', label: `Reply Templates (${templates.length})`, icon: FileText },
          { id: 'kb', label: `Knowledge Base (${kb.length})`, icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`pb-3 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'rules' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-3 text-xs">
            <div className="font-semibold text-sm text-slate-900 dark:text-white">Create Automation Rule</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input value={ruleForm.guildId} onChange={(e) => setRuleForm((f) => ({ ...f, guildId: e.target.value }))} list="auto-srv" placeholder="Server ID" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
              <datalist id="auto-srv">{servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</datalist>
              <input value={ruleForm.name} onChange={(e) => setRuleForm((f) => ({ ...f, name: e.target.value }))} placeholder="Rule Name" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
              <select value={ruleForm.type} onChange={(e) => setRuleForm((f) => ({ ...f, type: e.target.value as AutomationItem['type'] }))} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]">
                <option value="auto_close">Auto Close</option>
                <option value="inactivity_reminder">Inactivity Reminder</option>
                <option value="welcome_message">Welcome Message</option>
                <option value="auto_response">Auto Response</option>
                <option value="ai_auto_assist">AI Auto Assist</option>
                <option value="webhook_event">Webhook Event</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={ruleForm.trigger} onChange={(e) => setRuleForm((f) => ({ ...f, trigger: e.target.value }))} placeholder="Trigger condition (e.g. inactive for 24h)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
              <input value={ruleForm.action} onChange={(e) => setRuleForm((f) => ({ ...f, action: e.target.value }))} placeholder="Action (e.g. send warning DM & close)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            </div>
            <button type="button" onClick={addRule} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Rule
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528]">
            {automations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No automation rules yet. Requires Pro, Premium, or Business plan to create new rules.</div>
            ) : (
              automations.map((a) => (
                <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">{a.name}</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5 font-mono">{a.type} · Trigger: {a.trigger} → {a.action}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => toggleRule(a)} className={`px-3 py-1 rounded-md border font-medium cursor-pointer ${a.enabled ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400' : 'border-slate-300 dark:border-slate-700 text-slate-500'}`}>
                      {a.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    <button type="button" onClick={() => deleteRule(a.id)} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'templates' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-3 text-xs">
            <div className="font-semibold text-sm text-slate-900 dark:text-white">New Quick-Reply Template</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input value={tplForm.name} onChange={(e) => setTplForm((f) => ({ ...f, name: e.target.value }))} placeholder="Template Name" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
              <input value={tplForm.shortcut} onChange={(e) => setTplForm((f) => ({ ...f, shortcut: e.target.value }))} placeholder="/shortcut" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono" />
              <input value={tplForm.category} onChange={(e) => setTplForm((f) => ({ ...f, category: e.target.value }))} placeholder="Category" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
              <select value={tplForm.language} onChange={(e) => setTplForm((f) => ({ ...f, language: e.target.value as 'en' | 'ar' }))} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]">
                <option value="en">English</option>
                <option value="ar">Arabic</option>
              </select>
            </div>
            <textarea value={tplForm.content} onChange={(e) => setTplForm((f) => ({ ...f, content: e.target.value }))} rows={2} placeholder="Reusable response text..." className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            <button type="button" onClick={addTemplate} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer">Save Template</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((t) => (
              <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4 space-y-1.5 text-xs">
                <div className="font-semibold text-sm text-slate-900 dark:text-white">{t.name} <span className="font-mono text-indigo-500 ml-1">{t.shortcut}</span></div>
                <div className="text-slate-500">{t.category} · {t.language.toUpperCase()}</div>
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap pt-1">{t.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'kb' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 space-y-3 text-xs">
            <div className="font-semibold text-sm text-slate-900 dark:text-white">Add Knowledge Base / FAQ Article</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input value={kbForm.title} onChange={(e) => setKbForm((f) => ({ ...f, title: e.target.value }))} placeholder="Article Title" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
              <input value={kbForm.category} onChange={(e) => setKbForm((f) => ({ ...f, category: e.target.value }))} placeholder="Category" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
              <input value={kbForm.tags} onChange={(e) => setKbForm((f) => ({ ...f, tags: e.target.value }))} placeholder="Tags (comma-separated)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            </div>
            <input value={kbForm.question} onChange={(e) => setKbForm((f) => ({ ...f, question: e.target.value }))} placeholder="Common question" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            <textarea value={kbForm.answer} onChange={(e) => setKbForm((f) => ({ ...f, answer: e.target.value }))} rows={2} placeholder="Official answer (available for one-click ticket insert & AI context)" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]" />
            <button type="button" onClick={addKb} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer">Add KB Article</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {kb.map((k) => (
              <div key={k.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4 space-y-1.5 text-xs">
                <div className="font-semibold text-sm text-slate-900 dark:text-white">{k.title}</div>
                <div className="text-indigo-600 dark:text-indigo-400">Q: {k.question}</div>
                <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{k.answer}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
