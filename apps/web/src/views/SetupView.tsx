import {
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  FolderOpen,
  KeyRound,
  ShieldCheck,
  Terminal,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import type { ApiClient, SetupStatus } from '../lib/api';
import { openExternal, openLocalFolder } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface SetupViewProps {
  api: ApiClient;
  setup: SetupStatus | null;
  lang: Lang;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'error') => void;
}

export function SetupView({ api, setup, lang, onRefresh, onNotify }: SetupViewProps) {
  const [clientSecretText, setClientSecretText] = useState('');
  const [preset, setPreset] = useState<'core' | 'workspace' | 'notebook' | 'all'>('all');
  const [julesKey, setJulesKey] = useState('');
  const [busy, setBusy] = useState(false);

  if (!setup) {
    return <div className="text-[13px]" style={{ color: 'var(--text-muted)' }}>Loading diagnostics...</div>;
  }

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setClientSecretText(text);
    setBusy(true);
    try {
      const res = await api.importClientSecret(text);
      onNotify(`Imported client_secret.json (project: ${res.projectId || 'ok'})`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleImportPaste = async () => {
    if (!clientSecretText.trim()) return;
    setBusy(true);
    try {
      const res = await api.importClientSecret(clientSecretText);
      setClientSecretText('');
      onNotify(`Imported client_secret.json (${res.clientIdMasked ?? 'ok'})`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStartOAuth = async () => {
    setBusy(true);
    try {
      const res = await api.startOAuth(preset);
      await openExternal(res.authUrl);
      onNotify(
        lang === 'zh'
          ? '已在浏览器打开 Google OAuth 授权页，完成后点击刷新。'
          : 'Opened Google OAuth consent screen in browser. Click Refresh once complete.'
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
      const res = await api.saveJulesKey(julesKey.trim());
      setJulesKey('');
      onNotify(`Saved Jules API key (${res.apiKeyMasked ?? '0600'})`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    onNotify(t(lang, 'copied'));
  };

  const checklist = [
    { label: 'Vault ~/.gpro-hub (0700 / 0600)', ok: setup.vault.dirSecure },
    { label: 'client_secret.json (Desktop App)', ok: setup.clientSecret.configured },
    { label: 'Google OAuth Loopback Tokens', ok: setup.oauth.connected },
    { label: 'Jules API Key (v1alpha)', ok: setup.jules.configured },
    { label: 'Antigravity CLI (agy /usage)', ok: setup.antigravity.available },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">{t(lang, 'setupTitle')}</h1>
        <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          {t(lang, 'setupDesc')}
        </p>
      </div>

      {/* Diagnostic Checklist */}
      <div className="bento-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {checklist.map((item) => (
          <div
            key={item.label}
            className="p-2.5 rounded-lg flex items-center gap-2 text-[12px]"
            style={{ backgroundColor: 'var(--bg-card-elevated)' }}
          >
            {item.ok ? (
              <CheckCircle2 size={14} style={{ color: 'var(--accent-emerald)' }} />
            ) : (
              <Circle size={14} style={{ color: 'var(--text-muted)' }} />
            )}
            <span className="truncate">{item.label}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Step 1: GCP Project + client_secret.json */}
        <div className="bento-card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">1. Google Cloud Project & client_secret.json</h2>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {setup.clientSecret.configured ? setup.clientSecret.clientIdMasked : 'Pending'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Create Project', url: setup.links.gcpCreateProject },
              { label: 'OAuth Consent', url: setup.links.gcpOAuthConsent },
              { label: 'Desktop Credentials', url: setup.links.gcpCredentials },
            ].map((l) => (
              <button
                key={l.label}
                type="button"
                onClick={() => openExternal(l.url)}
                className="h-7 px-2.5 rounded-lg text-[11.5px] flex items-center gap-1 cursor-pointer"
                style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                {l.label}
                <ExternalLink size={10} />
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {setup.links.apiEnablement.map((apiLink) => (
              <button
                key={apiLink.id}
                type="button"
                onClick={() => openExternal(apiLink.url)}
                className="text-[11px] px-2 py-1 rounded-md cursor-pointer"
                style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                + {apiLink.label}
              </button>
            ))}
          </div>

          <label
            className="flex items-center justify-center gap-2 p-3 rounded-lg border border-dashed cursor-pointer text-[12px]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
          >
            <Upload size={14} />
            <span>Drop or select client_secret.json</span>
            <input type="file" accept="application/json,.json" onChange={handleImportFile} className="hidden" />
          </label>

          <textarea
            rows={3}
            value={clientSecretText}
            onChange={(e) => setClientSecretText(e.target.value)}
            placeholder='Or paste {"installed": {"client_id": ..., "client_secret": ...}}'
            className="surface-input w-full p-2.5 text-[11.5px] font-mono resize-none"
          />
          <button
            type="button"
            disabled={busy || !clientSecretText.trim()}
            onClick={handleImportPaste}
            className="h-8 px-3.5 rounded-lg text-[12px] font-medium cursor-pointer disabled:opacity-45"
            style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
          >
            Import to ~/.gpro-hub (0600)
          </button>
        </div>

        {/* Step 2 & 3: OAuth Authorize + Jules API Key */}
        <div className="space-y-4">
          <div className="bento-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold flex items-center gap-2">
                <ShieldCheck size={15} style={{ color: 'var(--accent-emerald)' }} />
                2. Loopback OAuth Authorize
              </h2>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {setup.oauth.connected ? setup.oauth.email ?? 'Connected' : 'Not signed in'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value as 'core' | 'workspace' | 'notebook' | 'all')}
                className="surface-input h-9 px-3 text-[12.5px] flex-1"
              >
                <option value="all">All scopes (Workspace + Notebook)</option>
                <option value="workspace">Workspace (Gmail Draft + Calendar + Drive + Docs + Tasks)</option>
                <option value="notebook">Notebook (Gemini Notebook + Drive RO)</option>
                <option value="core">Core (Identity + Drive RO)</option>
              </select>
              <button
                type="button"
                disabled={busy || !setup.clientSecret.configured}
                onClick={handleStartOAuth}
                className="h-9 px-4 rounded-lg text-[12.5px] font-medium cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
              >
                Authorize
              </button>
            </div>
            {setup.oauth.connected && (
              <button
                type="button"
                onClick={async () => {
                  await api.disconnectOAuth();
                  await onRefresh();
                  onNotify('Disconnected local OAuth tokens.');
                }}
                className="text-[11.5px] underline cursor-pointer"
                style={{ color: 'var(--accent-rose)' }}
              >
                Remove local tokens.json
              </button>
            )}
          </div>

          <div className="bento-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold flex items-center gap-2">
                <KeyRound size={15} style={{ color: 'var(--accent-amber)' }} />
                3. Jules Cloud Coding API Key
              </h2>
              <button
                type="button"
                onClick={() => openExternal(setup.links.julesSettings)}
                className="text-[11.5px] flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                Get Key <ExternalLink size={10} />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={julesKey}
                onChange={(e) => setJulesKey(e.target.value)}
                placeholder={setup.jules.configured ? `Saved: ${setup.jules.apiKeyMasked}` : 'Paste X-Goog-Api-Key...'}
                className="surface-input flex-1 h-9 px-3 text-[12.5px]"
              />
              <button
                type="button"
                disabled={busy || !julesKey.trim()}
                onClick={handleSaveJules}
                className="h-9 px-4 rounded-lg text-[12.5px] font-medium cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
              >
                Save
              </button>
            </div>
            <div className="flex items-center justify-between text-[11.5px] pt-1" style={{ color: 'var(--text-muted)' }}>
              <span className="truncate">Flow Hotfolder: {setup.flow.hotfolderPath}</span>
              <button
                type="button"
                onClick={async () => {
                  const p = await openLocalFolder(setup.flow.hotfolderPath);
                  onNotify(`Hotfolder: ${p}`);
                }}
                className="flex items-center gap-1 cursor-pointer shrink-0"
                style={{ color: 'var(--text-secondary)' }}
              >
                <FolderOpen size={12} /> Open
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Agent Integration Panel */}
      <div className="bento-card p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold flex items-center gap-2">
            <Terminal size={15} style={{ color: 'var(--accent-primary)' }} />
            {t(lang, 'agentPanelTitle')}
          </h2>
          <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
            {setup.integrations.orcaSkillPath}
          </span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <div>
            <div className="flex items-center justify-between text-[11.5px] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              <span>Claude Code / Cursor / Antigravity MCP JSON</span>
              <button type="button" onClick={() => copy(setup.integrations.mcpJson)} className="flex items-center gap-1 cursor-pointer">
                <Copy size={11} /> {t(lang, 'copyBtn')}
              </button>
            </div>
            <pre
              className="p-3 rounded-lg text-[11.5px] font-mono overflow-x-auto m-0"
              style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            >
              {setup.integrations.mcpJson}
            </pre>
          </div>
          <div>
            <div className="flex items-center justify-between text-[11.5px] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              <span>CLI Quickstart</span>
              <button type="button" onClick={() => copy(setup.integrations.cliQuickstart)} className="flex items-center gap-1 cursor-pointer">
                <Copy size={11} /> {t(lang, 'copyBtn')}
              </button>
            </div>
            <pre
              className="p-3 rounded-lg text-[11.5px] font-mono overflow-x-auto m-0"
              style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            >
              {setup.integrations.cliQuickstart}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
