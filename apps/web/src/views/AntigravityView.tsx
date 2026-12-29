import { Cloud, Copy, ExternalLink, Gauge, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AskAgentCard } from '../components/AskAgentCard';
import type {
  AntigravityModelInfo,
  AntigravityRemoteStatus,
  AntigravityUsage,
  ApiClient,
} from '../lib/api';
import { openExternal } from '../lib/bridge';
import { formatTimeRemaining, t, type Lang } from '../lib/i18n';

interface AntigravityViewProps {
  api: ApiClient;
  antigravity: AntigravityUsage;
  mode: 'demo' | 'live';
  lang: Lang;
  remoteUrl: string;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

function getRecommendation(usage: AntigravityUsage, lang: Lang) {
  if (!usage.available || usage.buckets.length === 0) {
    return {
      model: 'agy CLI',
      headline: lang === 'zh' ? '未检测到本地 Antigravity 额度信息' : 'Local Antigravity quota unavailable',
      detail:
        lang === 'zh'
          ? '安装并登录 Antigravity CLI（agy）后即可实时读取双池余量，也可以直接点击下方打开云端代理。'
          : 'Install and sign in to Antigravity CLI (agy) to view live 5-hour and weekly pools, or launch Remote Agents below.',
      tint: 'var(--bg-inset)',
      ink: 'var(--ink-secondary)',
    };
  }
  const g5 = usage.buckets.find((b) => b.id === 'gemini-5h')?.remainingPercent ?? 100;
  const gw = usage.buckets.find((b) => b.id === 'gemini-weekly')?.remainingPercent ?? 100;
  const p3 = usage.buckets.find((b) => b.id === '3p-5h')?.remainingPercent ?? 100;

  if (g5 < 25 && p3 >= 50) {
    return {
      model: 'Claude / GPT Pool',
      headline:
        lang === 'zh'
          ? 'Gemini 5 小时余量偏低，建议先切到独立的 Claude / GPT 池'
          : 'Gemini 5h pool is low — switch to Claude / GPT pool',
      detail:
        lang === 'zh'
          ? `Gemini 5h 仅剩 ${g5}%，而 Claude / GPT 5h 仍剩 ${p3}%，先用第三方池平稳度过恢复窗口。`
          : `Gemini 5h is down to ${g5}% while the separate Claude / GPT 5h pool still has ${p3}% remaining.`,
      tint: 'var(--svc-flow-tint)',
      ink: 'var(--svc-flow-ink)',
    };
  }

  if (g5 < 50 || gw < 35) {
    return {
      model: 'Gemini Helium',
      headline:
        lang === 'zh'
          ? '额度趋紧，日常任务优先选轻量模型 Gemini Helium'
          : 'Quota tightening — prefer lightweight Gemini Helium',
      detail:
        lang === 'zh'
          ? `当前 Gemini 5h 剩 ${g5}%、周剩 ${gw}%。把重型 Neon / Orchestrator 留给复杂任务。`
          : `Gemini is at ${g5}% (5h) and ${gw}% (weekly). Save Neon / Orchestrator for complex reasoning.`,
      tint: 'var(--svc-flow-tint)',
      ink: 'var(--svc-flow-ink)',
    };
  }

  return {
    model: 'Gemini Neon / Orchestrator',
    headline:
      lang === 'zh'
        ? '双池额度充裕，适合重型研发与云端异步任务'
        : 'Healthy headroom across both pools — great for deep work',
    detail:
      lang === 'zh'
        ? `Gemini 5h 剩 ${g5}%、周剩 ${gw}%，独立 Claude / GPT 5h 剩 ${p3}%，可放心开启深度推理或云端代理。`
        : `Gemini is at ${g5}% (5h) / ${gw}% (weekly) and Claude / GPT 5h is at ${p3}%.`,
    tint: 'var(--svc-drive-tint)',
    ink: 'var(--svc-drive-ink)',
  };
}

function PoolBar({
  label,
  percent,
  resetText,
  colorVar,
}: {
  label: string;
  percent: number;
  resetText: string;
  colorVar: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="surface-inset p-4 space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
          {label}
        </span>
        <span className="text-[22px] font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
          {clamped}%
        </span>
      </div>
      <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border-hairline)' }}>
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${clamped}%`, backgroundColor: `var(${colorVar})` }}
        />
      </div>
      <div className="text-[12px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
        {resetText}
      </div>
    </div>
  );
}

export function AntigravityView({
  api,
  antigravity,
  mode,
  lang,
  remoteUrl,
  onNotify,
}: AntigravityViewProps) {
  const [models, setModels] = useState<AntigravityModelInfo[]>([]);
  const [remoteStatus, setRemoteStatus] = useState<AntigravityRemoteStatus | null>(null);

  useEffect(() => {
    api
      .getAntigravityModels()
      .then((res) => setModels(res.models))
      .catch(() => setModels([]));
    api
      .getAntigravityRemoteStatus()
      .then((res) => setRemoteStatus(res))
      .catch(() => setRemoteStatus(null));
  }, [api, mode]);

  const gemini5h = antigravity.buckets.find((b) => b.id === 'gemini-5h');
  const geminiWeekly = antigravity.buckets.find((b) => b.id === 'gemini-weekly');
  const tp5h = antigravity.buckets.find((b) => b.id === '3p-5h');
  const tpWeekly = antigravity.buckets.find((b) => b.id === '3p-weekly');
  const rec = getRecommendation(antigravity, lang);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'agyTitle')}</h1>
        <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'agySubtitle')}
        </p>
      </div>

      {/* Smart model-routing suggestion */}
      <section
        className="rounded-[14px] p-4 sm:p-5 flex flex-wrap items-start justify-between gap-3"
        style={{ backgroundColor: rec.tint }}
      >
        <div className="flex items-start gap-3 min-w-0">
          <Sparkles size={18} aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: rec.ink }} />
          <div className="space-y-0.5 min-w-0">
            <div className="text-[14.5px] font-semibold" style={{ color: rec.ink }}>
              {rec.headline}
            </div>
            <p className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
              {rec.detail}
            </p>
          </div>
        </div>
        <span
          className="text-[12px] font-semibold px-3 py-1 rounded-full shrink-0"
          style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)' }}
        >
          {rec.model}
        </span>
      </section>

      {/* Dual Quota Pools */}
      <section className="surface-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <Gauge size={17} aria-hidden="true" style={{ color: 'var(--svc-agy-ink)' }} />
            {t(lang, 'quotaHeading')}
          </h2>
          {antigravity.source === 'demo' && (
            <span className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '当前为示例额度数据' : 'Showing sample quota snapshot'}
            </span>
          )}
        </div>

        {antigravity.available ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div className="text-[13px] font-semibold" style={{ color: 'var(--svc-agy-ink)' }}>
                {lang === 'zh' ? 'Gemini 模型池（Neon / Carbon / Helium / Orchestrator）' : 'Gemini Models Pool'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {gemini5h && (
                  <PoolBar
                    label={lang === 'zh' ? '5 小时滚动额度' : '5-hour limit'}
                    percent={gemini5h.remainingPercent}
                    resetText={formatTimeRemaining(gemini5h.resetTime, lang)}
                    colorVar="--svc-agy-ink"
                  />
                )}
                {geminiWeekly && (
                  <PoolBar
                    label={lang === 'zh' ? '每周滚动额度' : 'Weekly limit'}
                    percent={geminiWeekly.remainingPercent}
                    resetText={formatTimeRemaining(geminiWeekly.resetTime, lang)}
                    colorVar="--svc-agy-ink"
                  />
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-[13px] font-semibold" style={{ color: 'var(--svc-drive-ink)' }}>
                {lang === 'zh' ? 'Claude / GPT 独立池' : 'Claude / GPT Pool'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tp5h && (
                  <PoolBar
                    label={lang === 'zh' ? '5 小时滚动额度' : '5-hour limit'}
                    percent={tp5h.remainingPercent}
                    resetText={formatTimeRemaining(tp5h.resetTime, lang)}
                    colorVar="--svc-drive-ink"
                  />
                )}
                {tpWeekly && (
                  <PoolBar
                    label={lang === 'zh' ? '每周滚动额度' : 'Weekly limit'}
                    percent={tpWeekly.remainingPercent}
                    resetText={formatTimeRemaining(tpWeekly.resetTime, lang)}
                    colorVar="--svc-drive-ink"
                  />
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="surface-inset p-4 text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
            {lang === 'zh'
              ? '未在本机检测到 Antigravity 命令行工具（agy）。安装并登录后即可实时查看 Gemini 与 Claude/GPT 双池余量。'
              : 'Local agy CLI was not detected. Install and sign in to Antigravity to view live quota pools.'}
          </div>
        )}
      </section>

      {/* Remote Control Status & Available Models (Observe-only) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 surface-panel p-5 space-y-2">
          <h2 className="text-[15px] font-semibold">
            {lang === 'zh' ? 'Remote Control 状态' : 'Remote Control status'}
          </h2>
          <div className="text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
            {remoteStatus
              ? `${remoteStatus.daemonStatus}${remoteStatus.instanceName ? ` · ${remoteStatus.instanceName}` : ''}`
              : lang === 'zh' ? '正在读取...' : 'Checking...'}
          </div>
        </section>

        <section className="lg:col-span-7 surface-panel p-5 space-y-3">
          <h2 className="text-[15px] font-semibold">
            {lang === 'zh' ? '可用模型列表（只读）' : 'Available models (read-only)'}
          </h2>
          {models.length === 0 ? (
            <p className="text-[13px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '暂无可用模型信息。' : 'No models detected.'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {models.slice(0, 12).map((m) => (
                <span
                  key={m.id}
                  className="px-2.5 py-1 rounded-full text-[12px] font-medium"
                  style={{
                    backgroundColor: m.pool === '3p' ? 'var(--svc-drive-tint)' : 'var(--svc-agy-tint)',
                    color: m.pool === '3p' ? 'var(--svc-drive-ink)' : 'var(--svc-agy-ink)',
                  }}
                >
                  {m.displayName}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Antigravity Remote Agents Launch Card (Human-Required / Human-Assisted) */}
      <section className="surface-panel p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4 max-w-[65ch] min-w-0">
          <div
            className="w-12 h-12 rounded-[13px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--svc-agy-tint)', color: 'var(--svc-agy-ink)' }}
          >
            <Cloud size={22} aria-hidden="true" />
          </div>
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-semibold">{t(lang, 'remoteAgentsHeading')}</h2>
              <span
                className="px-2.5 py-0.5 rounded-full text-[12px] font-medium shrink-0"
                style={{ backgroundColor: 'var(--svc-agy-tint)', color: 'var(--svc-agy-ink)' }}
              >
                {lang === 'zh' ? '人工协助' : 'Human-assisted'}
              </span>
            </div>
            <p className="text-[13.5px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh'
                ? '直接在云端启动异步编码代理，共享你的 Google AI Pro 额度池。因 agy <= 1.6.5 官方暂不支持 --remote-agent 与 --print 同用，请在终端手动运行命令或前往网页端提交。'
                : 'Run asynchronous coding agents in the cloud using your Google AI Pro quota pools. Because agy <= 1.6.5 does not support --print in --remote-agent sessions yet, launch in a terminal or at antigravity.google.com.'}
            </p>
            <div className="surface-inset px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <code className="text-[12px] font-mono break-all" style={{ color: 'var(--ink-primary)' }}>
                agy --remote-agent --model gemini-pro-orchestrator-neon
              </code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText('agy --remote-agent --model gemini-pro-orchestrator-neon');
                  onNotify(t(lang, 'copied'));
                }}
                className="btn-secondary h-7 px-2.5 text-[12px] shrink-0"
              >
                <Copy size={12} aria-hidden="true" />
                {t(lang, 'copyCli')}
              </button>
            </div>
            <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh'
                ? '说明：Google 已公告旧版 Jules 将于 2026 年 12 月 31 日停用，异步云端编码现已统一迁移至 Antigravity Remote Agents。'
                : 'Note: Google retired standalone Jules on December 31, 2026, consolidating async cloud coding into Antigravity Remote Agents.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void openExternal(remoteUrl === 'https://antigravity.google/' ? 'https://antigravity.google.com/' : remoteUrl)}
          className="btn-primary h-10 px-5 shrink-0"
        >
          <ExternalLink size={15} aria-hidden="true" />
          {t(lang, 'openRemoteAgentsBtn')}
        </button>
      </section>

      <AskAgentCard
        lang={lang}
        onNotify={onNotify}
        commands={[
          {
            label: lang === 'zh' ? '派发 Remote Agent 云端任务（人工协助）' : 'Dispatch a Remote Agent run (human-assisted)',
            cli: 'gpro-hub antigravity remote-run --prompt-file prompt.md --model gemini-pro-orchestrator-neon --timeout-s 300',
            mcp: 'gpro_antigravity_remote_run',
            note: lang === 'zh'
              ? '在 agy <= 1.6.5 上会返回 status: "unsupported"、脱敏后的 promptFile 路径、manualCommand 与 antigravity.google.com 链接，不会驱动交互 TUI。'
              : 'On agy <= 1.6.5 this returns status: "unsupported" with a sanitized promptFile, manualCommand, and antigravity.google.com URL.',
          },
          {
            label: lang === 'zh' ? '列出可用模型' : 'List available models',
            cli: 'gpro-hub antigravity models --json',
            mcp: 'gpro_antigravity_models',
          },
          {
            label: lang === 'zh' ? '检查守护进程状态' : 'Check remote-control status',
            cli: 'gpro-hub antigravity remote-status --json',
            mcp: 'gpro_antigravity_remote_status',
          },
        ]}
      />
    </div>
  );
}
