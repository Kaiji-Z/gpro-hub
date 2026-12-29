import { Bot, Copy } from 'lucide-react';
import { t, type Lang } from '../lib/i18n';

export interface AgentCommandItem {
  label: string;
  cli: string;
  mcp: string;
  note?: string;
}

interface AskAgentCardProps {
  title?: string;
  subtitle?: string;
  commands: AgentCommandItem[];
  lang: Lang;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

export function AskAgentCard({ title, subtitle, commands, lang, onNotify }: AskAgentCardProps) {
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(t(lang, 'copied'));
    } catch {
      onNotify(lang === 'zh' ? '请手动复制命令' : 'Copy manually', 'info');
    }
  };

  return (
    <section
      className="surface-panel p-5 space-y-3.5"
      aria-label={title ?? t(lang, 'askAgentTitle')}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 mt-0.5"
          style={{ backgroundColor: 'var(--svc-agy-tint)', color: 'var(--svc-agy-ink)' }}
        >
          <Bot size={16} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{title ?? t(lang, 'askAgentTitle')}</h2>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
            {subtitle ?? t(lang, 'askAgentSubtitle')}
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {commands.map((cmd) => (
          <div key={`${cmd.label}-${cmd.mcp}`} className="surface-inset p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">{cmd.label}</span>
              <button
                type="button"
                onClick={() => void copyText(cmd.mcp)}
                className="btn-quiet h-7 px-2 text-[12px] font-mono shrink-0"
                title={t(lang, 'copyMcp')}
              >
                <Copy size={12} aria-hidden="true" />
                {cmd.mcp}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <code
                className="text-[12px] font-mono break-all min-w-0 flex-1"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {cmd.cli}
              </code>
              <button
                type="button"
                onClick={() => void copyText(cmd.cli)}
                className="btn-secondary h-7 px-2.5 text-[12px] shrink-0"
              >
                <Copy size={12} aria-hidden="true" />
                {t(lang, 'copyCli')}
              </button>
            </div>
            {cmd.note && (
              <p className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                {cmd.note}
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
