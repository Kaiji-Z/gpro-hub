import { ExternalLink, Gauge, GitBranch } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AntigravityUsage, ApiClient, JulesSession, JulesSource } from '../lib/api';
import { openExternal } from '../lib/bridge';
import { formatTimeRemaining, t, type Lang } from '../lib/i18n';

interface JulesQuotasViewProps {
  api: ApiClient;
  antigravity: AntigravityUsage;
  sessions: JulesSession[];
  mode: 'demo' | 'live';
  lang: Lang;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

function QuotaMeter({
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
        <span className="text-[20px] font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
          {clamped}%
        </span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border-hairline)' }}>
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

function formatJulesState(state: string, lang: Lang): { label: string; tint: string; ink: string } {
  if (state === 'COMPLETED') {
    return {
      label: lang === 'zh' ? 'PR 已就绪' : 'PR ready',
      tint: 'var(--svc-drive-tint)',
      ink: 'var(--svc-drive-ink)',
    };
  }
  if (state === 'AWAITING_USER_FEEDBACK') {
    return {
      label: lang === 'zh' ? '等待你确认' : 'Needs review',
      tint: 'var(--svc-flow-tint)',
      ink: 'var(--svc-flow-ink)',
    };
  }
  if (state === 'FAILED') {
    return {
      label: lang === 'zh' ? '运行失败' : 'Failed',
      tint: 'var(--danger-tint)',
      ink: 'var(--danger-ink)',
    };
  }
  if (state === 'IN_PROGRESS' || state === 'PLANNING') {
    return {
      label: lang === 'zh' ? '正在编写' : 'Working',
      tint: 'var(--svc-jules-tint)',
      ink: 'var(--svc-jules-ink)',
    };
  }
  return {
    label: lang === 'zh' ? '排队中' : 'Queued',
    tint: 'var(--bg-inset)',
    ink: 'var(--ink-secondary)',
  };
}

export function JulesQuotasView({
  api,
  antigravity,
  sessions,
  mode,
  lang,
  onRefresh,
  onNotify,
}: JulesQuotasViewProps) {
  const [sources, setSources] = useState<JulesSource[]>([]);
  const [source, setSource] = useState('');
  const [branch, setBranch] = useState('main');
  const [prompt, setPrompt] = useState('');
  const [addFollowup, setAddFollowup] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getJulesSources()
      .then((res) => {
        setSources(res.sources);
        if (res.sources[0]) {
          setSource(res.sources[0].name);
          setBranch(res.sources[0].defaultBranch);
        }
      })
      .catch(() => {});
  }, [api, mode]);

  const bucketLabels: Record<string, string> =
    lang === 'zh'
      ? {
          'gemini-5h': 'Gemini 5 小时剩余',
          'gemini-weekly': 'Gemini 每周剩余',
          '3p-5h': 'Claude / GPT 5 小时',
          '3p-weekly': 'Claude / GPT 每周',
        }
      : {
          'gemini-5h': 'Gemini 5-hour left',
          'gemini-weekly': 'Gemini weekly left',
          '3p-5h': 'Claude / GPT 5-hour',
          '3p-weekly': 'Claude / GPT weekly',
        };

  const handleDispatch = async () => {
    if (!source || !prompt.trim()) return;
    setBusy(true);
    try {
      const res = await api.delegateToJules({
        source,
        branch: branch.trim() || 'main',
        prompt: prompt.trim(),
        createFollowupTask: addFollowup,
      });
      setPrompt('');
      await onRefresh();
      onNotify(
        lang === 'zh' ? `已派发给 Jules（${res.session.id}）` : `Assigned to Jules (${res.session.id})`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'julesTitle')}</h1>
        <p className="text-[14px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'julesSubtitle')}
        </p>
      </div>

      {/* Antigravity Quotas */}
      <section className="surface-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <Gauge size={17} aria-hidden="true" style={{ color: 'var(--svc-jules-ink)' }} />
            {t(lang, 'quotaHeading')}
          </h2>
          {antigravity.source === 'demo' && (
            <span className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '当前显示示例额度数据' : 'Showing sample quota snapshot'}
            </span>
          )}
        </div>

        {antigravity.available ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {antigravity.buckets.map((bucket) => (
              <QuotaMeter
                key={bucket.id}
                label={bucketLabels[bucket.id] ?? `${bucket.groupName} ${bucket.window}`}
                percent={bucket.remainingPercent}
                resetText={formatTimeRemaining(bucket.resetTime, lang)}
                colorVar={bucket.id.startsWith('gemini') ? '--svc-jules-ink' : '--svc-drive-ink'}
              />
            ))}
          </div>
        ) : (
          <div className="surface-inset p-4 text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
            {lang === 'zh'
              ? '未在本机检测到 Antigravity 命令行工具（agy）。安装并登录后即可实时查看 5 小时与每周额度。'
              : 'Local agy CLI was not detected. Install and sign in to Antigravity to display live quota gauges.'}
          </div>
        )}
      </section>

      {/* Jules Sessions + Dispatch Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 surface-panel p-5 sm:p-6 space-y-3">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <GitBranch size={17} aria-hidden="true" style={{ color: 'var(--svc-jules-ink)' }} />
            {t(lang, 'julesSessionsHeading')}
          </h2>
          <div className="divider-list">
            {sessions.map((session) => {
              const badge = formatJulesState(session.state, lang);
              return (
                <div key={session.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="text-[14px] font-semibold">{session.title}</div>
                    <span
                      className="text-[12px] font-medium px-2.5 py-0.5 rounded-full shrink-0"
                      style={{ backgroundColor: badge.tint, color: badge.ink }}
                    >
                      {badge.label}
                    </span>
                  </div>
                  {session.summary && (
                    <p className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                      {session.summary}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                    <span>
                      {session.source.replace('sources/github/', '')} · {session.branch}
                    </span>
                    {session.prUrl && (
                      <button
                        type="button"
                        onClick={() => void openExternal(session.prUrl!)}
                        className="inline-flex items-center gap-1 font-medium cursor-pointer"
                        style={{ color: 'var(--svc-mail-ink)' }}
                      >
                        PR #{session.prNumber ?? 'view'}
                        <ExternalLink size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 surface-panel p-5 sm:p-6 space-y-4">
          <h2 className="text-[16px] font-semibold">{t(lang, 'julesNewHeading')}</h2>

          <div>
            <label htmlFor="jules-repo" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh' ? 'GitHub 仓库' : 'Repository'}
            </label>
            <select
              id="jules-repo"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                const found = sources.find((s) => s.name === e.target.value);
                if (found) setBranch(found.defaultBranch);
              }}
              className="field-input w-full h-10 px-3"
            >
              {sources.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.owner}/{s.repo}
                </option>
              ))}
              {sources.length === 0 && (
                <option value="">{lang === 'zh' ? '请先在连接向导添加 Jules 密钥' : 'Add Jules key in Setup'}</option>
              )}
            </select>
          </div>

          <div>
            <label htmlFor="jules-branch" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh' ? '基础分支' : 'Starting branch'}
            </label>
            <input
              id="jules-branch"
              type="text"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="field-input w-full h-10 px-3"
            />
          </div>

          <div>
            <label htmlFor="jules-prompt" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh' ? '想让它完成什么？' : 'Task instructions'}
            </label>
            <textarea
              id="jules-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                lang === 'zh'
                  ? '例如：帮我修复登录页暗色对比度，并补上对应的回归测试。'
                  : 'e.g. Fix dark mode contrast on settings page and add regression tests.'
              }
              className="field-input w-full p-3 resize-none"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
            <input
              type="checkbox"
              checked={addFollowup}
              onChange={(e) => setAddFollowup(e.target.checked)}
            />
            {lang === 'zh' ? '完成后提醒我验收 PR' : 'Add a review reminder to Tasks'}
          </label>

          <button
            type="button"
            disabled={busy || !source || !prompt.trim()}
            onClick={() => void handleDispatch()}
            className="btn-primary w-full"
          >
            {busy ? (lang === 'zh' ? '正在派发...' : 'Assigning...') : t(lang, 'dispatchBtn')}
          </button>
        </section>
      </div>
    </div>
  );
}
