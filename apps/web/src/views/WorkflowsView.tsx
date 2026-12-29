import {
  ArrowRight,
  BookOpen,
  Copy,
  ExternalLink,
  Film,
  FolderOpen,
  Gauge,
  SunMedium,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AskAgentCard } from '../components/AskAgentCard';
import type { AntigravityQuotaPlan, ApiClient, ProRadarReport } from '../lib/api';
import { openExternal, openLocalFolder } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface WorkflowsViewProps {
  api: ApiClient;
  radar: ProRadarReport;
  lang: Lang;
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

export function WorkflowsView({ api, radar, lang, onNotify }: WorkflowsViewProps) {
  const [selectedDocId, setSelectedDocId] = useState(radar.recentDocs[0]?.id ?? '');
  const [selectedNbId, setSelectedNbId] = useState(radar.notebooks[0]?.id ?? '');
  const [briefMd, setBriefMd] = useState('');
  const [quotaPlan, setQuotaPlan] = useState<AntigravityQuotaPlan | null>(null);

  useEffect(() => {
    if (!selectedDocId && radar.recentDocs[0]) setSelectedDocId(radar.recentDocs[0].id);
    if (!selectedNbId && radar.notebooks[0]) setSelectedNbId(radar.notebooks[0].id);
  }, [radar.recentDocs, radar.notebooks, selectedDocId, selectedNbId]);

  useEffect(() => {
    api
      .morningBrief(lang)
      .then((res) => setBriefMd(res.markdown))
      .catch(() => setBriefMd(''));
    api
      .antigravityPlan(lang)
      .then((plan) => setQuotaPlan(plan))
      .catch(() => setQuotaPlan(null));
  }, [api, radar.mode, lang]);

  const activeNb = radar.notebooks.find((n) => n.id === selectedNbId);
  const deepResearchCli = selectedNbId
    ? `gpro-hub scenario deep-research --doc ${selectedDocId || '<documentId>'} --notebook ${selectedNbId} --dry-run`
    : `gpro-hub scenario deep-research --doc ${selectedDocId || '<documentId>'} --dry-run`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'workflowsTitle')}</h1>
        <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'workflowsSubtitle')}
        </p>
      </div>

      <div className="space-y-4">
        {/* Pipeline 1: Deep Research -> Docs -> Gemini Notebook -> Podcast */}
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
                    ? '选择预览目标文档与知识库以生成命令，导入完成后去 Chrome 一键生成播客。'
                    : 'Preview a target Google Doc and Notebook to copy the agent command, then open Chrome for Audio Overview.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void openExternal(activeNb?.chromeUrl ?? 'https://notebooklm.google.com/')}
              className="btn-secondary shrink-0"
            >
              <ExternalLink size={14} aria-hidden="true" />
              {t(lang, 'openNotebookChrome')}
            </button>
          </div>

          <StepStrip
            steps={
              lang === 'zh'
                ? ['选调研文档', 'Agent 导入知识库', 'Chrome 听播客']
                : ['Pick doc', 'Agent ingests', 'Listen in Chrome']
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label htmlFor="wf-doc" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '调研文档（预览选择）' : 'Research document (command preview)'}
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
                {lang === 'zh' ? '目标知识库（预览选择）' : 'Target Notebook (command preview)'}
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

          <div className="surface-inset px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <code className="text-[12px] font-mono break-all" style={{ color: 'var(--ink-secondary)' }}>
              {deepResearchCli}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(deepResearchCli);
                onNotify(t(lang, 'copied'));
              }}
              className="btn-quiet h-7 px-2 text-[12px] shrink-0"
            >
              <Copy size={12} aria-hidden="true" />
              {t(lang, 'copy')}
            </button>
          </div>
        </section>

        {/* Pipeline 2: Morning Brief (Auto-loaded read-only preview) */}
        <section className="surface-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--svc-mail-tint)', color: 'var(--svc-mail-ink)' }}
              >
                <SunMedium size={17} aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold">
                  {lang === 'zh' ? '每天一页 AI Pro 早报（只读预览）' : 'One-page Morning Brief (read-only preview)'}
                </h2>
                <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  {lang === 'zh'
                    ? '自动汇总当前额度、未读邮件、日程、待办与 Flow 状态。'
                    : 'Automatically compiled from live quotas, unread mail, schedule, tasks, and Flow.'}
                </p>
              </div>
            </div>
            {briefMd && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(briefMd);
                  onNotify(t(lang, 'copied'));
                }}
                className="btn-secondary shrink-0"
              >
                <Copy size={14} aria-hidden="true" />
                {t(lang, 'copy')}
              </button>
            )}
          </div>

          <pre className="code-block max-h-[260px] whitespace-pre-wrap">
            {briefMd || (lang === 'zh' ? '正在生成早报预览...' : 'Loading briefing preview...')}
          </pre>
        </section>

        {/* Pipeline 3 & 4 */}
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
                  {radar.flow.checkedInToday
                    ? lang === 'zh'
                      ? `今日已打卡，连续 ${radar.flow.streakDays} 天`
                      : `Checked in today · ${radar.flow.streakDays}d streak`
                    : lang === 'zh'
                      ? '今日 50 点待领，由 Agent 生成提示词包后在 Chrome 生成。'
                      : '50 credits ready today — generate a prompt pack via CLI/MCP and launch Chrome.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-auto">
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
                  {lang === 'zh' ? '按实时额度选模型 → 启动云端编程' : 'Quota-aware model tip → Remote Agents'}
                </h2>
                <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  {quotaPlan
                    ? `${quotaPlan.recommendation.suggestedModel} — ${quotaPlan.summary}`
                    : lang === 'zh'
                      ? '正在读取双池额度建议...'
                      : 'Loading quota routing tip...'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 mt-auto">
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

        <AskAgentCard
          lang={lang}
          onNotify={onNotify}
          commands={[
            {
              label: lang === 'zh' ? '生成早报' : 'Generate Morning Brief',
              cli: `gpro-hub scenario morning-brief --lang ${lang} --json`,
              mcp: 'gpro_scenario_morning_brief',
            },
            {
              label: lang === 'zh' ? '调研文档导入 Gemini Notebook' : 'Ingest Doc to Gemini Notebook',
              cli: deepResearchCli,
              mcp: 'gpro_scenario_deep_research_to_notebook',
            },
            {
              label: lang === 'zh' ? 'Antigravity 选模计划' : 'Antigravity quota plan',
              cli: `gpro-hub scenario quota-plan --lang ${lang} --json`,
              mcp: 'gpro_scenario_quota_plan',
            },
            {
              label: lang === 'zh' ? 'Flow 打卡与提示词包' : 'Flow check-in & prompt pack',
              cli: 'gpro-hub flow checkin && gpro-hub flow pack --title "Hero" --prompt "<scene>" --dry-run',
              mcp: 'gpro_flow_create_pack',
            },
          ]}
        />
      </div>
    </div>
  );
}
