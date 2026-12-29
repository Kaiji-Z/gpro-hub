import {
  CheckCircle2,
  ChevronDown,
  Circle,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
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

export function SetupWizardView({ api, setup, lang, onRefresh, onNotify }: SetupWizardViewProps) {
  const [secretText, setSecretText] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [showVaultDetail, setShowVaultDetail] = useState(false);
  const [preset, setPreset] = useState<'all' | 'workspace' | 'notebook' | 'core'>('all');
  const [julesKey, setJulesKey] = useState('');
  const [busy, setBusy] = useState(false);

  if (!setup) {
    return <div className="surface-panel p-6 h-40 animate-pulse" aria-label="Loading setup status" />;
  }

  const steps = [
    {
      title: lang === 'zh' ? '创建免费项目' : 'Free Google project',
      done: setup.clientSecret.configured,
    },
    {
      title: lang === 'zh' ? '开启常用接口' : 'Enable APIs',
      done: setup.clientSecret.configured,
    },
    {
      title: lang === 'zh' ? '拖入凭证并授权' : 'Upload & authorize',
      done: setup.oauth.connected,
    },
    {
      title: lang === 'zh' ? '可选：Jules 密钥' : 'Optional Jules key',
      done: setup.jules.configured,
    },
  ];

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setBusy(true);
    try {
      await api.importClientSecret(text);
      await onRefresh();
      onNotify(lang === 'zh' ? '凭证文件已安全保存至本机' : 'Credentials saved securely on this Mac');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePasteImport = async () => {
    if (!secretText.trim()) return;
    setBusy(true);
    try {
      await api.importClientSecret(secretText);
      setSecretText('');
      setShowPaste(false);
      await onRefresh();
      onNotify(lang === 'zh' ? '凭证已安全保存' : 'Credentials saved');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAuthorize = async () => {
    setBusy(true);
    try {
      const res = await api.startOAuth(preset);
      await openExternal(res.authUrl);
      onNotify(
        lang === 'zh'
          ? '已在浏览器打开 Google 授权页，完成后回到这里点右上角刷新。'
          : 'Google sign-in opened in Chrome. Come back and click Refresh once approved.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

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
        <p className="text-[14px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'setupSubtitle')}
        </p>
      </div>

      {/* Horizontal Step Progress Strip */}
      <div className="surface-panel p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {steps.map((step, idx) => (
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

      {/* Step 1 & 2 */}
      <section className="surface-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold">
            {lang === 'zh' ? '1. 创建免费 Google 项目（无需绑卡）' : '1. Create a free Google Cloud project'}
          </h2>
          <span
            className="text-[12px] font-medium px-2.5 py-0.5 rounded-full"
            style={{ backgroundColor: 'var(--svc-drive-tint)', color: 'var(--svc-drive-ink)' }}
          >
            {lang === 'zh' ? '完全免费' : 'Free tier'}
          </span>
        </div>
        <p className="text-[13.5px] max-w-[68ch]" style={{ color: 'var(--ink-secondary)' }}>
          {lang === 'zh'
            ? '点击下面按钮创建一个属于你自己的桌面应用凭证，不用经过任何第三方服务器，也不用申请审核。'
            : 'Create your own Desktop App credential directly inside Google Cloud. No third-party servers ever see your tokens.'}
        </p>

        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={() => void openExternal(setup.links.gcpCreateProject)} className="btn-secondary">
            {lang === 'zh' ? '创建项目' : 'Create project'}
            <ExternalLink size={13} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => void openExternal(setup.links.gcpOAuthConsent)} className="btn-secondary">
            {lang === 'zh' ? '配置同意屏幕' : 'Consent screen'}
            <ExternalLink size={13} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => void openExternal(setup.links.gcpCredentials)} className="btn-secondary">
            {lang === 'zh' ? '下载桌面端 JSON 凭证' : 'Download Desktop JSON'}
            <ExternalLink size={13} aria-hidden="true" />
          </button>
        </div>

        <div className="pt-2 hairline-t space-y-2.5">
          <div className="text-[13px] font-semibold">
            {lang === 'zh' ? '2. 一键开启需要的功能接口' : '2. Enable the Google APIs you want'}
          </div>
          <div className="flex flex-wrap gap-2">
            {setup.links.apiEnablement.map((apiItem) => (
              <button
                key={apiItem.id}
                type="button"
                onClick={() => void openExternal(apiItem.url)}
                className="btn-quiet surface-inset h-8 px-3 text-[12.5px]"
              >
                {apiItem.label}
                <ExternalLink size={12} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Step 3: Drag & drop JSON + Chrome Authorize */}
      <section className="surface-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <ShieldCheck size={17} aria-hidden="true" style={{ color: 'var(--svc-drive-ink)' }} />
            {lang === 'zh' ? '3. 拖入凭证文件并在 Chrome 授权' : '3. Drop your credentials file and sign in'}
          </h2>
          <span className="text-[12.5px]" style={{ color: 'var(--ink-muted)' }}>
            {setup.oauth.connected
              ? setup.oauth.email ?? (lang === 'zh' ? '已授权' : 'Connected')
              : lang === 'zh' ? '尚未连接' : 'Not connected'}
          </span>
        </div>

        <label
          className="surface-inset border border-dashed flex flex-col items-center justify-center gap-2 p-6 text-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <Upload size={20} aria-hidden="true" style={{ color: 'var(--ink-secondary)' }} />
          <span className="text-[14px] font-medium">
            {setup.clientSecret.configured
              ? lang === 'zh'
                ? '已导入凭证文件（点击可重新更换）'
                : 'Credentials imported (click to replace)'
              : lang === 'zh'
                ? '拖入或点击选择 Google 下载的 JSON 凭证文件'
                : 'Drop or click to select your downloaded Google JSON file'}
          </span>
          <span className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'zh' ? '文件仅保存在本机，不会上传到网络' : 'Stored strictly on this Mac, never uploaded'}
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
          {lang === 'zh' ? '也可以直接粘贴文件内容' : 'Or paste JSON contents instead'}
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
              onClick={() => void handlePasteImport()}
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
            onChange={(e) => setPreset(e.target.value as 'all' | 'workspace' | 'notebook' | 'core')}
            className="field-input h-10 px-3 flex-1"
          >
            <option value="all">
              {lang === 'zh' ? '全部推荐功能（邮件草稿 + 日历 + 云盘 + 知识库）' : 'All recommended (Mail draft + Calendar + Drive + Notebook)'}
            </option>
            <option value="workspace">
              {lang === 'zh' ? '仅日常办公（邮件草稿 + 日历 + 云盘 + 待办）' : 'Everyday Office only'}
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
            {lang === 'zh' ? '在 Chrome 中安全授权' : 'Sign in with Chrome'}
          </button>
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

      {/* Step 4: Optional Jules Key */}
      <section className="surface-panel p-5 sm:p-6 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <KeyRound size={17} aria-hidden="true" style={{ color: 'var(--svc-jules-ink)' }} />
            {lang === 'zh' ? '4. 可选：连接 Jules 云端编程' : '4. Optional: Connect Jules'}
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
            <div className="surface-inset mt-2 p-3.5 text-[12px] space-y-1" style={{ color: 'var(--ink-secondary)' }}>
              <div>{setup.vault.vaultDir}</div>
              <div>
                {lang === 'zh' ? '目录权限：' : 'Folder permissions: '}
                {setup.vault.dirMode ?? 'pending'} ({setup.vault.dirSecure ? 'OK' : 'Check'})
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
