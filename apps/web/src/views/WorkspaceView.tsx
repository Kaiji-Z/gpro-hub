import {
  BookOpen,
  Calendar,
  Check,
  ExternalLink,
  FileText,
  FolderPlus,
  HardDrive,
  Mail,
  Plus,
  Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatBytes,
  type ApiClient,
  type CalendarEvent,
  type DriveFile,
  type DriveQuota,
  type GmailSummary,
  type NotebookItem,
  type NotebookSource,
  type TaskItem,
} from '../lib/api';
import { openExternal } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface WorkspaceViewProps {
  api: ApiClient;
  mode: 'demo' | 'live';
  lang: Lang;
  onOpenEmail: (id: string) => void;
  onNotify: (msg: string, tone?: 'ok' | 'error') => void;
}

type WsTab = 'gmail' | 'calendar' | 'drive' | 'tasks' | 'notebook';

export function WorkspaceView({ api, mode, lang, onOpenEmail, onNotify }: WorkspaceViewProps) {
  const [tab, setTab] = useState<WsTab>('drive');
  const [emails, setEmails] = useState<GmailSummary[]>([]);
  const [emailQ, setEmailQ] = useState('in:inbox');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [quota, setQuota] = useState<DriveQuota | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [docPreview, setDocPreview] = useState<{ title: string; markdown: string } | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [newTask, setNewTask] = useState('');
  const [notebooks, setNotebooks] = useState<NotebookItem[]>([]);
  const [selectedNb, setSelectedNb] = useState<string>('');
  const [nbSources, setNbSources] = useState<NotebookSource[]>([]);
  const [nbError, setNbError] = useState<string>('');
  const [newNbTitle, setNewNbTitle] = useState('');
  const [ingestUrl, setIngestUrl] = useState('');
  const [ingestTextTitle, setIngestTextTitle] = useState('');
  const [ingestTextBody, setIngestTextBody] = useState('');

  const loadTab = async (target: WsTab) => {
    try {
      if (target === 'gmail') {
        const res = await api.getGmailMessages(emailQ);
        setEmails(res.messages);
      } else if (target === 'calendar') {
        const res = await api.getCalendarEvents();
        setEvents(res.events);
      } else if (target === 'drive') {
        const [q, f] = await Promise.all([api.getDriveQuota(), api.getDriveFiles()]);
        setQuota(q);
        setFiles(f.files);
      } else if (target === 'tasks') {
        const res = await api.getTasks();
        setTasks(res.tasks);
      } else if (target === 'notebook') {
        setNbError('');
        const res = await api.getNotebooks();
        setNotebooks(res.notebooks);
        const pick = selectedNb || res.notebooks[0]?.id || '';
        setSelectedNb(pick);
        if (pick) {
          const srcs = await api.getNotebookSources(pick);
          setNbSources(srcs.sources);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (target === 'notebook') setNbError(msg);
      else onNotify(msg, 'error');
    }
  };

  useEffect(() => {
    void loadTab(tab);
  }, [tab, mode]);

  useEffect(() => {
    if (tab === 'notebook' && selectedNb) {
      api
        .getNotebookSources(selectedNb)
        .then((res) => setNbSources(res.sources))
        .catch(() => {});
    }
  }, [selectedNb]);

  const tabs: Array<{ id: WsTab; label: string; icon: typeof Mail }> = [
    { id: 'gmail', label: 'Gmail', icon: Mail },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'drive', label: 'Drive (5TB)', icon: HardDrive },
    { id: 'tasks', label: 'Tasks', icon: Check },
    { id: 'notebook', label: 'Gemini Notebook', icon: BookOpen },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">{t(lang, 'wsTitle')}</h1>
        <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          {t(lang, 'wsDesc')}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 pb-1 hairline-b">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="h-8 px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--bg-card)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
              }}
            >
              <Icon size={13} />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Gmail Tab */}
      {tab === 'gmail' && (
        <div className="bento-card p-4 space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={emailQ}
              onChange={(e) => setEmailQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadTab('gmail')}
              className="surface-input flex-1 h-9 px-3 text-[12.5px]"
              placeholder="in:inbox / is:unread"
            />
            <button
              type="button"
              onClick={() => loadTab('gmail')}
              className="h-9 px-3 rounded-lg flex items-center gap-1.5 text-[12.5px] cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
            >
              <Search size={13} />
              Search
            </button>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {emails.map((mail) => (
              <button
                key={mail.id}
                type="button"
                onClick={() => onOpenEmail(mail.id)}
                className="w-full py-3 text-left flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className={`text-[13px] truncate ${mail.unread ? 'font-semibold' : ''}`}>
                    {mail.subject}
                  </div>
                  <div className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {mail.from} — {mail.snippet}
                  </div>
                </div>
                <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {new Date(mail.date).toLocaleDateString()}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Calendar Tab */}
      {tab === 'calendar' && (
        <div className="bento-card p-4 space-y-2">
          {events.map((evt) => (
            <div
              key={evt.id}
              className="p-3 rounded-lg flex items-start justify-between gap-3"
              style={{ backgroundColor: 'var(--bg-card-elevated)' }}
            >
              <div>
                <div className="text-[13px] font-medium">{evt.summary}</div>
                <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {new Date(evt.start).toLocaleString()} {evt.location ? `· ${evt.location}` : ''}
                </div>
                {evt.description && (
                  <p className="text-[12px] mt-1 mb-0" style={{ color: 'var(--text-secondary)' }}>
                    {evt.description}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Drive Tab */}
      {tab === 'drive' && (
        <div className="space-y-3.5">
          <div className="bento-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                {quota?.planLabel ?? 'Google Drive 5 TB'}
              </div>
              <div className="text-[20px] font-semibold tabular-nums mt-0.5">
                {quota ? `${formatBytes(quota.usageBytes)} / ${formatBytes(quota.limitBytes)}` : '—'}
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {['00_Inbox', '01_DeepResearch', '02_Flow_Media', '03_Archives'].map((f) => (
                  <span
                    key={f}
                    className="text-[11px] px-2 py-0.5 rounded-md font-mono"
                    style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                  >
                    gpro-hub/{f}
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await api.initDriveFolders();
                  onNotify(`Folders synced (created ${res.created.length}, existing ${res.existing.length})`);
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : String(err), 'error');
                }
              }}
              className="h-9 px-3.5 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
            >
              <FolderPlus size={14} />
              {lang === 'zh' ? '初始化标准目录' : 'Init Standard Folders'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <div className="bento-card p-4 space-y-2">
              {files.map((file) => (
                <div
                  key={file.id}
                  className="p-2.5 rounded-lg flex items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--bg-card-elevated)' }}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <FileText size={14} style={{ color: 'var(--accent-primary)' }} />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium truncate">{file.name}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {file.folderLabel ?? 'Drive'}
                        {file.sizeBytes ? ` · ${formatBytes(file.sizeBytes)}` : ''}
                      </div>
                    </div>
                  </div>
                  {file.mimeType === 'application/vnd.google-apps.document' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const doc = await api.readDoc(file.id);
                        setDocPreview({ title: doc.title, markdown: doc.markdown });
                      }}
                      className="text-[11px] px-2 py-1 rounded-md cursor-pointer shrink-0"
                      style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      Preview
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="bento-card p-4">
              <div className="text-[12px] font-semibold mb-2">
                {docPreview?.title ?? (lang === 'zh' ? 'Google Docs Markdown 预览' : 'Google Docs Markdown Preview')}
              </div>
              <pre
                className="text-[12px] whitespace-pre-wrap font-mono max-h-[300px] overflow-auto m-0 leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {docPreview?.markdown ??
                  (lang === 'zh'
                    ? '点击左侧 Google Doc 的 Preview 按钮以提取 Markdown。'
                    : 'Click Preview on any Google Doc to inspect extracted Markdown.')}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Tasks Tab */}
      {tab === 'tasks' && (
        <div className="bento-card p-4 space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && newTask.trim()) {
                  await api.createTask({ title: newTask.trim() });
                  setNewTask('');
                  await loadTab('tasks');
                }
              }}
              placeholder={t(lang, 'addTaskPlaceholder')}
              className="surface-input flex-1 h-9 px-3 text-[12.5px]"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newTask.trim()) return;
                await api.createTask({ title: newTask.trim() });
                setNewTask('');
                await loadTab('tasks');
              }}
              className="h-9 px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
            >
              <Plus size={13} />
              Add
            </button>
          </div>
          <div className="space-y-1.5">
            {tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={async () => {
                  await api.toggleTask(task.id, !task.completed, task.taskListId);
                  await loadTab('tasks');
                }}
                className="w-full p-2.5 rounded-lg flex items-center gap-2.5 text-left cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card-elevated)' }}
              >
                <span
                  className="w-4 h-4 rounded-[5px] flex items-center justify-center shrink-0"
                  style={{
                    border: '1px solid var(--border-strong)',
                    backgroundColor: task.completed ? 'var(--accent-emerald)' : 'transparent',
                  }}
                >
                  {task.completed && <Check size={11} color="#fff" />}
                </span>
                <span
                  className={`text-[13px] ${task.completed ? 'line-through opacity-55' : ''}`}
                >
                  {task.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Gemini Notebook Tab */}
      {tab === 'notebook' && (
        <div className="space-y-3.5">
          {nbError && (
            <div
              className="bento-card p-3.5 text-[12.5px] flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: 'var(--accent-amber)', color: 'var(--accent-amber)' }}
            >
              <span>{nbError}</span>
              <button
                type="button"
                onClick={() => openExternal('https://notebooklm.google.com/')}
                className="px-3 py-1 rounded-lg text-[12px] font-medium cursor-pointer flex items-center gap-1"
                style={{ backgroundColor: 'var(--accent-amber-soft)' }}
              >
                <ExternalLink size={12} />
                Open NotebookLM
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            <div className="bento-card p-4 space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newNbTitle}
                  onChange={(e) => setNewNbTitle(e.target.value)}
                  placeholder="New notebook title..."
                  className="surface-input flex-1 h-8 px-2.5 text-[12px]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newNbTitle.trim()) return;
                    const nb = await api.createNotebook(newNbTitle.trim());
                    setNewNbTitle('');
                    setSelectedNb(nb.id);
                    await loadTab('notebook');
                    onNotify(`Created notebook "${nb.title}"`);
                  }}
                  className="h-8 px-2.5 rounded-lg text-[12px] font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
                >
                  <Plus size={13} />
                </button>
              </div>
              <div className="space-y-1.5">
                {notebooks.map((nb) => (
                  <button
                    key={nb.id}
                    type="button"
                    onClick={() => setSelectedNb(nb.id)}
                    className="w-full p-2.5 rounded-lg text-left cursor-pointer"
                    style={{
                      backgroundColor: selectedNb === nb.id ? 'var(--accent-soft)' : 'var(--bg-card-elevated)',
                      border: selectedNb === nb.id ? '1px solid var(--accent-primary)' : '1px solid transparent',
                    }}
                  >
                    <div className="text-[12.5px] font-medium truncate">{nb.title}</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {nb.sourceCount} sources
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="bento-card p-4 lg:col-span-2 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[13.5px] font-semibold">
                  {notebooks.find((n) => n.id === selectedNb)?.title ?? 'Notebook Sources'}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    openExternal(
                      notebooks.find((n) => n.id === selectedNb)?.chromeUrl ?? 'https://notebooklm.google.com/'
                    )
                  }
                  className="h-7 px-2.5 rounded-lg text-[11.5px] flex items-center gap-1 cursor-pointer"
                  style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <ExternalLink size={11} />
                  Open in Chrome
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  value={ingestUrl}
                  onChange={(e) => setIngestUrl(e.target.value)}
                  placeholder="https://... or YouTube URL"
                  className="surface-input flex-1 h-8 px-3 text-[12px]"
                />
                <button
                  type="button"
                  disabled={!selectedNb || !ingestUrl.trim()}
                  onClick={async () => {
                    await api.addNotebookUrl(selectedNb, ingestUrl.trim());
                    setIngestUrl('');
                    const srcs = await api.getNotebookSources(selectedNb);
                    setNbSources(srcs.sources);
                    onNotify('Added URL source');
                  }}
                  className="h-8 px-3 rounded-lg text-[12px] font-medium cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
                >
                  Add URL
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={ingestTextTitle}
                  onChange={(e) => setIngestTextTitle(e.target.value)}
                  placeholder="Note title"
                  className="surface-input h-8 px-2.5 text-[12px]"
                />
                <input
                  type="text"
                  value={ingestTextBody}
                  onChange={(e) => setIngestTextBody(e.target.value)}
                  placeholder="Paste Markdown / research notes..."
                  className="surface-input h-8 px-2.5 text-[12px] sm:col-span-2"
                />
              </div>
              <button
                type="button"
                disabled={!selectedNb || !ingestTextTitle.trim() || !ingestTextBody.trim()}
                onClick={async () => {
                  await api.addNotebookText(selectedNb, ingestTextTitle.trim(), ingestTextBody.trim());
                  setIngestTextTitle('');
                  setIngestTextBody('');
                  const srcs = await api.getNotebookSources(selectedNb);
                  setNbSources(srcs.sources);
                  onNotify('Added Markdown source');
                }}
                className="h-7 px-3 rounded-lg text-[11.5px] cursor-pointer disabled:opacity-45"
                style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Add Text / Markdown Source
              </button>

              <div className="space-y-1.5 pt-2 hairline-t">
                {nbSources.map((src) => (
                  <div
                    key={src.id}
                    className="p-2.5 rounded-lg flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--bg-card-elevated)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium truncate">{src.title}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {src.type} {src.url ? `· ${src.url}` : ''}
                      </div>
                    </div>
                    <span className="text-[10.5px] px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)' }}>
                      {src.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
