import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Copy,
  ExternalLink,
  Film,
  FolderOpen,
  Gauge,
  Play,
  SunMedium,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AntigravityQuotaPlan, ApiClient, ProRadarReport } from '../lib/api';
import { openExternal, openLocalFolder } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface WorkflowsViewProps {
  api: ApiClient;
  radar: ProRadarReport;
  lang: Lang;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

function StepStrip({ steps }: { steps: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
      {steps.map((label, idx) => (
        <div key={label} className="inline-flex items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium"
            style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--ink-secondary)' }}
          >
            <span className="tabular-nums font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {idx + 1}
            </span>
            {label}
          </span>
          {idx < steps.length - 1 && (
            <ArrowRight size={12} aria-hidden="true" style={{ color: 'var(--ink-muted)' }} />
          )}
        </div>
      ))}
    </div>
  );
}

export function WorkflowsView({ api, radar, lang, onRefresh, onNotify }: WorkflowsViewProps) {
  const [selectedDocId, setSelectedDocId] = useState(radar.recentDocs[0]?.id ?? '');
  const [selectedNbId, setSelectedNbId] = useState(radar.notebooks[0]?.id ?? '');
  const [ingesting, setIngesting] = useState(false);
  const [ingestResult, setIngestResult] = useState<{
    chromeNotebookUrl: string;
    steps: Array<{ label: string; detail: string }>;
  } | null>(null);

  const [briefMd, setBriefMd] = useState('');
  const [briefLoading, setBriefLoading] = useState(false);

  const [flowTitle, setFlowTitle] = useState(lang === 'zh' ? '产品开场镜头' : 'Product Hero Opening Shot');
  const [flowPrompt, setFlowPrompt] = useState(
    lang === 'zh'
      ? '极简深灰铝合金书桌，傍晚温暖侧光，屏幕呈现柔和界面微光，缓慢推进镜头。'
      : 'Minimalist matte aluminum desk at twilight, warm side light, soft screen glow, slow dolly push-in.'
  );
  const [flowRatio, setFlowRatio] = useState('16:9');
  const [flowBusy, setFlowBusy] = useState(false);
  const [savedPackPath, setSavedPackPath] = useState('');

  const [quotaPlan, setQuotaPlan] = useState<AntigravityQuotaPlan | null>(null);
  const [planning, setPlanning] = useState(false);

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
          ? `已收录「${res.documentTitle}」到「${res.notebookTitle}」`
          : `Saved "${res.documentTitle}" to "${res.notebookTitle}"`
      );
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setIngesting(false);
    }
  };

  const handleBrief = async () => {
    setBriefLoading(true);
    try {
      const res = await api.morningBrief(lang);
      setBriefMd(res.markdown);
      onNotify(res.headline);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBriefLoading(false);
    }
  };

  const handleFlowBridge = async () => {
    if (!flowTitle.trim() || !flowPrompt.trim()) return;
    setFlowBusy(true);
    try {
      const res = await api.flowDailyBridge({
        title: flowTitle.trim(),
        scenePrompt: flowPrompt.trim(),
        aspectRatio: flowRatio,
        checkin: true,
      });
      setSavedPackPath(res.pack.filePath);
      onNotify(lang === 'zh' ? '已保存提示词包并完成今日打卡' : 'Prompt pack saved and daily check-in recorded');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setFlowBusy(false);
    }
  };

  const handleQuotaPlan = async () => {
    setPlanning(true);
    try {
      const plan = await api.antigravityPlan(lang);
      setQuotaPlan(plan);
      onNotify(lang === 'zh' ? plan.recommendation.headlineZh : plan.recommendation.headlineEn);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setPlanning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'workflowsTitle')}</h1>
        <p className="text-[14px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'workflowsSubtitle')}
        </p>
      </div>

      <div className="space-y-4">
        {/* Pipeline 1: Deep Research -> Docs -> Notebook -> Podcast */}
        <section className="surface-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--svc-notebook-tint)', color: 'var(--svc-notebook-ink)' }}
              >
                <BookOpen size={17} aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold">
                  {lang === 'zh' ? '调研报告变通勤播客' : 'Turn research docs into a podcast'}
                </h2>
                <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  {lang === 'zh'
                    ? '选择 Google 云盘里的调研文档，自动收录进 Notebook，再去 Chrome 一键生成播客。'
                    : 'Pick a Google Doc export, send it into Notebook, and open Chrome to generate audio.'}
                </p>
              </div>
            </div>
          </div>

          <StepStrip
            steps={
              lang === 'zh'
                ? ['选调研文档', '收录进知识库', 'Chrome 听播客']
                : ['Pick doc', 'Save to Notebook', 'Listen in Chrome']
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label htmlFor="wf-doc" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '调研文档（来自 01_DeepResearch）' : 'Research document'}
              </label>
              <select
                id="wf-doc"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="field-input w-full h-10 px-3"
              >
                {radar.recentDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                  </option>
                ))}
                {radar.recentDocs.length === 0 && (
                  <option value="">{lang === 'zh' ? '暂无可用文档' : 'No docs found'}</option>
                )}
              </select>
            </div>
            <div>
              <label htmlFor="wf-nb" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '目标知识库' : 'Target Notebook'}
              </label>
              <select
                id="wf-nb"
                value={selectedNbId}
                onChange={(e) => setSelectedNbId(e.target.value)}
                className="field-input w-full h-10 px-3"
              >
                <option value="">{lang === 'zh' ? '自动新建一个知识库' : 'Create a new notebook automatically'}</option>
                {radar.notebooks.map((nb) => (
                  <option key={nb.id} value={nb.id}>
                    {nb.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={ingesting || !selectedDocId}
              onClick={() => void handleIngest()}
              className="btn-primary"
            >
              <Play size={14} aria-hidden="true" />
              {ingesting
                ? lang === 'zh' ? '正在导入...' : 'Running...'
                : lang === 'zh' ? '一键导入知识库' : 'Run pipeline'}
            </button>
            <button
              type="button"
              onClick={() => void openExternal(ingestResult?.chromeNotebookUrl ?? 'https://notebooklm.google.com/')}
              className="btn-secondary"
            >
              <ExternalLink size={14} aria-hidden="true" />
              {t(lang, 'openNotebookChrome')}
            </button>
          </div>

          {ingestResult && (
            <div className="surface-inset p-3.5 space-y-1.5 text-[13px]">
              {ingestResult.steps.map((s) => (
                <div key={s.label} className="flex items-start gap-2">
                  <CheckCircle2
                    size={15}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                    style={{ color: 'var(--svc-drive-ink)' }}
                  />
                  <span>
                    <strong>{s.label}</strong>
                    <span style={{ color: 'var(--ink-secondary)' }}> — {s.detail}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Pipeline 2: Morning Brief */}
        <section className="surface-panel p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--svc-mail-tint)', color: 'var(--svc-mail-ink)' }}
            >
              <SunMedium size={17} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold">
                {lang === 'zh' ? '每天一页 AI Pro 早报' : 'One-page morning briefing'}
              </h2>
              <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh'
                  ? '汇总剩余额度、未读邮件、今日日程、待办、Flow 打卡与代码进展。'
                  : 'Combines quotas, unread emails, schedule, tasks, Flow status, and pull requests.'}
              </p>
            </div>
          </div>

          <StepStrip
            steps={
              lang === 'zh'
                ? ['读取多服务状态', '汇总今日摘要', '一键复制发送']
                : ['Read live status', 'Compile summary', 'Copy Markdown']
            }
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={briefLoading}
              onClick={() => void handleBrief()}
              className="btn-primary"
            >
              <Play size={14} aria-hidden="true" />
              {briefLoading
                ? lang === 'zh' ? '正在生成...' : 'Generating...'
                : lang === 'zh' ? '生成今日早报' : 'Generate briefing'}
            </button>
            {briefMd && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(briefMd);
                  onNotify(t(lang, 'copied'));
                }}
                className="btn-secondary"
              >
                <Copy size={14} aria-hidden="true" />
                {t(lang, 'copy')}
              </button>
            )}
          </div>

          {briefMd && <pre className="code-block max-h-[240px] whitespace-pre-wrap">{briefMd}</pre>}
        </section>

        {/* Pipeline 3 & 4 side by side on wide screens */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <section className="surface-panel p-5 sm:p-6 space-y-4 flex flex-col">
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--svc-flow-tint)', color: 'var(--svc-flow-ink)' }}
              >
                <Film size={17} aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold">
                  {lang === 'zh' ? 'Flow 每日 50 点桥接' : 'Daily Flow 50-credit bridge'}
                </h2>
                <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  {lang === 'zh'
                    ? '写好镜头描述并本地留档，再去 Chrome 使用每天重置的免费额度。'
                    : 'Save a structured prompt pack locally, log check-in, and open Flow in Chrome.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label htmlFor="wf-flow-title" className="block text-[12px] font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                  {lang === 'zh' ? '镜头标题' : 'Title'}
                </label>
                <input
                  id="wf-flow-title"
                  type="text"
                  value={flowTitle}
                  onChange={(e) => setFlowTitle(e.target.value)}
                  className="field-input w-full h-9 px-3"
                />
              </div>
              <div>
                <label htmlFor="wf-flow-ratio" className="block text-[12px] font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                  {lang === 'zh' ? '画幅' : 'Ratio'}
                </label>
                <select
                  id="wf-flow-ratio"
                  value={flowRatio}
                  onChange={(e) => setFlowRatio(e.target.value)}
                  className="field-input w-full h-9 px-2.5"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="wf-flow-prompt" className="block text-[12px] font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '画面描述' : 'Scene prompt'}
              </label>
              <textarea
                id="wf-flow-prompt"
                rows={3}
                value={flowPrompt}
                onChange={(e) => setFlowPrompt(e.target.value)}
                className="field-input w-full p-3 resize-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-auto">
              <button
                type="button"
                disabled={flowBusy || !flowTitle.trim() || !flowPrompt.trim()}
                onClick={() => void handleFlowBridge()}
                className="btn-primary"
              >
                {lang === 'zh' ? '保存并打卡' : 'Save & check in'}
              </button>
              <button type="button" onClick={() => void openExternal(radar.flow.chromeUrl)} className="btn-secondary">
                <ExternalLink size={13} aria-hidden="true" />
                {t(lang, 'openFlowChrome')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const p = await openLocalFolder(radar.flow.hotfolderPath);
                  onNotify(`${t(lang, 'openHotfolderBtn')}: ${p}`);
                }}
                className="btn-quiet"
              >
                <FolderOpen size={14} aria-hidden="true" />
                {t(lang, 'openHotfolderBtn')}
              </button>
            </div>
            {savedPackPath && (
              <p className="text-[12px] truncate" style={{ color: 'var(--svc-drive-ink)' }}>
                {savedPackPath}
              </p>
            )}
          </section>

          <section className="surface-panel p-5 sm:p-6 space-y-4 flex flex-col">
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--svc-agy-tint)', color: 'var(--svc-agy-ink)' }}
              >
                <Gauge size={17} aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold">
                  {lang === 'zh' ? '按实时额度选模型 → 启动云端编程' : 'Pick model by quota → launch Remote Agents'}
                </h2>
                <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  {lang === 'zh'
                    ? '先看本地 Antigravity 双池余量，生成省额选模建议，再一键打开云端代理。'
                    : 'Read your live Gemini and Claude/GPT pools, get a smart routing tip, and open Antigravity Remote Agents.'}
                </p>
              </div>
            </div>

            <StepStrip
              steps={
                lang === 'zh'
                  ? ['读双池余量', '生成选模建议', '打开云端代理']
                  : ['Read quota pools', 'Get model tip', 'Open Remote Agents']
              }
            />

            {quotaPlan && (
              <div className="surface-inset p-4 space-y-1 text-[13px]">
                <div className="font-semibold" style={{ color: 'var(--svc-agy-ink)' }}>
                  {quotaPlan.recommendation.suggestedModel}
                </div>
                <p style={{ color: 'var(--ink-secondary)' }}>{quotaPlan.summary}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 mt-auto">
              <button
                type="button"
                disabled={planning}
                onClick={() => void handleQuotaPlan()}
                className="btn-primary"
              >
                <Play size={14} aria-hidden="true" />
                {planning
                  ? lang === 'zh' ? '正在分析...' : 'Checking...'
                  : lang === 'zh' ? '生成选模建议' : 'Generate quota plan'}
              </button>
              <button
                type="button"
                onClick={() => void openExternal(quotaPlan?.remoteAgentsUrl ?? 'https://antigravity.google/')}
                className="btn-secondary"
              >
                <ExternalLink size={13} aria-hidden="true" />
                {lang === 'zh' ? '打开云端代理' : 'Open Remote Agents'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
