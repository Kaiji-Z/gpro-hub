import { CheckCircle2, Copy, ExternalLink, KeyRound, ShieldAlert, SlidersHorizontal, Sparkles, Terminal } from 'lucide-react';
import { useState } from 'react';
import type { ApiClient, SetupStatus } from '../lib/api';
import { openExternal } from '../lib/bridge';
import { t, type Lang, type PageId } from '../lib/i18n';

interface NeedsYouPanelProps {
  api: ApiClient;
  setup: SetupStatus | null;
  lang: Lang;
  onNavigate?: (page: PageId) => void;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
  compact?: boolean;
}

function shortScopeLabel(scope: string): string {
  const tail = scope.split('/').pop() ?? scope;
  if (tail === 'userinfo.email' || tail === 'email') return 'Email';
  if (tail === 'userinfo.profile' || tail === 'profile') return 'Profile';
  if (tail === 'spreadsheets') return 'Sheets';
  if (tail === 'presentations') return 'Slides';
  if (tail === 'contacts.readonly') return 'Contacts';
  if (tail === 'meetings.space.created') return 'Meet';
  return tail;
}

export function NeedsYouPanel({
  api,
  setup,
  lang,
  onNavigate,
  onNotify,
  compact = false,
}: NeedsYouPanelProps) {
  const [busy, setBusy] = useState(false);

  const needsReauth = Boolean(setup?.oauth.connected && setup?.oauth.needsReauth);
  const notConnected = Boolean(setup && !setup.oauth.connected);

  const handleReauth = async () => {
    if (!setup) return;
    setBusy(true);
    try {
      const targetPreset = setup.oauth.scopePreset === 'core' ? 'workspace' : setup.oauth.scopePreset;
      const res = await api.startOAuth(targetPreset);
      await openExternal(res.authUrl);
      onNotify(
        lang === 'zh'
          ? '已在 Chrome 打开重新授权页面，完成后点右上角刷新。'
          : 'Re-authorization opened in Chrome. Click Refresh after approving.'
      );
    } catch (err) {
      if (setup.oauth.reauthUrl) {
        await openExternal(setup.oauth.reauthUrl);
        onNotify(
          lang === 'zh' ? '已打开重新授权链接。' : 'Opened re-authorization URL.'
        );
      } else {
        onNotify(err instanceof Error ? err.message : String(err), 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="surface-panel p-5 space-y-4" aria-labelledby="needs-you-heading">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="needs-you-heading" className="text-[16px] font-semibold flex items-center gap-2">
            {needsReauth ? (
              <ShieldAlert size={17} aria-hidden="true" style={{ color: 'var(--svc-flow-ink)' }} />
            ) : (
              <CheckCircle2 size={17} aria-hidden="true" style={{ color: 'var(--svc-drive-ink)' }} />
            )}
            {t(lang, 'needsYouTitle')}
          </h2>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
            {t(lang, 'needsYouSubtitle')}
          </p>
        </div>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('setup')}
            className="btn-quiet h-8 text-[12.5px]"
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            {t(lang, 'navSetup')}
          </button>
        )}
      </div>

      {/* Primary OAuth / Re-auth Action */}
      {needsReauth && setup && (
        <div
          className="rounded-[12px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--svc-flow-tint)' }}
        >
          <div className="space-y-1 min-w-0">
            <div className="text-[14px] font-semibold" style={{ color: 'var(--svc-flow-ink)' }}>
              {lang === 'zh'
                ? '需要重新授权以启用 Sheets / Slides / Contacts / Meet'
                : 'Re-authorize to unlock Sheets, Slides, Contacts, and Meet'}
            </div>
            <p className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh' ? '缺少权限：' : 'Missing permissions: '}
              {Array.from(new Set(setup.oauth.missingScopes.map(shortScopeLabel))).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleReauth()}
            className="btn-primary h-9 px-4 shrink-0"
          >
            <ExternalLink size={14} aria-hidden="true" />
            {lang === 'zh' ? '重新授权新权限' : 'Re-authorize scopes'}
          </button>
        </div>
      )}

      {!compact && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* OAuth & Policy */}
          <div className="surface-inset p-3.5 space-y-2 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="text-[13px] font-semibold">
                {lang === 'zh' ? 'OAuth 同意与政策勾选' : 'OAuth consent & policy'}
              </div>
              <p className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                {notConnected
                  ? lang === 'zh'
                    ? '尚未连接真实 Google 账号，须由本人在浏览器完成同意与密钥下载。'
                    : 'Not connected yet. Sign-in, policy checkboxes, and JSON download require you.'
                  : needsReauth
                    ? lang === 'zh'
                      ? '现有授权缺少新权限，请点上方按钮完成一次重新同意。'
                      : 'Your token needs updated scopes — use the re-authorize button above.'
                    : lang === 'zh'
                      ? '当前 OAuth 授权正常，含最新工作台权限。'
                      : 'OAuth connected with required scopes.'}
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('setup')}
                className="btn-secondary h-8 text-[12px] w-fit"
              >
                {t(lang, 'navSetup')}
              </button>
            )}
          </div>

          {/* API Keys */}
          <div className="surface-inset p-3.5 space-y-2 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="text-[13px] font-semibold flex items-center gap-1.5">
                <KeyRound size={13} aria-hidden="true" style={{ color: 'var(--svc-agy-ink)' }} />
                {lang === 'zh' ? '创建 API 密钥' : 'Create API keys'}
              </div>
              <p className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh'
                  ? 'Gemini API Key 须由本人在 Google AI Studio 创建与保管。'
                  : 'Generate and manage Gemini API keys personally in Google AI Studio.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void openExternal('https://aistudio.google.com')}
              className="btn-secondary h-8 text-[12px] w-fit"
            >
              <ExternalLink size={12} aria-hidden="true" />
              Google AI Studio
            </button>
          </div>

          {/* Chrome Web-Only Handoffs */}
          <div className="surface-inset p-3.5 space-y-2 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="text-[13px] font-semibold flex items-center gap-1.5">
                <Sparkles size={13} aria-hidden="true" style={{ color: 'var(--svc-flow-ink)' }} />
                {lang === 'zh' ? '网页专属产品跳转' : 'Web-only Chrome handoffs'}
              </div>
              <p className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh'
                  ? '播客生成、Flow 视频与美区实验室功能在 Chrome 中由本人打开使用。'
                  : 'Audio Overview, Flow Video, and US labs features open directly in Chrome.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void openExternal('https://notebooklm.google.com/')}
                className="btn-quiet h-7 px-2 text-[12px]"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                Gemini Notebook
              </button>
              <button
                type="button"
                onClick={() => void openExternal('https://labs.google/fx/tools/flow')}
                className="btn-quiet h-7 px-2 text-[12px]"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                Flow
              </button>
              <button
                type="button"
                onClick={() => void openExternal('https://antigravity.google.com/')}
                className="btn-quiet h-7 px-2 text-[12px]"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                Remote Agents
              </button>
            </div>
          </div>

          {/* Antigravity Remote Agents (Human-assisted limitation on agy <= 1.6.5) */}
          <div className="surface-inset p-3.5 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="text-[13px] font-semibold flex items-center gap-1.5">
                  <Terminal size={13} aria-hidden="true" style={{ color: 'var(--svc-agy-ink)' }} />
                  {lang === 'zh' ? 'Antigravity 云端代理' : 'Antigravity Remote Agents'}
                </div>
                <span
                  className="px-2 py-0.5 rounded-full text-[12px] font-medium shrink-0"
                  style={{ backgroundColor: 'var(--svc-agy-tint)', color: 'var(--svc-agy-ink)' }}
                >
                  {lang === 'zh' ? '人工协助' : 'Human-assisted'}
                </span>
              </div>
              <p className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh'
                  ? 'agy <= 1.6.5 暂不支持 --remote-agent 搭配 --print，请在终端手动运行或直接前往网页端提交。'
                  : 'agy <= 1.6.5 does not support --print with --remote-agent yet. Send the prompt from a terminal or on the web.'}
              </p>
              <code
                className="block text-[12px] font-mono break-all px-2.5 py-1.5 rounded-[8px]"
                style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)' }}
              >
                agy --remote-agent --model gemini-pro-orchestrator-neon
              </code>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText('agy --remote-agent --model gemini-pro-orchestrator-neon');
                  onNotify(t(lang, 'copied'));
                }}
                className="btn-secondary h-8 text-[12px]"
              >
                <Copy size={12} aria-hidden="true" />
                {t(lang, 'copyCli')}
              </button>
              <button
                type="button"
                onClick={() => void openExternal('https://antigravity.google.com/')}
                className="btn-secondary h-8 text-[12px]"
              >
                <ExternalLink size={12} aria-hidden="true" />
                antigravity.google.com
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
