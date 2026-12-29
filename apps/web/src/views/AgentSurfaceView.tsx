import { Copy, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AgentSurfaceItem, AgentSurfaceReport, ApiClient } from '../lib/api';
import { t, type Lang, type PageId } from '../lib/i18n';

interface AgentSurfaceViewProps {
  api: ApiClient;
  mode: 'demo' | 'live';
  lang: Lang;
  onNavigate: (page: PageId) => void;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

const STATUS_STYLE: Record<AgentSurfaceItem['status'], { ink: string; tint: string; zh: string; en: string }> = {
  connected: { ink: 'var(--svc-drive-ink)', tint: 'var(--svc-drive-tint)', zh: '已连接', en: 'Connected' },
  demo: { ink: 'var(--svc-mail-ink)', tint: 'var(--svc-mail-tint)', zh: '演示数据', en: 'Demo' },
  limited: { ink: 'var(--svc-agy-ink)', tint: 'var(--svc-agy-tint)', zh: '人工协助', en: 'Human-assisted' },
  needs_reauth: { ink: 'var(--svc-flow-ink)', tint: 'var(--svc-flow-tint)', zh: '需重新授权', en: 'Needs re-auth' },
  warning: { ink: 'var(--svc-flow-ink)', tint: 'var(--svc-flow-tint)', zh: '需注意', en: 'Warning' },
  unconfigured: { ink: 'var(--ink-secondary)', tint: 'var(--bg-inset)', zh: '未配置', en: 'Unconfigured' },
  error: { ink: 'var(--danger-ink)', tint: 'var(--danger-tint)', zh: '异常', en: 'Error' },
};

export function AgentSurfaceView({ api, mode, lang, onNavigate, onNotify }: AgentSurfaceViewProps) {
  const [report, setReport] = useState<AgentSurfaceReport | null>(null);
  const [domain, setDomain] = useState<string>('ALL');

  useEffect(() => {
    api
      .getAgentSurface()
      .then((res) => setReport(res))
      .catch((err) => onNotify(err instanceof Error ? err.message : String(err), 'error'));
  }, [api, mode]);

  const domains = report
    ? ['ALL', ...Array.from(new Set(report.items.map((item) => item.domain)))]
    : ['ALL'];

  const items = report
    ? domain === 'ALL'
      ? report.items
      : report.items.filter((i) => i.domain === domain)
    : [];

  const copyText = async (value: string) => {
    await navigator.clipboard.writeText(value);
    onNotify(t(lang, 'copied'));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'surfaceTitle')}</h1>
        <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'surfaceSubtitle')}
        </p>
      </div>

      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="surface-panel p-4">
            <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '能力总数' : 'Total capabilities'}
            </div>
            <div className="text-[22px] font-semibold tabular-nums mt-0.5">
              {report.totalCapabilities}
            </div>
          </div>
          <div className="surface-panel p-4">
            <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '已就绪' : 'Ready / demo'}
            </div>
            <div className="text-[22px] font-semibold tabular-nums mt-0.5" style={{ color: 'var(--svc-drive-ink)' }}>
              {report.items.filter((i) => i.status === 'connected' || i.status === 'demo').length}
            </div>
          </div>
          <div className="surface-panel p-4">
            <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '人工协助' : 'Human-assisted'}
            </div>
            <div className="text-[22px] font-semibold tabular-nums mt-0.5" style={{ color: 'var(--svc-agy-ink)' }}>
              {report.items.filter((i) => i.status === 'limited').length}
            </div>
          </div>
          <div className="surface-panel p-4">
            <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '待重新授权' : 'Needs re-auth'}
            </div>
            <div className="text-[22px] font-semibold tabular-nums mt-0.5" style={{ color: 'var(--svc-flow-ink)' }}>
              {report.items.filter((i) => i.status === 'needs_reauth').length}
            </div>
          </div>
          <div className="surface-panel p-4">
            <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '美区 / 网页权益' : 'US / web perks'}
            </div>
            <div className="text-[22px] font-semibold tabular-nums mt-0.5" style={{ color: 'var(--svc-mail-ink)' }}>
              {report.usWebBenefits.length}
            </div>
          </div>
        </div>
      )}

      {report?.needsReauth && (
        <div
          className="rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]"
          style={{ backgroundColor: 'var(--svc-flow-tint)', color: 'var(--svc-flow-ink)' }}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <ShieldAlert size={16} aria-hidden="true" />
            {lang === 'zh'
              ? '部分新增权限尚未授权，请前往首页「需要你亲手做的事」或连接向导完成重新授权。'
              : 'Some new scopes need re-authorization. Complete re-auth from Needs You on Home or the Setup Wizard.'}
          </span>
          <button type="button" onClick={() => onNavigate('setup')} className="btn-secondary h-8">
            {t(lang, 'navSetup')}
          </button>
        </div>
      )}

      {/* Domain filter chips */}
      <div className="flex flex-wrap gap-2">
        {domains.map((d) => {
          const active = domain === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDomain(d)}
              className="px-3 h-8 rounded-full text-[12px] font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? 'var(--cta-bg)' : 'var(--bg-surface)',
                color: active ? 'var(--cta-ink)' : 'var(--ink-secondary)',
                border: `1px solid ${active ? 'transparent' : 'var(--border-hairline)'}`,
              }}
            >
              {d === 'ALL' ? (lang === 'zh' ? '全部' : 'All') : d}
            </button>
          );
        })}
      </div>

      {/* Surface Map Table */}
      <section className="surface-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="hairline-b text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                <th className="py-3 px-4 font-semibold">{lang === 'zh' ? '能力' : 'Capability'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'zh' ? 'CLI 命令' : 'CLI Command'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'zh' ? 'MCP 工具' : 'MCP Tool'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'zh' ? '人工步骤' : 'Human Step'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'zh' ? '实时状态' : 'Live Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {items.map((item) => {
                const st = STATUS_STYLE[item.status] ?? STATUS_STYLE.unconfigured;
                return (
                  <tr key={item.id} className="text-[13px] align-top">
                    <td className="py-3 px-4">
                      <div className="font-medium">{lang === 'zh' ? item.capabilityZh : item.capabilityEn}</div>
                      <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                        {item.domain}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-start gap-1.5">
                        <code className="text-[12px] font-mono break-all" style={{ color: 'var(--ink-secondary)' }}>
                          {item.cliCommand}
                        </code>
                        <button
                          type="button"
                          onClick={() => void copyText(item.cliCommand)}
                          aria-label={t(lang, 'copyCli')}
                          className="btn-quiet h-6 w-6 p-0 shrink-0"
                        >
                          <Copy size={12} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => void copyText(item.mcpTool)}
                        className="inline-flex items-center gap-1 text-[12px] font-mono cursor-pointer hover:underline"
                        style={{ color: 'var(--svc-agy-ink)' }}
                      >
                        {item.mcpTool}
                        <Copy size={11} aria-hidden="true" />
                      </button>
                    </td>
                    <td className="py-3 px-4 text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                      {lang === 'zh' ? item.humanStepZh ?? '—' : item.humanStepEn ?? '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium whitespace-nowrap"
                        style={{ backgroundColor: st.tint, color: st.ink }}
                      >
                        {lang === 'zh' ? st.zh : st.en}
                      </span>
                      {item.detail && (
                        <div className="text-[12px] mt-1" style={{ color: 'var(--ink-muted)' }}>
                          {item.detail}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
