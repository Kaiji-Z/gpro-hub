import { BookOpen, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AskAgentCard } from '../components/AskAgentCard';
import type { ApiClient, NotebookItem, NotebookSource } from '../lib/api';
import { openExternal } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface NotebookViewProps {
  api: ApiClient;
  mode: 'demo' | 'live';
  lang: Lang;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

export function NotebookView({ api, mode, lang, onNotify }: NotebookViewProps) {
  const [notebooks, setNotebooks] = useState<NotebookItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [sources, setSources] = useState<NotebookSource[]>([]);
  const [loadError, setLoadError] = useState('');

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
  const targetId = activeNb?.id ?? '<notebookId>';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'notebookTitle')}</h1>
          <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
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
            Gemini Notebook
          </button>
        </div>
      )}

      {/* Read-only Notebooks + Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 surface-panel p-4 space-y-1">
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

      <AskAgentCard
        lang={lang}
        onNotify={onNotify}
        commands={[
          {
            label: lang === 'zh' ? '新建知识库' : 'Create a Gemini Notebook',
            cli: 'gpro-hub notebook create --title "Research Brief" --dry-run',
            mcp: 'gpro_notebook_create',
          },
          {
            label: lang === 'zh' ? '收录网页或 YouTube 链接' : 'Add web or YouTube URL source',
            cli: `gpro-hub notebook add-url ${targetId} "https://example.com/article" --dry-run`,
            mcp: 'gpro_notebook_add_url',
          },
          {
            label: lang === 'zh' ? '收录文字或 Markdown 笔记' : 'Add text or Markdown notes',
            cli: `gpro-hub notebook add-text ${targetId} --title "Notes" --content "<markdown>" --dry-run`,
            mcp: 'gpro_notebook_add_text',
          },
        ]}
      />
    </div>
  );
}
