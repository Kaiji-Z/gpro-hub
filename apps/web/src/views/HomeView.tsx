import {
  BookOpen,
  Calendar,
  ChevronRight,
  Cloud,
  Compass,
  ExternalLink,
  Film,
  Gauge,
  HardDrive,
  Headphones,
  Mail,
  Video,
} from 'lucide-react';
import { AskAgentCard } from '../components/AskAgentCard';
import { NeedsYouPanel } from '../components/NeedsYouPanel';
import { formatBytes, type ApiClient, type ProRadarReport, type SetupStatus, type UsWebBenefit } from '../lib/api';
import { openExternal } from '../lib/bridge';
import { t, type Lang, type PageId } from '../lib/i18n';

interface HomeViewProps {
  api: ApiClient;
  radar: ProRadarReport;
  setup: SetupStatus | null;
  usWebBenefits: UsWebBenefit[];
  lang: Lang;
  onNavigate: (page: PageId) => void;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

interface PerkRow {
  id: string;
  name: string;
  desc: string;
  status: string;
  mode: 'direct' | 'chrome';
  icon: typeof Mail;
  inkVar: string;
  tintVar: string;
  onClick: () => void;
}

export function HomeView({
  api,
  radar,
  setup,
  usWebBenefits,
  lang,
  onNavigate,
  onNotify,
}: HomeViewProps) {
  const unreadCount = radar.priorityEmails.filter((e) => e.unread).length;
  const g5 = radar.antigravity.buckets.find((b) => b.id === 'gemini-5h');
  const gw = radar.antigravity.buckets.find((b) => b.id === 'gemini-weekly');
  const quotaLabel = radar.antigravity.available
    ? lang === 'zh'
      ? `5h 剩 ${g5?.remainingPercent ?? 0}%，周剩 ${gw?.remainingPercent ?? 0}%`
      : `5h ${g5?.remainingPercent ?? 0}% left, week ${gw?.remainingPercent ?? 0}%`
    : lang === 'zh'
      ? '未连接本机 CLI'
      : 'Local CLI not detected';

  const driveLabel = radar.driveQuota
    ? `${formatBytes(radar.driveQuota.usageBytes)} / ${formatBytes(radar.driveQuota.limitBytes)}`
    : lang === 'zh'
      ? '未连接云盘'
      : 'Not connected';

  const flowLabel = radar.flow.checkedInToday
    ? lang === 'zh'
      ? `今日已打卡，连续 ${radar.flow.streakDays} 天`
      : `Claimed today, ${radar.flow.streakDays}d streak`
    : lang === 'zh'
      ? '今日 50 点待领'
      : '50 credits ready today';

  const quickCards = [
    {
      id: 'mail' as const,
      title: t(lang, 'quickMailTitle'),
      desc: t(lang, 'quickMailDesc'),
      icon: Mail,
      inkVar: '--svc-mail-ink',
      tintVar: '--svc-mail-tint',
      meta: lang === 'zh' ? `${unreadCount} 封未读` : `${unreadCount} unread`,
    },
    {
      id: 'notebook' as const,
      title: t(lang, 'quickPodcastTitle'),
      desc: t(lang, 'quickPodcastDesc'),
      icon: Headphones,
      inkVar: '--svc-notebook-ink',
      tintVar: '--svc-notebook-tint',
      meta: lang === 'zh' ? `${radar.notebooks.length} 个知识库` : `${radar.notebooks.length} notebooks`,
    },
    {
      id: 'flow' as const,
      title: t(lang, 'quickFlowTitle'),
      desc: t(lang, 'quickFlowDesc'),
      icon: Film,
      inkVar: '--svc-flow-ink',
      tintVar: '--svc-flow-tint',
      meta: flowLabel,
    },
    {
      id: 'antigravity' as const,
      title: t(lang, 'quickAgyTitle'),
      desc: t(lang, 'quickAgyDesc'),
      icon: Gauge,
      inkVar: '--svc-agy-ink',
      tintVar: '--svc-agy-tint',
      meta: radar.antigravity.available
        ? lang === 'zh'
          ? `5h 剩 ${g5?.remainingPercent ?? 0}%`
          : `5h ${g5?.remainingPercent ?? 0}% left`
        : lang === 'zh'
          ? '未检测 CLI'
          : 'CLI offline',
    },
  ];

  const perkGroups: Array<{ title: string; items: PerkRow[] }> = [
    {
      title: t(lang, 'perkOffice'),
      items: [
        {
          id: 'gmail',
          name: 'Gmail',
          desc: lang === 'zh' ? '只读浏览邮件（起草回复交给 Agent，永不自动发送）' : 'Read mail calmly; agent drafts replies safely',
          status: lang === 'zh' ? `${unreadCount} 封重点未读` : `${unreadCount} unread`,
          mode: 'direct',
          icon: Mail,
          inkVar: '--svc-mail-ink',
          tintVar: '--svc-mail-tint',
          onClick: () => onNavigate('mail'),
        },
        {
          id: 'calendar',
          name: lang === 'zh' ? 'Google 日历与 Meet' : 'Google Calendar & Meet',
          desc: lang === 'zh' ? '查看日程与会议链接（新建日程交给 Agent）' : 'Observe schedule and Meet links; agent creates events',
          status: lang === 'zh' ? `近期 ${radar.todayEvents.length} 项` : `${radar.todayEvents.length} upcoming`,
          mode: 'direct',
          icon: Calendar,
          inkVar: '--svc-mail-ink',
          tintVar: '--svc-mail-tint',
          onClick: () => onNavigate('mail'),
        },
        {
          id: 'drive',
          name: lang === 'zh' ? '5TB 云盘、文档、表格与幻灯片' : '5 TB Drive, Docs, Sheets & Slides',
          desc: lang === 'zh' ? '观察空间分布与文档正文；写操作走 CLI / MCP' : 'Storage breakdown and doc reader; writes via CLI / MCP',
          status: driveLabel,
          mode: 'direct',
          icon: HardDrive,
          inkVar: '--svc-drive-ink',
          tintVar: '--svc-drive-tint',
          onClick: () => onNavigate('drive'),
        },
      ],
    },
    {
      title: t(lang, 'perkAiCreate'),
      items: [
        {
          id: 'notebook',
          name: 'Gemini Notebook',
          desc: lang === 'zh' ? '查看知识库与素材；去 Chrome 生成双人播客' : 'Observe notebooks and sources; Chrome for Audio Overview',
          status: lang === 'zh' ? `${radar.notebooks.length} 个知识库` : `${radar.notebooks.length} notebooks`,
          mode: 'direct',
          icon: BookOpen,
          inkVar: '--svc-notebook-ink',
          tintVar: '--svc-notebook-tint',
          onClick: () => onNavigate('notebook'),
        },
        {
          id: 'deep-research',
          name: 'Deep Research',
          desc: lang === 'zh' ? '网页深度调研后导出文档，交由 Agent 导入知识库' : 'Run web research and let your agent ingest exported Docs',
          status: lang === 'zh' ? `${radar.recentDocs.length} 份调研文档` : `${radar.recentDocs.length} docs ready`,
          mode: 'chrome',
          icon: Compass,
          inkVar: '--svc-notebook-ink',
          tintVar: '--svc-notebook-tint',
          onClick: () => void openExternal('https://gemini.google.com/app'),
        },
        {
          id: 'flow',
          name: lang === 'zh' ? 'Google Flow 视频' : 'Google Flow Video',
          desc: lang === 'zh' ? '查看每日 50 点状态与提示词包，在 Chrome 生成' : 'Track daily 50 credits and packs; generate in Chrome',
          status: flowLabel,
          mode: 'chrome',
          icon: Film,
          inkVar: '--svc-flow-ink',
          tintVar: '--svc-flow-tint',
          onClick: () => onNavigate('flow'),
        },
      ],
    },
    {
      title: t(lang, 'perkCompute'),
      items: [
        {
          id: 'antigravity',
          name: lang === 'zh' ? 'Antigravity 实时额度' : 'Antigravity Quotas',
          desc: lang === 'zh' ? 'Gemini 与 Claude/GPT 双池余量与可用模型' : 'Live Gemini and Claude/GPT quota reset countdowns',
          status: quotaLabel,
          mode: 'direct',
          icon: Gauge,
          inkVar: '--svc-agy-ink',
          tintVar: '--svc-agy-tint',
          onClick: () => onNavigate('antigravity'),
        },
        {
          id: 'antigravity-remote',
          name: lang === 'zh' ? 'Antigravity 云端代理' : 'Antigravity Remote Agents',
          desc: lang === 'zh' ? '共享 AI Pro 额度池的云端异步编程（替代已停用 Jules）' : 'Async cloud coding replacing retired Jules',
          status: lang === 'zh' ? '浏览器一键直达' : 'Launch in Chrome',
          mode: 'chrome',
          icon: Cloud,
          inkVar: '--svc-agy-ink',
          tintVar: '--svc-agy-tint',
          onClick: () => void openExternal('https://antigravity.google/'),
        },
      ],
    },
  ];

  const categoryColor = (cat: UsWebBenefit['category']) => {
    if (cat === 'creative') return { ink: '--svc-flow-ink', tint: '--svc-flow-tint' };
    if (cat === 'developer') return { ink: '--svc-agy-ink', tint: '--svc-agy-tint' };
    if (cat === 'credits') return { ink: '--svc-drive-ink', tint: '--svc-drive-tint' };
    return { ink: '--svc-mail-ink', tint: '--svc-mail-tint' };
  };

  return (
    <div className="space-y-8">
      {/* Header + 4 Status Navigation Cards */}
      <section aria-labelledby="home-heading" className="space-y-4">
        <div>
          <h1 id="home-heading" className="text-[24px] font-semibold tracking-tight">
            {t(lang, 'homeTitle')}
          </h1>
          <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
            {t(lang, 'homeSubtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {quickCards.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onNavigate(action.id)}
                className="surface-interactive p-5 text-left flex flex-col justify-between gap-4 cursor-pointer min-h-[148px]"
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <div
                    className="w-10 h-10 rounded-[11px] flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `var(${action.tintVar})`,
                      color: `var(${action.inkVar})`,
                    }}
                  >
                    <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <span
                    className="text-[12px] font-medium tabular-nums pt-1"
                    style={{ color: `var(${action.inkVar})` }}
                  >
                    {action.meta}
                  </span>
                </div>

                <div>
                  <div className="text-[15px] font-semibold leading-snug">{action.title}</div>
                  <p
                    className="text-[13px] mt-1.5 leading-relaxed"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {action.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Consolidated Human-Required Panel */}
      <NeedsYouPanel
        api={api}
        setup={setup}
        lang={lang}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />

      {/* Core Google AI Pro Perk Map */}
      <section aria-labelledby="perk-map-heading" className="space-y-4">
        <div>
          <h2 id="perk-map-heading" className="text-[16px] font-semibold">
            {t(lang, 'perkMapTitle')}
          </h2>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
            {t(lang, 'perkMapSubtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {perkGroups.map((group) => (
            <div key={group.title} className="surface-panel p-4 flex flex-col">
              <div
                className="text-[12px] font-semibold px-1 pb-2.5 hairline-b"
                style={{ color: 'var(--ink-muted)' }}
              >
                {group.title}
              </div>
              <div className="divider-list flex-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      className="w-full py-3 px-1.5 flex items-start gap-3 text-left cursor-pointer rounded-[8px] transition-colors hover:bg-[var(--bg-inset)]"
                    >
                      <div
                        className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          backgroundColor: `var(${item.tintVar})`,
                          color: `var(${item.inkVar})`,
                        }}
                      >
                        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[14px] font-semibold">{item.name}</span>
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-medium shrink-0"
                            style={{
                              backgroundColor:
                                item.mode === 'direct' ? 'var(--svc-drive-tint)' : 'var(--bg-inset)',
                              color:
                                item.mode === 'direct' ? 'var(--svc-drive-ink)' : 'var(--ink-secondary)',
                            }}
                          >
                            {item.mode === 'chrome' && <ExternalLink size={11} aria-hidden="true" />}
                            {t(lang, item.mode === 'direct' ? 'directBadge' : 'chromeBadge')}
                          </span>
                        </div>
                        <p
                          className="text-[13px] mt-0.5 leading-snug"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          {item.desc}
                        </p>
                        <div
                          className="text-[12px] font-medium tabular-nums mt-1"
                          style={{ color: `var(${item.inkVar})` }}
                        >
                          {item.status}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* US-Region & Web-Only Benefits (10 Chrome Deep-Link Cards) */}
      {usWebBenefits.length > 0 && (
        <section id="us-benefits" aria-labelledby="us-benefits-heading" className="space-y-4">
          <div>
            <h2 id="us-benefits-heading" className="text-[16px] font-semibold">
              {t(lang, 'usBenefitsTitle')}
            </h2>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
              {t(lang, 'usBenefitsSubtitle')}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {usWebBenefits.map((benefit) => {
              const colors = categoryColor(benefit.category);
              return (
                <button
                  key={benefit.id}
                  type="button"
                  onClick={() => void openExternal(benefit.url)}
                  className="surface-interactive p-4 text-left flex flex-col justify-between gap-2.5 cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[14px] font-semibold leading-snug">
                        {lang === 'zh' ? benefit.nameZh : benefit.nameEn}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-medium shrink-0"
                        style={{
                          backgroundColor: `var(${colors.tint})`,
                          color: `var(${colors.ink})`,
                        }}
                      >
                        <ExternalLink size={11} aria-hidden="true" />
                        {benefit.usRegion ? (lang === 'zh' ? '美区 Chrome' : 'US Chrome') : t(lang, 'chromeBadge')}
                      </span>
                    </div>
                    <p className="text-[13px] leading-snug" style={{ color: 'var(--ink-secondary)' }}>
                      {lang === 'zh' ? benefit.summaryZh : benefit.summaryEn}
                    </p>
                  </div>
                  <div className="text-[12px] truncate" style={{ color: 'var(--ink-muted)' }}>
                    {benefit.url.replace(/^https?:\/\//, '')}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Bottom: Observe-Only Schedule + Open Tasks + Ask the Agent */}
      <section aria-labelledby="today-focus-heading" className="space-y-4">
        <h2 id="today-focus-heading" className="text-[16px] font-semibold">
          {t(lang, 'todayFocusTitle')}
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="surface-panel p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-semibold">{t(lang, 'todaySchedule')}</h3>
              <button
                type="button"
                onClick={() => onNavigate('mail')}
                className="btn-quiet text-[12px] h-7 px-2"
              >
                {t(lang, 'viewMailCalendar')}
                <ChevronRight size={13} aria-hidden="true" />
              </button>
            </div>
            {radar.todayEvents.length === 0 ? (
              <p className="text-[13px] py-4" style={{ color: 'var(--ink-muted)' }}>
                {t(lang, 'noEvents')}
              </p>
            ) : (
              <div className="divider-list">
                {radar.todayEvents.slice(0, 4).map((evt) => (
                  <div key={evt.id} className="py-3 flex items-start gap-4">
                    <span
                      className="text-[13px] font-medium tabular-nums w-12 shrink-0 pt-0.5"
                      style={{ color: 'var(--svc-mail-ink)' }}
                    >
                      {new Date(evt.start).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-medium leading-snug">{evt.summary}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        {evt.location && (
                          <span className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                            {evt.location}
                          </span>
                        )}
                        {evt.meetLink && (
                          <button
                            type="button"
                            onClick={() => void openExternal(evt.meetLink!)}
                            className="inline-flex items-center gap-1 text-[12px] font-medium cursor-pointer"
                            style={{ color: 'var(--svc-mail-ink)' }}
                          >
                            <Video size={12} aria-hidden="true" />
                            Meet
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-panel p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold">{t(lang, 'todayTasks')}</h3>
              <span className="text-[12px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                {radar.openTasks.length}
              </span>
            </div>

            {radar.openTasks.length === 0 ? (
              <p className="text-[13px] py-3" style={{ color: 'var(--ink-muted)' }}>
                {t(lang, 'noTasks')}
              </p>
            ) : (
              <ul className="space-y-1.5 m-0 p-0 list-none">
                {radar.openTasks.slice(0, 5).map((task) => (
                  <li
                    key={task.id}
                    className="surface-inset px-3 py-2.5 flex items-start justify-between gap-2.5"
                  >
                    <span className="text-[13.5px] leading-snug">{task.title}</span>
                    <span className="text-[12px] font-mono shrink-0" style={{ color: 'var(--ink-muted)' }}>
                      {task.id}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <AskAgentCard
          lang={lang}
          onNotify={onNotify}
          commands={[
            {
              label: lang === 'zh' ? '添加待办任务' : 'Create a task',
              cli: 'gpro-hub tasks add "Review V0.1.4 notes" --dry-run',
              mcp: 'gpro_tasks_create',
            },
            {
              label: lang === 'zh' ? '切换待办完成状态' : 'Toggle task completion',
              cli: `gpro-hub tasks toggle ${radar.openTasks[0]?.id ?? '<taskId>'} --completed --dry-run`,
              mcp: 'gpro_tasks_toggle',
            },
          ]}
        />
      </section>
    </div>
  );
}
