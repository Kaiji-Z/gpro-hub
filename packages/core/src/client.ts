import {
  GOOGLE_CLOUD_LINKS,
  SCOPE_PRESETS,
  startLoopbackOAuthFlow,
  type LoopbackOAuthHandle,
} from './auth/oauth.js';
import { DemoStore } from './demo/mockProvider.js';
import { aggregateProRadar } from './radar.js';
import { buildMorningBriefFromRadar } from './scenarios.js';
import { probeAntigravityUsage } from './services/antigravity.js';
import * as calendarSvc from './services/calendar.js';
import * as contactsSvc from './services/contacts.js';
import * as docsSvc from './services/docs.js';
import * as driveSvc from './services/drive.js';
import {
  FLOW_CHROME_URL,
  createFlowPromptPack,
  getFlowStatus,
  recordFlowCheckin,
} from './services/flow.js';
import * as gmailSvc from './services/gmail.js';
import * as julesSvc from './services/jules.js';
import * as notebookSvc from './services/notebook.js';
import * as tasksSvc from './services/tasks.js';
import type {
  AntigravityUsage,
  CalendarEvent,
  ContactSummary,
  CreateCalendarEventInput,
  CreateDocInput,
  CreateDocResult,
  CreateJulesSessionInput,
  CreateTaskInput,
  DeepResearchIngestResult,
  DriveFile,
  DriveQuota,
  EnsureFoldersResult,
  FlowDailyBridgeResult,
  FlowPromptPack,
  FlowStatus,
  GmailDraftInput,
  GmailDraftResult,
  GmailMessageDetail,
  GmailMessageSummary,
  GoogleDocContent,
  HubMode,
  HubModeOption,
  JulesDelegationResult,
  JulesSession,
  JulesSource,
  MorningBriefResult,
  NotebookItem,
  NotebookSource,
  ProRadarReport,
  ScopePreset,
  SetupStatus,
  TaskItem,
  TaskList,
} from './types.js';
import { getProxyStatus, initProxySupport } from './net/proxy.js';
import {
  checkVaultPermissions,
  clearTokens,
  ensureFlowHotfolder,
  getVaultDir,
  maskSecret,
  readClientSecret,
  readConfig,
  readJulesCredentials,
  readTokens,
  saveClientSecret,
  saveJulesKey,
  updateConfig,
} from './vault/index.js';
import { importClientSecretFromDownloads as blindImportDownloads } from './vault/importDownloads.js';

export interface HubClientOptions {
  mode?: HubModeOption;
  vaultDir?: string;
}

export class HubClient {
  readonly vaultDir: string;
  private readonly demoStore: DemoStore;
  private modeOverride?: HubMode;
  private activeOAuth?: LoopbackOAuthHandle;

  constructor(options: HubClientOptions = {}) {
    this.vaultDir = getVaultDir(options.vaultDir);
    initProxySupport(readConfig(this.vaultDir).proxyUrl);
    this.demoStore = new DemoStore(this.vaultDir);
    if (options.mode === 'demo' || options.mode === 'live') {
      this.modeOverride = options.mode;
    }
  }

  canUseLive(): boolean {
    const tokens = readTokens(this.vaultDir);
    const secret = readClientSecret(this.vaultDir);
    const jules = readJulesCredentials(this.vaultDir);
    return Boolean((secret && tokens?.refresh_token) || (secret && tokens?.access_token) || jules?.apiKey);
  }

  getMode(): HubMode {
    if (this.modeOverride) return this.modeOverride;
    const config = readConfig(this.vaultDir);
    if (config.preferredMode === 'demo') return 'demo';
    if (config.preferredMode === 'live') return 'live';
    return this.canUseLive() ? 'live' : 'demo';
  }

  setMode(mode: HubModeOption, persist = false): HubMode {
    if (mode === 'auto') {
      this.modeOverride = undefined;
    } else {
      this.modeOverride = mode;
    }
    if (persist) {
      updateConfig(this.vaultDir, { preferredMode: mode });
    }
    return this.getMode();
  }

  async getSetupStatus(): Promise<SetupStatus> {
    const config = readConfig(this.vaultDir);
    const secret = readClientSecret(this.vaultDir);
    const tokens = readTokens(this.vaultDir);
    const jules = readJulesCredentials(this.vaultDir);
    const vault = checkVaultPermissions(this.vaultDir);
    const flow = getFlowStatus(this.vaultDir);
    const antigravity = await probeAntigravityUsage({ timeoutMs: 5000 });
    const proxy = initProxySupport(config.proxyUrl);
    const mode = this.getMode();
    const canUseLive = this.canUseLive();
    const oauthConnected = Boolean(tokens?.access_token || tokens?.refresh_token);
    const useLiveSnippet = canUseLive || oauthConnected;

    const mcpJson = JSON.stringify(
      {
        mcpServers: {
          'gpro-hub': {
            command: 'gpro-hub',
            args: useLiveSnippet ? ['mcp'] : ['mcp', '--demo'],
          },
        },
      },
      null,
      2
    );

    const cliQuickstart = useLiveSnippet
      ? 'gpro-hub radar --json\ngpro-hub gmail draft --to you@example.com --subject "Hi" --body "Draft" --dry-run'
      : 'gpro-hub radar --demo --json\ngpro-hub gmail draft --to you@example.com --subject "Hi" --body "Draft" --dry-run';

    return {
      mode,
      preferredMode: config.preferredMode,
      canUseLive,
      vault,
      clientSecret: {
        configured: Boolean(secret),
        projectId: secret?.project_id || undefined,
        clientIdMasked: maskSecret(secret?.client_id),
        type: secret?.type,
        importedAt: secret?.importedAt,
      },
      oauth: {
        connected: oauthConnected,
        email: tokens?.email,
        scopePreset: config.scopePreset,
        scopes: tokens?.scope ? tokens.scope.split(/\s+/).filter(Boolean) : SCOPE_PRESETS[config.scopePreset],
        hasRefreshToken: Boolean(tokens?.refresh_token),
        expiresAt: tokens?.expiry_date,
      },
      jules: {
        configured: Boolean(jules?.apiKey),
        apiKeyMasked: maskSecret(jules?.apiKey),
        updatedAt: jules?.updatedAt,
      },
      antigravity,
      proxy: proxy ?? getProxyStatus(),
      flow: {
        hotfolderPath: flow.hotfolderPath,
        counts: flow.counts,
        checkedInToday: flow.checkedInToday,
        streakDays: flow.streakDays,
      },
      links: GOOGLE_CLOUD_LINKS,
      integrations: {
        mcpJson,
        cliQuickstart,
        orcaSkillPath: 'skills/gpro-hub/SKILL.md',
      },
    };
  }

  importClientSecretFromDownloads(options: { downloadsDir?: string; keepSource?: boolean } = {}) {
    return blindImportDownloads({
      downloadsDir: options.downloadsDir,
      keepSource: options.keepSource,
      vaultDir: this.vaultDir,
    });
  }

  importClientSecret(rawJson: string | unknown) {
    const saved = saveClientSecret(this.vaultDir, rawJson);
    return {
      configured: true,
      projectId: saved.project_id,
      clientIdMasked: maskSecret(saved.client_id),
      type: saved.type,
      importedAt: saved.importedAt,
    };
  }

  async startOAuth(preset: ScopePreset = 'all') {
    this.activeOAuth?.cancel();
    const handle = await startLoopbackOAuthFlow({
      vaultDir: this.vaultDir,
      preset,
    });
    this.activeOAuth = handle;
    handle.waitForTokens
      .then(() => {
        if (this.activeOAuth === handle) this.activeOAuth = undefined;
      })
      .catch(() => {
        if (this.activeOAuth === handle) this.activeOAuth = undefined;
      });
    return {
      authUrl: handle.authUrl,
      redirectUri: handle.redirectUri,
      scopes: handle.scopes,
    };
  }

  disconnectOAuth() {
    this.activeOAuth?.cancel();
    this.activeOAuth = undefined;
    const removed = clearTokens(this.vaultDir);
    return { disconnected: true, removed };
  }

  saveJulesApiKey(apiKey: string) {
    const creds = saveJulesKey(this.vaultDir, apiKey);
    return {
      configured: true,
      apiKeyMasked: maskSecret(creds.apiKey),
      updatedAt: creds.updatedAt,
    };
  }

  setFlowHotfolder(customPath?: string) {
    const hotfolderPath = ensureFlowHotfolder(this.vaultDir, customPath);
    return { hotfolderPath };
  }

  // ---- Antigravity ----
  async getAntigravityUsage(): Promise<AntigravityUsage> {
    if (this.getMode() === 'demo') {
      return this.demoStore.getAntigravityUsage();
    }
    return probeAntigravityUsage();
  }

  // ---- Gmail (Draft-Only Rail) ----
  async searchGmail(options: { query?: string; maxResults?: number } = {}): Promise<GmailMessageSummary[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.searchGmail(options.query, options.maxResults);
    }
    return gmailSvc.searchMessages(this.vaultDir, options);
  }

  async getGmailMessage(id: string): Promise<GmailMessageDetail> {
    if (this.getMode() === 'demo') {
      return this.demoStore.getGmailMessage(id);
    }
    return gmailSvc.getMessage(this.vaultDir, id);
  }

  async createGmailDraft(input: GmailDraftInput): Promise<GmailDraftResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createGmailDraft(input);
    }
    return gmailSvc.createDraft(this.vaultDir, input);
  }

  // ---- Calendar ----
  async listCalendarEvents(options: { timeMin?: string; timeMax?: string; maxResults?: number } = {}): Promise<CalendarEvent[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listCalendarEvents();
    }
    return calendarSvc.listEvents(this.vaultDir, options);
  }

  async createCalendarEvent(input: CreateCalendarEventInput): Promise<CalendarEvent> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createCalendarEvent(input);
    }
    return calendarSvc.createEvent(this.vaultDir, input);
  }

  // ---- Drive ----
  async getDriveQuota(): Promise<DriveQuota> {
    if (this.getMode() === 'demo') {
      return this.demoStore.getDriveQuota();
    }
    return driveSvc.getStorageQuota(this.vaultDir);
  }

  async listDriveFiles(options: { folderId?: string; pageSize?: number; mimeType?: string } = {}): Promise<DriveFile[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listDriveFiles(options.folderId);
    }
    return driveSvc.listFiles(this.vaultDir, options);
  }

  async searchDriveFiles(query: string): Promise<DriveFile[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.searchDriveFiles(query);
    }
    return driveSvc.searchFiles(this.vaultDir, query);
  }

  async ensureDriveFolders(options: { dryRun?: boolean } = {}): Promise<EnsureFoldersResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.ensureStandardFolders(options.dryRun);
    }
    return driveSvc.ensureStandardFolders(this.vaultDir, options);
  }

  getDriveStandardFolders() {
    if (this.getMode() === 'demo') {
      return this.demoStore.getStandardFolders();
    }
    return readConfig(this.vaultDir).driveFolders ?? {};
  }

  // ---- Docs ----
  async readDoc(documentId: string): Promise<GoogleDocContent> {
    if (this.getMode() === 'demo') {
      return this.demoStore.readDoc(documentId);
    }
    return docsSvc.readDocument(this.vaultDir, documentId);
  }

  async createDoc(input: CreateDocInput): Promise<CreateDocResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createDoc(input);
    }
    return docsSvc.createDocument(this.vaultDir, input);
  }

  // ---- Tasks ----
  async listTaskLists(): Promise<TaskList[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listTaskLists();
    }
    return tasksSvc.listTaskLists(this.vaultDir);
  }

  async listTasks(options: { taskListId?: string; showCompleted?: boolean } = {}): Promise<TaskItem[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listTasks(options.taskListId);
    }
    return tasksSvc.listTasks(this.vaultDir, options);
  }

  async createTask(input: CreateTaskInput): Promise<TaskItem> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createTask(input);
    }
    return tasksSvc.createTask(this.vaultDir, input);
  }

  async toggleTask(options: { taskId: string; taskListId?: string; completed: boolean; dryRun?: boolean }): Promise<TaskItem> {
    if (this.getMode() === 'demo') {
      return this.demoStore.toggleTask(options.taskId, options.completed, options.dryRun);
    }
    return tasksSvc.toggleTask(this.vaultDir, options);
  }

  // ---- Contacts ----
  async searchContacts(query: string): Promise<ContactSummary[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.searchContacts(query);
    }
    return contactsSvc.searchContacts(this.vaultDir, query);
  }

  // ---- Gemini Notebook ----
  async listNotebooks(): Promise<NotebookItem[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listNotebooks();
    }
    return notebookSvc.listNotebooks(this.vaultDir);
  }

  async createNotebook(options: { title: string; description?: string; dryRun?: boolean }): Promise<NotebookItem> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createNotebook(options.title, options.description, options.dryRun);
    }
    return notebookSvc.createNotebook(this.vaultDir, options);
  }

  async listNotebookSources(notebookId: string): Promise<NotebookSource[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listNotebookSources(notebookId);
    }
    return notebookSvc.listSources(this.vaultDir, notebookId);
  }

  async addNotebookUrlSource(options: {
    notebookId: string;
    url: string;
    title?: string;
    dryRun?: boolean;
  }): Promise<NotebookSource> {
    if (this.getMode() === 'demo') {
      return this.demoStore.addNotebookUrlSource(options.notebookId, options.url, options.title, options.dryRun);
    }
    return notebookSvc.addUrlSource(this.vaultDir, options);
  }

  async addNotebookTextSource(options: {
    notebookId: string;
    title: string;
    content: string;
    dryRun?: boolean;
  }): Promise<NotebookSource> {
    if (this.getMode() === 'demo') {
      return this.demoStore.addNotebookTextSource(options.notebookId, options.title, options.content, options.dryRun);
    }
    return notebookSvc.addTextSource(this.vaultDir, options);
  }

  // ---- Jules ----
  async listJulesSources(): Promise<JulesSource[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listJulesSources();
    }
    return julesSvc.listSources(this.vaultDir);
  }

  async listJulesSessions(): Promise<JulesSession[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listJulesSessions();
    }
    return julesSvc.listSessions(this.vaultDir);
  }

  async getJulesSession(sessionId: string): Promise<JulesSession> {
    if (this.getMode() === 'demo') {
      return this.demoStore.getJulesSession(sessionId);
    }
    return julesSvc.getSession(this.vaultDir, sessionId);
  }

  async createJulesSession(input: CreateJulesSessionInput): Promise<JulesSession> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createJulesSession(input);
    }
    return julesSvc.createSession(this.vaultDir, input);
  }

  // ---- Flow ----
  async getFlowStatus(): Promise<FlowStatus> {
    if (this.getMode() === 'demo') {
      return this.demoStore.getFlowStatus();
    }
    return getFlowStatus(this.vaultDir);
  }

  async checkinFlow(options: { note?: string; credits?: number; dryRun?: boolean } = {}): Promise<FlowStatus> {
    if (this.getMode() === 'demo') {
      return this.demoStore.checkinFlow(options.note, options.dryRun);
    }
    return recordFlowCheckin(this.vaultDir, options);
  }

  async createFlowPromptPack(options: {
    title: string;
    scenePrompt: string;
    style?: string;
    aspectRatio?: string;
    model?: string;
    shots?: string[];
    dryRun?: boolean;
  }): Promise<FlowPromptPack> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createFlowPack(options);
    }
    return createFlowPromptPack(this.vaultDir, options);
  }

  // ---- Aggregated Radar ----
  async getProRadar(): Promise<ProRadarReport> {
    const mode = this.getMode();
    const tokens = readTokens(this.vaultDir);
    const jules = readJulesCredentials(this.vaultDir);
    return aggregateProRadar({
      mode,
      accountEmail: mode === 'demo' ? 'demo.builder@gmail.com' : tokens?.email,
      oauthConfigured: Boolean(tokens?.access_token || tokens?.refresh_token),
      julesConfigured: Boolean(jules?.apiKey),
      getAntigravity: () => this.getAntigravityUsage(),
      getDriveQuota: () => this.getDriveQuota(),
      getRecentDocs: () =>
        this.listDriveFiles({ mimeType: 'application/vnd.google-apps.document', pageSize: 6 }).then((files) =>
          files.filter((f) => f.mimeType === 'application/vnd.google-apps.document')
        ),
      getFlow: () => this.getFlowStatus(),
      getGmail: () => this.searchGmail({ maxResults: 8 }),
      getEvents: () => this.listCalendarEvents({ maxResults: 8 }),
      getTasks: () => this.listTasks(),
      getJulesSessions: () => this.listJulesSessions(),
      getNotebooks: () => this.listNotebooks(),
    });
  }

  // ---- Composite Scenarios ----
  async buildMorningBrief(options: { language?: 'en' | 'zh' } = {}): Promise<MorningBriefResult> {
    const radar = await this.getProRadar();
    return buildMorningBriefFromRadar(radar, options.language ?? 'en');
  }

  async ingestDeepResearchToNotebook(options: {
    documentId: string;
    notebookId?: string;
    newNotebookTitle?: string;
    dryRun?: boolean;
  }): Promise<DeepResearchIngestResult> {
    const mode = this.getMode();
    const steps: DeepResearchIngestResult['steps'] = [];

    const doc = await this.readDoc(options.documentId);
    steps.push({
      label: 'Read Google Doc export',
      status: 'done',
      detail: `Loaded "${doc.title}" (${doc.wordCount} words)`,
    });

    let notebookId = options.notebookId;
    let notebookTitle = '';
    if (!notebookId) {
      const nb = await this.createNotebook({
        title: options.newNotebookTitle?.trim() || `${doc.title} — Research`,
        description: 'Created by gpro-hub Deep Research -> Notebook workflow',
        dryRun: options.dryRun,
      });
      notebookId = nb.id;
      notebookTitle = nb.title;
      steps.push({
        label: 'Create Gemini Notebook',
        status: options.dryRun ? 'dry_run' : 'done',
        detail: `Prepared notebook "${nb.title}"`,
      });
    } else {
      const existing = (await this.listNotebooks()).find((n) => n.id === notebookId);
      notebookTitle = existing?.title ?? notebookId;
      steps.push({
        label: 'Select target Notebook',
        status: 'done',
        detail: `Targeting "${notebookTitle}"`,
      });
    }

    const source =
      mode === 'demo'
        ? this.demoStore.addNotebookTextSource(notebookId, doc.title, doc.markdown, options.dryRun, 'drive_doc')
        : await this.addNotebookTextSource({
            notebookId,
            title: doc.title,
            content: doc.markdown,
            dryRun: options.dryRun,
          });
    steps.push({
      label: 'Ingest research markdown as source',
      status: options.dryRun ? 'dry_run' : 'done',
      detail: `Added source "${source.title}"`,
    });

    steps.push({
      label: 'Open NotebookLM Audio Overview',
      status: 'skipped',
      detail: 'Ready to launch in Chrome to trigger 2-host Audio Overview podcast.',
    });

    return {
      mode,
      documentId: doc.documentId,
      documentTitle: doc.title,
      wordCount: doc.wordCount,
      notebookId,
      notebookTitle,
      source,
      chromeNotebookUrl: `https://notebooklm.google.com/notebook/${encodeURIComponent(notebookId)}`,
      steps,
      dryRun: options.dryRun,
    };
  }

  async runFlowDailyBridge(options: {
    title: string;
    scenePrompt: string;
    style?: string;
    aspectRatio?: string;
    model?: string;
    checkin?: boolean;
    dryRun?: boolean;
  }): Promise<FlowDailyBridgeResult> {
    const mode = this.getMode();
    let checkedIn = false;
    if (options.checkin !== false) {
      await this.checkinFlow({ note: options.title, dryRun: options.dryRun });
      checkedIn = !options.dryRun;
    }
    const pack = await this.createFlowPromptPack({
      title: options.title,
      scenePrompt: options.scenePrompt,
      style: options.style,
      aspectRatio: options.aspectRatio,
      model: options.model,
      dryRun: options.dryRun,
    });
    const flowStatus = await this.getFlowStatus();
    return {
      mode,
      checkedIn,
      flowStatus,
      pack,
      chromeFlowUrl: FLOW_CHROME_URL,
      dryRun: options.dryRun,
    };
  }

  async delegateCodingTaskToJules(options: {
    source: string;
    prompt: string;
    title?: string;
    branch?: string;
    createFollowupTask?: boolean;
    dryRun?: boolean;
  }): Promise<JulesDelegationResult> {
    const mode = this.getMode();
    const session = await this.createJulesSession({
      source: options.source,
      prompt: options.prompt,
      title: options.title,
      branch: options.branch,
      dryRun: options.dryRun,
    });
    let followupTask: TaskItem | undefined;
    if (options.createFollowupTask) {
      followupTask = await this.createTask({
        title: `Review Jules session: ${session.title}`,
        notes: `Source: ${session.source} (${session.branch})\nSession ID: ${session.id}`,
        dryRun: options.dryRun,
      });
    }
    return {
      mode,
      session,
      followupTask,
      dryRun: options.dryRun,
    };
  }
}

export function createHubClient(options: HubClientOptions = {}): HubClient {
  return new HubClient(options);
}
