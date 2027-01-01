import { useEffect, useState, type FormEvent } from 'react';
import { UploadCloud, Copy, Check, Trash2, Send } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../Toast.tsx';
import type { EmojiItem } from '../../types/index.ts';

const CATEGORIES = ['All', 'Currency', 'Economy', 'Tickets', 'Success', 'Error', 'Warning', 'Information', 'Premium', 'Bots', 'Administration', 'Notifications', 'Custom'];

export function EmojisView() {
  const { notify } = useToast();
  const [emojis, setEmojis] = useState<EmojiItem[]>([]);
  const [ownedCount, setOwnedCount] = useState(0);
  const [maxCustom, setMaxCustom] = useState(5);
  const [catFilter, setCatFilter] = useState('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [targetType, setTargetType] = useState<'application' | 'guild'>('application');
  const [guildId, setGuildId] = useState('');
  const [pushingAll, setPushingAll] = useState(false);

  const [servers, setServers] = useState<Array<{ id: string; name: string }>>([]);

  // Custom upload form
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Custom');
  const [usageSlot, setUsageSlot] = useState('');
  const [uploading, setUploading] = useState(false);

  const load = () => {
    apiRequest<{ emojis: EmojiItem[]; ownedCount: number; maxCustomEmojis: number }>('/api/emojis')
      .then((d) => {
        setEmojis(d.emojis);
        setOwnedCount(d.ownedCount);
        setMaxCustom(d.maxCustomEmojis);
      })
      .catch((err) => notify(err.message, 'error'));
    apiRequest<{ servers: Array<{ id: string; name: string }> }>('/api/user/servers').then((d) => {
      setServers(d.servers);
      if (d.servers[0] && !guildId) setGuildId(d.servers[0].id);
    }).catch(() => undefined);
  };

  useEffect(() => {
    load();
  }, []);

  const handleUploadFile = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !name.trim()) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('name', name);
      fd.append('category', category);
      if (usageSlot) fd.append('usageSlot', usageSlot);
      await apiRequest('/api/emojis/upload', { method: 'POST', body: fd });
      notify('Custom emoji saved to Tixora Storage!', 'success');
      setFile(null);
      setName('');
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handlePushOne = async (emoji: EmojiItem) => {
    try {
      const res = await apiRequest<{ syntax: string }>(`/api/emojis/${emoji.id}/upload-discord`, {
        method: 'POST',
        body: JSON.stringify({ targetType, guildId: targetType === 'guild' ? guildId : undefined }),
      });
      notify(`Uploaded to Discord! Syntax: ${res.syntax}`, 'success');
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Discord upload failed.', 'error');
    }
  };

  const handlePushPack = async () => {
    setPushingAll(true);
    try {
      const res = await apiRequest<{ uploadedCount: number; failedCount: number }>('/api/emojis/upload-pack', {
        method: 'POST',
        body: JSON.stringify({ targetType, guildId: targetType === 'guild' ? guildId : undefined }),
      });
      notify(`Pack upload complete: ${res.uploadedCount} uploaded, ${res.failedCount} failed.`, res.failedCount > 0 ? 'warning' : 'success');
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Pack upload failed.', 'error');
    } finally {
      setPushingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/emojis/${id}`, { method: 'DELETE' });
      notify('Emoji deleted.', 'success');
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const copySyntax = async (e: EmojiItem) => {
    const val = e.discordSyntax || e.fallbackUnicode;
    await navigator.clipboard.writeText(val).catch(() => undefined);
    setCopiedId(e.id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const filtered = catFilter === 'All' ? emojis : emojis.filter((e) => e.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Tixora Emoji Manager</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {ownedCount} / {maxCustom} custom slots used · 16 built-in Tixora PNG emojis ready to push to Discord bot replies
          </p>
        </div>
      </div>

      {/* One-Click Push to Discord Bot / Server */}
      <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
            Push Custom Emojis to Discord API (Used Automatically in Bot Replies)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Upload all 16 generated Tixora emojis directly to your Bot&apos;s Application Emoji Library or a Discord Server. Once uploaded, <span className="font-mono">/daily</span>, <span className="font-mono">/balance</span>, <span className="font-mono">/transfer</span>, <span className="font-mono">/profile</span>, and tickets automatically use real <span className="font-mono">&lt;:name:id&gt;</span> emojis.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="text-xs space-y-1">
            <span className="text-slate-500">Destination (via Tixora Main Bot)</span>
            <select
              value={targetType}
              onChange={(e) => setTargetType(e.target.value as 'application' | 'guild')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#060A16] px-3 py-2 text-sm"
            >
              <option value="application">Main Bot Application Emojis (Global)</option>
              <option value="guild">Specific Discord Server (Guild)</option>
            </select>
          </label>
          {targetType === 'guild' ? (
            <label className="text-xs space-y-1">
              <span className="text-slate-500">Server (Guild ID)</span>
              <select
                value={guildId}
                onChange={(e) => setGuildId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#060A16] px-3 py-2 text-sm"
              >
                <option value="">Select Server...</option>
                {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400 pb-2">
              Uses <span className="font-mono">MAIN_BOT_TOKEN</span> directly across all servers.
            </div>
          )}
          <button
            type="button"
            disabled={pushingAll}
            onClick={handlePushPack}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold px-4 py-2.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> {pushingAll ? 'Uploading 16 Emojis...' : 'Upload All 16 to Main Bot'}
          </button>
        </div>
      </div>

      {/* Upload New Custom Emoji */}
      <form onSubmit={handleUploadFile} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <label className="text-xs space-y-1">
          <span className="text-slate-500">Image (PNG/GIF/JPEG/WEBP, max 256KB)</span>
          <input
            type="file"
            accept="image/png,image/gif,image/jpeg,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="w-full text-xs"
          />
        </label>
        <label className="text-xs space-y-1">
          <span className="text-slate-500">Emoji Name</span>
          <input
            required
            placeholder="my_custom_icon"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm font-mono"
          />
        </label>
        <label className="text-xs space-y-1">
          <span className="text-slate-500">Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm">
            {CATEGORIES.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-xs space-y-1">
          <span className="text-slate-500">Bot Reply Slot (optional)</span>
          <input
            placeholder="coin, daily, ticket..."
            value={usageSlot}
            onChange={(e) => setUsageSlot(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060A16] px-3 py-2 text-sm font-mono"
          />
        </label>
        <button
          type="submit"
          disabled={uploading || !file}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold px-4 py-2.5 disabled:opacity-50 cursor-pointer"
        >
          <UploadCloud className="w-4 h-4" /> {uploading ? 'Uploading...' : 'Add to Library'}
        </button>
      </form>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCatFilter(c)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              catFilter === c
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-200/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Emoji Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filtered.map((em) => (
          <div key={em.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1528] p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#060A16] p-1.5 shrink-0 flex items-center justify-center">
                <img src={em.imageUrl} alt={em.name} referrerPolicy="no-referrer" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white truncate">:{em.name}:</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {em.category} · {em.animated ? 'Animated' : 'Static'}
                </div>
              </div>
            </div>

            <div className="text-[11px] space-y-0.5">
              <div className={
                em.uploadStatus === 'Successfully Uploaded to Discord'
                  ? 'text-emerald-500 font-medium'
                  : em.uploadStatus === 'Failed'
                  ? 'text-rose-500 font-medium'
                  : 'text-slate-500 dark:text-slate-400'
              }>
                {em.uploadStatus}
              </div>
              {em.discordSyntax && (
                <div className="font-mono text-indigo-500 truncate">{em.discordSyntax}</div>
              )}
              {em.lastUploadError && (
                <div className="text-rose-400 truncate" title={em.lastUploadError}>{em.lastUploadError}</div>
              )}
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => handlePushOne(em)}
                className="flex-1 py-1.5 rounded-md bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-600/25 text-xs font-medium cursor-pointer"
              >
                Push to Discord
              </button>
              <button
                type="button"
                onClick={() => copySyntax(em)}
                className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-indigo-500 cursor-pointer"
                title="Copy Discord syntax"
              >
                {copiedId === em.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              {!em.isBuiltIn && (
                <button
                  type="button"
                  onClick={() => handleDelete(em.id)}
                  className="p-1.5 rounded-md text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  title="Delete emoji"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
