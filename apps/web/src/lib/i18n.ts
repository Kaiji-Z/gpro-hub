export type Lang = 'zh' | 'en';

export type PageId =
  | 'home'
  | 'workflows'
  | 'mail'
  | 'drive'
  | 'notebook'
  | 'flow'
  | 'antigravity'
  | 'setup'
  | 'agents';

const copy = {
  zh: {
    appTagline: 'Google AI Pro 个人工作台',
    groupStart: '开始使用',
    groupProducts: 'Google 产品直控',
    groupConfig: '配置与 AI 助理',

    navHome: '首页工作台',
    navWorkflows: '场景流水线',
    navMail: '邮件与日程',
    navDrive: '5TB 云盘与文档',
    navNotebook: '知识库 Notebook',
    navFlow: 'Flow 创意工坊',
    navAntigravity: 'Antigravity 额度与编程',
    navSetup: '3 分钟连接向导',
    navAgents: '接入 AI 助理',

    modeDemo: '体验模式',
    modeLive: '真实账号',
    demoNotice: '正在使用内置示例数据预览完整功能，连接你的 Google 账号后即可切换真实数据。',
    demoAction: '去连接账号',
    localPrivacy: '仅本机运行，不上传隐私',
    refresh: '刷新数据',
    openMenu: '打开菜单',
    closeMenu: '关闭菜单',
    toggleThemeDark: '切换深色模式',
    toggleThemeLight: '切换浅色模式',
    copied: '已复制到剪贴板',
    copy: '复制',
    directBadge: '本页直控',
    chromeBadge: 'Chrome 联动',

    homeTitle: '我现在想做什么？',
    homeSubtitle: '无需在十几个标签页之间来回切换，选一件今天想办的事直接开始。',
    quickMailTitle: '看今天邮件与日程',
    quickMailDesc: '浏览重点来信、安全起草回复，或一键生成今日早报',
    quickPodcastTitle: '把资料变成通勤播客',
    quickPodcastDesc: '粘贴网页、YouTube 视频或调研文档，收进 Notebook 听播客',
    quickFlowTitle: '领今天 50 点免费 Flow',
    quickFlowDesc: '准备好镜头提示词，一键打开 Chrome 去生成视频',
    quickAgyTitle: '查看 AI 额度与云端编程',
    quickAgyDesc: '看清 Gemini 与 Claude/GPT 双池余量，一键打开 Antigravity 云端代理',

    perkMapTitle: '我的 Google AI Pro 权益地图',
    perkMapSubtitle: '按用途整理好你的全部订阅权益，一眼看清哪些能直接操作、哪些需要打开 Chrome。',
    perkOffice: '日常办公',
    perkAiCreate: 'AI 调研与创作',
    perkCompute: '云端算力与编码',

    todayFocusTitle: '今日聚焦',
    todaySchedule: '今日日程',
    viewMailCalendar: '查看全部',
    todayTasks: '待办清单',
    addTaskPlaceholder: '记一件接下来要做的事，按回车添加',
    addTaskBtn: '添加',
    noEvents: '今天暂无日程安排。',
    noTasks: '太棒了，今天的待办都已经清零。',

    workflowsTitle: '场景流水线',
    workflowsSubtitle: '把几个 Google 产品串成一条顺手的 1→2→3 流水线，点击就能跑通。',

    mailTitle: '邮件与日程',
    mailSubtitle: '像 Apple 邮件一样安静读信，所有回复都会安全存为草稿，绝不自动发送。',
    draftSafety: '安全保护：仅存为 Gmail 草稿，绝不自动发送',
    saveDraftBtn: '保存到 Gmail 草稿箱',
    savingDraft: '正在保存草稿...',
    draftPlaceholder: '写下你的回复内容，保存后可随时去 Gmail 核对再发送...',
    searchMailPlaceholder: '搜索发件人或主题',
    searchBtn: '搜索',
    scheduleHeading: '近期日程',
    newEventBtn: '新建日程',

    driveTitle: '5TB 云盘与文档',
    driveSubtitle: '看清你的 Google One 空间去哪了，一键整理成 4 个清晰文件夹。',
    initFoldersBtn: '一键初始化标准目录',
    allFiles: '全部文件',
    docReaderTitle: '文档在线阅读',
    sendToNotebook: '导入到知识库',

    notebookTitle: '知识库 Notebook',
    notebookSubtitle: '把想看的文章、YouTube 或长报告丢进来，攒够素材去 Chrome 一键生成播客。',
    intakeUrlTab: '粘贴网页 / YouTube',
    intakeTextTab: '粘贴文字 / 笔记',
    ingestBtn: '立即收录',
    openNotebookChrome: '在 Chrome 打开听播客',
    newNotebookPlaceholder: '新建知识库名称',
    createBtn: '新建',

    flowTitle: 'Flow 创意工坊',
    flowSubtitle: '别浪费每天重置的 50 点免费额度，写好提示词包再去 Chrome 生成视频。',
    claimCreditsBtn: '记录今日已领 50 点',
    claimedTodayBtn: '今日已打卡',
    openFlowChrome: '在 Chrome 打开 Flow',
    openHotfolderBtn: '打开本地热目录',
    savePackBtn: '生成提示词包',

    agyTitle: 'Antigravity 额度与云端编程',
    agySubtitle: '实时查看 Gemini 与 Claude / GPT 独立双池余量，按额度挑模型或启动云端异步代理。',
    quotaHeading: '双池实时额度',
    remoteAgentsHeading: 'Antigravity 云端异步编程',
    openRemoteAgentsBtn: '在 Chrome 打开 Antigravity 云端代理',

    setupTitle: '3 分钟连接向导',
    setupSubtitle: '使用你自己的免费 Google 项目（无需绑卡），凭证只保存在本机电脑，可随时撤销。',
    agentsTitle: '接入 AI 助理',
    agentsSubtitle: '复制下面的配置，让 Orca、Claude Code、Cursor 或 Antigravity 帮你处理 Google 工作流。',
  },
  en: {
    appTagline: 'Personal Google AI Pro Workbench',
    groupStart: 'Start',
    groupProducts: 'Google Apps',
    groupConfig: 'Setup & AI Assistants',

    navHome: 'Home',
    navWorkflows: 'Workflows',
    navMail: 'Mail & Calendar',
    navDrive: '5 TB Drive & Docs',
    navNotebook: 'Notebook',
    navFlow: 'Flow Studio',
    navAntigravity: 'Antigravity & Coding',
    navSetup: '3-Min Setup',
    navAgents: 'Connect AI Bots',

    modeDemo: 'Demo Data',
    modeLive: 'Connected',
    demoNotice: 'Previewing with realistic sample data. Connect your Google account anytime to switch to live data.',
    demoAction: 'Connect Account',
    localPrivacy: 'Runs locally on your Mac',
    refresh: 'Refresh',
    openMenu: 'Open navigation menu',
    closeMenu: 'Close navigation menu',
    toggleThemeDark: 'Switch to dark mode',
    toggleThemeLight: 'Switch to light mode',
    copied: 'Copied to clipboard',
    copy: 'Copy',
    directBadge: 'Direct',
    chromeBadge: 'Chrome Bridge',

    homeTitle: 'What would you like to do?',
    homeSubtitle: 'Skip fifteen scattered browser tabs and start the task that matters right now.',
    quickMailTitle: 'Catch up on mail & schedule',
    quickMailDesc: 'Scan priority messages, draft safe replies, or compile a morning brief',
    quickPodcastTitle: 'Turn reading into a podcast',
    quickPodcastDesc: 'Drop web links, YouTube videos, or research docs into Notebook',
    quickFlowTitle: 'Claim 50 daily Flow credits',
    quickFlowDesc: 'Build a clean video prompt pack and launch Google Flow in Chrome',
    quickAgyTitle: 'Check AI quotas & cloud coding',
    quickAgyDesc: 'Track Gemini and Claude/GPT quota pools and open Antigravity Remote Agents',

    perkMapTitle: 'Your Google AI Pro perk map',
    perkMapSubtitle: 'Everything in your subscription grouped by purpose — direct control versus Chrome bridge.',
    perkOffice: 'Everyday Office',
    perkAiCreate: 'AI Research & Creation',
    perkCompute: 'Cloud Coding & Quotas',

    todayFocusTitle: 'Today at a glance',
    todaySchedule: 'Schedule',
    viewMailCalendar: 'View all',
    todayTasks: 'Tasks',
    addTaskPlaceholder: 'Add a task and press Enter',
    addTaskBtn: 'Add',
    noEvents: 'No events scheduled today.',
    noTasks: 'Everything on your list is checked off.',

    workflowsTitle: 'Workflows',
    workflowsSubtitle: 'Step-by-step recipes that connect multiple Google AI Pro tools in one click.',

    mailTitle: 'Mail & Calendar',
    mailSubtitle: 'Read mail calmly in two panes. Replies save to Drafts only and are never auto-sent.',
    draftSafety: 'Safety guard: saves to Gmail Drafts only, never sends automatically',
    saveDraftBtn: 'Save to Gmail Drafts',
    savingDraft: 'Saving draft...',
    draftPlaceholder: 'Write your reply. Review and send it inside Gmail when ready...',
    searchMailPlaceholder: 'Search sender or subject',
    searchBtn: 'Search',
    scheduleHeading: 'Upcoming schedule',
    newEventBtn: 'New event',

    driveTitle: '5 TB Drive & Docs',
    driveSubtitle: 'Track where your Google One storage goes and organize everything into four clean folders.',
    initFoldersBtn: 'Set up standard folders',
    allFiles: 'All files',
    docReaderTitle: 'Document reader',
    sendToNotebook: 'Send to Notebook',

    notebookTitle: 'Notebook',
    notebookSubtitle: 'Collect articles, YouTube links, and notes here, then open Chrome to generate an Audio Overview.',
    intakeUrlTab: 'Web / YouTube URL',
    intakeTextTab: 'Paste Text / Notes',
    ingestBtn: 'Save to Notebook',
    openNotebookChrome: 'Open in Chrome for Audio',
    newNotebookPlaceholder: 'New notebook title',
    createBtn: 'Create',

    flowTitle: 'Flow Studio',
    flowSubtitle: 'Use your daily 50 free credits before reset. Prepare prompt packs locally and open Flow in Chrome.',
    claimCreditsBtn: 'Mark today claimed (50 cr)',
    claimedTodayBtn: 'Claimed today',
    openFlowChrome: 'Open Flow in Chrome',
    openHotfolderBtn: 'Open Hotfolder',
    savePackBtn: 'Save prompt pack',

    agyTitle: 'Antigravity & Cloud Coding',
    agySubtitle: 'Monitor Gemini and Claude / GPT quota pools and launch async Remote Agents in Chrome.',
    quotaHeading: 'Live quota pools',
    remoteAgentsHeading: 'Antigravity Remote Agents',
    openRemoteAgentsBtn: 'Open Antigravity Remote Agents',

    setupTitle: '3-Minute Setup',
    setupSubtitle: 'Connect your own free Google Cloud project (no card required). Credentials stay strictly on this Mac.',
    agentsTitle: 'Connect AI Bots',
    agentsSubtitle: 'Copy ready-made configs for Orca, Claude Code, Cursor, Antigravity, or the CLI.',
  },
} as const;

export type CopyKey = keyof typeof copy.zh;

export function t(lang: Lang, key: CopyKey): string {
  return copy[lang][key] ?? copy.en[key];
}

export function formatTimeRemaining(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return lang === 'zh' ? '满额' : 'Full';
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return lang === 'zh' ? '即将恢复' : 'Resetting soon';
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) {
    const remH = hours % 24;
    return lang === 'zh' ? `${days} 天 ${remH} 小时后恢复` : `Resets in ${days}d ${remH}h`;
  }
  if (hours > 0) {
    const remM = mins % 60;
    return lang === 'zh' ? `${hours} 小时 ${remM} 分后恢复` : `Resets in ${hours}h ${remM}m`;
  }
  return lang === 'zh' ? `${mins} 分钟后恢复` : `Resets in ${mins}m`;
}
