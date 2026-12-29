import {
  BookOpen,
  Code2,
  Copy,
  ExternalLink,
  FolderOpen,
  Play,
  Sparkles,
  SunMedium,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ApiClient, JulesSource, ProRadarReport } from '../lib/api';
import { openExternal, openLocalFolder } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface ScenariosViewProps {
  api: ApiClient;
  radar: ProRadarReport;
  lang: Lang;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'error') => void;
}

export function ScenariosView({ api, radar, lang, onRefresh, onNotify }: ScenariosViewProps) {
  const [selectedDocId, setSelectedDocId] = useState(radar.recentDocs[0]?.id ?? '');
  const [selectedNbId, setSelectedNbId] = useState(radar.notebooks[0]?.id ?? '');
  const [ingestResult, setIngestResult] = useState<{
    chromeNotebookUrl: string;
    steps: Array<{ label: string; detail: string }>;
  } | null>(null);
  const [ingesting, setIngesting] = useState(false);

  const [briefMd, setBriefMd] = useState('');
  const [generatingBrief, setGeneratingBrief] = useState(false);

  const [flowTitle, setFlowTitle] = useState('Product Launch Hero Shot');
  const [flowPrompt, setFlowPrompt] = useState(
    'Minimalist matte-black aluminum desk at twilight with subtle dark-mode dashboard glow, slow cinematic dolly push-in, warm tungsten rim light.'
  );
  const [flowRatio, setFlowRatio] = useState('16:9');
  const [flowRunning, setFlowRunning] = useState(false);
  const [lastPackPath, setLastPackPath] = useState('');

  const [julesSources, setJulesSources] = useState<JulesSource[]>([]);
  const [julesSource, setJulesSource] = useState('');
  const [julesPrompt, setJulesPrompt] = useState(
    'Add keyboard shortcut Cmd+K command palette spec and unit test plan.'
  );
  const [createFollowup, setCreateFollowup] = useState(true);
  const [delegating, setDelegating] = useState(false);

  useEffect(() => {
    api
      .getJulesSources()
      .then((res) => {
        setJulesSources(res.sources);
        if (res.sources[0]) setJulesSource(res.sources[0].name);
      })
      .catch(() => {
        // Jules may be unconfigured in live mode.
      });
  }, [api, radar.mode]);

  useEffect(() => {
    if (!selectedDocId && radar.recentDocs[0]) setSelectedDocId(radar.recentDocs[0].id);
    if (!selectedNbId && radar.notebooks[0]) setSelectedNbId(radar.notebooks[0].id);
  }, [radar.recentDocs, radar.notebooks, selectedDocId, selectedNbId]);

  const handleIngest = async () => {
    if (!selectedDocId) return;
    setIngesting(true);
    try {
      const res = await api.ingestDeepResearch({
        documentId: selectedDocId,
        notebookId: selectedNbId || undefined,
      });
      setIngestResult({ chromeNotebookUrl: res.chromeNotebookUrl, steps: res.steps });
      onNotify(
        lang === 'zh'
          ? `已将《${res.documentTitle}》导入 ${res.notebookTitle}`
          : `Ingested "${res.documentTitle}" into ${res.notebookTitle}`
      );
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setIngesting(false);
    }
  };

  const handleBrief = async () => {
    setGeneratingBrief(true);
    try {
      const res = await api.morningBrief(lang);
      setBriefMd(res.markdown);
      onNotify(res.headline);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setGeneratingBrief(false);
    }
  };

  const handleFlowBridge = async () => {
    if (!flowTitle.trim() || !flowPrompt.trim()) return;
    setFlowRunning(true);
    try {
      const res = await api.flowDailyBridge({
        title: flowTitle.trim(),
        scenePrompt: flowPrompt.trim(),
        aspectRatio: flowRatio,
        checkin: true,
      });
      setLastPackPath(res.pack.filePath);
      onNotify(
        lang === 'zh'
          ? 'Flow 提示词包已生成并记录今日打卡'
          : 'Flow prompt pack saved & daily check-in recorded'
      );
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setFlowRunning(false);
    }
  };

  const handleDelegate = async () => {
    if (!julesSource || !julesPrompt.trim()) return;
    setDelegating(true);
    try {
      const res = await api.delegateToJules({
        source: julesSource,
        prompt: julesPrompt.trim(),
        createFollowupTask: createFollowup,
      });
      onNotify(`Jules session ${res.session.id} queued`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setDelegating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">{t(lang, 'scenariosTitle')}</h1>
        <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          {t(lang, 'scenariosDesc')}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Deep Research -> Docs -> Gemini Notebook -> Podcast */}
        <div className="bento-card p-5 flex flex-col gap-3.5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--accent-soft)' }}>
              <BookOpen size={16} style={{ color: 'var(--accent-primary)' }} />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold">
                {lang === 'zh'
                  ? 'Deep Research → Docs → Notebook → 播客'
                  : 'Deep Research → Docs → Notebook → Podcast'}
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {lang === 'zh'
                  ? '读取 01_DeepResearch 文档并写入 Gemini Notebook，一键在 Chrome 启动 Audio Overview。'
                  : 'Read an exported Google Doc and ingest it into Gemini Notebook ready for Audio Overview.'}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="surface-input w-full h-9 px-3 text-[12.5px]"
            >
              {radar.recentDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
              {radar.recentDocs.length === 0 && <option value="">No Docs found</option>}
            </select>
            <select
              value={selectedNbId}
              onChange={(e) => setSelectedNbId(e.target.value)}
              className="surface-input w-full h-9 px-3 text-[12.5px]"
            >
              <option value="">
                {lang === 'zh' ? '+ 自动创建新 Notebook' : '+ Create new Notebook automatically'}
              </option>
              {radar.notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={ingesting || !selectedDocId}
              onClick={handleIngest}
              className="h-9 px-4 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
            >
              <Play size={12} />
              {ingesting ? (lang === 'zh' ? '导入中...' : 'Running...') : lang === 'zh' ? '执行导入' : 'Run Workflow'}
            </button>
            <button
              type="button"
              onClick={() => openExternal(ingestResult?.chromeNotebookUrl ?? 'https://notebooklm.google.com/')}
              className="h-9 px-3 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <ExternalLink size={12} />
              NotebookLM
            </button>
          </div>

          {ingestResult && (
            <div
              className="p-3 rounded-lg text-[11.5px] space-y-1"
              style={{ backgroundColor: 'var(--bg-card-elevated)', border: '1px solid var(--border-subtle)' }}
            >
              {ingestResult.steps.map((s) => (
                <div key={s.label}>
                  <span className="font-medium">{s.label}:</span>{' '}
                  <span style={{ color: 'var(--text-secondary)' }}>{s.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Morning Briefing */}
        <div className="bento-card p-5 flex flex-col gap-3.5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--accent-emerald-soft)' }}>
              <SunMedium size={16} style={{ color: 'var(--accent-emerald)' }} />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold">
                {lang === 'zh' ? '每日 AI Pro 早报' : 'Morning Briefing'}
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {lang === 'zh'
                  ? '汇总 Antigravity 额度、未读邮件、今日日程、待办、Flow 与 Jules 动态。'
                  : 'Synthesize quotas, inbox, calendar, tasks, Flow credits, and Jules PRs into Markdown.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={generatingBrief}
              onClick={handleBrief}
              className="h-9 px-4 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-emerald)', color: '#fff' }}
            >
              <Play size={12} />
              {generatingBrief ? '...' : lang === 'zh' ? '生成早报' : 'Generate Brief'}
            </button>
            {briefMd && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(briefMd);
                  onNotify(t(lang, 'copied'));
                }}
                className="h-9 px-3 rounded-lg text-[12.5px] flex items-center gap-1.5 cursor-pointer"
                style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <Copy size={12} />
                {t(lang, 'copyBtn')}
              </button>
            )}
          </div>

          <pre
            className="flex-1 min-h-[140px] max-h-[210px] overflow-auto p-3 rounded-lg text-[11.5px] whitespace-pre-wrap font-mono m-0"
            style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}
          >
            {briefMd || (lang === 'zh' ? '点击“生成早报”预览实时 Markdown 简报。' : 'Click Generate Brief to compile your live Markdown briefing.')}
          </pre>
        </div>

        {/* 3. Daily Flow 50 Credits Bridge */}
        <div className="bento-card p-5 flex flex-col gap-3.5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--accent-amber-soft)' }}>
              <Sparkles size={16} style={{ color: 'var(--accent-amber)' }} />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold">
                {lang === 'zh' ? 'Flow 每日 50 积分桥接' : 'Daily Flow 50 Credits Bridge'}
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {lang === 'zh'
                  ? '本地打卡记录 + 自动生成 Veo 3 提示词包到热文件夹，直达 Chrome Flow。'
                  : 'Log daily check-in, generate a structured Veo 3 prompt pack in your hotfolder, and launch Chrome Flow.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={flowTitle}
              onChange={(e) => setFlowTitle(e.target.value)}
              className="surface-input col-span-2 h-9 px-3 text-[12.5px]"
              placeholder="Pack title"
            />
            <select
              value={flowRatio}
              onChange={(e) => setFlowRatio(e.target.value)}
              className="surface-input h-9 px-2.5 text-[12.5px]"
            >
              <option value="16:9">16:9</option>
              <option value="9:16">9:16</option>
              <option value="1:1">1:1</option>
            </select>
          </div>
          <textarea
            value={flowPrompt}
            onChange={(e) => setFlowPrompt(e.target.value)}
            rows={3}
            className="surface-input w-full p-3 text-[12.5px] resize-none"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={flowRunning}
              onClick={handleFlowBridge}
              className="h-9 px-4 rounded-lg text-[12.5px] font-medium cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
            >
              {lang === 'zh' ? '生成提示词包并打卡' : 'Save Pack & Check In'}
            </button>
            <button
              type="button"
              onClick={() => openExternal(radar.flow.chromeUrl)}
              className="h-9 px-3 rounded-lg text-[12.5px] flex items-center gap-1.5 cursor-pointer"
              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <ExternalLink size={12} />
              Chrome Flow
            </button>
            <button
              type="button"
              onClick={async () => {
                const p = await openLocalFolder(radar.flow.hotfolderPath);
                onNotify(`${t(lang, 'openHotfolder')}: ${p}`);
              }}
              className="h-9 px-3 rounded-lg text-[12.5px] flex items-center gap-1.5 cursor-pointer"
              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <FolderOpen size={12} />
              {t(lang, 'openHotfolder')}
            </button>
          </div>
          {lastPackPath && (
            <div className="text-[11px] truncate" style={{ color: 'var(--accent-emerald)' }}>
              Saved: {lastPackPath}
            </div>
          )}
        </div>

        {/* 4. Delegate Coding Task to Jules */}
        <div className="bento-card p-5 flex flex-col gap-3.5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--accent-soft)' }}>
              <Code2 size={16} style={{ color: 'var(--accent-primary)' }} />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold">
                {lang === 'zh' ? '派发异步编码任务给 Jules' : 'Delegate Coding Task to Jules'}
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {lang === 'zh'
                  ? '调用官方 Jules v1alpha API，并可同步创建 Google Tasks 审查提醒。'
                  : 'Dispatch an async PR task via official Jules v1alpha API with optional Google Task follow-up.'}
              </p>
            </div>
          </div>

          <select
            value={julesSource}
            onChange={(e) => setJulesSource(e.target.value)}
            className="surface-input w-full h-9 px-3 text-[12.5px]"
          >
            {julesSources.map((s) => (
              <option key={s.name} value={s.name}>
                {s.owner}/{s.repo} ({s.defaultBranch})
              </option>
            ))}
            {julesSources.length === 0 && <option value="">Configure Jules API key in Setup</option>}
          </select>

          <textarea
            value={julesPrompt}
            onChange={(e) => setJulesPrompt(e.target.value)}
            rows={3}
            className="surface-input w-full p-3 text-[12.5px] resize-none"
          />

          <label className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={createFollowup}
              onChange={(e) => setCreateFollowup(e.target.checked)}
            />
            {lang === 'zh' ? '同步创建 Google Tasks 审查待办' : 'Also create a follow-up review task in Google Tasks'}
          </label>

          <div>
            <button
              type="button"
              disabled={delegating || !julesSource}
              onClick={handleDelegate}
              className="h-9 px-4 rounded-lg text-[12.5px] font-medium cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
            >
              {delegating ? '...' : lang === 'zh' ? '派发至 Jules' : 'Dispatch to Jules'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
