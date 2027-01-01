import { ANTIGRAVITY_REMOTE_URL, recommendAntigravityTier } from './services/antigravity.js';
import type {
  AntigravityQuotaPlanResult,
  AntigravityUsage,
  DeepResearchIngestResult,
  FlowDailyBridgeResult,
  HubMode,
  MorningBriefResult,
  ProRadarReport,
} from './types.js';

export function buildAntigravityQuotaPlan(
  usage: AntigravityUsage,
  mode: HubMode,
  language: 'en' | 'zh' = 'zh'
): AntigravityQuotaPlanResult {
  const recommendation = recommendAntigravityTier(usage);
  const summary =
    language === 'zh'
      ? `${recommendation.headlineZh} — ${recommendation.detailZh}`
      : `${recommendation.headlineEn} — ${recommendation.detailEn}`;
  return {
    mode,
    generatedAt: new Date().toISOString(),
    language,
    usage,
    recommendation,
    remoteAgentsUrl: ANTIGRAVITY_REMOTE_URL,
    summary,
  };
}

export function buildMorningBriefFromRadar(
  radar: ProRadarReport,
  language: 'en' | 'zh' = 'en'
): MorningBriefResult {
  const unreadEmails = radar.priorityEmails.filter((e) => e.unread).length;
  const todayEvents = radar.todayEvents.length;
  const openTasks = radar.openTasks.length;
  const gemini5h = radar.antigravity.buckets.find((b) => b.id === 'gemini-5h')?.remainingPercent ?? null;
  const geminiWeekly = radar.antigravity.buckets.find((b) => b.id === 'gemini-weekly')?.remainingPercent ?? null;
  const thirdParty5h = radar.antigravity.buckets.find((b) => b.id === '3p-5h')?.remainingPercent ?? null;
  const rec = recommendAntigravityTier(radar.antigravity);
  const flowReady = !radar.flow.checkedInToday;

  const stats = {
    unreadEmails,
    todayEvents,
    openTasks,
    flowReady,
    gemini5hPercent: gemini5h,
    geminiWeeklyPercent: geminiWeekly,
    thirdParty5hPercent: thirdParty5h,
  };

  if (language === 'zh') {
    const headline = `今日早报：${unreadEmails} 封未读邮件 · ${todayEvents} 项日程 · ${openTasks} 项待办 · Gemini 5h ${gemini5h !== null ? `${gemini5h}%` : '未知'}`;
    const lines = [
      `# Google AI Pro 每日早报（${radar.mode === 'demo' ? '演示模式' : '实时模式'}）`,
      '',
      `> 生成时间：${new Date(radar.generatedAt).toLocaleString()}`,
      '',
      '## 关键配额与选模建议',
      `- **Antigravity Gemini 5h / 周额度**：${gemini5h !== null ? `${gemini5h}% / ${geminiWeekly ?? '—'}% 剩余` : '未检测到本地 agy'}`,
      `- **Claude / GPT 独立池（5h）**：${thirdParty5h !== null ? `${thirdParty5h}% 剩余` : '—'}`,
      `- **建议模型**：${rec.suggestedModel}（${rec.headlineZh}）`,
      `- **Google Drive 5TB**：${radar.driveQuota ? `${radar.driveQuota.usagePercent.toFixed(1)}% 已使用` : '未连接'}`,
      `- **Google Flow 每日 50 积分**：${flowReady ? '今日尚未打卡，可直接领取' : '今日已打卡'}（连续 ${radar.flow.streakDays} 天）`,
      '',
      '## 今日日程',
      ...(radar.todayEvents.length
        ? radar.todayEvents.slice(0, 4).map((e) => `- **${e.summary}** (${e.start.slice(11, 16) || e.start})`)
        : ['- 暂无安排']),
      '',
      '## 优先邮件（默认草稿 + 显式确认发送保护）',
      ...(radar.priorityEmails.length
        ? radar.priorityEmails.slice(0, 4).map((m) => `- ${m.unread ? '[未读] ' : ''}**${m.subject}** — ${m.from}`)
        : ['- 暂无邮件']),
      '',
      '## 开放待办',
      ...(radar.openTasks.length ? radar.openTasks.slice(0, 5).map((t) => `- [ ] ${t.title}`) : ['- 全部完成']),
      '',
    ];
    return {
      mode: radar.mode,
      language,
      generatedAt: radar.generatedAt,
      headline,
      markdown: lines.join('\n'),
      stats,
    };
  }

  const headline = `Morning Brief: ${unreadEmails} unread · ${todayEvents} events · ${openTasks} open tasks · Gemini 5h ${gemini5h !== null ? `${gemini5h}%` : 'n/a'}`;
  const lines = [
    `# Google AI Pro Morning Brief (${radar.mode === 'demo' ? 'Demo Mode' : 'Live Mode'})`,
    '',
    `> Generated: ${new Date(radar.generatedAt).toISOString()}`,
    '',
    '## Quota Snapshot & Model Tip',
    `- **Antigravity Gemini (5h / weekly)**: ${gemini5h !== null ? `${gemini5h}% / ${geminiWeekly ?? '—'}% remaining` : 'agy CLI unavailable'}`,
    `- **Claude / GPT 5h pool**: ${thirdParty5h !== null ? `${thirdParty5h}% remaining` : '—'}`,
    `- **Recommended model**: ${rec.suggestedModel} (${rec.headlineEn})`,
    `- **Google Drive (5TB)**: ${radar.driveQuota ? `${radar.driveQuota.usagePercent.toFixed(1)}% used` : 'Not connected'}`,
    `- **Google Flow Daily 50 Credits**: ${flowReady ? 'Ready to claim today' : 'Already claimed today'} (${radar.flow.streakDays}d streak)`,
    '',
    '## Schedule',
    ...(radar.todayEvents.length
      ? radar.todayEvents.slice(0, 4).map((e) => `- **${e.summary}** (${e.start.slice(11, 16) || e.start})`)
      : ['- No upcoming events']),
    '',
    '## Priority Inbox (Draft-First Safety Rail)',
    ...(radar.priorityEmails.length
      ? radar.priorityEmails.slice(0, 4).map((m) => `- ${m.unread ? '[UNREAD] ' : ''}**${m.subject}** — ${m.from}`)
      : ['- Inbox clear']),
    '',
    '## Open Tasks',
    ...(radar.openTasks.length ? radar.openTasks.slice(0, 5).map((t) => `- [ ] ${t.title}`) : ['- All clear']),
    '',
  ];
  return {
    mode: radar.mode,
    language,
    generatedAt: radar.generatedAt,
    headline,
    markdown: lines.join('\n'),
    stats,
  };
}

export type { DeepResearchIngestResult, FlowDailyBridgeResult };
