import { useEffect, useState, useCallback } from 'react';
import { Plus, Copy, Trash2, Download, Upload, Sparkles, X, Eye } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { DashboardRoute, EmojiItem } from '../../types/index.ts';

interface FormFieldItem {
  id: string;
  step: number;
  label: string;
  type: 'text' | 'number' | 'dropdown' | 'multiple_choice' | 'file' | 'paragraph';
  placeholder: string;
  required: boolean;
  options?: string[];
}

interface ButtonItem {
  id: string;
  label: string;
  category: string;
  style: 'primary' | 'secondary' | 'success' | 'danger';
  emoji: string;
}

interface PanelRecord {
  id: string;
  guildId: string;
  name: string;
  designTemplate: 'classic' | 'minimal' | 'banner' | 'split' | 'compact';
  title: string;
  description: string;
  bannerUrl: string;
  embedColor: string;
  footerText: string;
  welcomeMessage: string;
  language: 'en' | 'ar';
  categoryName: string;
  isSensitive: boolean;
  autoCloseHours: number;
  inactivityWarningHours: number;
  useSelectMenu: boolean;
  aiAssistEnabled: boolean;
  aiSystemPrompt: string;
  autoRouteStaff: boolean;
  autoDetectPriority: boolean;
  duplicateDetection: boolean;
  buttons: ButtonItem[];
  formFields: FormFieldItem[];
  openedCount: number;
  createdAt: string;
}

interface ServerItem { id: string; name: string; }

interface TicketPanelsViewProps {
  onNavigate: (r: DashboardRoute) => void;
}

const DEFAULT_DRAFT = {
  guildId: '',
  name: '',
  designTemplate: 'classic' as PanelRecord['designTemplate'],
  title: 'Support Center',
  description: 'Select a category below to open a private ticket with our team.',
  bannerUrl: '',
  embedColor: '#6366F1',
  footerText: 'Powered by Tixora',
  welcomeMessage: 'Thank you for opening ticket {ticket_id}, {user}! A staff member will assist shortly.',
  language: 'en' as 'en' | 'ar',
  categoryName: 'General',
  isSensitive: false,
  autoCloseHours: 48,
  inactivityWarningHours: 24,
  useSelectMenu: false,
  aiAssistEnabled: false,
  aiSystemPrompt: '',
  autoRouteStaff: true,
  autoDetectPriority: true,
  duplicateDetection: true,
  buttons: [
    { id: 'btn_1', label: 'General Help', category: 'General', style: 'primary' as const, emoji: '🎫' },
  ] as ButtonItem[],
  formFields: [] as FormFieldItem[],
};

export function TicketPanelsView({ onNavigate }: TicketPanelsViewProps) {
  const { notify } = useToast();
  const [panels, setPanels] = useState<PanelRecord[]>([]);
  const [maxPanels, setMaxPanels] = useState(5);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [emojis, setEmojis] = useState<EmojiItem[]>([]);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState(DEFAULT_DRAFT);

  const load = useCallback(async () => {
    const [pRes, sRes, eRes] = await Promise.all([
      apiRequest<{ panels: PanelRecord[]; maxTicketPanels: number }>('/api/tickets/panels'),
      apiRequest<{ servers: ServerItem[] }>('/api/user/servers'),
      apiRequest<{ emojis: EmojiItem[] }>('/api/public/emojis/builtin'),
    ]);
    setPanels(pRes.panels);
    setMaxPanels(pRes.maxTicketPanels);
    setServers(sRes.servers);
    setEmojis(eRes.emojis);
    if (sRes.servers[0]) setDraft((d) => ({ ...d, guildId: d.guildId || sRes.servers[0]!.id }));
  }, []);

  useEffect(() => {
    load().catch((e: Error) => notify(e.message, 'error'));
  }, [load, notify]);

  const openNew = () => {
    setEditingId(null);
    setDraft({ ...DEFAULT_DRAFT, guildId: servers[0]?.id || '' });
    setShowEditor(true);
  };

  const openEdit = (p: PanelRecord) => {
    setEditingId(p.id);
    setDraft({
      guildId: p.guildId,
      name: p.name,
      designTemplate: p.designTemplate,
      title: p.title,
      description: p.description,
      bannerUrl: p.bannerUrl,
      embedColor: p.embedColor,
      footerText: p.footerText,
      welcomeMessage: p.welcomeMessage,
      language: p.language,
      categoryName: p.categoryName,
      isSensitive: p.isSensitive,
      autoCloseHours: p.autoCloseHours,
      inactivityWarningHours: p.inactivityWarningHours,
      useSelectMenu: p.useSelectMenu,
      aiAssistEnabled: p.aiAssistEnabled,
      aiSystemPrompt: p.aiSystemPrompt,
      autoRouteStaff: p.autoRouteStaff,
      autoDetectPriority: p.autoDetectPriority,
      duplicateDetection: p.duplicateDetection,
      buttons: p.buttons,
      formFields: p.formFields,
    });
    setShowEditor(true);
  };

  const savePanel = async () => {
    if (!draft.guildId.trim() || !draft.name.trim()) {
      notify('Server ID and panel name are required.', 'error');
      return;
    }
    try {
      if (editingId) {
        await apiRequest(`/api/tickets/panels/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(draft),
        });
        notify('Panel updated.', 'success');
      } else {
        await apiRequest('/api/tickets/panels', {
          method: 'POST',
          body: JSON.stringify(draft),
        });
        notify('Ticket panel created.', 'success');
      }
      setShowEditor(false);
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const duplicatePanel = async (id: string) => {
    try {
      await apiRequest(`/api/tickets/panels/${id}/duplicate`, { method: 'POST' });
      notify('Panel duplicated.', 'success');
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const deletePanel = async (id: string) => {
    try {
      await apiRequest(`/api/tickets/panels/${id}`, { method: 'DELETE' });
      notify('Panel removed.', 'success');
      await load();
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const exportPanel = (p: PanelRecord) => {
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tixora-panel-${p.name.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importPanelJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await apiRequest('/api/tickets/panels', {
        method: 'POST',
        body: JSON.stringify({
          guildId: parsed['guildId'] || servers[0]?.id || '',
          name: `${String(parsed['name'] || 'Imported Panel')} (Imported)`,
          title: parsed['title'] || 'Support Center',
          description: parsed['description'] || '',
          embedColor: parsed['embedColor'] || '#6366F1',
          categoryName: parsed['categoryName'] || 'General',
          buttons: parsed['buttons'] || [],
          formFields: parsed['formFields'] || [],
        }),
      });
      notify('Panel imported from JSON.', 'success');
      await load();
    } catch (e) {
      notify((e as Error).message || 'Invalid JSON file.', 'error');
    }
  };

  const addButton = () => {
    setDraft((d) => ({
      ...d,
      buttons: [
        ...d.buttons,
        { id: `btn_${Date.now()}`, label: 'New Option', category: d.categoryName, style: 'secondary', emoji: '💬' },
      ],
    }));
  };

  const addFormField = () => {
    setDraft((d) => ({
      ...d,
      formFields: [
        ...d.formFields,
        { id: `fld_${Date.now()}`, step: 1, label: 'Question', type: 'text', placeholder: 'Enter details...', required: false },
      ],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Ticket Panels
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {panels.length} / {maxPanels} panels used · Buttons, select menus, and multi-step forms
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('ai-assistant')}
            className="px-3 py-2 rounded-lg border border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" /> Build with AI
          </button>
          <label className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" /> Import JSON
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) importPanelJson(file);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> New Panel
          </button>
        </div>
      </div>

      {/* Panels Grid */}
      {panels.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-12 text-center">
          <div className="font-display font-semibold text-slate-900 dark:text-white">No ticket panels yet</div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create your first panel manually or let the Tixora AI Architect design one in English or Arabic.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {panels.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span>{p.categoryName} · {p.designTemplate}</span>
                  <span>{p.openedCount} opened</span>
                </div>
                <div className="mt-1.5 font-display font-bold text-slate-900 dark:text-white">{p.name}</div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{p.description}</p>
                <div className="mt-3 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {p.buttons.length} buttons · {p.formFields.length} fields · {p.language.toUpperCase()}
                  {p.aiAssistEnabled ? ' · AI On' : ''}
                  {p.isSensitive ? ' · Sensitive' : ''}
                </div>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => duplicatePanel(p.id)}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Duplicate"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => exportPanel(p)}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Export JSON"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deletePanel(p.id)}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Panel Builder Modal with Live Discord Preview */}
      {showEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Ticket Panel' : 'Create Ticket Panel'}
              </h3>
              <button type="button" onClick={() => setShowEditor(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Form */}
              <div className="lg:col-span-7 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Server ID</label>
                    <input
                      value={draft.guildId}
                      onChange={(e) => setDraft((d) => ({ ...d, guildId: e.target.value }))}
                      placeholder="17-20 digit server ID"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Panel Name</label>
                    <input
                      value={draft.name}
                      onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                      placeholder="Billing Support"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Category</label>
                    <input
                      value={draft.categoryName}
                      onChange={(e) => setDraft((d) => ({ ...d, categoryName: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Template</label>
                    <select
                      value={draft.designTemplate}
                      onChange={(e) => setDraft((d) => ({ ...d, designTemplate: e.target.value as typeof d.designTemplate }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                    >
                      <option value="classic">Classic</option>
                      <option value="minimal">Minimal</option>
                      <option value="banner">Banner</option>
                      <option value="split">Split</option>
                      <option value="compact">Compact</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Color</label>
                    <input
                      type="color"
                      value={draft.embedColor}
                      onChange={(e) => setDraft((d) => ({ ...d, embedColor: e.target.value }))}
                      className="w-full h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] p-1"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Embed Title</label>
                  <input
                    value={draft.title}
                    onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Embed Description</label>
                  <textarea
                    value={draft.description}
                    onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                    rows={2}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Welcome Message (supports {'{user}'}, {'{ticket_id}'}, {'{category}'})</label>
                  <input
                    value={draft.welcomeMessage}
                    onChange={(e) => setDraft((d) => ({ ...d, welcomeMessage: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                  />
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={draft.useSelectMenu} onChange={(e) => setDraft((d) => ({ ...d, useSelectMenu: e.target.checked }))} />
                    Dropdown Select Menu
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={draft.aiAssistEnabled} onChange={(e) => setDraft((d) => ({ ...d, aiAssistEnabled: e.target.checked }))} />
                    AI Assist
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={draft.autoRouteStaff} onChange={(e) => setDraft((d) => ({ ...d, autoRouteStaff: e.target.checked }))} />
                    Auto Route Staff
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={draft.duplicateDetection} onChange={(e) => setDraft((d) => ({ ...d, duplicateDetection: e.target.checked }))} />
                    Duplicate Check
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={draft.isSensitive} onChange={(e) => setDraft((d) => ({ ...d, isSensitive: e.target.checked }))} />
                    Sensitive
                  </label>
                </div>

                {/* Buttons Builder */}
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Buttons / Options</span>
                    <button type="button" onClick={addButton} className="text-indigo-600 dark:text-indigo-400 font-medium cursor-pointer">+ Add Button</button>
                  </div>
                  {draft.buttons.map((b, idx) => (
                    <div key={b.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        value={b.emoji}
                        onChange={(e) => setDraft((d) => ({ ...d, buttons: d.buttons.map((x, i) => (i === idx ? { ...x, emoji: e.target.value } : x)) }))}
                        className="col-span-2 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-center"
                        title="Emoji"
                      />
                      <input
                        value={b.label}
                        onChange={(e) => setDraft((d) => ({ ...d, buttons: d.buttons.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)) }))}
                        className="col-span-5 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                        placeholder="Label"
                      />
                      <select
                        value={b.style}
                        onChange={(e) => setDraft((d) => ({ ...d, buttons: d.buttons.map((x, i) => (i === idx ? { ...x, style: e.target.value as ButtonItem['style'] } : x)) }))}
                        className="col-span-4 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                      >
                        <option value="primary">Blurple</option>
                        <option value="secondary">Grey</option>
                        <option value="success">Green</option>
                        <option value="danger">Red</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, buttons: d.buttons.filter((_, i) => i !== idx) }))}
                        className="col-span-1 text-rose-500 cursor-pointer flex justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {emojis.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {emojis.slice(0, 8).map((em) => (
                        <button
                          key={em.id}
                          type="button"
                          onClick={() => {
                            if (draft.buttons[0]) {
                              setDraft((d) => ({
                                ...d,
                                buttons: d.buttons.map((x, i) => (i === 0 ? { ...x, emoji: em.discordSyntax || em.fallbackUnicode } : x)),
                              }));
                            }
                          }}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 hover:border-indigo-500 cursor-pointer"
                          title={`Use ${em.name}`}
                        >
                          <img src={em.imageUrl} alt={em.name} className="w-4 h-4" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Form Fields Builder */}
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Multi-Step Form Questions</span>
                    <button type="button" onClick={addFormField} className="text-indigo-600 dark:text-indigo-400 font-medium cursor-pointer">+ Add Question</button>
                  </div>
                  {draft.formFields.map((f, idx) => (
                    <div key={f.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        value={f.label}
                        onChange={(e) => setDraft((d) => ({ ...d, formFields: d.formFields.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)) }))}
                        className="col-span-6 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                        placeholder="Question label"
                      />
                      <select
                        value={f.type}
                        onChange={(e) => setDraft((d) => ({ ...d, formFields: d.formFields.map((x, i) => (i === idx ? { ...x, type: e.target.value as FormFieldItem['type'] } : x)) }))}
                        className="col-span-3 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20]"
                      >
                        <option value="text">Text</option>
                        <option value="paragraph">Paragraph</option>
                        <option value="number">Number</option>
                        <option value="dropdown">Dropdown</option>
                      </select>
                      <label className="col-span-2 flex items-center gap-1 text-[11px]">
                        <input
                          type="checkbox"
                          checked={f.required}
                          onChange={(e) => setDraft((d) => ({ ...d, formFields: d.formFields.map((x, i) => (i === idx ? { ...x, required: e.target.checked } : x)) }))}
                        />
                        Req
                      </label>
                      <button
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, formFields: d.formFields.filter((_, i) => i !== idx) }))}
                        className="col-span-1 text-rose-500 cursor-pointer flex justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Discord Preview */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Eye className="w-3.5 h-3.5" /> Live Discord Embed Preview
                </div>
                <div className="rounded-xl bg-[#2B2D31] p-4 text-slate-100 space-y-3 border border-slate-700/60">
                  <div className="flex items-center gap-2 text-xs">
                    <div className="w-6 h-6 rounded-full bg-indigo-500 flex items-center justify-center font-bold text-[10px]">TX</div>
                    <span className="font-semibold">Tixora</span>
                    <span className="text-[10px] text-slate-400">BOT</span>
                  </div>
                  <div
                    className="rounded-md bg-[#1E1F22] p-3.5 space-y-2"
                    style={{ borderLeft: `3px solid ${draft.embedColor}` }}
                  >
                    <div className="font-bold text-sm text-white">{draft.title || 'Support Center'}</div>
                    <p className="text-xs text-slate-300 whitespace-pre-wrap">{draft.description}</p>
                    <div className="text-[10px] text-slate-400 pt-1">{draft.footerText}</div>
                  </div>
                  {draft.useSelectMenu ? (
                    <div className="rounded bg-[#1E1F22] border border-slate-700 px-3 py-2 text-xs text-slate-300">
                      Select a ticket category...
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {draft.buttons.map((b) => (
                        <span
                          key={b.id}
                          className={`px-3 py-1.5 rounded text-xs font-medium text-white ${
                            b.style === 'success'
                              ? 'bg-[#248046]'
                              : b.style === 'danger'
                              ? 'bg-[#DA373C]'
                              : b.style === 'secondary'
                              ? 'bg-[#4E5058]'
                              : 'bg-[#5865F2]'
                          }`}
                        >
                          {b.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={savePanel}
                  className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
                >
                  {editingId ? 'Save Panel Changes' : 'Create Ticket Panel'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
