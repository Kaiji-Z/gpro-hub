import type {
  DeepResearchIngestResult,
  FlowDailyBridgeResult,
  JulesDelegationResult,
  MorningBriefResult,
  ProRadarReport,
} from './types.js';

export function buildMorningBriefFromRadar(
  radar: ProRadarReport,
  language: 'en' | 'zh' = 'en'
): MorningBriefResult {
  const unreadEmails = radar.priorityEmails.filter((e) => e.unread).length;
  const todayEvents = radar.todayEvents.length;
  const openTasks = radar.openTasks.length;
  const activeJules = radar.julesSessions.filter((s) =>
    ['QUEUED', 'PLANNING', 'IN_PROGRESS', 'AWAITING_USER_FEEDBACK'].includes(s.state)
  ).length;
  const gemini5h = radar.antigravity.buckets.find((b) => b.id === 'gemini-5h')?.remainingPercent ?? null;
  const flowReady = !radar.flow.checkedInToday;

  const stats = {
    unreadEmails,
    todayEvents,
    openTasks,
    activeJulesSessions: activeJules,
    flowReady,
    gemini5hPercent: gemini5h,
  };

  if (language === 'zh') {
    const headline = `今日早报：${unreadEmails} 封未读邮件 · ${todayEvents} 项日程 · ${openTasks} 项待办 · ${activeJules} 个 Jules 会话`;
    const lines = [
      `# Google AI Pro 每日早报（${radar.mode === 'demo' ? '演示模式' : '实时模式'}）`,
      '',
      `> 生成时间：${new Date(radar.generatedAt).toLocaleString()}`,
      '',
      '## 关键配额',
      `- **Antigravity Gemini 5 小时额度**：${gemini5h !== null ? `${gemini5h}% 剩余` : '未检测到本地 agy'}`,
      `- **Google Drive 5TB**：${radar.driveQuota ? `${radar.driveQuota.usagePercent.toFixed(1)}% 已使用` : '未连接'}`,
      `- **Google Flow 每日 50 积分**：${flowReady ? '今日尚未打卡，可直接领取' : '今日已打卡'}（连续 ${radar.flow.streakDays} 天）`,
      '',
      '## 今日日程',
      ...(radar.todayEvents.length
        ? radar.todayEvents.slice(0, 4).map((e) => `- **${e.summary}** (${e.start.slice(11, 16) || e.start})`)
        : ['- 暂无安排']),
      '',
      '## 优先邮件（仅草稿回复保护）',
      ...(radar.priorityEmails.length
        ? radar.priorityEmails.slice(0, 4).map((m) => `- ${m.unread ? '[未读] ' : ''}**${m.subject}** — ${m.from}`)
        : ['- 暂无邮件']),
      '',
      '## 开放任务与 Jules 进展',
      ...(radar.openTasks.slice(0, 4).map((t) => `- [ ] ${t.title}`)),
      ...(radar.julesSessions.slice(0, 3).map((j) => `- Jules \`${j.state}\`: **${j.title}**${j.prNumber ? ` (PR #${j.prNumber})` : ''}`)),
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

  const headline = `Morning Brief: ${unreadEmails} unread · ${todayEvents} events · ${openTasks} open tasks · ${activeJules} active Jules runs`;
  const lines = [
    `# Google AI Pro Morning Brief (${radar.mode === 'demo' ? 'Demo Mode' : 'Live Mode'})`,
    '',
    `> Generated: ${new Date(radar.generatedAt).toISOString()}`,
    '',
    '## Quota Snapshot',
    `- **Antigravity Gemini 5h**: ${gemini5h !== null ? `${gemini5h}% remaining` : 'agy CLI unavailable'}`,
    `- **Google Drive (5TB)**: ${radar.driveQuota ? `${radar.driveQuota.usagePercent.toFixed(1)}% used` : 'Not connected'}`,
    `- **Google Flow Daily 50 Credits**: ${flowReady ? 'Ready to claim today' : 'Already claimed today'} (${radar.flow.streakDays}d streak)`,
    '',
    '## Schedule',
    ...(radar.todayEvents.length
      ? radar.todayEvents.slice(0, 4).map((e) => `- **${e.summary}** (${e.start.slice(11, 16) || e.start})`)
      : ['- No upcoming events']),
    '',
    '## Priority Inbox (Draft-Only Safety Rail)',
    ...(radar.priorityEmails.length
      ? radar.priorityEmails.slice(0, 4).map((m) => `- ${m.unread ? '[UNREAD] ' : ''}**${m.subject}** — ${m.from}`)
      : ['- Inbox clear']),
    '',
    '## Open Tasks & Jules Cloud Coding',
    ...(radar.openTasks.slice(0, 4).map((t) => `- [ ] ${t.title}`)),
    ...(radar.julesSessions.slice(0, 3).map((j) => `- Jules \`${j.state}\`: **${j.title}**${j.prNumber ? ` (PR #${j.prNumber})` : ''}`)),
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

export type { DeepResearchIngestResult, FlowDailyBridgeResult, JulesDelegationResult };
