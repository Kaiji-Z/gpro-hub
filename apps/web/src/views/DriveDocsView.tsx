import { FileText, Folder, FolderPlus, HardDrive } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatBytes, type ApiClient, type DriveFile, type DriveQuota } from '../lib/api';
import { t, type Lang, type PageId } from '../lib/i18n';

interface DriveDocsViewProps {
  api: ApiClient;
  mode: 'demo' | 'live';
  lang: Lang;
  onNavigate: (page: PageId) => void;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

const FOLDERS = [
  { key: '00_Inbox', zh: '收件箱', en: 'Inbox' },
  { key: '01_DeepResearch', zh: '深度调研', en: 'Deep Research' },
  { key: '02_Flow_Media', zh: '创意素材', en: 'Flow Media' },
  { key: '03_Archives', zh: '历史归档', en: 'Archives' },
];

export function DriveDocsView({ api, mode, lang, onNavigate, onNotify }: DriveDocsViewProps) {
  const [quota, setQuota] = useState<DriveQuota | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [activeFolder, setActiveFolder] = useState<string>('ALL');
  const [docPreview, setDocPreview] = useState<{
    id: string;
    title: string;
    markdown: string;
    wordCount: number;
  } | null>(null);
  const [initializing, setInitializing] = useState(false);

  const load = async () => {
    try {
      const [q, f] = await Promise.all([api.getDriveQuota(), api.getDriveFiles()]);
      setQuota(q);
      setFiles(f.files);
      const firstDoc = f.files.find((item) => item.mimeType === 'application/vnd.google-apps.document');
      if (firstDoc && !docPreview) {
        const d = await api.readDoc(firstDoc.id);
        setDocPreview({ id: d.documentId, title: d.title, markdown: d.markdown, wordCount: d.wordCount });
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  useEffect(() => {
    void load();
  }, [mode]);

  const filtered =
    activeFolder === 'ALL'
      ? files
      : files.filter((f) => f.folderLabel === activeFolder);

  const drivePct = quota && quota.limitBytes > 0 ? (quota.usageInDriveBytes / quota.limitBytes) * 100 : 0;
  const photosPct = quota && quota.limitBytes > 0 ? (quota.usageInPhotosBytes / quota.limitBytes) * 100 : 0;
  const gmailPct = quota && quota.limitBytes > 0 ? (quota.usageInGmailBytes / quota.limitBytes) * 100 : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'driveTitle')}</h1>
        <p className="text-[14px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'driveSubtitle')}
        </p>
      </div>

      {/* 5 TB Storage Bar */}
      <section className="surface-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-[11px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--svc-drive-tint)', color: 'var(--svc-drive-ink)' }}
            >
              <HardDrive size={19} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                {quota?.planLabel ?? '5 TB Google One'}
              </div>
              <div className="text-[20px] font-semibold tabular-nums">
                {quota ? `${formatBytes(quota.usageBytes)} / ${formatBytes(quota.limitBytes)}` : '—'}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={initializing}
            onClick={async () => {
              setInitializing(true);
              try {
                const res = await api.initDriveFolders();
                onNotify(
                  lang === 'zh'
                    ? `标准目录已就绪（新建 ${res.created.length} 个，已有 ${res.existing.length} 个）`
                    : `Folders ready (${res.created.length} created, ${res.existing.length} existing)`
                );
              } catch (err) {
                onNotify(err instanceof Error ? err.message : String(err), 'error');
              } finally {
                setInitializing(false);
              }
            }}
            className="btn-primary"
          >
            <FolderPlus size={15} aria-hidden="true" />
            {t(lang, 'initFoldersBtn')}
          </button>
        </div>

        <div className="h-3 rounded-full overflow-hidden flex" style={{ backgroundColor: 'var(--bg-inset)' }}>
          <div style={{ width: `${drivePct}%`, backgroundColor: 'var(--svc-drive-ink)' }} />
          <div style={{ width: `${photosPct}%`, backgroundColor: 'var(--svc-mail-ink)' }} />
          <div style={{ width: `${gmailPct}%`, backgroundColor: 'var(--svc-flow-ink)' }} />
        </div>

        {quota && (
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: 'var(--svc-drive-ink)' }} />
              {lang === 'zh' ? '云盘文件' : 'Drive'} {formatBytes(quota.usageInDriveBytes)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: 'var(--svc-mail-ink)' }} />
              {lang === 'zh' ? '相册备份' : 'Photos'} {formatBytes(quota.usageInPhotosBytes)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: 'var(--svc-flow-ink)' }} />
              Gmail {formatBytes(quota.usageInGmailBytes)}
            </span>
          </div>
        )}
      </section>

      {/* 4 Standard Folder Filter Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setActiveFolder('ALL')}
          className="surface-interactive px-3.5 py-2.5 text-left cursor-pointer flex items-center gap-2"
          style={{
            backgroundColor: activeFolder === 'ALL' ? 'var(--svc-drive-tint)' : 'var(--bg-surface)',
            borderColor: activeFolder === 'ALL' ? 'var(--svc-drive-ink)' : 'var(--border-hairline)',
          }}
        >
          <Folder size={15} aria-hidden="true" style={{ color: 'var(--svc-drive-ink)' }} />
          <span className="text-[13px] font-medium truncate">{t(lang, 'allFiles')}</span>
        </button>

        {FOLDERS.map((folder) => {
          const active = activeFolder === folder.key;
          return (
            <button
              key={folder.key}
              type="button"
              onClick={() => setActiveFolder(folder.key)}
              className="surface-interactive px-3.5 py-2.5 text-left cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--svc-drive-tint)' : 'var(--bg-surface)',
                borderColor: active ? 'var(--svc-drive-ink)' : 'var(--border-hairline)',
              }}
            >
              <div className="text-[13px] font-semibold truncate">{lang === 'zh' ? folder.zh : folder.en}</div>
              <div className="text-[12px] truncate" style={{ color: 'var(--ink-muted)' }}>
                {folder.key}
              </div>
            </button>
          );
        })}
      </div>

      {/* File List + Inline Document Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 surface-panel p-4 divider-list">
          {filtered.length === 0 ? (
            <p className="text-[13px] p-3" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '此目录下暂无文件。' : 'No files in this folder yet.'}
            </p>
          ) : (
            filtered.map((file) => {
              const isDoc = file.mimeType === 'application/vnd.google-apps.document';
              const active = docPreview?.id === file.id;
              return (
                <div
                  key={file.id}
                  className="py-3 px-2 flex items-start justify-between gap-2.5 rounded-[8px]"
                  style={{ backgroundColor: active ? 'var(--bg-inset)' : 'transparent' }}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <FileText
                      size={16}
                      aria-hidden="true"
                      className="mt-0.5 shrink-0"
                      style={{ color: isDoc ? 'var(--svc-drive-ink)' : 'var(--ink-muted)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium truncate">{file.name}</div>
                      <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                        {file.folderLabel ?? 'Drive'}
                        {file.sizeBytes ? ` · ${formatBytes(file.sizeBytes)}` : ''}
                      </div>
                    </div>
                  </div>
                  {isDoc && (
                    <button
                      type="button"
                      onClick={async () => {
                        const d = await api.readDoc(file.id);
                        setDocPreview({ id: d.documentId, title: d.title, markdown: d.markdown, wordCount: d.wordCount });
                      }}
                      className="btn-quiet h-7 px-2 text-[12px] shrink-0"
                    >
                      {lang === 'zh' ? '阅读' : 'Read'}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 surface-panel p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 hairline-b pb-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold truncate">
                {docPreview?.title ?? t(lang, 'docReaderTitle')}
              </h2>
              {docPreview && (
                <div className="text-[12px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'zh' ? `约 ${docPreview.wordCount} 字` : `${docPreview.wordCount} words`}
                </div>
              )}
            </div>
            {docPreview && (
              <button type="button" onClick={() => onNavigate('workflows')} className="btn-secondary">
                {t(lang, 'sendToNotebook')}
              </button>
            )}
          </div>
          <pre
            className="whitespace-pre-wrap font-sans text-[14px] leading-relaxed m-0 overflow-auto max-h-[380px] max-w-[68ch]"
            style={{ color: 'var(--ink-primary)' }}
          >
            {docPreview?.markdown ??
              (lang === 'zh'
                ? '点击左侧任意 Google 文档的“阅读”按钮，即可在这里无干扰浏览正文。'
                : 'Select Read on any Google Doc to view its clean text here.')}
          </pre>
        </div>
      </div>
    </div>
  );
}
