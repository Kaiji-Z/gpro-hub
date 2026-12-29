import path from 'node:path';
import type {
  AntigravityUsage,
  CalendarEvent,
  ContactSummary,
  CreateCalendarEventInput,
  CreateDocInput,
  CreateDocResult,
  CreateJulesSessionInput,
  CreateTaskInput,
  DriveFile,
  DriveQuota,
  DriveStandardFolders,
  EnsureFoldersResult,
  FlowPromptPack,
  FlowStatus,
  GmailDraftInput,
  GmailDraftResult,
  GmailMessageDetail,
  GmailMessageSummary,
  GoogleDocContent,
  JulesSession,
  JulesSource,
  NotebookItem,
  NotebookSource,
  TaskItem,
  TaskList,
} from '../types.js';
import { FLOW_CHROME_URL, calculateStreak, getLocalDateKey } from '../services/flow.js';

function isoFromNow(offsetMs: number): string {
  return new Date(Date.now() + offsetMs).toISOString();
}

function todayAt(hour: number, minute = 0): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function dateKeyOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getLocalDateKey(d);
}

const TB = 1024 ** 4;
const GB = 1024 ** 3;
const MB = 1024 ** 2;

export class DemoStore {
  private emails: GmailMessageDetail[];
  private drafts: GmailDraftResult[] = [];
  private events: CalendarEvent[];
  private driveQuota: DriveQuota;
  private folders: DriveStandardFolders;
  private files: DriveFile[];
  private docs: Map<string, GoogleDocContent>;
  private taskLists: TaskList[];
  private tasks: TaskItem[];
  private contacts: ContactSummary[];
  private notebooks: NotebookItem[];
  private sources: NotebookSource[];
  private julesSources: JulesSource[];
  private julesSessions: JulesSession[];
  private flowHotfolderPath: string;
  private flowCheckins: FlowStatus['recentCheckins'];
  private flowPacks: FlowPromptPack[];

  constructor(vaultDir = '/Users/demo/.gpro-hub') {
    this.flowHotfolderPath = path.join(vaultDir, 'flow-hotfolder');

    this.emails = [
      {
        id: 'demo-mail-1',
        threadId: 'thread-101',
        from: 'Maya Chen <maya@arcstudio.dev>',
        to: 'you@gmail.com',
        subject: 'Re: Local-First AI Pro Workbench — Beta Feedback',
        snippet: 'Tried the demo dashboard on macOS today. The Antigravity 5h/weekly countdown gauge saved us from hitting quota mid-sprint.',
        date: isoFromNow(-32 * 60_000),
        unread: true,
        labels: ['INBOX', 'UNREAD', 'IMPORTANT'],
        bodyText:
          'Hi,\n\nTried the gpro-hub demo dashboard on macOS today. Having the Antigravity 5h/weekly countdown gauge right beside the 5TB Drive bar and Jules PR list saved us from hitting quota mid-sprint.\n\nTwo quick requests before launch:\n1. Make sure Gmail stays draft-only by default.\n2. Add a one-click prompt pack generator for our daily Google Flow 50 credits.\n\nBest,\nMaya',
      },
      {
        id: 'demo-mail-2',
        threadId: 'thread-102',
        from: 'Google Cloud Notifications <cloud-noreply@google.com>',
        to: 'you@gmail.com',
        subject: 'Jules API preview key active on project gpro-hub-local',
        snippet: 'Your X-Goog-Api-Key for jules.googleapis.com/v1alpha is active. Manage usage limits inside Jules settings.',
        date: isoFromNow(-2.5 * 3600_000),
        unread: true,
        labels: ['INBOX', 'UNREAD'],
        bodyText:
          'Your Jules API preview key is now active on project gpro-hub-local.\n\nNo third-party servers are required — keep your key stored locally with 0600 permissions inside ~/.gpro-hub/jules.json.\n\nNext steps: link a GitHub repository in Jules and dispatch your first async PR task.',
      },
      {
        id: 'demo-mail-3',
        threadId: 'thread-103',
        from: 'Alex Rivera <alex@northstar.ai>',
        to: 'you@gmail.com',
        subject: 'Deep Research notes exported to Drive (01_DeepResearch)',
        snippet: 'Dropped the 2026 Multimodal Agent Benchmarks doc into gpro-hub/01_DeepResearch so you can ingest it into NotebookLM.',
        date: isoFromNow(-5 * 3600_000),
        unread: true,
        labels: ['INBOX', 'UNREAD'],
        bodyText:
          'Hey,\n\nI just dropped the full Deep Research report "2026 Multimodal Agent Benchmarks" into gpro-hub/01_DeepResearch.\n\nWhenever you are ready, run the Deep Research -> NotebookLM Audio Overview workflow inside gpro-hub Scenarios to generate our briefing podcast.',
      },
      {
        id: 'demo-mail-4',
        threadId: 'thread-104',
        from: 'GitHub <notifications@github.com>',
        to: 'you@gmail.com',
        subject: '[gpro-hub/core] PR #42 ready: OAuth PKCE loopback hardening',
        snippet: 'jules-bot opened pull request #42: Add CSRF state verification and S256 PKCE to desktop loopback OAuth flow.',
        date: isoFromNow(-14 * 3600_000),
        unread: false,
        labels: ['INBOX'],
        bodyText:
          'jules-bot opened PR #42 in gpro-hub/core.\n\nSummary:\n- Adds S256 PKCE challenge\n- Enforces 0600 atomic writes for tokens.json\n- Verified with 14 passing Vitest cases.',
      },
      {
        id: 'demo-mail-5',
        threadId: 'thread-105',
        from: 'Liam Park <liam@foundry.design>',
        to: 'you@gmail.com',
        subject: 'Hero product shots — Flow Veo 3 aspect ratio check',
        snippet: 'Confirming we want 16:9 widescreen cinematic takes for the launch trailer and 9:16 cuts for Reels/Shorts.',
        date: isoFromNow(-26 * 3600_000),
        unread: false,
        labels: ['INBOX'],
        bodyText:
          'Confirming we want 16:9 widescreen cinematic takes for the launch trailer and 9:16 cuts for Reels/Shorts. Drop the rendered clips into flow-hotfolder/outputs when ready.',
      },
    ];

    this.events = [
      {
        id: 'demo-evt-1',
        summary: 'Morning AI Pro Triage & Quota Check',
        start: todayAt(9, 30),
        end: todayAt(10, 0),
        location: 'Local Workbench',
        description: 'Review Antigravity 5h/weekly remaining quota, priority Gmail drafts, and claim daily Flow 50 credits.',
        status: 'confirmed',
      },
      {
        id: 'demo-evt-2',
        summary: 'Deep Research Synthesis -> NotebookLM Podcast',
        start: todayAt(13, 30),
        end: todayAt(14, 30),
        location: 'Google Meet',
        attendees: ['alex@northstar.ai', 'maya@arcstudio.dev'],
        description: 'Walk through the 2026 Multimodal Agent Benchmarks doc and kick off an Audio Overview.',
        htmlLink: 'https://calendar.google.com',
        status: 'confirmed',
      },
      {
        id: 'demo-evt-3',
        summary: 'Review Jules Cloud PR #42 & Release Cut',
        start: todayAt(16, 0),
        end: todayAt(16, 45),
        location: 'GitHub / Desktop',
        description: 'Verify PKCE hardening PR, run smoke tests, and cut v0.1 macOS .app bundle.',
        status: 'confirmed',
      },
      {
        id: 'demo-evt-4',
        summary: 'Flow Veo 3 Trailer Shot Session',
        start: isoFromNow(24 * 3600_000),
        end: isoFromNow(25 * 3600_000),
        location: 'Google Flow (Chrome)',
        description: 'Burn daily 50 credits on product hero establishing shots from flow-hotfolder/prompts.',
        status: 'confirmed',
      },
    ];

    const usageInDriveBytes = Math.round(0.74 * TB);
    const usageInPhotosBytes = Math.round(0.41 * TB);
    const usageInGmailBytes = Math.round(0.11 * TB);
    const usageInDriveTrashBytes = Math.round(4.2 * GB);
    const usageBytes = usageInDriveBytes + usageInPhotosBytes + usageInGmailBytes + usageInDriveTrashBytes;
    const limitBytes = 5 * TB;

    this.driveQuota = {
      limitBytes,
      usageBytes,
      usageInDriveBytes,
      usageInDriveTrashBytes,
      usageInPhotosBytes,
      usageInGmailBytes,
      usagePercent: Number(((usageBytes / limitBytes) * 100).toFixed(1)),
      planLabel: '5 TB (Google AI Pro / One)',
    };

    this.folders = {
      rootId: 'demo-folder-root',
      inboxId: 'demo-folder-inbox',
      deepResearchId: 'demo-folder-research',
      flowMediaId: 'demo-folder-flow',
      archivesId: 'demo-folder-archives',
      updatedAt: isoFromNow(-86_400_000),
    };

    this.files = [
      {
        id: 'demo-doc-1',
        name: '2026 Multimodal Agent Benchmarks (Deep Research)',
        mimeType: 'application/vnd.google-apps.document',
        sizeBytes: 428 * 1024,
        modifiedTime: isoFromNow(-4 * 3600_000),
        parents: ['demo-folder-research'],
        folderLabel: '01_DeepResearch',
        webViewLink: 'https://docs.google.com/document/d/demo-doc-1/edit',
      },
      {
        id: 'demo-doc-2',
        name: 'Local-First Desktop AI Architectures — Field Report',
        mimeType: 'application/vnd.google-apps.document',
        sizeBytes: 294 * 1024,
        modifiedTime: isoFromNow(-18 * 3600_000),
        parents: ['demo-folder-research'],
        folderLabel: '01_DeepResearch',
        webViewLink: 'https://docs.google.com/document/d/demo-doc-2/edit',
      },
      {
        id: 'demo-file-3',
        name: 'launch-teaser-veo3-take04.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 146 * MB,
        modifiedTime: isoFromNow(-7 * 3600_000),
        parents: ['demo-folder-flow'],
        folderLabel: '02_Flow_Media',
        webViewLink: 'https://drive.google.com',
      },
      {
        id: 'demo-file-4',
        name: 'gpro-hub-v0.1-architecture-brief.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 3.4 * MB,
        modifiedTime: isoFromNow(-22 * 3600_000),
        parents: ['demo-folder-inbox'],
        folderLabel: '00_Inbox',
        webViewLink: 'https://drive.google.com',
      },
      {
        id: 'demo-file-5',
        name: 'q4-ai-subscription-roi-audit.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        sizeBytes: 860 * 1024,
        modifiedTime: isoFromNow(-2 * 86_400_000),
        parents: ['demo-folder-archives'],
        folderLabel: '03_Archives',
        webViewLink: 'https://drive.google.com',
      },
      {
        id: 'demo-file-6',
        name: 'podcast-outline-agent-os.md',
        mimeType: 'text/markdown',
        sizeBytes: 42 * 1024,
        modifiedTime: isoFromNow(-3 * 86_400_000),
        parents: ['demo-folder-inbox'],
        folderLabel: '00_Inbox',
        webViewLink: 'https://drive.google.com',
      },
    ];

    this.docs = new Map<string, GoogleDocContent>([
      [
        'demo-doc-1',
        {
          documentId: 'demo-doc-1',
          title: '2026 Multimodal Agent Benchmarks (Deep Research)',
          modifiedTime: isoFromNow(-4 * 3600_000),
          webViewLink: 'https://docs.google.com/document/d/demo-doc-1/edit',
          wordCount: 162,
          markdown: [
            '# 2026 Multimodal Agent Benchmarks',
            '',
            '## Executive Summary',
            'Across desktop workbench tasks, hybrid agents pairing local-first tool execution (CLI + MCP) with frontier reasoning models achieved a 41% latency reduction and 2.3x fewer OAuth re-prompt interruptions compared to browser-only tab automation.',
            '',
            '## Key Findings',
            '- **Quota visibility matters**: Exposing rolling 5-hour and weekly budget windows keeps autonomous runs predictable.',
            '- **Draft-only email rails**: Human-in-the-loop review eliminates accidental external sends while preserving 85% of time savings.',
            '- **Deep Research -> NotebookLM bridge**: Converting exported Google Docs directly into structured Notebook sources cuts audio briefing prep from 22 minutes to under 90 seconds.',
            '',
            '## Recommended Next Steps',
            '- Standardize folder taxonomy (`00_Inbox`, `01_DeepResearch`, `02_Flow_Media`, `03_Archives`).',
            '- Track daily Flow 50-credit allocations inside a local hotfolder.',
            '- Delegate isolated PR tasks asynchronously via Jules v1alpha API.',
          ].join('\n'),
        },
      ],
      [
        'demo-doc-2',
        {
          documentId: 'demo-doc-2',
          title: 'Local-First Desktop AI Architectures — Field Report',
          modifiedTime: isoFromNow(-18 * 3600_000),
          webViewLink: 'https://docs.google.com/document/d/demo-doc-2/edit',
          wordCount: 118,
          markdown: [
            '# Local-First Desktop AI Architectures',
            '',
            '## Why Zero-CASA Loopback Wins',
            'Shipping a local Tauri desktop shell backed by a 127.0.0.1 ephemeral server lets power users bring their own Google Cloud Desktop OAuth client ID. Tokens never touch a vendor server and stay strictly chmod 0600 inside ~/.gpro-hub/.',
            '',
            '## Patterns Observed',
            '- Tauri 2 + local Node sidecar keeps native macOS memory overhead minimal.',
            '- Dual-mode Demo + Live UX accelerates open-source onboarding and GitHub evaluation.',
            '- Exposing one canonical core package across Desktop, Web, CLI, and MCP prevents business logic drift.',
          ].join('\n'),
        },
      ],
    ]);

    this.taskLists = [
      { id: '@default', title: 'Google AI Pro Ops' },
      { id: 'list-launch', title: 'V0.1 Launch Checklist' },
    ];

    this.tasks = [
      {
        id: 'demo-task-1',
        taskListId: '@default',
        title: 'Claim today’s 50 Google Flow credits & save Veo 3 hero pack',
        notes: 'Use the Daily Flow 50 Credits Bridge card in Scenarios.',
        due: todayAt(18, 0),
        completed: false,
      },
      {
        id: 'demo-task-2',
        taskListId: '@default',
        title: 'Draft reply to Maya Chen on beta feedback (draft-only)',
        notes: 'Confirm draft-only rail and Flow prompt pack shipped in V0.1.',
        due: todayAt(17, 0),
        completed: false,
      },
      {
        id: 'demo-task-3',
        taskListId: '@default',
        title: 'Ingest Multimodal Agent Benchmarks doc into Gemini Notebook',
        due: todayAt(14, 0),
        completed: false,
      },
      {
        id: 'demo-task-4',
        taskListId: 'list-launch',
        title: 'Review Jules PR #42 PKCE loopback tests',
        due: todayAt(16, 30),
        completed: false,
      },
      {
        id: 'demo-task-5',
        taskListId: '@default',
        title: 'Verify ~/.gpro-hub permissions are 0700 / 0600',
        completed: true,
      },
    ];

    this.contacts = [
      {
        resourceName: 'people/c1',
        name: 'Maya Chen',
        email: 'maya@arcstudio.dev',
        organization: 'Arc Studio',
        title: 'Product Lead',
      },
      {
        resourceName: 'people/c2',
        name: 'Alex Rivera',
        email: 'alex@northstar.ai',
        organization: 'Northstar AI',
        title: 'Staff Researcher',
      },
      {
        resourceName: 'people/c3',
        name: 'Liam Park',
        email: 'liam@foundry.design',
        organization: 'Foundry Design',
        title: 'Motion Director',
      },
      {
        resourceName: 'people/c4',
        name: 'Hannah Sato',
        email: 'hannah@kestrel.dev',
        organization: 'Kestrel Systems',
        title: 'Infra Engineer',
      },
    ];

    this.notebooks = [
      {
        id: 'nb-agent-benchmarks',
        name: 'notebooks/nb-agent-benchmarks',
        title: '2026 Agent Workbench Research',
        description: 'Deep Research syntheses, benchmarks, and podcast outlines for AI developer tools.',
        sourceCount: 3,
        updatedAt: isoFromNow(-3 * 3600_000),
        chromeUrl: 'https://notebooklm.google.com/notebook/nb-agent-benchmarks',
      },
      {
        id: 'nb-launch-video',
        name: 'notebooks/nb-launch-video',
        title: 'gpro-hub Launch Trailer & Script',
        description: 'Storyboards, Veo 3 prompt references, and voiceover notes.',
        sourceCount: 2,
        updatedAt: isoFromNow(-20 * 3600_000),
        chromeUrl: 'https://notebooklm.google.com/notebook/nb-launch-video',
      },
      {
        id: 'nb-weekly-reading',
        name: 'notebooks/nb-weekly-reading',
        title: 'Weekly Papers & YouTube Queue',
        description: 'Audio overview inbox for weekend walks.',
        sourceCount: 1,
        updatedAt: isoFromNow(-48 * 3600_000),
        chromeUrl: 'https://notebooklm.google.com/notebook/nb-weekly-reading',
      },
    ];

    this.sources = [
      {
        id: 'src-1',
        notebookId: 'nb-agent-benchmarks',
        title: 'Local-First Software Principles',
        type: 'url',
        url: 'https://www.inkandswitch.com/local-first/',
        status: 'ready',
        createdAt: isoFromNow(-36 * 3600_000),
      },
      {
        id: 'src-2',
        notebookId: 'nb-agent-benchmarks',
        title: 'MCP Specification Architecture Walkthrough',
        type: 'youtube',
        url: 'https://www.youtube.com/watch?v=example-mcp',
        status: 'ready',
        createdAt: isoFromNow(-24 * 3600_000),
      },
      {
        id: 'src-3',
        notebookId: 'nb-agent-benchmarks',
        title: 'Internal Notes: Why Zero-CASA matters for OSS tools',
        type: 'text',
        preview: 'Users own their own Google Cloud project ID and loopback refresh tokens...',
        status: 'ready',
        createdAt: isoFromNow(-6 * 3600_000),
      },
      {
        id: 'src-4',
        notebookId: 'nb-launch-video',
        title: 'Product Trailer Shot Beats v2',
        type: 'text',
        preview: '0:00 15 chaotic browser tabs -> 0:06 crisp dark bento dashboard...',
        status: 'ready',
        createdAt: isoFromNow(-20 * 3600_000),
      },
      {
        id: 'src-5',
        notebookId: 'nb-launch-video',
        title: 'Google Flow Veo 3 Camera Guide',
        type: 'url',
        url: 'https://labs.google/fx/tools/flow',
        status: 'ready',
        createdAt: isoFromNow(-18 * 3600_000),
      },
      {
        id: 'src-6',
        notebookId: 'nb-weekly-reading',
        title: 'Tauri 2 Security Model Deep Dive',
        type: 'url',
        url: 'https://v2.tauri.app/security/',
        status: 'ready',
        createdAt: isoFromNow(-48 * 3600_000),
      },
    ];

    this.julesSources = [
      {
        name: 'sources/github/acme/gpro-hub',
        id: 'github-acme-gpro-hub',
        owner: 'acme',
        repo: 'gpro-hub',
        defaultBranch: 'main',
        url: 'https://github.com/acme/gpro-hub',
      },
      {
        name: 'sources/github/acme/agent-skills',
        id: 'github-acme-agent-skills',
        owner: 'acme',
        repo: 'agent-skills',
        defaultBranch: 'main',
        url: 'https://github.com/acme/agent-skills',
      },
      {
        name: 'sources/github/acme/video-pipeline',
        id: 'github-acme-video-pipeline',
        owner: 'acme',
        repo: 'video-pipeline',
        defaultBranch: 'develop',
        url: 'https://github.com/acme/video-pipeline',
      },
    ];

    this.julesSessions = [
      {
        id: 'jules-1042',
        name: 'sessions/jules-1042',
        title: 'Harden OAuth PKCE loopback callback & CSRF state',
        prompt: 'Verify S256 PKCE code challenge, enforce strict state equality, and add unit tests.',
        source: 'sources/github/acme/gpro-hub',
        branch: 'main',
        state: 'COMPLETED',
        prUrl: 'https://github.com/acme/gpro-hub/pull/42',
        prNumber: 42,
        summary: 'PR #42 opened with atomic 0600 token writes and CSRF state verification.',
        createdAt: isoFromNow(-18 * 3600_000),
        updatedAt: isoFromNow(-14 * 3600_000),
      },
      {
        id: 'jules-1043',
        name: 'sessions/jules-1043',
        title: 'Add Flow hotfolder drag-and-drop file watcher spec',
        prompt: 'Design an opt-in fs.watch bridge that indexes new Veo 3 MP4 clips under outputs/.',
        source: 'sources/github/acme/gpro-hub',
        branch: 'main',
        state: 'IN_PROGRESS',
        summary: 'Drafting watcher debounce logic and Vitest fixtures.',
        createdAt: isoFromNow(-2 * 3600_000),
        updatedAt: isoFromNow(-12 * 60_000),
      },
      {
        id: 'jules-1044',
        name: 'sessions/jules-1044',
        title: 'Sync bilingual SKILL.md trigger examples',
        prompt: 'Add concise English and Chinese trigger keywords for Orca and Claude Code.',
        source: 'sources/github/acme/agent-skills',
        branch: 'main',
        state: 'AWAITING_USER_FEEDBACK',
        summary: 'Waiting for confirmation on MCP tool naming prefix.',
        createdAt: isoFromNow(-6 * 3600_000),
        updatedAt: isoFromNow(-45 * 60_000),
      },
    ];

    // Keep yesterday checked in (streak = 4) and today unclaimed so users can click Check-in in Demo Mode!
    this.flowCheckins = [
      { date: dateKeyOffset(-1), credits: 50, note: 'Hero desk establishing shot', checkedInAt: isoFromNow(-24 * 3600_000) },
      { date: dateKeyOffset(-2), credits: 50, note: 'Dashboard macro dolly', checkedInAt: isoFromNow(-48 * 3600_000) },
      { date: dateKeyOffset(-3), credits: 50, note: 'NotebookLM podcast visual loop', checkedInAt: isoFromNow(-72 * 3600_000) },
      { date: dateKeyOffset(-4), credits: 50, note: 'B-roll studio ambient lighting', checkedInAt: isoFromNow(-96 * 3600_000) },
    ];

    this.flowPacks = [
      {
        id: 'demo-pack-1',
        title: 'gpro-hub Launch Desk Hero Shot',
        slug: 'gpro-hub-launch-desk-hero-shot',
        filePath: path.join(this.flowHotfolderPath, 'prompts', `gpro-hub-launch-desk-hero-shot-${dateKeyOffset(-1)}.md`),
        scenePrompt: 'Minimalist obsidian aluminum studio desk at twilight with a sleek dark-mode monitor displaying subtle geometric progress bars, warm tungsten rim light, shallow depth of field.',
        style: '35mm anamorphic, natural low-key studio lighting, clean grain',
        aspectRatio: '16:9',
        model: 'Veo 3 (Flow)',
        shots: [
          'Wide establishing glide across desk silhouette as ambient warm light fades in.',
          'Slow macro push-in toward the monitor bezel catching brushed aluminum highlights.',
        ],
        content: '# Demo Flow Prompt Pack\nMinimalist obsidian studio desk at twilight...',
        createdAt: isoFromNow(-22 * 3600_000),
      },
    ];
  }

  getAntigravityUsage(): AntigravityUsage {
    return {
      available: true,
      source: 'demo',
      probedAt: new Date().toISOString(),
      description:
        'Demo quota snapshot modeled on real Antigravity CLI (/usage) buckets. Switch to Live Mode to read your local agy CLI.',
      buckets: [
        {
          id: 'gemini-5h',
          groupName: 'Gemini Models',
          name: 'Five Hour Limit Remaining',
          window: '5h',
          remainingFraction: 0.78,
          remainingPercent: 78,
          resetTime: isoFromNow(3.4 * 3600_000),
          description: 'Refreshes in 3 hours, 24 minutes.',
        },
        {
          id: 'gemini-weekly',
          groupName: 'Gemini Models',
          name: 'Weekly Limit Remaining',
          window: 'weekly',
          remainingFraction: 0.64,
          remainingPercent: 64,
          resetTime: isoFromNow(4.6 * 86_400_000),
          description: 'Refreshes in 4 days, 14 hours.',
        },
        {
          id: '3p-5h',
          groupName: 'Claude and GPT models',
          name: 'Five Hour Limit Remaining',
          window: '5h',
          remainingFraction: 0.92,
          remainingPercent: 92,
          resetTime: isoFromNow(4.2 * 3600_000),
          description: 'Refreshes in 4 hours, 12 minutes.',
        },
        {
          id: '3p-weekly',
          groupName: 'Claude and GPT models',
          name: 'Weekly Limit Remaining',
          window: 'weekly',
          remainingFraction: 0.85,
          remainingPercent: 85,
          resetTime: isoFromNow(5.8 * 86_400_000),
          description: 'Refreshes in 5 days, 19 hours.',
        },
      ],
    };
  }

  searchGmail(query = '', maxResults = 15): GmailMessageSummary[] {
    const q = query.trim().toLowerCase();
    const list = this.emails.filter((m) => {
      if (!q || q === 'in:inbox') return true;
      if (q === 'is:unread') return m.unread;
      return (
        m.subject.toLowerCase().includes(q) ||
        m.from.toLowerCase().includes(q) ||
        m.snippet.toLowerCase().includes(q) ||
        m.bodyText.toLowerCase().includes(q)
      );
    });
    return list.slice(0, maxResults).map(({ bodyText: _bt, bodyHtml: _bh, ...summary }) => summary);
  }

  getGmailMessage(id: string): GmailMessageDetail {
    const found = this.emails.find((m) => m.id === id);
    if (!found) throw new Error(`Demo email "${id}" not found.`);
    return { ...found };
  }

  createGmailDraft(input: GmailDraftInput): GmailDraftResult {
    const result: GmailDraftResult = {
      id: `demo-draft-${this.drafts.length + 1}`,
      threadId: input.threadId,
      to: input.to,
      subject: input.subject,
      body: input.body,
      status: input.dryRun ? 'dry_run' : 'draft_created',
      safetyNote: 'Draft-only safety rail active: saved to Gmail Drafts (Demo Mode), never auto-sent.',
      createdAt: new Date().toISOString(),
    };
    if (!input.dryRun) {
      this.drafts.unshift(result);
    }
    return result;
  }

  listCalendarEvents(): CalendarEvent[] {
    return [...this.events].sort((a, b) => a.start.localeCompare(b.start));
  }

  createCalendarEvent(input: CreateCalendarEventInput): CalendarEvent {
    const evt: CalendarEvent = {
      id: input.dryRun ? `dryrun-evt-${Date.now()}` : `demo-evt-${this.events.length + 1}`,
      summary: input.summary,
      start: input.start,
      end: input.end,
      location: input.location,
      description: input.description,
      attendees: input.attendees,
      status: input.dryRun ? 'dry_run' : 'confirmed',
    };
    if (!input.dryRun) {
      this.events.push(evt);
    }
    return evt;
  }

  getDriveQuota(): DriveQuota {
    return { ...this.driveQuota };
  }

  listDriveFiles(folderId?: string): DriveFile[] {
    const filtered = folderId
      ? this.files.filter((f) => f.parents?.includes(folderId))
      : this.files;
    return [...filtered];
  }

  searchDriveFiles(query: string): DriveFile[] {
    const q = query.trim().toLowerCase();
    if (!q) return this.listDriveFiles();
    return this.files.filter(
      (f) => f.name.toLowerCase().includes(q) || (f.folderLabel ?? '').toLowerCase().includes(q)
    );
  }

  getStandardFolders(): DriveStandardFolders {
    return { ...this.folders };
  }

  ensureStandardFolders(dryRun = false): EnsureFoldersResult {
    return {
      folders: { ...this.folders },
      created: dryRun ? ['gpro-hub/00_Inbox', 'gpro-hub/01_DeepResearch', 'gpro-hub/02_Flow_Media', 'gpro-hub/03_Archives'] : [],
      existing: ['gpro-hub', 'gpro-hub/00_Inbox', 'gpro-hub/01_DeepResearch', 'gpro-hub/02_Flow_Media', 'gpro-hub/03_Archives'],
      dryRun,
    };
  }

  readDoc(documentId: string): GoogleDocContent {
    const found = this.docs.get(documentId);
    if (!found) {
      const file = this.files.find((f) => f.id === documentId);
      if (!file) throw new Error(`Demo document "${documentId}" not found.`);
      return {
        documentId,
        title: file.name,
        markdown: `# ${file.name}\n\nDemo preview content for ${file.name}.`,
        wordCount: 9,
        modifiedTime: file.modifiedTime,
        webViewLink: file.webViewLink,
      };
    }
    return { ...found };
  }

  createDoc(input: CreateDocInput): CreateDocResult {
    const content = input.content ?? '';
    const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
    const id = input.dryRun ? `dryrun-doc-${Date.now()}` : `demo-doc-${this.docs.size + 1}`;
    if (!input.dryRun) {
      const now = new Date().toISOString();
      this.docs.set(id, {
        documentId: id,
        title: input.title,
        markdown: content,
        wordCount,
        modifiedTime: now,
        webViewLink: `https://docs.google.com/document/d/${id}/edit`,
      });
      this.files.unshift({
        id,
        name: input.title,
        mimeType: 'application/vnd.google-apps.document',
        sizeBytes: Math.max(1024, content.length * 2),
        modifiedTime: now,
        parents: [input.folderId ?? this.folders.deepResearchId!],
        folderLabel: input.folderId === this.folders.inboxId ? '00_Inbox' : '01_DeepResearch',
        webViewLink: `https://docs.google.com/document/d/${id}/edit`,
      });
    }
    return {
      documentId: id,
      title: input.title,
      webViewLink: `https://docs.google.com/document/d/${id}/edit`,
      folderId: input.folderId,
      wordCount,
      dryRun: input.dryRun,
    };
  }

  listTaskLists(): TaskList[] {
    return [...this.taskLists];
  }

  listTasks(taskListId?: string): TaskItem[] {
    if (!taskListId || taskListId === 'all') return [...this.tasks];
    return this.tasks.filter((t) => t.taskListId === taskListId);
  }

  createTask(input: CreateTaskInput): TaskItem {
    const task: TaskItem = {
      id: input.dryRun ? `dryrun-task-${Date.now()}` : `demo-task-${this.tasks.length + 1}`,
      taskListId: input.taskListId ?? '@default',
      title: input.title,
      notes: input.notes,
      due: input.due,
      completed: false,
      updated: new Date().toISOString(),
    };
    if (!input.dryRun) {
      this.tasks.unshift(task);
    }
    return task;
  }

  toggleTask(taskId: string, completed: boolean, dryRun = false): TaskItem {
    const found = this.tasks.find((t) => t.id === taskId);
    if (!found) throw new Error(`Demo task "${taskId}" not found.`);
    if (dryRun) {
      return { ...found, completed };
    }
    found.completed = completed;
    found.updated = new Date().toISOString();
    return { ...found };
  }

  searchContacts(query: string): ContactSummary[] {
    const q = query.trim().toLowerCase();
    if (!q) return [...this.contacts];
    return this.contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        (c.organization ?? '').toLowerCase().includes(q)
    );
  }

  listNotebooks(): NotebookItem[] {
    return this.notebooks.map((nb) => ({
      ...nb,
      sourceCount: this.sources.filter((s) => s.notebookId === nb.id).length,
    }));
  }

  createNotebook(title: string, description?: string, dryRun = false): NotebookItem {
    const id = dryRun ? `dryrun-nb-${Date.now()}` : `nb-${this.notebooks.length + 1}-${Date.now().toString(36).slice(-4)}`;
    const nb: NotebookItem = {
      id,
      name: `notebooks/${id}`,
      title,
      description,
      sourceCount: 0,
      updatedAt: new Date().toISOString(),
      chromeUrl: `https://notebooklm.google.com/notebook/${encodeURIComponent(id)}`,
    };
    if (!dryRun) {
      this.notebooks.unshift(nb);
    }
    return nb;
  }

  listNotebookSources(notebookId: string): NotebookSource[] {
    return this.sources.filter((s) => s.notebookId === notebookId);
  }

  addNotebookUrlSource(notebookId: string, url: string, title?: string, dryRun = false): NotebookSource {
    const isYoutube = /youtube\.com|youtu\.be/i.test(url);
    const src: NotebookSource = {
      id: dryRun ? `dryrun-src-${Date.now()}` : `src-${this.sources.length + 1}`,
      notebookId,
      title: title?.trim() || url,
      type: isYoutube ? 'youtube' : 'url',
      url,
      status: 'ready',
      createdAt: new Date().toISOString(),
    };
    if (!dryRun) {
      this.sources.unshift(src);
      const nb = this.notebooks.find((n) => n.id === notebookId);
      if (nb) {
        nb.sourceCount += 1;
        nb.updatedAt = new Date().toISOString();
      }
    }
    return src;
  }

  addNotebookTextSource(
    notebookId: string,
    title: string,
    content: string,
    dryRun = false,
    type: 'text' | 'drive_doc' = 'text'
  ): NotebookSource {
    const src: NotebookSource = {
      id: dryRun ? `dryrun-src-${Date.now()}` : `src-${this.sources.length + 1}`,
      notebookId,
      title,
      type,
      preview: content.slice(0, 180),
      status: 'ready',
      createdAt: new Date().toISOString(),
    };
    if (!dryRun) {
      this.sources.unshift(src);
      const nb = this.notebooks.find((n) => n.id === notebookId);
      if (nb) {
        nb.sourceCount += 1;
        nb.updatedAt = new Date().toISOString();
      }
    }
    return src;
  }

  listJulesSources(): JulesSource[] {
    return [...this.julesSources];
  }

  listJulesSessions(): JulesSession[] {
    return [...this.julesSessions];
  }

  getJulesSession(id: string): JulesSession {
    const found = this.julesSessions.find((s) => s.id === id);
    if (!found) throw new Error(`Demo Jules session "${id}" not found.`);
    return { ...found };
  }

  createJulesSession(input: CreateJulesSessionInput): JulesSession {
    const id = input.dryRun ? `dryrun-jules-${Date.now()}` : `jules-${1045 + this.julesSessions.length}`;
    const session: JulesSession = {
      id,
      name: `sessions/${id}`,
      title: input.title?.trim() || input.prompt.slice(0, 64),
      prompt: input.prompt,
      source: input.source,
      branch: input.branch?.trim() || 'main',
      state: 'QUEUED',
      summary: input.dryRun
        ? 'Dry-run preview: no remote Jules session created.'
        : 'Queued in Demo Mode — remote coding agent sandbox spinning up.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (!input.dryRun) {
      this.julesSessions.unshift(session);
    }
    return session;
  }

  getFlowStatus(): FlowStatus {
    const today = getLocalDateKey();
    const checkedInToday = this.flowCheckins.some((c) => c.date === today);
    return {
      today,
      dailyCreditsQuota: 50,
      checkedInToday,
      creditsAvailableToday: checkedInToday ? 0 : 50,
      streakDays: calculateStreak(this.flowCheckins, today),
      totalCheckins: this.flowCheckins.length,
      hotfolderPath: this.flowHotfolderPath,
      counts: {
        prompts: this.flowPacks.length + 2,
        references: 4,
        outputs: 3,
      },
      recentPacks: this.flowPacks.slice(0, 10),
      recentCheckins: [...this.flowCheckins].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14),
      chromeUrl: FLOW_CHROME_URL,
    };
  }

  checkinFlow(note?: string, dryRun = false): FlowStatus {
    if (dryRun) return this.getFlowStatus();
    const today = getLocalDateKey();
    const existing = this.flowCheckins.find((c) => c.date === today);
    if (existing) {
      existing.note = note ?? existing.note;
      existing.checkedInAt = new Date().toISOString();
    } else {
      this.flowCheckins.unshift({
        date: today,
        credits: 50,
        note: note ?? 'Daily 50 credits claimed',
        checkedInAt: new Date().toISOString(),
      });
    }
    return this.getFlowStatus();
  }

  createFlowPack(options: {
    title: string;
    scenePrompt: string;
    style?: string;
    aspectRatio?: string;
    model?: string;
    shots?: string[];
    dryRun?: boolean;
  }): FlowPromptPack {
    const today = getLocalDateKey();
    const slug =
      options.title
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'flow-pack';
    const style = options.style?.trim() || 'Cinematic natural light, 35mm anamorphic, clean film grain';
    const aspectRatio = options.aspectRatio?.trim() || '16:9';
    const model = options.model?.trim() || 'Veo 3 (Flow)';
    const shots =
      options.shots && options.shots.length > 0
        ? options.shots
        : [
            `Establishing wide shot: ${options.scenePrompt}`,
            'Slow dolly push-in capturing key textures and atmospheric depth',
            'Close-up hero beat with subtle motion and crisp focus pull',
          ];
    const filePath = path.join(this.flowHotfolderPath, 'prompts', `${slug}-${today}.md`);
    const content = [
      `# Flow Prompt Pack: ${options.title}`,
      '',
      `- **Date**: ${today}`,
      `- **Model**: ${model}`,
      `- **Aspect Ratio**: ${aspectRatio}`,
      `- **Style**: ${style}`,
      `- **Launch URL**: ${FLOW_CHROME_URL}`,
      '',
      '## Core Scene Prompt',
      '',
      options.scenePrompt,
      '',
      '## Shot List',
      '',
      ...shots.map((s, i) => `${i + 1}. ${s}`),
      '',
    ].join('\n');

    const pack: FlowPromptPack = {
      id: `demo-pack-${Date.now()}`,
      title: options.title,
      slug,
      filePath,
      scenePrompt: options.scenePrompt,
      style,
      aspectRatio,
      model,
      shots,
      content,
      createdAt: new Date().toISOString(),
      dryRun: options.dryRun,
    };

    if (!options.dryRun) {
      this.flowPacks.unshift(pack);
    }
    return pack;
  }
}
