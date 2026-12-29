import { BookOpen, ExternalLink, Link2, Plus, StickyNote } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ApiClient, NotebookItem, NotebookSource } from '../lib/api';
import { openExternal } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface NotebookViewProps {
  api: ApiClient;
  mode: 'demo' | 'live';
  lang: Lang;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

export function NotebookView({ api, mode, lang, onRefresh, onNotify }: NotebookViewProps) {
  const [notebooks, setNotebooks] = useState<NotebookItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [sources, setSources] = useState<NotebookSource[]>([]);
  const [loadError, setLoadError] = useState('');

  const [intakeMode, setIntakeMode] = useState<'url' | 'text'>('url');
  const [urlValue, setUrlValue] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [newNbTitle, setNewNbTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const loadNotebooks = async () => {
    setLoadError('');
    try {
      const res = await api.getNotebooks();
      setNotebooks(res.notebooks);
      const next = selectedId && res.notebooks.some((n) => n.id === selectedId)
        ? selectedId
        : res.notebooks[0]?.id ?? '';
      setSelectedId(next);
      if (next) {
        const s = await api.getNotebookSources(next);
        setSources(s.sources);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void loadNotebooks();
  }, [mode]);

  useEffect(() => {
    if (!selectedId) return;
    api
      .getNotebookSources(selectedId)
      .then((res) => setSources(res.sources))
      .catch(() => {});
  }, [selectedId]);

  const activeNb = notebooks.find((n) => n.id === selectedId);

  const handleIngest = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      if (intakeMode === 'url') {
        if (!urlValue.trim()) return;
        await api.addNotebookUrl(selectedId, urlValue.trim());
        setUrlValue('');
      } else {
        if (!noteTitle.trim() || !noteBody.trim()) return;
        await api.addNotebookText(selectedId, noteTitle.trim(), noteBody.trim());
        setNoteTitle('');
        setNoteBody('');
      }
      await loadNotebooks();
      await onRefresh();
      onNotify(lang === 'zh' ? '已收录进知识库' : 'Saved to Notebook');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'notebookTitle')}</h1>
          <p className="text-[14px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
            {t(lang, 'notebookSubtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void openExternal(activeNb?.chromeUrl ?? 'https://notebooklm.google.com/')}
          className="btn-secondary"
        >
          <ExternalLink size={14} aria-hidden="true" />
          {t(lang, 'openNotebookChrome')}
        </button>
      </div>

      {loadError && (
        <div
          className="surface-panel p-4 flex flex-wrap items-center justify-between gap-3 text-[13.5px]"
          style={{ borderColor: 'var(--svc-flow-ink)', color: 'var(--svc-flow-ink)' }}
        >
          <span>{loadError}</span>
          <button type="button" onClick={() => void openExternal('https://notebooklm.google.com/')} className="btn-secondary">
            <ExternalLink size={14} aria-hidden="true" />
            NotebookLM
          </button>
        </div>
      )}

      {/* Prominent Quick Intake Card */}
      <section className="surface-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-[10px]" style={{ backgroundColor: 'var(--bg-inset)' }}>
            <button
              type="button"
              onClick={() => setIntakeMode('url')}
              className="px-3 h-8 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: intakeMode === 'url' ? 'var(--bg-surface)' : 'transparent',
                color: intakeMode === 'url' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                boxShadow: intakeMode === 'url' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <Link2 size={14} aria-hidden="true" />
              {t(lang, 'intakeUrlTab')}
            </button>
            <button
              type="button"
              onClick={() => setIntakeMode('text')}
              className="px-3 h-8 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: intakeMode === 'text' ? 'var(--bg-surface)' : 'transparent',
                color: intakeMode === 'text' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                boxShadow: intakeMode === 'text' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <StickyNote size={14} aria-hidden="true" />
              {t(lang, 'intakeTextTab')}
            </button>
          </div>

          <select
            aria-label={lang === 'zh' ? '选择知识库' : 'Select notebook'}
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="field-input h-9 px-3 text-[13px] min-w-[200px]"
          >
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.title}
              </option>
            ))}
          </select>
        </div>

        {intakeMode === 'url' ? (
          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="nb-url" className="sr-only">
              URL
            </label>
            <input
              id="nb-url"
              type="url"
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleIngest()}
              placeholder={lang === 'zh' ? 'https://... 或 YouTube 视频链接' : 'https://... or YouTube link'}
              className="field-input flex-1 h-11 px-4"
            />
            <button
              type="button"
              disabled={busy || !selectedId || !urlValue.trim()}
              onClick={() => void handleIngest()}
              className="btn-primary h-11 px-5 shrink-0"
            >
              {t(lang, 'ingestBtn')}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder={lang === 'zh' ? '资料标题' : 'Source title'}
              className="field-input w-full h-10 px-3.5"
            />
            <textarea
              rows={3}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder={lang === 'zh' ? '粘贴想整理进播客的正文或 Markdown 笔记...' : 'Paste article text or Markdown notes...'}
              className="field-input w-full p-3.5 resize-none"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={busy || !selectedId || !noteTitle.trim() || !noteBody.trim()}
                onClick={() => void handleIngest()}
                className="btn-primary"
              >
                {t(lang, 'ingestBtn')}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Notebooks + Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 surface-panel p-4 space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={newNbTitle}
              onChange={(e) => setNewNbTitle(e.target.value)}
              placeholder={t(lang, 'newNotebookPlaceholder')}
              className="field-input flex-1 h-9 px-3 text-[13px]"
            />
            <button
              type="button"
              disabled={!newNbTitle.trim()}
              onClick={async () => {
                const nb = await api.createNotebook(newNbTitle.trim());
                setNewNbTitle('');
                setSelectedId(nb.id);
                await loadNotebooks();
                onNotify(lang === 'zh' ? `已新建知识库「${nb.title}」` : `Created "${nb.title}"`);
              }}
              className="btn-secondary h-9 px-2.5 shrink-0"
              aria-label={t(lang, 'createBtn')}
            >
              <Plus size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1">
            {notebooks.map((nb) => {
              const active = nb.id === selectedId;
              return (
                <button
                  key={nb.id}
                  type="button"
                  onClick={() => setSelectedId(nb.id)}
                  className="w-full p-3 rounded-[10px] text-left cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--svc-notebook-tint)' : 'transparent',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <BookOpen
                      size={15}
                      aria-hidden="true"
                      style={{ color: active ? 'var(--svc-notebook-ink)' : 'var(--ink-muted)' }}
                    />
                    <span className="text-[13.5px] font-semibold truncate">{nb.title}</span>
                  </div>
                  <div className="text-[12px] mt-1 tabular-nums pl-[23px]" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'zh' ? `${nb.sourceCount} 条素材` : `${nb.sourceCount} sources`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 surface-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 hairline-b">
            <h2 className="text-[15px] font-semibold">{activeNb?.title ?? (lang === 'zh' ? '素材列表' : 'Sources')}</h2>
            <span className="text-[12px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? `共 ${sources.length} 条` : `${sources.length} items`}
            </span>
          </div>
          <div className="divider-list">
            {sources.map((src) => (
              <div key={src.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-medium">{src.title}</div>
                  <div className="text-[12.5px] truncate mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                    {src.url ?? src.preview ?? ''}
                  </div>
                </div>
                <span
                  className="text-[12px] px-2.5 py-0.5 rounded-full font-medium shrink-0"
                  style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--ink-secondary)' }}
                >
                  {src.type === 'youtube'
                    ? 'YouTube'
                    : src.type === 'url'
                      ? lang === 'zh' ? '网页' : 'Web'
                      : src.type === 'drive_doc'
                        ? lang === 'zh' ? '文档' : 'Doc'
                        : lang === 'zh' ? '笔记' : 'Note'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
