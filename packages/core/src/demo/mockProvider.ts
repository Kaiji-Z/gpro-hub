import fs from 'node:fs';
import path from 'node:path';
import type {
  AntigravityModelInfo,
  AntigravityRemoteStatus,
  AntigravityUsage,
  AppendDocInput,
  AppendDocResult,
  CalendarEvent,
  CalendarResponseStatus,
  ContactSummary,
  CreateCalendarEventInput,
  CreateDocInput,
  CreateDocResult,
  CreateMeetSpaceInput,
  CreatePresentationInput,
  CreatePresentationResult,
  CreateSpreadsheetInput,
  CreateSpreadsheetResult,
  CreateTaskInput,
  DriveFile,
  DriveMkdirInput,
  DriveMoveInput,
  DriveMoveResult,
  DriveQuota,
  DriveReadInput,
  DriveReadResult,
  DriveShareInput,
  DriveShareResult,
  DriveStandardFolders,
  DriveUploadInput,
  DriveUploadResult,
  EnsureFoldersResult,
  FlowPromptPack,
  FlowStatus,
  GmailDraftInput,
  GmailDraftResult,
  GmailMessageDetail,
  GmailMessageSummary,
  GmailModifyResult,
  GmailSendResult,
  GmailTrashDraftResult,
  GmailUpdateDraftInput,
  GoogleDocComment,
  GoogleDocContent,
  GoogleDocSuggestion,
  MeetSpaceResult,
  NotebookItem,
  NotebookSource,
  PresentationContent,
  DocCommentInput,
  DocCommentResult,
  DocReplaceInput,
  DocReplaceResult,
  RespondCalendarEventInput,
  SheetAppendInput,
  SheetUpsertInput,
  SheetUpsertResult,
  SheetUpsertRow,
  SheetValuesResult,
  SheetWriteInput,
  SheetWriteResult,
  SuggestCalendarTimeInput,
  SuggestCalendarTimeResult,
  DeleteCalendarEventResult,
  UpdateCalendarEventInput,
  TaskItem,
  TaskList,
  UpcomingBirthday,
} from '../types.js';
import { FLOW_CHROME_URL, calculateStreak, getLocalDateKey } from '../services/flow.js';
import { parseMarkdownOutline } from '../services/slides.js';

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
  private sheets: Map<string, { title: string; sheetTitles: string[]; cells: Map<string, string[][]> }>;
  private presentations: Map<string, PresentationContent>;
  private notebooks: NotebookItem[];
  private sources: NotebookSource[];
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
          'Hi,\n\nTried the gpro-hub demo dashboard on macOS today. Having the Antigravity 5h/weekly countdown gauge right beside the 5TB Drive bar saved us from hitting quota mid-sprint.\n\nTwo quick requests before launch:\n1. Make sure Gmail stays draft-only by default.\n2. Add a one-click prompt pack generator for our daily Google Flow 50 credits.\n\nBest,\nMaya',
      },
      {
        id: 'demo-mail-2',
        threadId: 'thread-102',
        from: 'Google Cloud Notifications <cloud-noreply@google.com>',
        to: 'you@gmail.com',
        subject: 'Antigravity Remote Agents now included in your AI Pro quota',
        snippet: 'Use your rolling 5h and weekly Gemini or Claude/GPT quota pools for async cloud coding tasks at antigravity.google.',
        date: isoFromNow(-2.5 * 3600_000),
        unread: true,
        labels: ['INBOX', 'UNREAD'],
        bodyText:
          'Google has consolidated async cloud coding into Antigravity Remote Agents (https://antigravity.google/).\n\nCheck your local agy CLI quota gauges inside gpro-hub before launching long-running tasks, and switch to Gemini Helium or the independent Claude/GPT pool when Gemini 5h is tight.',
      },
      {
        id: 'demo-mail-3',
        threadId: 'thread-103',
        from: 'Alex Rivera <alex@northstar.ai>',
        to: 'you@gmail.com',
        subject: 'Deep Research notes exported to Drive (01_DeepResearch)',
        snippet: 'Dropped the 2026 Multimodal Agent Benchmarks doc into gpro-hub/01_DeepResearch so you can ingest it into Gemini Notebook.',
        date: isoFromNow(-5 * 3600_000),
        unread: true,
        labels: ['INBOX', 'UNREAD'],
        bodyText:
          'Hey,\n\nI just dropped the full Deep Research report "2026 Multimodal Agent Benchmarks" into gpro-hub/01_DeepResearch.\n\nWhenever you are ready, run the Deep Research -> Gemini Notebook Audio Overview workflow inside gpro-hub Scenarios to generate our briefing podcast.',
      },
      {
        id: 'demo-mail-4',
        threadId: 'thread-104',
        from: 'GitHub <notifications@github.com>',
        to: 'you@gmail.com',
        subject: '[gpro-hub/core] PR #42 ready: OAuth PKCE loopback hardening',
        snippet: 'Antigravity agent opened pull request #42: Add CSRF state verification and S256 PKCE to desktop loopback OAuth flow.',
        date: isoFromNow(-14 * 3600_000),
        unread: false,
        labels: ['INBOX'],
        bodyText:
          'Antigravity agent opened PR #42 in gpro-hub/core.\n\nSummary:\n- Adds S256 PKCE challenge\n- Enforces 0600 atomic writes for tokens.json\n- Verified with passing Vitest cases.',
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

    this.drafts = [
      {
        id: 'demo-draft-1',
        threadId: 'thread-101',
        to: 'maya@arcstudio.dev',
        subject: 'Re: Local-First AI Pro Workbench — Beta Feedback',
        body: 'Hi Maya,\n\nThanks for testing the demo dashboard! Draft-first stays the default, and every send requires explicit confirmation.\n\nBest,\nDemo',
        status: 'draft_created',
        safetyNote:
          'Draft-first safety rail active: saved to Gmail Drafts (Demo Mode), never auto-sent. Sending requires explicit gmail send --confirm-send / confirmSend: true.',
        createdAt: isoFromNow(-20 * 60_000),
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
        summary: 'Deep Research Synthesis -> Gemini Notebook Podcast',
        start: todayAt(13, 30),
        end: todayAt(14, 30),
        location: 'Google Meet',
        meetLink: 'https://meet.google.com/demo-sync-mtg',
        attendees: ['alex@northstar.ai', 'maya@arcstudio.dev'],
        description: 'Walk through the 2026 Multimodal Agent Benchmarks doc and kick off an Audio Overview.',
        htmlLink: 'https://calendar.google.com',
        status: 'confirmed',
      },
      {
        id: 'demo-evt-3',
        summary: 'Review Antigravity Remote PR #42 & Release Cut',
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
            '- **Deep Research -> Gemini Notebook bridge**: Converting exported Google Docs directly into structured Notebook sources cuts audio briefing prep from 22 minutes to under 90 seconds.',
            '',
            '## Recommended Next Steps',
            '- Standardize folder taxonomy (`00_Inbox`, `01_DeepResearch`, `02_Flow_Media`, `03_Archives`).',
            '- Track daily Flow 50-credit allocations inside a local hotfolder.',
            '- Launch async coding sessions via Antigravity Remote Agents while monitoring 5h/weekly quotas.',
          ].join('\n'),
          comments: [
            {
              id: 'demo-comment-1',
              content: 'Please double-check the 41% latency reduction figure before publishing.',
              author: 'Maya Chen',
              createdTime: isoFromNow(-2 * 3600_000),
              resolved: false,
              quotedText: '41% latency reduction',
            },
          ],
          suggestions: [
            {
              id: 'demo-suggestion-1',
              type: 'insertion',
              text: '[pending edit: add benchmark footnote]',
            },
          ],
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
        title: 'Review PKCE loopback tests & Antigravity quota plan',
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

    const bday1 = new Date();
    bday1.setDate(bday1.getDate() + 5);
    const bday2 = new Date();
    bday2.setDate(bday2.getDate() + 18);
    const fmtMd = (d: Date) =>
      `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    this.contacts = [
      {
        resourceName: 'people/c1',
        name: 'Maya Chen',
        email: 'maya@arcstudio.dev',
        phone: '+1-415-555-0101',
        organization: 'Arc Studio',
        title: 'Product Lead',
        birthday: `1994-${fmtMd(bday1)}`,
      },
      {
        resourceName: 'people/c2',
        name: 'Alex Rivera',
        email: 'alex@northstar.ai',
        phone: '+1-415-555-0102',
        organization: 'Northstar AI',
        title: 'Staff Researcher',
        birthday: fmtMd(bday2),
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

    this.sheets = new Map([
      [
        'demo-sheet-1',
        {
          title: 'Q4 AI Subscription ROI Audit',
          sheetTitles: ['Summary', 'Quotas'],
          cells: new Map([
            [
              'Summary!A1:C3',
              [
                ['Product', 'Monthly Value', 'Status'],
                ['Google AI Pro', '$19.99', 'Active'],
                ['Flow Music Plus', 'Included (10,000 cr)', 'Active'],
              ],
            ],
          ]),
        },
      ],
    ]);

    this.presentations = new Map([
      [
        'demo-slides-1',
        {
          presentationId: 'demo-slides-1',
          title: 'gpro-hub V0.1.4 Agent-First Overview',
          slideCount: 2,
          presentationUrl: 'https://docs.google.com/presentation/d/demo-slides-1/edit',
          slides: [
            {
              objectId: 'slide-1',
              index: 1,
              title: 'gpro-hub V0.1.4',
              bodyText: '• Agent-first CLI + MCP surface\n• Observe-first web workbench',
              notesText: 'Open with local-first Zero-CASA story.',
            },
            {
              objectId: 'slide-2',
              index: 2,
              title: '58 MCP Tools',
              bodyText: '• Sheets, Slides, People, Meet\n• Antigravity Remote Agents',
            },
          ],
        },
      ],
    ]);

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

    // Keep yesterday checked in (streak = 4) and today unclaimed so users can click Check-in in Demo Mode!
    this.flowCheckins = [
      { date: dateKeyOffset(-1), credits: 50, note: 'Hero desk establishing shot', checkedInAt: isoFromNow(-24 * 3600_000) },
      { date: dateKeyOffset(-2), credits: 50, note: 'Dashboard macro dolly', checkedInAt: isoFromNow(-48 * 3600_000) },
      { date: dateKeyOffset(-3), credits: 50, note: 'Gemini Notebook podcast visual loop', checkedInAt: isoFromNow(-72 * 3600_000) },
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
    let to = input.to ?? '';
    let cc: string | undefined;
    let subject = input.subject ?? '';
    let body = input.body;
    let threadId = input.threadId;
    let inReplyTo = input.inReplyTo;
    if (input.replyTo) {
      const original = this.emails.find((m) => m.id === input.replyTo);
      if (!original) throw new Error(`Demo email "${input.replyTo}" not found.`);
      const match = original.from.match(/<([^<>]+)>/);
      to = to || (match ? match[1] : original.from).trim();
      if (!subject) subject = /^re\s*:/i.test(original.subject) ? original.subject : `Re: ${original.subject}`;
      threadId = threadId ?? original.threadId;
      inReplyTo = original.messageIdHeader ?? `<${original.id}@demo.gpro-hub>`;
      if (input.replyAll && original.to && !original.to.toLowerCase().includes('you@gmail.com')) {
        cc = original.to;
      }
    } else if (input.forward) {
      if (!to.trim()) throw new Error('Forward draft requires --to <email> (to) recipient.');
      const original = this.emails.find((m) => m.id === input.forward);
      if (!original) throw new Error(`Demo email "${input.forward}" not found.`);
      if (!subject) subject = /^fwd?\s*:/i.test(original.subject) ? original.subject : `Fwd: ${original.subject}`;
      body = `${body}\n\n---------- Forwarded message ----------\nFrom: ${original.from}\nSubject: ${original.subject}\n\n${original.bodyText}`;
    } else {
      if (!to.trim()) throw new Error('Draft requires --to <email> (or use --reply-to / --forward).');
      if (!subject.trim()) throw new Error('Draft requires --subject <subject> (or use --reply-to / --forward).');
    }
    const result: GmailDraftResult = {
      id: `demo-draft-${this.drafts.length + 1}`,
      threadId,
      to,
      subject,
      body,
      cc,
      status: input.dryRun ? 'dry_run' : 'draft_created',
      safetyNote:
        'Draft-first safety rail active: saved to Gmail Drafts (Demo Mode), never auto-sent. Sending requires explicit gmail send --confirm-send / confirmSend: true.',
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
      ...(input.withMeet ? { meetLink: 'https://meet.google.com/demo-new-meet' } : {}),
      status: input.dryRun ? 'dry_run' : 'confirmed',
    };
    if (!input.dryRun) {
      this.events.push(evt);
    }
    return evt;
  }

  createMeetSpace(input: CreateMeetSpaceInput = {}): MeetSpaceResult {
    const code = input.dryRun ? 'dry-run-meet' : 'demo-meet-xyz';
    return {
      spaceName: `spaces/${code}`,
      meetingCode: code,
      meetingUri: `https://meet.google.com/${code}`,
      title: input.title,
      endpoint: 'meet_v2',
      dryRun: input.dryRun,
    };
  }

  readSheet(spreadsheetId: string, range: string): SheetValuesResult {
    const sheet = this.sheets.get(spreadsheetId);
    const values =
      sheet?.cells.get(range) ??
      sheet?.cells.values().next().value ?? [
        ['Column A', 'Column B'],
        ['Demo row', '42'],
      ];
    return {
      spreadsheetId,
      range,
      majorDimension: 'ROWS',
      values: values.map((row: string[]) => [...row]),
    };
  }

  writeSheet(input: SheetWriteInput): SheetWriteResult {
    const rows = input.values.length;
    const cols = input.values.reduce((m, r) => Math.max(m, r.length), 0);
    const cells = input.values.reduce((s, r) => s + r.length, 0);
    if (!input.dryRun) {
      const sheet = this.sheets.get(input.spreadsheetId) ?? {
        title: input.spreadsheetId,
        sheetTitles: ['Sheet1'],
        cells: new Map<string, string[][]>(),
      };
      sheet.cells.set(input.range, input.values.map((r) => [...r]));
      this.sheets.set(input.spreadsheetId, sheet);
    }
    return {
      spreadsheetId: input.spreadsheetId,
      updatedRange: input.range,
      updatedRows: rows,
      updatedColumns: cols,
      updatedCells: cells,
      dryRun: input.dryRun,
    };
  }

  createSpreadsheet(input: CreateSpreadsheetInput): CreateSpreadsheetResult {
    const id = input.dryRun ? `dryrun-sheet-${Date.now()}` : `demo-sheet-${this.sheets.size + 1}`;
    const sheetTitles = input.sheetTitles?.length ? input.sheetTitles : ['Sheet1'];
    if (!input.dryRun) {
      this.sheets.set(id, {
        title: input.title,
        sheetTitles,
        cells: new Map(),
      });
    }
    return {
      spreadsheetId: id,
      title: input.title,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${id}/edit`,
      sheetTitles,
      dryRun: input.dryRun,
    };
  }

  createPresentation(input: CreatePresentationInput): CreatePresentationResult {
    const outline = parseMarkdownOutline(input.outlineMarkdown, input.title);
    const id = input.dryRun ? `dryrun-slides-${Date.now()}` : `demo-slides-${this.presentations.size + 1}`;
    const presentationUrl = `https://docs.google.com/presentation/d/${id}/edit`;
    if (!input.dryRun) {
      this.presentations.set(id, {
        presentationId: id,
        title: input.title,
        slideCount: outline.length,
        presentationUrl,
        slides: outline.map((s, idx) => ({
          objectId: `demo-slide-${idx + 1}`,
          index: idx + 1,
          title: s.title,
          bodyText: s.bullets.map((b) => `• ${b}`).join('\n'),
        })),
      });
    }
    return {
      presentationId: id,
      title: input.title,
      presentationUrl,
      slideCount: outline.length,
      slides: outline,
      dryRun: input.dryRun,
    };
  }

  readPresentation(presentationId: string): PresentationContent {
    const found = this.presentations.get(presentationId);
    if (!found) {
      return {
        presentationId,
        title: `Demo Deck (${presentationId})`,
        slideCount: 1,
        presentationUrl: `https://docs.google.com/presentation/d/${presentationId}/edit`,
        slides: [{ objectId: 'slide-1', index: 1, title: 'Overview', bodyText: '• Demo slide content' }],
      };
    }
    return { ...found, slides: found.slides.map((s) => ({ ...s })) };
  }

  listUpcomingBirthdays(days = 30): UpcomingBirthday[] {
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const results: UpcomingBirthday[] = [];
    for (const c of this.contacts) {
      if (!c.birthday) continue;
      const parts = c.birthday.split('-').map(Number);
      const hasYear = parts.length === 3;
      const birthYear = hasYear ? parts[0] : undefined;
      const month = hasYear ? parts[1] : parts[0];
      const day = hasYear ? parts[2] : parts[1];
      let next = new Date(Date.UTC(todayUtc.getUTCFullYear(), month - 1, day));
      if (next.getTime() < todayUtc.getTime()) {
        next = new Date(Date.UTC(todayUtc.getUTCFullYear() + 1, month - 1, day));
      }
      const daysUntil = Math.round((next.getTime() - todayUtc.getTime()) / 86_400_000);
      if (daysUntil <= days) {
        results.push({
          resourceName: c.resourceName,
          name: c.name,
          email: c.email,
          birthday: c.birthday,
          nextOccurrence: next.toISOString().slice(0, 10),
          daysUntil,
          ...(birthYear ? { turningAge: next.getUTCFullYear() - birthYear } : {}),
        });
      }
    }
    return results.sort((a, b) => a.daysUntil - b.daysUntil);
  }

  listAntigravityModels(): AntigravityModelInfo[] {
    return [
      { id: 'gemini-4-neon-high', displayName: 'Gemini Neon (High)', pool: 'gemini' },
      { id: 'gemini-4-helium-medium', displayName: 'Gemini Helium (Medium)', pool: 'gemini' },
      { id: 'gemini-pro-orchestrator-neon', displayName: 'Orchestrator (Neon)', pool: 'gemini' },
      { id: 'claude-sonnet-5-5-medium', displayName: 'Claude Sonnet 5.5 (Medium)', pool: '3p' },
    ];
  }

  getAntigravityRemoteStatus(): AntigravityRemoteStatus {
    return {
      available: true,
      running: false,
      daemonStatus: 'not running (demo snapshot)',
      instanceName: 'demo-macbook',
      raw: 'Daemon status: not running (demo snapshot)\nInstance name: demo-macbook',
    };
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
        comments: [],
        suggestions: [],
      };
    }
    return {
      ...found,
      comments: found.comments ?? [],
      suggestions: found.suggestions ?? [],
    };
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

  // ---- Gmail enhancements (draft-first + explicit confirmed send) ----
  updateGmailDraft(input: GmailUpdateDraftInput): GmailDraftResult {
    const found = this.drafts.find((d) => d.id === input.draftId);
    if (!found) throw new Error(`Demo draft "${input.draftId}" not found.`);
    const safetyNote =
      'Draft-first safety rail active: updated draft stays in Gmail Drafts (Demo Mode), never auto-sent.';
    const updated: GmailDraftResult = {
      ...found,
      to: input.to ?? found.to,
      subject: input.subject ?? found.subject,
      body: input.body,
      cc: input.cc ?? found.cc,
      threadId: input.threadId ?? found.threadId,
      status: input.dryRun ? 'dry_run' : 'draft_updated',
      safetyNote,
      createdAt: new Date().toISOString(),
    };
    if (!input.dryRun) {
      const idx = this.drafts.findIndex((d) => d.id === input.draftId);
      this.drafts[idx] = updated;
    }
    return updated;
  }

  trashGmailDraft(draftId: string, dryRun = false): GmailTrashDraftResult {
    const safetyNote = 'Draft moved to Gmail Trash (recoverable); gpro-hub never permanently deletes drafts.';
    if (dryRun) return { draftId, status: 'dry_run', dryRun: true, safetyNote };
    const idx = this.drafts.findIndex((d) => d.id === draftId);
    if (idx === -1) throw new Error(`Demo draft "${draftId}" not found.`);
    this.drafts.splice(idx, 1);
    return { draftId, status: 'trashed', safetyNote };
  }

  sendGmailDraft(input: { draftId: string; confirmSend?: boolean; dryRun?: boolean }): GmailSendResult {
    if (input.confirmSend !== true) {
      throw new Error(
        'Refusing to send email: explicit confirmation is required (CLI: --confirm-send, MCP: confirmSend: true). Default workflow is draft-first; only send when the Owner explicitly instructs you to send this existing draft.'
      );
    }
    const safetyNote =
      'Sent an existing Gmail draft only after explicit confirmation (--confirm-send / confirmSend: true).';
    if (input.dryRun) {
      return { draftId: input.draftId, status: 'dry_run', confirmed: true, safetyNote, dryRun: true };
    }
    const idx = this.drafts.findIndex((d) => d.id === input.draftId);
    if (idx === -1) throw new Error(`Demo draft "${input.draftId}" not found.`);
    const draft = this.drafts.splice(idx, 1)[0];
    return {
      draftId: draft.id,
      status: 'sent',
      confirmed: true,
      messageId: `demo-sent-${Date.now()}`,
      threadId: draft.threadId ?? `demo-thread-${Date.now()}`,
      safetyNote,
    };
  }

  modifyGmailMessages(
    messageIds: string[],
    options: { mode: 'archive' | 'mark_read' | 'label'; add?: string[]; remove?: string[]; dryRun?: boolean }
  ): GmailModifyResult {
    if (messageIds.length === 0) throw new Error('At least one Gmail message ID is required.');
    const add = options.add?.filter(Boolean) ?? [];
    const remove = options.remove?.filter(Boolean) ?? [];
    if (options.mode === 'label' && add.length === 0 && remove.length === 0) {
      throw new Error('Label command requires at least one --add or --remove label.');
    }
    const removeLabels =
      options.mode === 'archive'
        ? ['INBOX']
        : options.mode === 'mark_read'
          ? ['UNREAD']
          : remove;
    if (options.dryRun) {
      return {
        messageIds,
        mode: options.mode,
        status: 'dry_run',
        addedLabels: add,
        removedLabels: removeLabels,
        dryRun: true,
      };
    }
    const found = this.emails.filter((m) => messageIds.includes(m.id));
    if (found.length === 0) throw new Error(`Demo Gmail message not found: ${messageIds.join(', ')}`);
    for (const msg of found) {
      const labels = new Set(msg.labels);
      for (const label of removeLabels) labels.delete(label);
      for (const label of add) labels.add(label);
      msg.labels = Array.from(labels);
      msg.unread = labels.has('UNREAD');
    }
    return {
      messageIds,
      mode: options.mode,
      status: 'updated',
      addedLabels: add,
      removedLabels: removeLabels,
    };
  }

  // ---- Calendar enhancements ----
  getCalendarEvent(eventId: string): CalendarEvent {
    const found = this.events.find((e) => e.id === eventId);
    if (!found) throw new Error(`Demo calendar event "${eventId}" not found.`);
    return { ...found };
  }

  updateCalendarEvent(input: UpdateCalendarEventInput): CalendarEvent {
    const found = this.events.find((e) => e.id === input.eventId);
    if (!found) throw new Error(`Demo calendar event "${input.eventId}" not found.`);
    const hasChange =
      input.summary !== undefined ||
      input.start !== undefined ||
      input.end !== undefined ||
      input.description !== undefined ||
      input.location !== undefined ||
      input.attendees !== undefined;
    if (!hasChange) {
      throw new Error('calendar update requires at least one field to change.');
    }
    const preview: CalendarEvent = {
      ...found,
      ...(input.summary !== undefined ? { summary: input.summary } : {}),
      ...(input.start !== undefined ? { start: input.start } : {}),
      ...(input.end !== undefined ? { end: input.end } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.attendees !== undefined ? { attendees: input.attendees } : {}),
      status: input.dryRun ? 'dry_run' : found.status ?? 'confirmed',
    };
    if (!input.dryRun) Object.assign(found, preview, { status: found.status ?? 'confirmed' });
    return preview;
  }

  deleteCalendarEvent(eventId: string, dryRun = false): DeleteCalendarEventResult {
    if (dryRun) return { eventId, deleted: false, status: 'dry_run', dryRun: true };
    const idx = this.events.findIndex((e) => e.id === eventId);
    if (idx === -1) throw new Error(`Demo calendar event "${eventId}" not found.`);
    this.events.splice(idx, 1);
    return { eventId, deleted: true, status: 'deleted' };
  }

  respondCalendarEvent(input: RespondCalendarEventInput): CalendarEvent {
    const allowed: CalendarResponseStatus[] = ['accepted', 'declined', 'tentative'];
    if (!allowed.includes(input.response)) {
      throw new Error(`Invalid response "${input.response}". Use accepted, declined, or tentative.`);
    }
    const found = this.events.find((e) => e.id === input.eventId);
    if (!found) throw new Error(`Demo calendar event "${input.eventId}" not found.`);
    if (!found.attendees || found.attendees.length === 0) {
      throw new Error(`Calendar event "${input.eventId}" has no attendees to respond to.`);
    }
    if (input.dryRun) {
      return { ...found, status: 'dry_run', myResponseStatus: input.response };
    }
    found.myResponseStatus = input.response;
    return { ...found };
  }

  suggestCalendarTime(input: SuggestCalendarTimeInput): SuggestCalendarTimeResult {
    const attendees = Array.from(new Set(input.attendees.map((e) => e.trim()).filter(Boolean)));
    if (attendees.length === 0) throw new Error('suggest-time requires at least one attendee email (--with).');
    const duration = Number(input.durationMinutes);
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('suggest-time requires a positive --duration <minutes>.');
    }
    const now = new Date();
    const defaultStart = new Date(now.getTime() + 60 * 60_000);
    defaultStart.setUTCMinutes(Math.ceil(defaultStart.getUTCMinutes() / 30) * 30, 0, 0);
    const timeMin = input.timeMin ?? defaultStart.toISOString();
    const timeMax = input.timeMax ?? new Date(new Date(timeMin).getTime() + 7 * 86_400_000).toISOString();
    const maxSuggestions = Math.max(1, Math.min(input.maxSuggestions ?? 5, 20));
    const suggestions: Array<{ start: string; end: string }> = [];
    const durationMs = duration * 60_000;
    const slotStep = 30 * 60_000;
    let cursor = Math.ceil(new Date(timeMin).getTime() / slotStep) * slotStep;
    const endMs = new Date(timeMax).getTime();
    while (cursor + durationMs <= endMs && suggestions.length < maxSuggestions) {
      const startDate = new Date(cursor);
      const endDate = new Date(cursor + durationMs);
      const hour = startDate.getUTCHours();
      const endHour = endDate.getUTCHours();
      const sameDay = startDate.getUTCDate() === endDate.getUTCDate();
      if (hour >= 9 && (endHour < 18 || (endHour === 18 && endDate.getUTCMinutes() === 0)) && sameDay) {
        suggestions.push({ start: startDate.toISOString(), end: endDate.toISOString() });
      }
      cursor += slotStep;
    }
    return {
      timeMin,
      timeMax,
      durationMinutes: duration,
      attendees,
      suggestions,
      busy: [],
      note: 'Demo free/busy search: scans 30-minute steps within 09:00-18:00 UTC (no attendee calendars queried).',
    };
  }

  // ---- Drive enhancements ----
  readDriveFile(input: DriveReadInput): DriveReadResult {
    const file = this.files.find((f) => f.id === input.fileId);
    const doc = this.docs.get(input.fileId);
    if (!file && !doc) throw new Error(`Demo Drive file "${input.fileId}" not found.`);
    const name = file?.name ?? doc?.title ?? input.fileId;
    const mimeType = file?.mimeType ?? 'application/vnd.google-apps.document';
    let text: string | undefined;
    let note: string | undefined;
    let exportedMimeType: string | undefined;
    if (mimeType === 'application/vnd.google-apps.document') {
      text = doc?.markdown ?? `# ${name}\n\nDemo preview content for ${name}.`;
      exportedMimeType = 'text/markdown';
    } else if (mimeType === 'application/vnd.google-apps.spreadsheet') {
      text = 'Column A,Column B\nDemo row,42';
      exportedMimeType = 'text/csv';
    } else if (mimeType === 'application/vnd.google-apps.presentation') {
      text = `Demo slides text: ${name}`;
      exportedMimeType = 'text/plain';
    } else if (mimeType === 'application/pdf') {
      text = `Demo PDF text for ${name}`;
      exportedMimeType = 'text/plain';
      note = 'Demo PDF text extraction placeholder.';
    } else if (mimeType.startsWith('text/') || mimeType === 'application/json') {
      text = `# ${name}\n\nDemo text preview for ${name}.`;
    } else {
      note = `Binary file (${mimeType}) cannot be rendered as text. Pass --download <path> to save the original.`;
    }
    let downloadedTo: string | undefined;
    if (input.downloadPath) {
      downloadedTo = path.resolve(input.downloadPath);
      fs.mkdirSync(path.dirname(downloadedTo), { recursive: true });
      fs.writeFileSync(downloadedTo, text ?? `demo binary placeholder for ${name}`);
    }
    return {
      fileId: input.fileId,
      name,
      mimeType,
      text,
      exportedMimeType,
      downloadedTo,
      sizeBytes: text ? Buffer.byteLength(text, 'utf8') : file?.sizeBytes,
      note,
    };
  }

  uploadDriveFile(input: DriveUploadInput): DriveUploadResult {
    if (!input.localPath?.trim()) throw new Error('drive upload requires a local file path.');
    const localPath = path.resolve(input.localPath);
    if (!fs.existsSync(localPath) || !fs.statSync(localPath).isFile()) {
      throw new Error(`Local file not found: ${localPath}`);
    }
    const bytes = fs.readFileSync(localPath);
    const ext = path.extname(localPath).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.txt': 'text/plain',
      '.md': 'text/markdown',
      '.csv': 'text/csv',
      '.json': 'application/json',
      '.pdf': 'application/pdf',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    };
    const convertMap: Record<string, string> = {
      '.txt': 'application/vnd.google-apps.document',
      '.md': 'application/vnd.google-apps.document',
      '.docx': 'application/vnd.google-apps.document',
      '.csv': 'application/vnd.google-apps.spreadsheet',
      '.xlsx': 'application/vnd.google-apps.spreadsheet',
      '.pptx': 'application/vnd.google-apps.presentation',
    };
    const sourceMimeType = mimeMap[ext] ?? 'application/octet-stream';
    let targetMime = sourceMimeType;
    let converted = false;
    if (input.convert) {
      if (!convertMap[ext]) throw new Error(`--convert is not supported for "${ext || 'extensionless'}" files.`);
      targetMime = convertMap[ext];
      converted = true;
    }
    const name = input.name?.trim() || path.basename(localPath);
    const id = input.dryRun ? `dryrun-file-${Date.now()}` : `demo-file-${this.files.length + 1}`;
    const webViewLink = `https://drive.google.com/file/d/${id}/view`;
    if (!input.dryRun) {
      this.files.unshift({
        id,
        name,
        mimeType: targetMime,
        sizeBytes: bytes.length,
        modifiedTime: new Date().toISOString(),
        parents: input.folderId ? [input.folderId] : undefined,
        webViewLink,
      });
    }
    return {
      id,
      name,
      mimeType: targetMime,
      sourceMimeType,
      sizeBytes: bytes.length,
      folderId: input.folderId,
      webViewLink,
      converted,
      dryRun: input.dryRun,
    };
  }

  mkdirDriveFolder(input: DriveMkdirInput): DriveFile {
    const name = input.name?.trim();
    if (!name) throw new Error('drive mkdir requires a folder name.');
    const folder: DriveFile = {
      id: input.dryRun ? `dryrun-folder-${Date.now()}` : `demo-folder-${Date.now().toString(36)}`,
      name,
      mimeType: 'application/vnd.google-apps.folder',
      modifiedTime: new Date().toISOString(),
      parents: input.parentId ? [input.parentId] : undefined,
    };
    if (!input.dryRun) this.files.unshift(folder);
    return folder;
  }

  moveDriveFile(input: DriveMoveInput): DriveMoveResult {
    if (!input.fileId?.trim()) throw new Error('drive move requires a fileId.');
    if (!input.folderId?.trim()) throw new Error('drive move requires a destination folderId.');
    if (input.dryRun) {
      return { fileId: input.fileId, toFolderId: input.folderId, status: 'dry_run', dryRun: true };
    }
    const file = this.files.find((f) => f.id === input.fileId);
    if (!file) throw new Error(`Demo Drive file "${input.fileId}" not found.`);
    const fromFolderIds = file.parents ?? [];
    file.parents = [input.folderId];
    return {
      fileId: file.id,
      name: file.name,
      fromFolderIds,
      toFolderId: input.folderId,
      mimeType: file.mimeType,
      webViewLink: file.webViewLink,
      status: 'moved',
    };
  }

  shareDriveFile(input: DriveShareInput): DriveShareResult {
    const roles = ['reader', 'commenter', 'writer'];
    if (!roles.includes(input.role)) {
      throw new Error(`Invalid role "${input.role}". Use reader, commenter, or writer.`);
    }
    const emails = Array.from(new Set(input.emails.map((e) => e.trim()).filter(Boolean)));
    if (emails.length === 0) throw new Error('drive share requires at least one recipient (--with).');
    return {
      fileId: input.fileId,
      role: input.role,
      permissions: emails.map((email, idx) => ({
        email,
        role: input.role,
        permissionId: input.dryRun ? undefined : `demo-perm-${idx + 1}`,
        status: input.dryRun ? ('dry_run' as const) : ('shared' as const),
      })),
      ...(input.dryRun ? { dryRun: true } : {}),
    };
  }

  // ---- Docs enhancements ----
  appendDoc(input: AppendDocInput): AppendDocResult {
    if (!input.content) throw new Error('docs append requires non-empty content.');
    if (input.dryRun) {
      return { documentId: input.documentId, appendedChars: input.content.length, dryRun: true };
    }
    const doc = this.docs.get(input.documentId);
    if (!doc) throw new Error(`Demo document "${input.documentId}" not found.`);
    doc.markdown = doc.markdown.trim()
      ? `${doc.markdown}${input.content.startsWith('\n') ? '' : '\n'}${input.content}`
      : input.content;
    doc.wordCount = doc.markdown.trim() ? doc.markdown.trim().split(/\s+/).length : 0;
    doc.modifiedTime = new Date().toISOString();
    return {
      documentId: input.documentId,
      appendedChars: input.content.length,
      insertedIndex: doc.markdown.length,
    };
  }

  replaceDoc(input: DocReplaceInput): DocReplaceResult {
    if (!Array.isArray(input.pairs) || input.pairs.length === 0) {
      throw new Error('docs replace requires a non-empty pairs array: [{"old":"...","new":"..."}].');
    }
    for (const [idx, pair] of input.pairs.entries()) {
      if (typeof pair?.old !== 'string' || pair.old.length === 0) {
        throw new Error(`Replacement pair #${idx + 1} is missing a non-empty "old" string.`);
      }
      if (typeof pair?.new !== 'string') {
        throw new Error(`Replacement pair #${idx + 1} is missing a string "new" value.`);
      }
    }
    if (input.dryRun) {
      return {
        documentId: input.documentId,
        mode: input.suggest ? 'suggestion' : 'replace',
        pairs: input.pairs.map((p) => ({ ...p, occurrences: 0 })),
        totalOccurrences: 0,
        note: 'Dry run: no changes made.',
        dryRun: true,
      };
    }
    const doc = this.docs.get(input.documentId);
    if (!doc) throw new Error(`Demo document "${input.documentId}" not found.`);
    const counts = input.pairs.map((p) => doc.markdown.split(p.old).length - 1);
    const unmatched = input.pairs.filter((_, idx) => counts[idx] === 0);
    if (unmatched.length > 0) {
      throw new Error(
        `Exact match not found for ${unmatched.length} of ${input.pairs.length} replacement pair(s): ${unmatched
          .map((p) => JSON.stringify(p.old))
          .join(', ')}. No changes were made.`
      );
    }
    const pairs = input.pairs.map((p, idx) => ({ ...p, occurrences: counts[idx] }));
    const totalOccurrences = counts.reduce((a, b) => a + b, 0);
    if (input.suggest) {
      const comments: GoogleDocComment[] = doc.comments ?? [];
      for (const pair of input.pairs) {
        comments.push({
          id: `demo-comment-${comments.length + 1}`,
          content: `Suggested edit:\n- ${pair.old}\n+ ${pair.new}`,
          author: 'gpro-hub',
          createdTime: new Date().toISOString(),
          resolved: false,
          quotedText: pair.old,
        });
      }
      doc.comments = comments;
      return {
        documentId: input.documentId,
        mode: 'suggestion',
        pairs,
        totalOccurrences,
        commentsCreated: input.pairs.length,
        note: 'Google Docs API cannot create native suggestion edits. Suggestion mode leaves document text unchanged and posts anchored comments describing each proposed replacement.',
      };
    }
    for (const pair of input.pairs) {
      doc.markdown = doc.markdown.split(pair.old).join(pair.new);
    }
    doc.wordCount = doc.markdown.trim() ? doc.markdown.trim().split(/\s+/).length : 0;
    doc.modifiedTime = new Date().toISOString();
    return {
      documentId: input.documentId,
      mode: 'replace',
      pairs,
      totalOccurrences,
    };
  }

  commentDoc(input: DocCommentInput): DocCommentResult {
    if (!input.quote?.trim()) throw new Error('docs comment requires --on <exact quote>.');
    if (!input.body?.trim()) throw new Error('docs comment requires --body <text>.');
    if (input.dryRun) {
      return {
        documentId: input.documentId,
        quote: input.quote,
        body: input.body,
        anchored: false,
        status: 'dry_run',
        dryRun: true,
      };
    }
    const doc = this.docs.get(input.documentId);
    if (!doc) throw new Error(`Demo document "${input.documentId}" not found.`);
    if (!doc.markdown.includes(input.quote)) {
      throw new Error(`Exact quote not found in document "${input.documentId}": ${JSON.stringify(input.quote)}`);
    }
    const comments = doc.comments ?? [];
    const id = `demo-comment-${comments.length + 1}`;
    comments.push({
      id,
      content: input.body,
      author: 'gpro-hub',
      createdTime: new Date().toISOString(),
      resolved: false,
      quotedText: input.quote,
    });
    doc.comments = comments;
    return {
      documentId: input.documentId,
      commentId: id,
      quote: input.quote,
      body: input.body,
      anchored: true,
      status: 'commented',
    };
  }

  // ---- Sheets enhancements ----
  appendSheet(input: SheetAppendInput): SheetWriteResult {
    if (!input.range?.trim()) throw new Error('sheets append requires --range <A1>.');
    if (input.values.length === 0) throw new Error('sheets append requires at least one row of values.');
    const rows = input.values.length;
    const cols = input.values.reduce((m, r) => Math.max(m, r.length), 0);
    const cells = input.values.reduce((s, r) => s + r.length, 0);
    if (!input.dryRun) {
      const sheet = this.sheets.get(input.spreadsheetId) ?? {
        title: input.spreadsheetId,
        sheetTitles: ['Sheet1'],
        cells: new Map<string, string[][]>(),
      };
      const sheetPrefix = input.range.split('!')[0];
      const entry = Array.from(sheet.cells.entries()).find(([k]) => k.startsWith(`${sheetPrefix}!`));
      if (entry) {
        entry[1].push(...input.values.map((r) => [...r]));
      } else {
        sheet.cells.set(input.range, input.values.map((r) => [...r]));
      }
      this.sheets.set(input.spreadsheetId, sheet);
    }
    return {
      spreadsheetId: input.spreadsheetId,
      updatedRange: input.range,
      updatedRows: rows,
      updatedColumns: cols,
      updatedCells: cells,
      dryRun: input.dryRun,
    };
  }

  upsertSheet(input: SheetUpsertInput): SheetUpsertResult {
    if (!input.key?.trim()) throw new Error('sheets upsert requires --key <column>.');
    if (!input.values || input.values.length === 0) {
      throw new Error('sheets upsert requires at least one row of values.');
    }
    if (input.dryRun) {
      return {
        spreadsheetId: input.spreadsheetId,
        sheetTitle: input.sheet ?? input.range?.split('!')[0] ?? '(first sheet)',
        key: input.key,
        keyColumnIndex: -1,
        updated: 0,
        inserted: input.values.length,
        totalRows: input.values.length,
        note: 'Dry run: row insertion/update counts are estimated; key matching runs on live apply.',
        dryRun: true,
      };
    }
    const sheet = this.sheets.get(input.spreadsheetId);
    if (!sheet) throw new Error(`Demo spreadsheet "${input.spreadsheetId}" not found.`);
    const entry = Array.from(sheet.cells.entries())[0];
    const rangeKey = entry?.[0] ?? `${input.sheet ?? 'Sheet1'}!A1`;
    let rows = entry ? entry[1].map((r) => [...r]) : [];
    const isObjectRow = (row: SheetUpsertRow): row is Record<string, string> => !Array.isArray(row);
    let header = rows[0];
    let needsHeaderInsert = false;
    if (!header || header.every((h) => !h.trim())) {
      if (!input.values.every(isObjectRow)) {
        throw new Error(
          'Target sheet is empty and has no header row; provide rows as JSON objects with column names.'
        );
      }
      const keys: string[] = [];
      for (const row of input.values) {
        if (isObjectRow(row)) for (const k of Object.keys(row)) if (!keys.includes(k)) keys.push(k);
      }
      header = keys;
      rows = [header];
      needsHeaderInsert = true;
    }
    const trimmedKey = input.key.trim();
    let keyColumnIndex = header.findIndex((h) => h.trim() === trimmedKey);
    if (keyColumnIndex === -1 && /^[A-Za-z]+$/.test(trimmedKey)) {
      const letters = trimmedKey.toUpperCase();
      let idx = 0;
      for (const ch of letters) idx = idx * 26 + (ch.charCodeAt(0) - 64);
      idx -= 1;
      if (idx >= 0 && idx < header.length) keyColumnIndex = idx;
    }
    if (keyColumnIndex === -1) {
      throw new Error(
        `Key column "${input.key}" not found in header row: ${header.map((h) => JSON.stringify(h)).join(', ')}.`
      );
    }
    const normalized = input.values.map((row, idx) => {
      if (isObjectRow(row)) {
        const unknown = Object.keys(row).filter((k) => !header!.includes(k));
        if (unknown.length > 0) throw new Error(`Row #${idx + 1} has unknown column(s): ${unknown.join(', ')}`);
        const out = header!.map((h) => row[h] ?? '');
        if (!out[keyColumnIndex].trim()) throw new Error(`Row #${idx + 1} is missing a value for key column "${input.key}".`);
        return out;
      }
      const out = header!.map((_, i) => (row[i] ?? '').toString());
      if (!out[keyColumnIndex].trim()) throw new Error(`Row #${idx + 1} is missing a value for key column "${input.key}".`);
      return out;
    });
    let updated = 0;
    let inserted = 0;
    if (needsHeaderInsert) rows = [header];
    for (const out of normalized) {
      const keyVal = out[keyColumnIndex];
      const foundIdx = rows.slice(1).findIndex((r) => (r[keyColumnIndex] ?? '') === keyVal);
      if (foundIdx !== -1) {
        rows[foundIdx + 1] = out;
        updated++;
      } else {
        rows.push(out);
        inserted++;
      }
    }
    sheet.cells.set(rangeKey, rows);
    return {
      spreadsheetId: input.spreadsheetId,
      sheetTitle: input.sheet ?? rangeKey.split('!')[0],
      key: input.key,
      keyColumnIndex,
      updated,
      inserted,
      totalRows: rows.length - 1,
    };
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
