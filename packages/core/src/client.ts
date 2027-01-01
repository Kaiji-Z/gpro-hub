import {
  GOOGLE_CLOUD_LINKS,
  SCOPE_PRESETS,
  getOAuthReauthState,
  startLoopbackOAuthFlow,
  type LoopbackOAuthHandle,
} from './auth/oauth.js';
import { DemoStore } from './demo/mockProvider.js';
import { aggregateProRadar } from './radar.js';
import {
  getAntigravityRemoteStatus as getAgyRemoteStatus,
  inferQuotaPool,
  listAntigravityModels as listAgyModels,
  probeAntigravityUsage,
  runAntigravityRemoteAgent as runAgyRemoteAgent,
} from './services/antigravity.js';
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
import * as meetSvc from './services/meet.js';
import * as notebookSvc from './services/notebook.js';
import * as sheetsSvc from './services/sheets.js';
import * as slidesSvc from './services/slides.js';
import * as tasksSvc from './services/tasks.js';
import { buildAgentSurfaceReport } from './surfaceRegistry.js';
import { buildAntigravityQuotaPlan as buildQuotaPlan, buildMorningBriefFromRadar } from './scenarios.js';
import type {
  AgentSurfaceReport,
  AntigravityModelInfo,
  AntigravityQuotaPlanResult,
  AntigravityRemoteRunInput,
  AntigravityRemoteRunResult,
  AntigravityRemoteStatus,
  AntigravityUsage,
  AppendDocInput,
  AppendDocResult,
  CalendarEvent,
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
  DeepResearchIngestResult,
  DeleteCalendarEventResult,
  DocCommentInput,
  DocCommentResult,
  DocReplaceInput,
  DocReplaceResult,
  DriveFile,
  DriveMkdirInput,
  DriveMoveInput,
  DriveMoveResult,
  DriveQuota,
  DriveReadInput,
  DriveReadResult,
  DriveShareInput,
  DriveShareResult,
  DriveUploadInput,
  DriveUploadResult,
  EnsureFoldersResult,
  FlowDailyBridgeResult,
  FlowPromptPack,
  FlowStatus,
  GmailDownloadAttachmentResult,
  GmailDraftInput,
  GmailDraftResult,
  GmailMessageDetail,
  GmailMessageSummary,
  GmailModifyResult,
  GmailSendResult,
  GmailTrashDraftResult,
  GmailUpdateDraftInput,
  GoogleDocContent,
  HubMode,
  HubModeOption,
  MeetSpaceResult,
  MorningBriefResult,
  NotebookItem,
  NotebookSource,
  PresentationContent,
  ProRadarReport,
  RespondCalendarEventInput,
  ScopePreset,
  SetupStatus,
  SheetAppendInput,
  SheetUpsertInput,
  SheetUpsertResult,
  SheetValuesResult,
  SheetWriteInput,
  SheetWriteResult,
  SuggestCalendarTimeInput,
  SuggestCalendarTimeResult,
  TaskItem,
  TaskList,
  UpdateCalendarEventInput,
  UpcomingBirthday,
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
  readTokens,
  saveClientSecret,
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
    return Boolean((secret && tokens?.refresh_token) || (secret && tokens?.access_token));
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

    const reauth = getOAuthReauthState(this.vaultDir);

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
        needsReauth: reauth.needsReauth,
        missingScopes: reauth.missingScopes,
        ...(reauth.reauthUrl ? { reauthUrl: reauth.reauthUrl } : {}),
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

  async listAntigravityModels(): Promise<AntigravityModelInfo[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listAntigravityModels();
    }
    return listAgyModels();
  }

  async getAntigravityRemoteStatus(): Promise<AntigravityRemoteStatus> {
    if (this.getMode() === 'demo') {
      return this.demoStore.getAntigravityRemoteStatus();
    }
    return getAgyRemoteStatus();
  }

  async runAntigravityRemoteAgent(
    input: AntigravityRemoteRunInput & { requireConfirm?: boolean; binPath?: string }
  ): Promise<AntigravityRemoteRunResult> {
    const usage = await this.getAntigravityUsage();
    const poolInfo = inferQuotaPool(input.model);
    const fiveHour =
      usage.buckets.find((b) => b.id === (poolInfo.id === '3p' ? '3p-5h' : 'gemini-5h'))
        ?.remainingPercent ?? null;
    const weekly =
      usage.buckets.find((b) => b.id === (poolInfo.id === '3p' ? '3p-weekly' : 'gemini-weekly'))
        ?.remainingPercent ?? null;
    const quotaPool = {
      id: poolInfo.id,
      name: poolInfo.name,
      fiveHourRemainingPercent: fiveHour,
      weeklyRemainingPercent: weekly,
    };

    if (input.requireConfirm && !input.confirm && !input.dryRun) {
      return {
        status: 'confirmation_required',
        confirmed: false,
        model: input.model?.trim() || 'default',
        quotaPool,
        message: `Confirmation required (confirm: true). Running this Remote Agent task will consume the ${poolInfo.name} quota pool (5h: ${fiveHour ?? '—'}% remaining, weekly: ${weekly ?? '—'}% remaining).`,
      };
    }

    if (this.getMode() === 'demo' && !input.binPath) {
      return {
        status: input.dryRun ? 'dry_run' : 'succeeded',
        confirmed: Boolean(input.confirm ?? true),
        model: input.model?.trim() || 'gemini-pro-orchestrator-neon',
        quotaPool,
        conversationId: 'demo-remote-conv-1',
        response: input.dryRun
          ? `Dry run: would dispatch remote prompt (${input.prompt.length} chars) on ${poolInfo.name}.`
          : `Demo mode: simulated Remote Agent response for prompt "${input.prompt.slice(0, 80)}".`,
        durationMs: 120,
      };
    }

    return runAgyRemoteAgent({ ...input, usage });
  }

  // ---- Gmail (Draft-First + Explicit Confirmed Send) ----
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

  async updateGmailDraft(input: GmailUpdateDraftInput): Promise<GmailDraftResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.updateGmailDraft(input);
    }
    return gmailSvc.updateDraft(this.vaultDir, input);
  }

  async trashGmailDraft(draftId: string, options: { dryRun?: boolean } = {}): Promise<GmailTrashDraftResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.trashGmailDraft(draftId, options.dryRun);
    }
    return gmailSvc.trashDraft(this.vaultDir, draftId, options);
  }

  async sendGmailDraft(input: {
    draftId: string;
    confirmSend?: boolean;
    dryRun?: boolean;
  }): Promise<GmailSendResult> {
    if (input.confirmSend !== true) {
      throw new Error(
        'Refusing to send email: explicit confirmation is required (CLI: --confirm-send, MCP: confirmSend: true). Default workflow is draft-first; only send when the Owner explicitly instructs you to send this existing draft.'
      );
    }
    if (this.getMode() === 'demo') {
      return this.demoStore.sendGmailDraft(input);
    }
    return gmailSvc.sendDraft(this.vaultDir, input);
  }

  async archiveGmailMessages(
    messageIds: string[],
    options: { dryRun?: boolean } = {}
  ): Promise<GmailModifyResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.modifyGmailMessages(messageIds, { mode: 'archive', dryRun: options.dryRun });
    }
    return gmailSvc.archiveMessages(this.vaultDir, messageIds, options);
  }

  async markGmailMessagesRead(
    messageIds: string[],
    options: { dryRun?: boolean } = {}
  ): Promise<GmailModifyResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.modifyGmailMessages(messageIds, { mode: 'mark_read', dryRun: options.dryRun });
    }
    return gmailSvc.markMessagesRead(this.vaultDir, messageIds, options);
  }

  async labelGmailMessages(
    messageIds: string[],
    options: { add?: string[]; remove?: string[]; dryRun?: boolean } = {}
  ): Promise<GmailModifyResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.modifyGmailMessages(messageIds, {
        mode: 'label',
        add: options.add,
        remove: options.remove,
        dryRun: options.dryRun,
      });
    }
    return gmailSvc.labelMessages(this.vaultDir, messageIds, options);
  }

  async downloadGmailAttachment(options: {
    messageId: string;
    attachmentId: string;
    outPath: string;
  }): Promise<GmailDownloadAttachmentResult> {
    if (this.getMode() === 'demo') {
      throw new Error('Demo messages do not contain real attachments to download.');
    }
    return gmailSvc.downloadAttachment(this.vaultDir, options);
  }

  // ---- Calendar & Meet ----
  async listCalendarEvents(options: { timeMin?: string; timeMax?: string; maxResults?: number } = {}): Promise<CalendarEvent[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listCalendarEvents();
    }
    return calendarSvc.listEvents(this.vaultDir, options);
  }

  async getCalendarEvent(eventId: string): Promise<CalendarEvent> {
    if (this.getMode() === 'demo') {
      return this.demoStore.getCalendarEvent(eventId);
    }
    return calendarSvc.getEvent(this.vaultDir, eventId);
  }

  async createCalendarEvent(input: CreateCalendarEventInput): Promise<CalendarEvent> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createCalendarEvent(input);
    }
    return calendarSvc.createEvent(this.vaultDir, input);
  }

  async updateCalendarEvent(input: UpdateCalendarEventInput): Promise<CalendarEvent> {
    if (this.getMode() === 'demo') {
      return this.demoStore.updateCalendarEvent(input);
    }
    return calendarSvc.updateEvent(this.vaultDir, input);
  }

  async deleteCalendarEvent(
    eventId: string,
    options: { dryRun?: boolean } = {}
  ): Promise<DeleteCalendarEventResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.deleteCalendarEvent(eventId, options.dryRun);
    }
    return calendarSvc.deleteEvent(this.vaultDir, eventId, options);
  }

  async respondCalendarEvent(input: RespondCalendarEventInput): Promise<CalendarEvent> {
    if (this.getMode() === 'demo') {
      return this.demoStore.respondCalendarEvent(input);
    }
    return calendarSvc.respondToEvent(this.vaultDir, input);
  }

  async suggestCalendarTime(input: SuggestCalendarTimeInput): Promise<SuggestCalendarTimeResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.suggestCalendarTime(input);
    }
    return calendarSvc.suggestTime(this.vaultDir, input);
  }

  async createMeetSpace(input: CreateMeetSpaceInput = {}): Promise<MeetSpaceResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createMeetSpace(input);
    }
    return meetSvc.createMeetSpace(this.vaultDir, input);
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

  async readDriveFile(input: DriveReadInput): Promise<DriveReadResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.readDriveFile(input);
    }
    return driveSvc.readDriveFile(this.vaultDir, input);
  }

  async uploadDriveFile(input: DriveUploadInput): Promise<DriveUploadResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.uploadDriveFile(input);
    }
    return driveSvc.uploadDriveFile(this.vaultDir, input);
  }

  async mkdirDriveFolder(input: DriveMkdirInput): Promise<DriveFile> {
    if (this.getMode() === 'demo') {
      return this.demoStore.mkdirDriveFolder(input);
    }
    return driveSvc.mkdirDriveFolder(this.vaultDir, input);
  }

  async moveDriveFile(input: DriveMoveInput): Promise<DriveMoveResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.moveDriveFile(input);
    }
    return driveSvc.moveDriveFile(this.vaultDir, input);
  }

  async shareDriveFile(input: DriveShareInput): Promise<DriveShareResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.shareDriveFile(input);
    }
    return driveSvc.shareDriveFile(this.vaultDir, input);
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

  async appendDoc(input: AppendDocInput): Promise<AppendDocResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.appendDoc(input);
    }
    return docsSvc.appendToDocument(this.vaultDir, input);
  }

  async replaceDoc(input: DocReplaceInput): Promise<DocReplaceResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.replaceDoc(input);
    }
    return docsSvc.replaceInDocument(this.vaultDir, input);
  }

  async commentDoc(input: DocCommentInput): Promise<DocCommentResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.commentDoc(input);
    }
    return docsSvc.commentOnDocument(this.vaultDir, input);
  }

  // ---- Sheets ----
  async readSheet(options: { spreadsheetId: string; range: string }): Promise<SheetValuesResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.readSheet(options.spreadsheetId, options.range);
    }
    return sheetsSvc.readSheet(this.vaultDir, options);
  }

  async writeSheet(input: SheetWriteInput): Promise<SheetWriteResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.writeSheet(input);
    }
    return sheetsSvc.writeSheet(this.vaultDir, input);
  }

  async createSpreadsheet(input: CreateSpreadsheetInput): Promise<CreateSpreadsheetResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createSpreadsheet(input);
    }
    return sheetsSvc.createSpreadsheet(this.vaultDir, input);
  }

  async appendSheet(input: SheetAppendInput): Promise<SheetWriteResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.appendSheet(input);
    }
    return sheetsSvc.appendSheet(this.vaultDir, input);
  }

  async upsertSheet(input: SheetUpsertInput): Promise<SheetUpsertResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.upsertSheet(input);
    }
    return sheetsSvc.upsertSheet(this.vaultDir, input);
  }

  // ---- Slides ----
  async createPresentation(input: CreatePresentationInput): Promise<CreatePresentationResult> {
    if (this.getMode() === 'demo') {
      return this.demoStore.createPresentation(input);
    }
    return slidesSvc.createPresentation(this.vaultDir, input);
  }

  async readPresentation(presentationId: string): Promise<PresentationContent> {
    if (this.getMode() === 'demo') {
      return this.demoStore.readPresentation(presentationId);
    }
    return slidesSvc.readPresentation(this.vaultDir, presentationId);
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

  // ---- Contacts / People ----
  async searchContacts(query: string): Promise<ContactSummary[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.searchContacts(query);
    }
    return contactsSvc.searchContacts(this.vaultDir, query);
  }

  async listUpcomingBirthdays(options: { days?: number } = {}): Promise<UpcomingBirthday[]> {
    if (this.getMode() === 'demo') {
      return this.demoStore.listUpcomingBirthdays(options.days ?? 30);
    }
    return contactsSvc.listUpcomingBirthdays(this.vaultDir, options);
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
    return aggregateProRadar({
      mode,
      accountEmail: mode === 'demo' ? 'demo.builder@gmail.com' : tokens?.email,
      oauthConfigured: Boolean(tokens?.access_token || tokens?.refresh_token),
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
      label: 'Open Gemini Notebook Audio Overview',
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

  async buildAntigravityQuotaPlan(options: { language?: 'en' | 'zh' } = {}): Promise<AntigravityQuotaPlanResult> {
    const mode = this.getMode();
    const usage = await this.getAntigravityUsage();
    return buildQuotaPlan(usage, mode, options.language ?? 'zh');
  }

  async getAgentSurface(): Promise<AgentSurfaceReport> {
    const [radar, setup] = await Promise.all([this.getProRadar(), this.getSetupStatus()]);
    return buildAgentSurfaceReport(radar, setup);
  }
}

export function createHubClient(options: HubClientOptions = {}): HubClient {
  return new HubClient(options);
}
