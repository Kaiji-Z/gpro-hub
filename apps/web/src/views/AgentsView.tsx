import { Bot, Copy, FileCode2, Layers, Terminal } from 'lucide-react';
import type { SetupStatus } from '../lib/api';
import { t, type Lang, type PageId } from '../lib/i18n';

interface AgentsViewProps {
  setup: SetupStatus | null;
  toolCount: number;
  lang: Lang;
  onNavigate: (page: PageId) => void;
  onNotify: (msg: string) => void;
}

export function AgentsView({ setup, toolCount, lang, onNavigate, onNotify }: AgentsViewProps) {
  const mcpJson =
    setup?.integrations.mcpJson ??
    JSON.stringify(
      {
        mcpServers: {
          'gpro-hub': {
            command: 'gpro-hub',
            args: ['mcp', '--demo'],
          },
        },
      },
      null,
      2
    );

  const cliSnippet =
    setup?.integrations.cliQuickstart ??
    'gpro-hub radar --demo --json\ngpro-hub scenario morning-brief --demo --lang zh';

  const skillPath = setup?.integrations.orcaSkillPath ?? 'skills/gpro-hub/SKILL.md';

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    onNotify(t(lang, 'copied'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'agentsTitle')}</h1>
          <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
            {t(lang, 'agentsSubtitle')}
          </p>
        </div>
        <button type="button" onClick={() => onNavigate('surface')} className="btn-secondary shrink-0">
          <Layers size={14} aria-hidden="true" />
          {t(lang, 'navSurface')}
        </button>
      </div>

      <div className="space-y-4">
        <section className="surface-panel p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold flex items-center gap-2">
              <FileCode2 size={17} aria-hidden="true" style={{ color: 'var(--svc-notebook-ink)' }} />
              {lang === 'zh' ? 'Orca 技能文件（Skill）' : 'Orca Skill file'}
            </h2>
            <button type="button" onClick={() => void copy(skillPath)} className="btn-secondary h-8">
              <Copy size={13} aria-hidden="true" />
              {t(lang, 'copy')}
            </button>
          </div>
          <p className="text-[13.5px] max-w-[68ch]" style={{ color: 'var(--ink-secondary)' }}>
            {lang === 'zh'
              ? '把项目内的通用技能文件交给 Orca、Claude Code 或 Antigravity，它们就会自动遵循“仅存草稿”与先预览的安全规则。'
              : 'Share the repository skill file with Orca, Claude Code, or Antigravity so they follow draft-first, confirmed-send, and dry-run safety rules automatically.'}
          </p>
          <pre className="code-block">{skillPath}</pre>
        </section>

        <section className="surface-panel p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold flex items-center gap-2">
              <Bot size={17} aria-hidden="true" style={{ color: 'var(--svc-agy-ink)' }} />
              Claude Code / Cursor / Antigravity (MCP)
            </h2>
            <button type="button" onClick={() => void copy(mcpJson)} className="btn-secondary h-8">
              <Copy size={13} aria-hidden="true" />
              {t(lang, 'copy')}
            </button>
          </div>
          <p className="text-[13.5px] max-w-[68ch]" style={{ color: 'var(--ink-secondary)' }}>
            {lang === 'zh'
              ? `粘贴到你的 AI 工具 MCP 设置里，即可直接调用 ${toolCount} 个本地 Google AI Pro 工具。连好真实账号后去掉 "--demo" 即可。`
              : `Paste into your assistant MCP settings to expose all ${toolCount} local Google AI Pro tools. Remove "--demo" once connected.`}
          </p>
          <pre className="code-block">{mcpJson}</pre>
        </section>

        <section className="surface-panel p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold flex items-center gap-2">
              <Terminal size={17} aria-hidden="true" style={{ color: 'var(--svc-drive-ink)' }} />
              {lang === 'zh' ? '终端快捷命令（CLI）' : 'Terminal quick commands (CLI)'}
            </h2>
            <button type="button" onClick={() => void copy(cliSnippet)} className="btn-secondary h-8">
              <Copy size={13} aria-hidden="true" />
              {t(lang, 'copy')}
            </button>
          </div>
          <pre className="code-block">{cliSnippet}</pre>
        </section>
      </div>
    </div>
  );
}
