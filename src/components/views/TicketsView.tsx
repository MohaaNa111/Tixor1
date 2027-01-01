import { useEffect, useState, useCallback } from 'react';
import {
  Search, Plus, Sparkles, Lock, Unlock, Bookmark, Eye, Download, Archive,
  Send, Pin, Trash2, Edit3, AlertTriangle, Clock, Star, GitMerge, Split,
  Tag, X, CheckCircle2, FileText, History, MessageSquare, User, Shield,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { DashboardRoute, SessionState } from '../../types/index.ts';

interface TicketRecord {
  id: string;
  guildId: string;
  panelId: string | null;
  ticketNumber: number;
  title: string;
  category: string;
  tags: string[];
  isSensitive: boolean;
  isEmergency: boolean;
  isVipCustomer: boolean;
  isDuplicateOf: string | null;
  creatorId: string;
  creatorName: string;
  language: 'en' | 'ar';
  status: string;
  priority: string;
  sentiment: string;
  claimedById: string | null;
  assignedStaffIds: string[];
  watcherIds: string[];
  bookmarkedByIds: string[];
  locked: boolean;
  escalatedToRole: string | null;
  scheduledCloseAt: string | null;
  rating: number | null;
  feedback: string | null;
  formResponses: Record<string, string>;
  aiSummary: string | null;
  aiSuggestedReply: string | null;
  transcriptArchived: boolean;
  timeline: Array<{ id: string; action: string; actorName: string; detail: string; timestamp: string }>;
  reopenHistory: Array<{ reopenedBy: string; reason: string; timestamp: string }>;
  accessHistory: Array<{ userId: string; username: string; timestamp: string }>;
  createdAt: string;
  updatedAt: string;
}

interface TicketMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'user' | 'staff' | 'system' | 'ai';
  content: string;
  isPrivateNote: boolean;
  isPinned: boolean;
  editedHistory: Array<{ content: string; editedAt: string }>;
  deleted: boolean;
  createdAt: string;
}

interface CustomerHistoryItem {
  id: string;
  ticketNumber: number;
  title: string;
  status: string;
  rating: number | null;
  createdAt: string;
}

interface ServerItem { id: string; name: string; }
interface PanelItem { id: string; guildId: string; name: string; categoryName: string; formFields: Array<{ id: string; step: number; label: string; type: string; placeholder: string; required: boolean; options?: string[] }>; }
interface KbEntry { id: string; title: string; answer: string; category: string; }
interface TemplateEntry { id: string; name: string; shortcut: string; content: string; }

interface TicketsViewProps {
  session: SessionState;
  onNavigate: (r: DashboardRoute) => void;
  refreshSignal?: number;
}

const PRIORITY_STYLE: Record<string, string> = {
  low: 'text-slate-500 dark:text-slate-400',
  normal: 'text-blue-600 dark:text-blue-400',
  high: 'text-amber-600 dark:text-amber-400',
  urgent: 'text-orange-600 dark:text-orange-400',
  emergency: 'text-rose-600 dark:text-rose-400 font-semibold',
};

const STATUS_STYLE: Record<string, string> = {
  open: 'text-emerald-600 dark:text-emerald-400',
  pending: 'text-amber-600 dark:text-amber-400',
  claimed: 'text-indigo-600 dark:text-indigo-400',
  escalated: 'text-rose-600 dark:text-rose-400',
  closed: 'text-slate-500 dark:text-slate-500',
  merged: 'text-purple-600 dark:text-purple-400',
};

export function TicketsView({ session, onNavigate, refreshSignal }: TicketsViewProps) {
  const { notify } = useToast();
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [queueCount, setQueueCount] = useState(0);
  const [estimatedWait, setEstimatedWait] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<TicketRecord | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [customerHistory, setCustomerHistory] = useState<CustomerHistoryItem[]>([]);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [panels, setPanels] = useState<PanelItem[]>([]);
  const [templates, setTemplates] = useState<TemplateEntry[]>([]);
  const [kb, setKb] = useState<KbEntry[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const [rightTab, setRightTab] = useState<'thread' | 'timeline' | 'customer' | 'controls'>('thread');
  const [replyText, setReplyText] = useState('');
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [scheduleDate, setScheduleDate] = useState('');
  const [ratingVal, setRatingVal] = useState(5);
  const [feedbackVal, setFeedbackVal] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiDraft, setAiDraft] = useState<{ suggestedReply?: string; summary?: string; sentiment?: string; recommendedPriority?: string; recommendedCategory?: string } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createStep, setCreateStep] = useState(1);
  const [createForm, setCreateForm] = useState({
    guildId: '',
    panelId: '',
    title: '',
    category: 'General',
    priority: 'normal',
    isEmergency: false,
    language: 'en' as 'en' | 'ar',
    tags: '',
    initialMessage: '',
    formResponses: {} as Record<string, string>,
  });

  const loadTickets = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    if (priorityFilter !== 'all') qs.set('priority', priorityFilter);
    if (bookmarkedOnly) qs.set('bookmarked', 'true');
    const data = await apiRequest<{ tickets: TicketRecord[]; queueCount: number; estimatedWaitMinutes: number }>(
      `/api/tickets?${qs.toString()}`,
    );
    setTickets(data.tickets);
    setQueueCount(data.queueCount);
    setEstimatedWait(data.estimatedWaitMinutes);
  }, [search, statusFilter, priorityFilter, bookmarkedOnly]);

  const loadDetail = useCallback(async (id: string) => {
    const data = await apiRequest<{ ticket: TicketRecord; messages: TicketMessage[]; customerHistory: CustomerHistoryItem[] }>(
      `/api/tickets/${id}`,
    );
    setActiveTicket(data.ticket);
    setMessages(data.messages);
    setCustomerHistory(data.customerHistory);
    setAiDraft(null);
  }, []);

  useEffect(() => {
    loadTickets().catch((e: Error) => notify(e.message, 'error'));
  }, [loadTickets, refreshSignal, notify]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ servers: ServerItem[] }>('/api/user/servers'),
      apiRequest<{ panels: PanelItem[] }>('/api/tickets/panels'),
      apiRequest<{ templates: TemplateEntry[]; knowledgeBase: KbEntry[] }>('/api/tickets/templates/list'),
    ])
      .then(([sRes, pRes, tRes]) => {
        setServers(sRes.servers);
        setPanels(pRes.panels);
        setTemplates(tRes.templates);
        setKb(tRes.knowledgeBase);
        if (sRes.servers[0]) setCreateForm((f) => ({ ...f, guildId: f.guildId || sRes.servers[0]!.id }));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId).catch((e: Error) => notify(e.message, 'error'));
  }, [selectedId, refreshSignal, loadDetail, notify]);

  const handleCreate = async () => {
    if (!createForm.guildId || !createForm.title.trim()) {
      notify('Server ID and ticket title are required.', 'error');
      return;
    }
    try {
      const res = await apiRequest<{ ticket: TicketRecord }>('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({
          guildId: createForm.guildId,
          panelId: createForm.panelId || null,
          title: createForm.title.trim(),
          category: createForm.category,
          priority: createForm.isEmergency ? 'emergency' : createForm.priority,
          isEmergency: createForm.isEmergency,
          language: createForm.language,
          tags: createForm.tags.split(',').map((t) => t.trim()).filter(Boolean),
          initialMessage: createForm.initialMessage.trim() || undefined,
          formResponses: createForm.formResponses,
        }),
      });
      notify(`Ticket #${res.ticket.ticketNumber} created.`, 'success');
      setShowCreate(false);
      setCreateStep(1);
      setCreateForm((f) => ({ ...f, title: '', initialMessage: '', tags: '', isEmergency: false, formResponses: {} }));
      await loadTickets();
      setSelectedId(res.ticket.id);
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const runAction = async (action: string, extra: Record<string, unknown> = {}) => {
    if (!activeTicket) return;
    try {
      await apiRequest(`/api/tickets/${activeTicket.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, ...extra }),
      });
      notify(`Action "${action}" applied.`, 'success');
      await Promise.all([loadDetail(activeTicket.id), loadTickets()]);
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const sendMessage = async (authorRole?: 'ai') => {
    if (!activeTicket || !replyText.trim()) return;
    try {
      await apiRequest(`/api/tickets/${activeTicket.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: replyText.trim(), isPrivateNote: authorRole === 'ai' ? false : isPrivateNote, authorRole }),
      });
      setReplyText('');
      setIsPrivateNote(false);
      await loadDetail(activeTicket.id);
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const patchMessage = async (msgId: string, body: Record<string, unknown>) => {
    if (!activeTicket) return;
    try {
      await apiRequest(`/api/tickets/${activeTicket.id}/messages/${msgId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setEditingMsgId(null);
      await loadDetail(activeTicket.id);
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const runAiAssist = async (mode: 'reply' | 'summary' | 'triage') => {
    if (!activeTicket) return;
    setAiLoading(true);
    try {
      const data = await apiRequest<{
        result: { suggestedReply?: string; summary?: string; sentiment?: string; recommendedPriority?: string; recommendedCategory?: string };
      }>('/api/ai/ticket-assist', {
        method: 'POST',
        body: JSON.stringify({ ticketId: activeTicket.id, mode, language: activeTicket.language }),
      });
      setAiDraft(data.result);
      notify(`AI ${mode} generated.`, 'success');
      await loadDetail(activeTicket.id);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const selectedPanel = panels.find((p) => p.id === createForm.panelId);
  const canUseAi = Boolean(session.entitlements.features['aiAssistant']);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Support Tickets
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Queue: {queueCount} open · Est. wait: {estimatedWait}m · Total shown: {tickets.length}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/api/tickets/export/csv"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Ticket
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by #number, title, tag, or creator..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1528] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1528] text-xs font-medium text-slate-800 dark:text-slate-200"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="pending">Pending</option>
          <option value="claimed">Claimed</option>
          <option value="escalated">Escalated</option>
          <option value="closed">Closed</option>
          <option value="merged">Merged</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1528] text-xs font-medium text-slate-800 dark:text-slate-200"
        >
          <option value="all">All Priorities</option>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
          <option value="emergency">Emergency</option>
        </select>
        <button
          type="button"
          onClick={() => setBookmarkedOnly((b) => !b)}
          className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            bookmarkedOnly
              ? 'border-indigo-500 bg-indigo-600/10 text-indigo-700 dark:text-indigo-300'
              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" /> Bookmarked
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Ticket Queue List */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] overflow-hidden flex flex-col max-h-[760px]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
            Ticket Queue
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 overflow-y-auto flex-1">
            {tickets.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No tickets match your current filters. Create a ticket to start testing routing, forms, and AI copilot.
              </div>
            ) : (
              tickets.map((t) => {
                const selected = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-indigo-600/10 dark:bg-indigo-500/15'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        #{t.ticketNumber} · {t.category}
                        {t.isVipCustomer ? ' · VIP' : ''}
                      </span>
                      <span className={STATUS_STYLE[t.status] || 'text-slate-500'}>{t.status}</span>
                    </div>
                    <div className="mt-1 font-semibold text-sm text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                      {t.isEmergency && <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                      {t.locked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                      <span className="truncate">{t.title}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{t.creatorName}</span>
                      <span className={`font-mono ${PRIORITY_STYLE[t.priority] || ''}`}>{t.priority}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Ticket Workspace */}
        <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] flex flex-col min-h-[600px] max-h-[760px]">
          {!activeTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
              <MessageSquare className="w-8 h-8 text-slate-400 mb-3" />
              <div className="font-display font-semibold text-slate-900 dark:text-white">
                Select a ticket from the queue
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                View message history, private staff notes, AI suggested replies, transcripts, and full lifecycle controls.
              </p>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      #{activeTicket.ticketNumber} · {activeTicket.category} · <span className={STATUS_STYLE[activeTicket.status]}>{activeTicket.status}</span> · <span className={PRIORITY_STYLE[activeTicket.priority]}>{activeTicket.priority}</span>
                      {activeTicket.isDuplicateOf ? ' · Possible Duplicate' : ''}
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                      {activeTicket.title}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => runAction(activeTicket.claimedById ? 'unclaim' : 'claim')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      {activeTicket.claimedById ? 'Unclaim' : 'Claim'}
                    </button>
                    <button
                      type="button"
                      onClick={() => runAction(activeTicket.locked ? 'unlock' : 'lock')}
                      className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title={activeTicket.locked ? 'Unlock' : 'Lock'}
                    >
                      {activeTicket.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => runAction('bookmark')}
                      className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Bookmark"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => runAction('watch')}
                      className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Watch Ticket"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={`/api/tickets/${activeTicket.id}/transcript`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Preview / Print PDF Transcript"
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={`/api/tickets/${activeTicket.id}/transcript?download=1`}
                      className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Download HTML Transcript"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => runAction(activeTicket.status === 'closed' ? 'reopen' : 'close')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap ${
                        activeTicket.status === 'closed'
                          ? 'bg-emerald-600 hover:bg-emerald-500'
                          : 'bg-rose-600 hover:bg-rose-500'
                      }`}
                    >
                      {activeTicket.status === 'closed' ? 'Reopen' : 'Close'}
                    </button>
                  </div>
                </div>

                {/* Workspace tabs */}
                <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 -mb-4">
                  {[
                    { id: 'thread', label: 'Conversation', icon: MessageSquare },
                    { id: 'controls', label: 'Controls & Rating', icon: Shield },
                    { id: 'timeline', label: 'Timeline', icon: History },
                    { id: 'customer', label: 'Customer History', icon: User },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = rightTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRightTab(tab.id as typeof rightTab)}
                        className={`pb-2.5 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                            : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" /> {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tab Content */}
              {rightTab === 'thread' && (
                <>
                  {/* AI Copilot Strip */}
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A1020] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                      <span>Tixora AI Copilot</span>
                      {!canUseAi && (
                        <button
                          type="button"
                          onClick={() => onNavigate('subscription')}
                          className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          · Upgrade to unlock
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={aiLoading || !canUseAi}
                        onClick={() => runAiAssist('reply')}
                        className="px-2.5 py-1 rounded-md border border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 text-[11px] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        Draft Reply
                      </button>
                      <button
                        type="button"
                        disabled={aiLoading || !canUseAi}
                        onClick={() => runAiAssist('summary')}
                        className="px-2.5 py-1 rounded-md border border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 text-[11px] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        Summarize
                      </button>
                      <button
                        type="button"
                        disabled={aiLoading || !canUseAi}
                        onClick={() => runAiAssist('triage')}
                        className="px-2.5 py-1 rounded-md border border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 text-[11px] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        Triage & Sentiment
                      </button>
                    </div>
                  </div>

                  {/* AI Output Panel */}
                  {(aiDraft || activeTicket.aiSummary || activeTicket.aiSuggestedReply) && (
                    <div className="px-4 py-3 border-b border-purple-500/20 bg-purple-500/5 text-xs space-y-2">
                      {(aiDraft?.summary || activeTicket.aiSummary) && (
                        <div className="text-slate-700 dark:text-slate-200">
                          <span className="font-semibold text-purple-600 dark:text-purple-300">Summary: </span>
                          {aiDraft?.summary || activeTicket.aiSummary}
                        </div>
                      )}
                      {aiDraft?.sentiment && (
                        <div className="font-mono text-slate-600 dark:text-slate-300">
                          Sentiment: {aiDraft.sentiment} · Priority: {aiDraft.recommendedPriority} · Category: {aiDraft.recommendedCategory}
                        </div>
                      )}
                      {(aiDraft?.suggestedReply || activeTicket.aiSuggestedReply) && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                          <p className="text-slate-700 dark:text-slate-200 line-clamp-2 flex-1">
                            <span className="font-semibold text-purple-600 dark:text-purple-300">Suggested: </span>
                            {aiDraft?.suggestedReply || activeTicket.aiSuggestedReply}
                          </p>
                          <button
                            type="button"
                            onClick={() => setReplyText(aiDraft?.suggestedReply || activeTicket.aiSuggestedReply || '')}
                            className="px-2.5 py-1 rounded-md bg-purple-600 hover:bg-purple-500 text-white font-semibold whitespace-nowrap cursor-pointer shrink-0"
                          >
                            Insert Reply
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {Object.keys(activeTicket.formResponses).length > 0 && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090F20] p-3 text-xs space-y-1">
                        <div className="font-semibold text-slate-700 dark:text-slate-200">Submitted Form Responses</div>
                        {Object.entries(activeTicket.formResponses).map(([k, v]) => (
                          <div key={k} className="text-slate-600 dark:text-slate-400">
                            <span className="font-medium text-slate-800 dark:text-slate-200">{k}:</span> {v}
                          </div>
                        ))}
                      </div>
                    )}

                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg border p-3 text-sm ${
                          m.isPrivateNote
                            ? 'border-amber-500/40 bg-amber-500/5'
                            : m.authorRole === 'ai'
                            ? 'border-purple-500/35 bg-purple-500/5'
                            : m.authorRole === 'staff'
                            ? 'border-indigo-500/30 bg-indigo-500/5'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090F20]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {m.authorName} · {m.authorRole}
                            {m.isPrivateNote ? ' · Private Note' : ''}
                            {m.isPinned ? ' · Pinned' : ''}
                            {m.editedHistory.length ? ` · Edited ${m.editedHistory.length}x` : ''}
                          </span>
                          {!m.deleted && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => patchMessage(m.id, { isPinned: !m.isPinned })}
                                className="hover:text-indigo-500 cursor-pointer"
                                title="Pin message"
                              >
                                <Pin className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(m.id);
                                  setEditingMsgText(m.content);
                                }}
                                className="hover:text-indigo-500 cursor-pointer"
                                title="Edit message"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => patchMessage(m.id, { deleted: true })}
                                className="hover:text-rose-500 cursor-pointer"
                                title="Delete message"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                        {m.deleted ? (
                          <div className="italic text-xs text-slate-400">[Message deleted — preserved in audit history]</div>
                        ) : editingMsgId === m.id ? (
                          <div className="space-y-2 mt-1">
                            <textarea
                              value={editingMsgText}
                              onChange={(e) => setEditingMsgText(e.target.value)}
                              rows={2}
                              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1528] text-xs"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => patchMessage(m.id, { content: editingMsgText })}
                                className="px-2.5 py-1 rounded-md bg-indigo-600 text-white text-xs cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                            {m.content}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Composer */}
                  <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    {(templates.length > 0 || kb.length > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {templates.slice(0, 4).map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => setReplyText((r) => (r ? `${r}\n${tpl.content}` : tpl.content))}
                            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {tpl.shortcut || tpl.name}
                          </button>
                        ))}
                        {kb.slice(0, 3).map((entry) => (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => setReplyText((r) => (r ? `${r}\n${entry.answer}` : entry.answer))}
                            className="px-2 py-1 rounded-md border border-blue-500/30 text-[11px] text-blue-600 dark:text-blue-300 hover:bg-blue-500/10 cursor-pointer"
                          >
                            KB: {entry.title}
                          </button>
                        ))}
                      </div>
                    )}
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      rows={2}
                      placeholder={isPrivateNote ? 'Write an internal staff-only note...' : 'Write a reply to this ticket...'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPrivateNote}
                          onChange={(e) => setIsPrivateNote(e.target.checked)}
                          className="rounded border-slate-400"
                        />
                        Private Staff Note
                      </label>
                      <div className="flex items-center gap-2">
                        {canUseAi && (
                          <button
                            type="button"
                            onClick={() => sendMessage('ai')}
                            disabled={!replyText.trim()}
                            className="px-3 py-1.5 rounded-lg border border-purple-500/40 text-purple-700 dark:text-purple-300 text-xs font-medium disabled:opacity-40 cursor-pointer"
                          >
                            Send as AI
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => sendMessage()}
                          disabled={!replyText.trim()}
                          className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> {isPrivateNote ? 'Save Note' : 'Send Reply'}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {rightTab === 'controls' && (
                <div className="flex-1 overflow-y-auto p-5 space-y-6 text-sm">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                      <div className="font-semibold text-slate-900 dark:text-white text-xs">Priority & Escalation</div>
                      <select
                        value={activeTicket.priority}
                        onChange={(e) => runAction('priority', { value: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-xs"
                      >
                        <option value="low">Low</option>
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                        <option value="emergency">Emergency</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => runAction('escalate', { value: 'Senior Management' })}
                        className="w-full px-3 py-2 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium cursor-pointer"
                      >
                        Escalate to Senior Management
                      </button>
                      <button
                        type="button"
                        onClick={() => runAction('follow_up')}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                      >
                        Send Automated Follow-Up Check-in
                      </button>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                      <div className="font-semibold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5" /> Tags
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs font-mono">
                        {activeTicket.tags.length === 0 ? (
                          <span className="text-slate-400">No tags yet</span>
                        ) : (
                          activeTicket.tags.map((tag) => (
                            <span key={tag} className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300">
                              #{tag}
                              <button type="button" onClick={() => runAction('remove_tag', { value: tag })} className="hover:text-rose-500 cursor-pointer">
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                      <div className="flex gap-2">
                        <input
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          placeholder="Add tag (e.g. billing)"
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (tagInput.trim()) {
                              runAction('add_tag', { value: tagInput.trim() });
                              setTagInput('');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                      <div className="font-semibold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" /> Scheduled Close & Transcript
                      </div>
                      <input
                        type="datetime-local"
                        value={scheduleDate}
                        onChange={(e) => setScheduleDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => runAction('schedule_close', { value: scheduleDate || undefined })}
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                        >
                          Schedule Close
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction('archive_transcript')}
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" /> {activeTicket.transcriptArchived ? 'Archived' : 'Archive'}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                      <div className="font-semibold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                        <GitMerge className="w-3.5 h-3.5" /> Merge & Split
                      </div>
                      <select
                        value={mergeTargetId}
                        onChange={(e) => setMergeTargetId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-xs"
                      >
                        <option value="">Select target ticket to merge into...</option>
                        {tickets.filter((t) => t.id !== activeTicket.id && t.status !== 'merged').map((t) => (
                          <option key={t.id} value={t.id}>#{t.ticketNumber} — {t.title}</option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={!mergeTargetId}
                          onClick={() => runAction('merge', { targetTicketId: mergeTargetId })}
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 cursor-pointer"
                        >
                          Merge Ticket
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction('split')}
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Split className="w-3.5 h-3.5" /> Split Copy
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Customer Satisfaction Rating */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div className="font-semibold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-amber-500" /> Customer Satisfaction Rating
                    </div>
                    {activeTicket.rating && (
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Current rating: {activeTicket.rating}/5 {activeTicket.feedback ? `— "${activeTicket.feedback}"` : ''}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setRatingVal(n)}
                            className={`w-8 h-8 rounded-lg border text-xs font-mono cursor-pointer ${
                              n <= ratingVal
                                ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                                : 'border-slate-300 dark:border-slate-700 text-slate-400'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <input
                        value={feedbackVal}
                        onChange={(e) => setFeedbackVal(e.target.value)}
                        placeholder="Optional customer feedback..."
                        className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => runAction('rate', { rating: ratingVal, feedback: feedbackVal })}
                        className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Submit Rating
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {rightTab === 'timeline' && (
                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                  {activeTicket.timeline.map((ev) => (
                    <div key={ev.id} className="border-b border-slate-200 dark:border-slate-800/80 pb-3 flex items-start justify-between gap-4 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{ev.detail}</div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">{ev.actorName} · {ev.action}</div>
                      </div>
                      <span className="font-mono tabular-nums text-slate-400 shrink-0">
                        {ev.timestamp.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {rightTab === 'customer' && (
                <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white text-sm">{activeTicket.creatorName}</div>
                    <div className="font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      ID: {activeTicket.creatorId} · VIP: {activeTicket.isVipCustomer ? 'Yes' : 'No'} · Access Logs: {activeTicket.accessHistory.length}
                    </div>
                  </div>
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                    <div className="font-semibold text-slate-700 dark:text-slate-200 mb-2">Previous Tickets by Customer</div>
                    {customerHistory.length === 0 ? (
                      <p className="text-slate-500">No prior tickets recorded for this user.</p>
                    ) : (
                      <div className="space-y-2">
                        {customerHistory.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => setSelectedId(h.id)}
                            className="w-full text-left flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 cursor-pointer"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              #{h.ticketNumber} {h.title}
                            </span>
                            <span className="font-mono text-slate-500">
                              {h.status}{h.rating ? ` · ${h.rating}/5` : ''}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Multi-Step Create Ticket Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Open New Ticket</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Step {createStep} of 2 · Duplicate detection & smart routing active</p>
              </div>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {createStep === 1 ? (
              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Discord Server ID</label>
                  {servers.length > 0 ? (
                    <select
                      value={createForm.guildId}
                      onChange={(e) => setCreateForm((f) => ({ ...f, guildId: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                    >
                      {servers.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={createForm.guildId}
                      onChange={(e) => setCreateForm((f) => ({ ...f, guildId: e.target.value }))}
                      placeholder="17-20 digit server snowflake ID"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm font-mono"
                    />
                  )}
                </div>
                {panels.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Ticket Panel (Optional)</label>
                    <select
                      value={createForm.panelId}
                      onChange={(e) => {
                        const p = panels.find((x) => x.id === e.target.value);
                        setCreateForm((f) => ({ ...f, panelId: e.target.value, category: p?.categoryName || f.category }));
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                    >
                      <option value="">General Ticket (No Panel)</option>
                      {panels.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.categoryName})</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Subject</label>
                  <input
                    value={createForm.title}
                    onChange={(e) => setCreateForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Brief description of the issue"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Category</label>
                    <input
                      value={createForm.category}
                      onChange={(e) => setCreateForm((f) => ({ ...f, category: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Priority</label>
                    <select
                      value={createForm.priority}
                      onChange={(e) => setCreateForm((f) => ({ ...f, priority: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createForm.isEmergency}
                      onChange={(e) => setCreateForm((f) => ({ ...f, isEmergency: e.target.checked }))}
                    />
                    Emergency Priority Ticket
                  </label>
                  <select
                    value={createForm.language}
                    onChange={(e) => setCreateForm((f) => ({ ...f, language: e.target.value as 'en' | 'ar' }))}
                    className="px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-xs"
                  >
                    <option value="en">English</option>
                    <option value="ar">Arabic</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                {selectedPanel?.formFields?.map((field) => (
                  <div key={field.id}>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {field.label}{field.required ? ' *' : ''}
                    </label>
                    {field.type === 'dropdown' && field.options?.length ? (
                      <select
                        value={createForm.formResponses[field.label] || ''}
                        onChange={(e) => setCreateForm((f) => ({ ...f, formResponses: { ...f.formResponses, [field.label]: e.target.value } }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                      >
                        <option value="">Select...</option>
                        {field.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    ) : (
                      <input
                        value={createForm.formResponses[field.label] || ''}
                        onChange={(e) => setCreateForm((f) => ({ ...f, formResponses: { ...f.formResponses, [field.label]: e.target.value } }))}
                        placeholder={field.placeholder}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                      />
                    )}
                  </div>
                ))}
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Tags (comma-separated)</label>
                  <input
                    value={createForm.tags}
                    onChange={(e) => setCreateForm((f) => ({ ...f, tags: e.target.value }))}
                    placeholder="billing, discord, urgent"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Initial Message</label>
                  <textarea
                    value={createForm.initialMessage}
                    onChange={(e) => setCreateForm((f) => ({ ...f, initialMessage: e.target.value }))}
                    rows={3}
                    placeholder="Provide details so Tixora AI and staff can help faster..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090F20] text-sm"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              {createStep === 2 ? (
                <button
                  type="button"
                  onClick={() => setCreateStep(1)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  Back
                </button>
              ) : (
                <span />
              )}
              {createStep === 1 ? (
                <button
                  type="button"
                  onClick={() => setCreateStep(2)}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Next Step
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCreate}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Create Ticket
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
