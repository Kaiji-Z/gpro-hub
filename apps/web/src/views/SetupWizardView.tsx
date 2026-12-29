import {
  Bot,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  Download,
  ExternalLink,
  Info,
  KeyRound,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import type { ApiClient, SetupStatus } from '../lib/api';
import { openExternal } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface SetupWizardViewProps {
  api: ApiClient;
  setup: SetupStatus | null;
  lang: Lang;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

const CORE_ENABLE_URL =
  'https://console.cloud.google.com/apis/enableflow?apiid=gmail.googleapis.com,calendar-json.googleapis.com,drive.googleapis.com,docs.googleapis.com,tasks.googleapis.com,people.googleapis.com';
const NOTEBOOK_ENABLE_URL =
  'https://console.cloud.google.com/apis/enableflow?apiid=notebook.googleapis.com';
const AUTH_OVERVIEW_URL = 'https://console.cloud.google.com/auth/overview';
const AUTH_AUDIENCE_URL = 'https://console.cloud.google.com/auth/audience';
const AUTH_CLIENTS_CREATE_URL = 'https://console.cloud.google.com/auth/clients/create';

function withProject(baseUrl: string, rawProjectId: string): string {
  const id = rawProjectId.trim();
  if (!id) return baseUrl;
  const sep = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${sep}project=${encodeURIComponent(id)}`;
}

function StepList({ items }: { items: Array<{ key: string; content: React.ReactNode }> }) {
  return (
    <ol className="space-y-1.5 pl-0 m-0 list-none text-[13px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
      {items.map((item, idx) => (
        <li key={item.key} className="flex items-start gap-2">
          <span
            className="w-5 h-5 rounded-full text-[12px] font-semibold tabular-nums flex items-center justify-center shrink-0 mt-0.5"
            style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--ink-primary)' }}
            aria-hidden="true"
          >
            {idx + 1}
          </span>
          <span className="min-w-0 flex-1">{item.content}</span>
        </li>
      ))}
    </ol>
  );
}

export function SetupWizardView({ api, setup, lang, onRefresh, onNotify }: SetupWizardViewProps) {
  const [projectId, setProjectId] = useState('');
  const [secretText, setSecretText] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [showVaultDetail, setShowVaultDetail] = useState(false);
  const [showAgentGuide, setShowAgentGuide] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  // Default to workspace (6 core APIs) so users are never blocked by Notebook preview API access.
  const [preset, setPreset] = useState<'workspace' | 'all' | 'notebook' | 'core'>('workspace');
  const [julesKey, setJulesKey] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (setup?.clientSecret.projectId && !projectId) {
      setProjectId(setup.clientSecret.projectId);
    }
  }, [setup?.clientSecret.projectId]);

  if (!setup) {
    return <div className="surface-panel p-6 h-40 animate-pulse" aria-label="Loading setup status" />;
  }

  const trimmedProjectId = projectId.trim();

  const progressSteps = [
    {
      title: lang === 'zh' ? '准备 Google 凭证' : 'Prepare Google JSON',
      done: setup.clientSecret.configured,
    },
    {
      title: lang === 'zh' ? '导入 JSON 文件' : 'Import JSON file',
      done: setup.clientSecret.configured,
    },
    {
      title: lang === 'zh' ? 'Chrome 授权登录' : 'Authorize in Chrome',
      done: setup.oauth.connected,
    },
    {
      title: lang === 'zh' ? '可选：Jules 密钥' : 'Optional: Jules key',
      done: setup.jules.configured,
    },
  ];

  const importJsonText = async (text: string) => {
    setBusy(true);
    try {
      const res = await api.importClientSecret(text);
      if (res.projectId) {
        setProjectId(res.projectId);
      }
      setSecretText('');
      setShowPaste(false);
      await onRefresh();
      onNotify(lang === 'zh' ? '凭证文件已安全保存至本机' : 'Credentials saved securely on this Mac');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await importJsonText(await file.text());
    e.target.value = '';
  };

  const handleDrop = async (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await importJsonText(await file.text());
  };

  const handleAuthorize = async () => {
    setBusy(true);
    try {
      const res = await api.startOAuth(preset);
      await openExternal(res.authUrl);
      onNotify(
        lang === 'zh'
          ? '已在浏览器打开 Google 授权页，完成后回到这里点右上角刷新。'
          : 'Google sign-in opened in Chrome. Return here and click Refresh once approved.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleImportDownloads = async () => {
    setBusy(true);
    try {
      const res = await api.importClientSecretFromDownloads(false);
      if (res.projectId) {
        setProjectId(res.projectId);
      }
      await onRefresh();
      onNotify(
        lang === 'zh'
          ? `已从下载目录安全导入（项目：${res.projectId || '已识别'}）${res.removedSource ? '，原文件已清理' : ''}`
          : `Imported securely from Downloads (${res.projectId || 'ok'})${res.removedSource ? ', source removed' : ''}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const agentPromptText =
    lang === 'zh'
      ? [
          '请帮我用零密钥窥探方式安全配置 gpro-hub（严格遵守隐私边界）：',
          '1. 若浏览器导入态失效，请停下来让我亲手原生登录 Google；不要索要或记录密码。',
          '2. 创建免费 Google Cloud 项目 gpro-hub（跳过结算/试用提示），用 enableflow 一次性开启 6 个核心 API（gmail, calendar-json, drive, docs, tasks, people）以及免费的 notebook.googleapis.com。',
          '3. 填写 OAuth 同意屏幕前 3 步，到「我同意 Google API 服务：用户数据政策」复选框时停下来由我本人勾选；若发布应用要求品牌链接，改为在 Audience → Test users 添加我自己的 Gmail。',
          '4. 创建「桌面应用 / Desktop app」客户端（如出现 AI-powered agent 勾选框请勾选）。切勿截图或读取弹窗里的 client_secret！停下来让我亲手点「Download JSON → OK」。',
          '5. 我下载完成后，请运行 `gpro-hub setup import-downloads --json` 盲导入并清理下载目录，再调用本地授权接口帮我打开 Chrome 同意页，停在最终「允许 / Allow」按钮前由我本人确认。',
        ].join('\n')
      : [
          'Please safely configure gpro-hub using the zero-secret agent protocol:',
          '1. If the browser session is signed out, pause for me to sign in natively to Google; never ask for passwords.',
          '2. Create a free Google Cloud project named gpro-hub (skip billing/trial prompts) and batch-enable the 6 core APIs (gmail, calendar-json, drive, docs, tasks, people) plus notebook.googleapis.com.',
          '3. Complete the first 3 steps of OAuth consent setup and stop before the User Data Policy checkbox for me to check personally. If Publish asks for branding URLs, add my Gmail under Audience → Test users instead.',
          '4. Create a Desktop app OAuth client (tick "AI-powered agent" if shown). NEVER screenshot or read the secret dialog! Pause for me to click Download JSON → OK.',
          '5. Once downloaded, run `gpro-hub setup import-downloads --json` to blindly import into ~/.gpro-hub (0600) and remove the Downloads copy, then open the Chrome consent URL and stop before Allow.',
        ].join('\n');

  const handleSaveJules = async () => {
    if (!julesKey.trim()) return;
    setBusy(true);
    try {
      await api.saveJulesKey(julesKey.trim());
      setJulesKey('');
      await onRefresh();
      onNotify(lang === 'zh' ? 'Jules 密钥已安全保存' : 'Jules key saved');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'setupTitle')}</h1>
        <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'setupSubtitle')}
        </p>
      </div>

      {/* Horizontal Step Progress Strip */}
      <div className="surface-panel p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {progressSteps.map((step, idx) => (
          <div key={step.title} className="surface-inset px-3.5 py-2.5 flex items-center gap-2.5">
            {step.done ? (
              <CheckCircle2 size={17} aria-hidden="true" style={{ color: 'var(--svc-drive-ink)', flexShrink: 0 }} />
            ) : (
              <Circle size={17} aria-hidden="true" style={{ color: 'var(--svc-flow-ink)', flexShrink: 0 }} />
            )}
            <div className="min-w-0">
              <div className="text-[12px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'zh' ? `第 ${idx + 1} 步` : `Step ${idx + 1}`}
              </div>
              <div className="text-[13.5px] font-semibold truncate">{step.title}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Zero-Secret Agent Auto-Setup Banner */}
      <section className="surface-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowAgentGuide((v) => !v)}
            className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
          >
            <div
              className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--svc-jules-tint)', color: 'var(--svc-jules-ink)' }}
            >
              <Bot size={17} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold flex items-center gap-1.5">
                {lang === 'zh' ? '让 AI 助理安全代配（零密钥窥探）' : 'Let Your AI Agent Set It Up Safely'}
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className={`transition-transform ${showAgentGuide ? 'rotate-180' : ''}`}
                />
              </div>
              <div className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh'
                  ? '把繁琐的云端表单交给 Orca / Claude Code / Antigravity，关键同意与密钥由本人亲手点。'
                  : 'Automate tedious Console forms while keeping sign-in, policies, and JSON downloads strictly in your hands.'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(agentPromptText);
              onNotify(lang === 'zh' ? '已复制安全代配提示词' : 'Copied safe agent setup prompt');
            }}
            className="btn-secondary shrink-0"
          >
            <Copy size={13} aria-hidden="true" />
            {lang === 'zh' ? '复制安全代配提示词' : 'Copy safe setup prompt'}
          </button>
        </div>

        {showAgentGuide && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2 hairline-t">
            <div className="surface-inset p-4 space-y-2 text-[13px]">
              <div className="font-semibold" style={{ color: 'var(--svc-jules-ink)' }}>
                {lang === 'zh' ? 'Agent 自动代劳' : 'Agent automates'}
              </div>
              <ul className="m-0 pl-4 space-y-1" style={{ color: 'var(--ink-secondary)' }}>
                <li>{lang === 'zh' ? '新建免费 Google Cloud 项目' : 'Creates free Google Cloud project'}</li>
                <li>{lang === 'zh' ? '一键开启 6+1 个 API（含免绑卡 Notebook）' : 'Batch-enables 6+1 APIs (incl. free Notebook)'}</li>
                <li>{lang === 'zh' ? '填 OAuth 同意屏幕前 3 步与添加测试用户' : 'Fills consent basics and adds Test user'}</li>
                <li>{lang === 'zh' ? '创建桌面客户端、盲导入 JSON、检测系统代理' : 'Creates Desktop client, blind-imports JSON, checks proxy'}</li>
              </ul>
            </div>
            <div className="surface-inset p-4 space-y-2 text-[13px]">
              <div className="font-semibold" style={{ color: 'var(--svc-drive-ink)' }}>
                {lang === 'zh' ? '仅由本人亲手点击（零密钥窥探）' : 'You click personally (zero secret exposure)'}
              </div>
              <ul className="m-0 pl-4 space-y-1" style={{ color: 'var(--ink-secondary)' }}>
                <li>{lang === 'zh' ? '原生登录 Google 账号' : 'Native Google sign-in'}</li>
                <li>{lang === 'zh' ? '勾选「用户数据政策」复选框' : 'Check User Data Policy checkbox'}</li>
                <li>{lang === 'zh' ? '弹窗中亲手点「下载 JSON → 确定」' : 'Click Download JSON → OK in dialog'}</li>
                <li>{lang === 'zh' ? '最终 OAuth 权限页面点「允许」' : 'Click Allow on final consent screen'}</li>
              </ul>
            </div>
          </div>
        )}
      </section>

      {/* Step 1: Zero-Guesswork 1.1 -> 1.4 Click-by-Click Walkthrough */}
      <section className="surface-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 hairline-b">
          <div>
            <h2 className="text-[16px] font-semibold">
              {lang === 'zh' ? '1. 准备免费的 Google 桌面端凭证（照着点 4 次）' : '1. Get a free Google Desktop JSON (4 guided clicks)'}
            </h2>
            <p className="text-[13px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh'
                ? '全程无需绑定银行卡、无需提交审核。下面每一步都标出了网页里的准确中英文按钮名称。'
                : 'No credit card or verification review required. Every micro-step names the exact button labels shown on Google Cloud Console.'}
            </p>
          </div>
          <span
            className="text-[12px] font-medium px-2.5 py-0.5 rounded-full shrink-0"
            style={{ backgroundColor: 'var(--svc-drive-tint)', color: 'var(--svc-drive-ink)' }}
          >
            {lang === 'zh' ? '完全免费，免绑卡' : 'Free, no card needed'}
          </span>
        </div>

        <div className="divider-list">
          {/* 1.1 Create Free Project */}
          <div className="py-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[14.5px] font-semibold tabular-nums">
                {lang === 'zh' ? '1.1 创建免费 Google 项目' : '1.1 Create a free Google Cloud project'}
              </h3>
              <button
                type="button"
                onClick={() => void openExternal(setup.links.gcpCreateProject)}
                className="btn-secondary h-9 shrink-0"
              >
                {lang === 'zh' ? '打开创建项目页' : 'Open Create Project'}
                <ExternalLink size={13} aria-hidden="true" />
              </button>
            </div>

            <StepList
              items={
                lang === 'zh'
                  ? [
                      {
                        key: 'name',
                        content: (
                          <>
                            项目名称（Project name）填 <strong>gpro-hub</strong>，直接点蓝色 <strong>「创建 / Create」</strong>。如果弹出免费试用或结算提示，直接跳过或关掉，不用绑卡。
                          </>
                        ),
                      },
                      {
                        key: 'select',
                        content: (
                          <>
                            等右上角小铃铛提示创建完成，点击里面的 <strong>「选择项目 / Select project」</strong>。
                          </>
                        ),
                      },
                      {
                        key: 'pid',
                        content: (
                          <>
                            （可选）把浏览器地址栏 <strong>?project=xxxx</strong> 后面的项目 ID 贴到下面输入框，1.2 到 1.4 的按钮就会自动精准打开这个项目。
                          </>
                        ),
                      },
                    ]
                  : [
                      {
                        key: 'name',
                        content: (
                          <>
                            Enter <strong>gpro-hub</strong> in Project name and click blue <strong>Create</strong>. Close or skip any free-trial or billing banner — no card is needed.
                          </>
                        ),
                      },
                      {
                        key: 'select',
                        content: (
                          <>
                            Wait for the top-right notification bell to finish, then click <strong>Select project</strong>.
                          </>
                        ),
                      },
                      {
                        key: 'pid',
                        content: (
                          <>
                            (Optional) Paste the project ID from <strong>?project=xxxx</strong> in your browser address bar below so steps 1.2–1.4 open this project directly.
                          </>
                        ),
                      },
                    ]
              }
            />

            <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-2.5 max-w-xl">
              <label htmlFor="gcp-project-id" className="text-[12.5px] font-medium shrink-0" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '项目 ID（选填）' : 'Project ID (optional)'}
              </label>
              <input
                id="gcp-project-id"
                type="text"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                placeholder={lang === 'zh' ? '例如 gpro-hub-482910，选填' : 'e.g. gpro-hub-482910'}
                className="field-input flex-1 h-9 px-3 text-[13px]"
              />
              {trimmedProjectId && (
                <span
                  className="text-[12px] font-medium px-2.5 py-1 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--svc-mail-tint)', color: 'var(--svc-mail-ink)' }}
                >
                  {lang === 'zh' ? '已自动绑定后续链接' : 'Links scoped'}
                </span>
              )}
            </div>
          </div>

          {/* 1.2 Enable APIs */}
          <div className="py-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[14.5px] font-semibold tabular-nums">
                {lang === 'zh' ? '1.2 一键开启 Google API' : '1.2 Enable Google APIs in one click'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openExternal(withProject(CORE_ENABLE_URL, trimmedProjectId))}
                  className="btn-primary h-9 shrink-0"
                >
                  {lang === 'zh' ? '一键开启 6 个核心 API' : 'Enable 6 Core APIs'}
                  <ExternalLink size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void openExternal(withProject(NOTEBOOK_ENABLE_URL, trimmedProjectId))}
                  className="btn-quiet surface-inset h-9 px-3 text-[12.5px] shrink-0"
                >
                  {lang === 'zh' ? '可选：Notebook 预览 API' : 'Optional: Notebook API'}
                  <ExternalLink size={12} aria-hidden="true" />
                </button>
              </div>
            </div>

            <StepList
              items={
                lang === 'zh'
                  ? [
                      {
                        key: 'top',
                        content: (
                          <>
                            打开网页后，先确认顶部左上角选中的项目是 <strong>{trimmedProjectId || 'gpro-hub'}</strong>。
                          </>
                        ),
                      },
                      {
                        key: 'next',
                        content: (
                          <>
                            依次点击蓝色 <strong>「下一步 / Next」</strong> → 蓝色 <strong>「启用 / Enable」</strong>，等几秒钟进度条跑完即可（一次打包开启 Gmail、日历、Drive、Docs、Tasks、通讯录）。
                          </>
                        ),
                      },
                      {
                        key: 'nb',
                        content: (
                          <>
                            Gemini Notebook 接口目前仍在预览阶段，如果启用失败不影响任何基础办公功能，可先跳过。
                          </>
                        ),
                      },
                    ]
                  : [
                      {
                        key: 'top',
                        content: (
                          <>
                            Confirm the top-left project selector shows <strong>{trimmedProjectId || 'gpro-hub'}</strong>.
                          </>
                        ),
                      },
                      {
                        key: 'next',
                        content: (
                          <>
                            Click blue <strong>Next</strong>, then blue <strong>Enable</strong>, and wait a few seconds. This enables Gmail, Calendar, Drive, Docs, Tasks, and Contacts all at once.
                          </>
                        ),
                      },
                      {
                        key: 'nb',
                        content: (
                          <>
                            The Gemini Notebook preview API is optional — skip it if your project does not have preview access yet.
                          </>
                        ),
                      },
                    ]
              }
            />
          </div>

          {/* 1.3 OAuth Consent Screen & Audience */}
          <div className="py-5 space-y-4">
            <h3 className="text-[14.5px] font-semibold tabular-nums">
              {lang === 'zh'
                ? '1.3 配置 OAuth 同意屏幕与使用权限（防 403 报错关键一步）'
                : '1.3 Configure OAuth consent screen & audience (avoids 403 errors)'}
            </h3>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="surface-inset p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold">
                    {lang === 'zh' ? '第一步：填写应用信息' : 'Part A: App information'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void openExternal(withProject(AUTH_OVERVIEW_URL, trimmedProjectId))}
                    className="btn-secondary h-8 text-[12.5px]"
                  >
                    {lang === 'zh' ? '去配置应用' : 'Configure app'}
                    <ExternalLink size={12} aria-hidden="true" />
                  </button>
                </div>
                <StepList
                  items={
                    lang === 'zh'
                      ? [
                          { key: 'a1', content: <>点蓝色 <strong>「开始 / Get started」</strong>。</> },
                          { key: 'a2', content: <>应用名称填 <strong>gpro-hub</strong>，支持邮箱选你自己的 Gmail → 下一步。</> },
                          { key: 'a3', content: <>目标群体选 <strong>「外部 / External」</strong> → 下一步。</> },
                          { key: 'a4', content: <>联系邮箱填你自己的 Gmail → 下一步。</> },
                          {
                            key: 'a5',
                            content: (
                              <>
                                勾选 <strong>「我同意 Google API 服务：用户数据政策」</strong> → 点 <strong>「继续 / Continue」</strong> → 点 <strong>「创建 / Create」</strong>。
                              </>
                            ),
                          },
                        ]
                      : [
                          { key: 'a1', content: <>Click blue <strong>Get started</strong>.</> },
                          { key: 'a2', content: <>App name: <strong>gpro-hub</strong>, Support email: your Gmail → Next.</> },
                          { key: 'a3', content: <>Audience: pick <strong>External</strong> → Next.</> },
                          { key: 'a4', content: <>Contact email: enter your Gmail → Next.</> },
                          {
                            key: 'a5',
                            content: (
                              <>
                                Check <strong>I agree to the Google API Services: User Data Policy</strong> → <strong>Continue</strong> → <strong>Create</strong>.
                              </>
                            ),
                          },
                        ]
                  }
                />
              </div>

              <div className="surface-inset p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold">
                    {lang === 'zh' ? '第二步：放行你自己的账号' : 'Part B: Allow your Gmail'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void openExternal(withProject(AUTH_AUDIENCE_URL, trimmedProjectId))}
                    className="btn-secondary h-8 text-[12.5px]"
                  >
                    {lang === 'zh' ? '发布或加测试用户' : 'Publish / Test users'}
                    <ExternalLink size={12} aria-hidden="true" />
                  </button>
                </div>
                <StepList
                  items={
                    lang === 'zh'
                      ? [
                          {
                            key: 'b1',
                            content: (
                              <>
                                <strong>推荐做法：</strong>点击 <strong>「发布应用 / Publish app」→「确认 / Confirm」</strong>，这样本机授权会长期自动续期，不用每 7 天重新登录。
                              </>
                            ),
                          },
                          {
                            key: 'b2',
                            content: (
                              <>
                                <strong>备选做法：</strong>如果暂时不想发布，就在下方 <strong>「测试用户 / Test users」</strong> 点 <strong>「+ 添加用户 / + Add users」</strong>，填入你自己的 Gmail 并点保存。
                              </>
                            ),
                          },
                        ]
                      : [
                          {
                            key: 'b1',
                            content: (
                              <>
                                <strong>Recommended:</strong> Click <strong>Publish app → Confirm</strong> so your local token keeps renewing automatically instead of expiring every 7 days.
                              </>
                            ),
                          },
                          {
                            key: 'b2',
                            content: (
                              <>
                                <strong>Alternative:</strong> Under <strong>Test users</strong>, click <strong>+ Add users</strong>, enter your own Gmail address, and click Save.
                              </>
                            ),
                          },
                        ]
                  }
                />
              </div>
            </div>
          </div>

          {/* 1.4 Create Desktop Client & Download JSON */}
          <div className="pt-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[14.5px] font-semibold tabular-nums">
                {lang === 'zh' ? '1.4 创建桌面客户端并下载 JSON 凭证' : '1.4 Create Desktop client & download JSON'}
              </h3>
              <button
                type="button"
                onClick={() => void openExternal(withProject(AUTH_CLIENTS_CREATE_URL, trimmedProjectId))}
                className="btn-secondary h-9 shrink-0"
              >
                {lang === 'zh' ? '打开创建客户端页' : 'Open Create Client'}
                <ExternalLink size={13} aria-hidden="true" />
              </button>
            </div>

            <StepList
              items={
                lang === 'zh'
                  ? [
                      {
                        key: 'c1',
                        content: (
                          <>
                            应用类型（Application type）下拉菜单选 <strong>「桌面应用 / Desktop app」</strong>。
                          </>
                        ),
                      },
                      {
                        key: 'c2',
                        content: (
                          <>
                            名称保持默认或填 <strong>gpro-hub</strong>，点蓝色 <strong>「创建 / Create」</strong>。
                          </>
                        ),
                      },
                      {
                        key: 'c3',
                        content: (
                          <>
                            在弹出的窗口里点 <strong>「下载 JSON / Download JSON」</strong> 保存到本机「下载」文件夹，然后点 <strong>「确定 / OK」</strong>。
                          </>
                        ),
                      },
                    ]
                  : [
                      {
                        key: 'c1',
                        content: (
                          <>
                            Open the Application type dropdown and choose <strong>Desktop app</strong>.
                          </>
                        ),
                      },
                      {
                        key: 'c2',
                        content: (
                          <>
                            Leave the name or enter <strong>gpro-hub</strong>, then click blue <strong>Create</strong>.
                          </>
                        ),
                      },
                      {
                        key: 'c3',
                        content: (
                          <>
                            In the confirmation dialog, click <strong>Download JSON</strong> to save the file into Downloads, then click <strong>OK</strong>.
                          </>
                        ),
                      },
                    ]
              }
            />
          </div>
        </div>
      </section>

      {/* Step 2 & 3: Import JSON + Chrome Authorize */}
      <section className="surface-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <ShieldCheck size={17} aria-hidden="true" style={{ color: 'var(--svc-drive-ink)' }} />
            {lang === 'zh' ? '2. 导入 JSON 凭证并在 Chrome 授权' : '2. Import JSON & sign in with Chrome'}
          </h2>
          <span className="text-[12.5px]" style={{ color: 'var(--ink-muted)' }}>
            {setup.oauth.connected
              ? setup.oauth.email ?? (lang === 'zh' ? '已授权' : 'Connected')
              : lang === 'zh' ? '尚未连接' : 'Not connected'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleImportDownloads()}
            className="btn-primary h-10 px-4 shrink-0"
          >
            <Download size={15} aria-hidden="true" />
            {lang === 'zh' ? '一键从「下载」文件夹安全导入' : 'Import from Downloads safely'}
          </button>
          <span className="text-[12.5px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'zh'
              ? '自动查找最新 client_secret*.json，保存后立即清理原文件'
              : 'Finds newest client_secret*.json, saves (0600), and removes the Downloads copy'}
          </span>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => void handleDrop(e)}
          className="surface-inset border border-dashed flex flex-col items-center justify-center gap-2 p-6 text-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
          style={{
            borderColor: dragOver ? 'var(--accent-focus)' : 'var(--border-strong)',
            backgroundColor: dragOver ? 'var(--svc-mail-tint)' : undefined,
          }}
        >
          <Upload size={20} aria-hidden="true" style={{ color: 'var(--ink-secondary)' }} />
          <span className="text-[14px] font-medium">
            {setup.clientSecret.configured
              ? lang === 'zh'
                ? '已导入凭证文件（拖入或点击可重新更换）'
                : 'Credentials imported (drop or click to replace)'
              : lang === 'zh'
                ? '把刚下载的 JSON 文件拖到这里，或点击选择'
                : 'Drop the downloaded JSON file here, or click to browse'}
          </span>
          <span className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'zh'
              ? setup.clientSecret.configured && setup.clientSecret.projectId
                ? `当前项目：${setup.clientSecret.projectId} · 仅存本机`
                : '文件仅保存在本机电脑，不会上传到任何服务器'
              : setup.clientSecret.configured && setup.clientSecret.projectId
                ? `Project: ${setup.clientSecret.projectId} · stored locally only`
                : 'Stored strictly on this Mac, never uploaded'}
          </span>
          <input type="file" accept="application/json,.json" onChange={(e) => void handleFile(e)} className="hidden" />
        </label>

        <button
          type="button"
          onClick={() => setShowPaste((v) => !v)}
          className="btn-quiet text-[12.5px] h-7 px-2"
        >
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`transition-transform ${showPaste ? 'rotate-180' : ''}`}
          />
          {lang === 'zh' ? '也可以直接粘贴 JSON 内容' : 'Or paste JSON contents instead'}
        </button>

        {showPaste && (
          <div className="space-y-2">
            <textarea
              rows={3}
              value={secretText}
              onChange={(e) => setSecretText(e.target.value)}
              placeholder='{"installed": {"client_id": "...", "client_secret": "..."}}'
              className="field-input w-full p-3 font-mono text-[12px] resize-none"
            />
            <button
              type="button"
              disabled={busy || !secretText.trim()}
              onClick={() => void importJsonText(secretText)}
              className="btn-secondary"
            >
              {lang === 'zh' ? '导入粘贴内容' : 'Import pasted JSON'}
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <select
            aria-label={lang === 'zh' ? '授权范围' : 'Access scope'}
            value={preset}
            onChange={(e) => setPreset(e.target.value as 'workspace' | 'all' | 'notebook' | 'core')}
            className="field-input h-10 px-3 flex-1"
          >
            <option value="workspace">
              {lang === 'zh'
                ? '基础办公 6 件套（Gmail 草稿 / 日历 / 云盘 / 文档 / 待办 / 通讯录 — 最稳推荐）'
                : 'Core Office 6-pack (Gmail Draft, Calendar, Drive, Docs, Tasks, Contacts — Recommended)'}
            </option>
            <option value="all">
              {lang === 'zh'
                ? '全部功能（含 Gemini Notebook 预览接口）'
                : 'All scopes (includes Gemini Notebook preview API)'}
            </option>
            <option value="notebook">
              {lang === 'zh' ? '仅知识库（Notebook + 云盘只读）' : 'Notebook + Drive read-only'}
            </option>
            <option value="core">
              {lang === 'zh' ? '基础只读（身份信息 + 云盘只读）' : 'Basic read-only'}
            </option>
          </select>
          <button
            type="button"
            disabled={busy || !setup.clientSecret.configured}
            onClick={() => void handleAuthorize()}
            className="btn-primary h-10 px-5 shrink-0"
          >
            {lang === 'zh' ? '在 Chrome 中授权' : 'Authorize in Chrome'}
          </button>
        </div>

        {/* Reassurance callout for Chrome's unverified personal app warning */}
        <div
          className="rounded-[10px] p-4 flex items-start gap-3 text-[13px] leading-relaxed"
          style={{
            backgroundColor: 'var(--svc-flow-tint)',
            color: 'var(--ink-primary)',
          }}
        >
          <Info
            size={17}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
            style={{ color: 'var(--svc-flow-ink)' }}
          />
          <div className="space-y-1 min-w-0">
            <div className="font-semibold" style={{ color: 'var(--svc-flow-ink)' }}>
              {lang === 'zh'
                ? '看到「Google 尚未验证此应用」别慌'
                : 'Seeing "Google hasn’t verified this app"? Totally normal'}
            </div>
            <p style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh' ? (
                <>
                  因为这是你自己刚建的私有个人项目，点击提示页左下角 <strong>「高级 / Advanced」→「转至 gpro-hub（不安全）」</strong>，勾选所需权限后点 <strong>「继续 / Continue」</strong> 即可。所有授权令牌仅保存在你本机 <strong>~/.gpro-hub/</strong>，不会发给任何人。
                </>
              ) : (
                <>
                  Because this is your own private project, click <strong>Advanced → Go to gpro-hub (unsafe)</strong>, check the requested permissions, and click <strong>Continue</strong>. Tokens stay exclusively inside <strong>~/.gpro-hub/</strong> on this Mac.
                </>
              )}
            </p>
          </div>
        </div>

        {setup.oauth.connected && (
          <button
            type="button"
            onClick={async () => {
              await api.disconnectOAuth();
              await onRefresh();
              onNotify(lang === 'zh' ? '已断开本机 Google 授权' : 'Disconnected local Google sign-in');
            }}
            className="btn-quiet text-[12.5px] h-7 px-2"
            style={{ color: 'var(--danger-ink)' }}
          >
            {lang === 'zh' ? '断开并移除本机授权' : 'Disconnect and remove local sign-in'}
          </button>
        )}
      </section>

      {/* Step 3: Optional Jules Key */}
      <section className="surface-panel p-5 sm:p-6 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <KeyRound size={17} aria-hidden="true" style={{ color: 'var(--svc-jules-ink)' }} />
            {lang === 'zh' ? '3. 可选：连接 Jules 云端编程' : '3. Optional: Connect Jules'}
          </h2>
          <button type="button" onClick={() => void openExternal(setup.links.julesSettings)} className="btn-quiet text-[12.5px] h-7 px-2">
            {lang === 'zh' ? '获取密钥' : 'Get key'}
            <ExternalLink size={12} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="password"
            value={julesKey}
            onChange={(e) => setJulesKey(e.target.value)}
            placeholder={
              setup.jules.configured
                ? `${lang === 'zh' ? '已保存' : 'Saved'}: ${setup.jules.apiKeyMasked}`
                : lang === 'zh' ? '粘贴 Jules 密钥...' : 'Paste Jules API key...'
            }
            className="field-input flex-1 h-10 px-3"
          />
          <button
            type="button"
            disabled={busy || !julesKey.trim()}
            onClick={() => void handleSaveJules()}
            className="btn-primary h-10 px-5 shrink-0"
          >
            {lang === 'zh' ? '保存密钥' : 'Save key'}
          </button>
        </div>

        {/* Collapsible Technical Details for Power Users */}
        <div className="pt-2 hairline-t">
          <button
            type="button"
            onClick={() => setShowVaultDetail((v) => !v)}
            className="btn-quiet text-[12px] h-7 px-2"
          >
            <ChevronDown
              size={13}
              aria-hidden="true"
              className={`transition-transform ${showVaultDetail ? 'rotate-180' : ''}`}
            />
            {lang === 'zh' ? '查看本机安全存储详情' : 'View local storage details'}
          </button>
          {showVaultDetail && (
            <div className="surface-inset mt-2 p-3.5 text-[12px] space-y-1.5" style={{ color: 'var(--ink-secondary)' }}>
              <div>{setup.vault.vaultDir}</div>
              <div>
                {lang === 'zh' ? '目录权限：' : 'Folder permissions: '}
                {setup.vault.dirMode ?? 'pending'} ({setup.vault.dirSecure ? 'OK' : 'Check'})
              </div>
              <div>
                {lang === 'zh' ? '系统代理：' : 'System proxy: '}
                {setup.proxy?.active && setup.proxy.url
                  ? lang === 'zh'
                    ? `已自动识别 ${setup.proxy.url}（${setup.proxy.source}）`
                    : `${setup.proxy.url} (${setup.proxy.source})`
                  : lang === 'zh'
                    ? '直连（未检测到系统代理）'
                    : 'Direct (no proxy detected)'}
              </div>
              <div>
                {lang === 'zh' ? 'Antigravity 命令行：' : 'Antigravity CLI: '}
                {setup.antigravity.available ? 'Detected' : 'Not found'}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
