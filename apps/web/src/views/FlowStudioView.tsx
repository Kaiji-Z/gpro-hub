import { Copy, ExternalLink, Film, FolderOpen } from 'lucide-react';
import { AskAgentCard } from '../components/AskAgentCard';
import type { FlowStatus } from '../lib/api';
import { openExternal, openLocalFolder } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface FlowStudioViewProps {
  flow: FlowStatus;
  lang: Lang;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

export function FlowStudioView({ flow, lang, onNotify }: FlowStudioViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'flowTitle')}</h1>
        <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'flowSubtitle')}
        </p>
      </div>

      {/* Daily 50-Credit Status Card (Human Chrome / Folder Handoffs Only) */}
      <section className="surface-panel p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div
            className="w-12 h-12 rounded-[13px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--svc-flow-tint)', color: 'var(--svc-flow-ink)' }}
          >
            <Film size={22} aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[22px] font-semibold tabular-nums">
                {flow.checkedInToday
                  ? lang === 'zh' ? '今日已领取' : 'Claimed today'
                  : lang === 'zh' ? '50 / 50 点待领' : '50 / 50 credits ready'}
              </span>
              <span
                className="text-[12px] font-medium px-2.5 py-0.5 rounded-full tabular-nums"
                style={{ backgroundColor: 'var(--svc-flow-tint)', color: 'var(--svc-flow-ink)' }}
              >
                {lang === 'zh' ? `连续打卡 ${flow.streakDays} 天` : `${flow.streakDays}-day streak`}
              </span>
            </div>
            <p className="text-[13px] mt-1 tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh'
                ? `本地素材库已有 ${flow.counts.prompts} 份提示词包、${flow.counts.references} 张参考图、${flow.counts.outputs} 段成片。`
                : `${flow.counts.prompts} prompt packs, ${flow.counts.references} references, ${flow.counts.outputs} rendered clips stored locally.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void openExternal(flow.chromeUrl)}
            className="btn-primary"
          >
            <ExternalLink size={14} aria-hidden="true" />
            {t(lang, 'openFlowChrome')}
          </button>
          <button
            type="button"
            onClick={async () => {
              const p = await openLocalFolder(flow.hotfolderPath);
              onNotify(`${t(lang, 'openHotfolderBtn')}: ${p}`);
            }}
            className="btn-secondary"
          >
            <FolderOpen size={15} aria-hidden="true" />
            {t(lang, 'openHotfolderBtn')}
          </button>
        </div>
      </section>

      {/* Recent Prompt Packs (Read-Only + Copy) */}
      <section className="surface-panel p-5 space-y-3">
        <h2 className="text-[16px] font-semibold">
          {lang === 'zh' ? '最近的提示词包' : 'Recent prompt packs'}
        </h2>
        <div className="divider-list">
          {flow.recentPacks.map((pack) => (
            <div key={pack.id} className="py-3 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="text-[14px] font-semibold">{pack.title}</div>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(pack.scenePrompt);
                    onNotify(t(lang, 'copied'));
                  }}
                  aria-label={t(lang, 'copy')}
                  className="btn-quiet h-7 px-2 text-[12px] shrink-0"
                >
                  <Copy size={13} aria-hidden="true" />
                  {t(lang, 'copy')}
                </button>
              </div>
              <p className="text-[13px] line-clamp-2" style={{ color: 'var(--ink-secondary)' }}>
                {pack.scenePrompt}
              </p>
              <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                {pack.aspectRatio} · {pack.model}
              </div>
            </div>
          ))}
        </div>
      </section>

      <AskAgentCard
        lang={lang}
        onNotify={onNotify}
        commands={[
          {
            label: lang === 'zh' ? '记录今日 Flow 50 点打卡' : 'Record daily 50-credit check-in',
            cli: 'gpro-hub flow checkin --note "Daily Veo 3 session" --dry-run',
            mcp: 'gpro_flow_checkin',
          },
          {
            label: lang === 'zh' ? '生成 Veo 3 提示词包到本地热目录' : 'Generate Veo 3 prompt pack',
            cli: 'gpro-hub flow pack --title "Hero Shot" --prompt "<scene description>" --ratio 16:9 --dry-run',
            mcp: 'gpro_flow_create_pack',
          },
        ]}
      />
    </div>
  );
}
