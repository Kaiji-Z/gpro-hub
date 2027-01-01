export type HubMode = 'demo' | 'live';
export type HubModeOption = 'auto' | 'demo' | 'live';
export type ScopePreset = 'core' | 'workspace' | 'notebook' | 'all';

export interface DriveStandardFolders {
  rootId?: string;
  inboxId?: string;
  deepResearchId?: string;
  flowMediaId?: string;
  archivesId?: string;
  updatedAt?: string;
}

export interface VaultConfig {
  preferredMode: HubModeOption;
  scopePreset: ScopePreset;
  proxyUrl?: string;
  flowHotfolderPath?: string;
  driveFolders?: DriveStandardFolders;
  language?: 'en' | 'zh';
  updatedAt: string;
}

export type ProxySource = 'config' | 'env' | 'macos-system' | 'windows-system' | 'none';

export interface ProxyStatus {
  active: boolean;
  url: string | null;
  source: ProxySource;
  noProxy: string;
}

export interface ImportDownloadsResult {
  ok: true;
  projectId: string;
  clientIdMasked?: string;
  importedAt: string;
  removedSource: boolean;
  sourceFileName: string;
}

export interface RawClientSecretPayload {
  installed?: {
    client_id: string;
    project_id?: string;
    auth_uri?: string;
    token_uri?: string;
    client_secret: string;
    redirect_uris?: string[];
  };
  web?: {
    client_id: string;
    project_id?: string;
    auth_uri?: string;
    token_uri?: string;
    client_secret: string;
    redirect_uris?: string[];
  };
}

export interface NormalizedClientSecret {
  type: 'installed' | 'web';
  client_id: string;
  project_id: string;
  client_secret: string;
  auth_uri: string;
  token_uri: string;
  redirect_uris: string[];
  importedAt: string;
}

export interface StoredTokens {
  access_token?: string;
  refresh_token?: string;
  expiry_date?: number;
  scope?: string;
  token_type?: string;
  id_token?: string;
  email?: string;
  name?: string;
  picture?: string;
  updatedAt: string;
}

export interface FlowCheckinEntry {
  date: string; // YYYY-MM-DD local
  credits: number;
  note?: string;
  checkedInAt: string;
}

export interface FlowPromptPack {
  id: string;
  title: string;
  slug: string;
  filePath: string;
  scenePrompt: string;
  style: string;
  aspectRatio: string;
  model: string;
  shots: string[];
  content: string;
  createdAt: string;
  dryRun?: boolean;
}

export interface FlowState {
  dailyCreditsQuota: number;
  checkins: FlowCheckinEntry[];
  recentPacks: FlowPromptPack[];
}

export interface FlowStatus {
  today: string;
  dailyCreditsQuota: number;
  checkedInToday: boolean;
  creditsAvailableToday: number;
  streakDays: number;
  totalCheckins: number;
  hotfolderPath: string;
  counts: {
    prompts: number;
    references: number;
    outputs: number;
  };
  recentPacks: FlowPromptPack[];
  recentCheckins: FlowCheckinEntry[];
  chromeUrl: string;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  date: string;
  unread: boolean;
  labels: string[];
}

export interface GmailAttachment {
  id: string;
  filename: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
  bodyHtml?: string;
  cc?: string;
  messageIdHeader?: string;
  attachments?: GmailAttachment[];
}

export interface GmailDraftInput {
  to?: string;
  subject?: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
  replyTo?: string;
  replyAll?: boolean;
  forward?: string;
  dryRun?: boolean;
}

export interface GmailDraftResult {
  id: string;
  threadId?: string;
  to: string;
  subject: string;
  body: string;
  status: 'draft_created' | 'draft_updated' | 'dry_run';
  safetyNote: string;
  createdAt: string;
  cc?: string;
}

export interface GmailUpdateDraftInput {
  draftId: string;
  to?: string;
  subject?: string;
  body: string;
  cc?: string;
  threadId?: string;
  dryRun?: boolean;
}

export interface GmailTrashDraftResult {
  draftId: string;
  status: 'trashed' | 'dry_run';
  dryRun?: boolean;
  safetyNote: string;
}

export interface GmailSendResult {
  draftId: string;
  status: 'sent' | 'dry_run';
  confirmed: boolean;
  messageId?: string;
  threadId?: string;
  safetyNote: string;
  dryRun?: boolean;
}

export interface GmailModifyResult {
  messageIds: string[];
  mode: 'archive' | 'mark_read' | 'label';
  status: 'updated' | 'dry_run';
  addedLabels?: string[];
  removedLabels?: string[];
  dryRun?: boolean;
}

export interface GmailDownloadAttachmentResult {
  messageId: string;
  attachmentId: string;
  path: string;
  sizeBytes: number;
  dryRun?: boolean;
}

export interface NeedsReauthPayload {
  state: 'needs_reauth';
  service: string;
  missingScopes: string[];
  requiredScopes: string[];
  grantedScopes: string[];
  authUrl: string;
  preset: ScopePreset;
  message: string;
}

export interface CalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  attendees?: string[];
  htmlLink?: string;
  meetLink?: string;
  status?: string;
  myResponseStatus?: string;
}

export interface CreateCalendarEventInput {
  summary: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
  attendees?: string[];
  withMeet?: boolean;
  dryRun?: boolean;
}

export interface UpdateCalendarEventInput {
  eventId: string;
  summary?: string;
  start?: string;
  end?: string;
  description?: string;
  location?: string;
  attendees?: string[];
  dryRun?: boolean;
}

export interface DeleteCalendarEventResult {
  eventId: string;
  deleted: boolean;
  status: 'deleted' | 'dry_run';
  dryRun?: boolean;
}

export type CalendarResponseStatus = 'accepted' | 'declined' | 'tentative';

export interface RespondCalendarEventInput {
  eventId: string;
  response: CalendarResponseStatus;
  dryRun?: boolean;
}

export interface SuggestCalendarTimeInput {
  attendees: string[];
  durationMinutes: number;
  timeMin?: string;
  timeMax?: string;
  maxSuggestions?: number;
}

export interface CalendarTimeSuggestion {
  start: string;
  end: string;
}

export interface SuggestCalendarTimeResult {
  timeMin: string;
  timeMax: string;
  durationMinutes: number;
  attendees: string[];
  suggestions: CalendarTimeSuggestion[];
  busy: Array<{ calendar: string; start: string; end: string }>;
  note: string;
}

export interface CreateMeetSpaceInput {
  title?: string;
  dryRun?: boolean;
}

export interface MeetSpaceResult {
  spaceName: string;
  meetingCode: string;
  meetingUri: string;
  title?: string;
  endpoint: 'meet_v2';
  dryRun?: boolean;
}

export interface SheetValuesResult {
  spreadsheetId: string;
  range: string;
  majorDimension: string;
  values: string[][];
}

export interface SheetWriteInput {
  spreadsheetId: string;
  range: string;
  values: string[][];
  valueInputOption?: 'RAW' | 'USER_ENTERED';
  dryRun?: boolean;
}

export interface SheetWriteResult {
  spreadsheetId: string;
  updatedRange: string;
  updatedRows: number;
  updatedColumns: number;
  updatedCells: number;
  dryRun?: boolean;
}

export interface SheetAppendInput {
  spreadsheetId: string;
  range: string;
  values: string[][];
  valueInputOption?: 'RAW' | 'USER_ENTERED';
  dryRun?: boolean;
}

export type SheetUpsertRow = string[] | Record<string, string>;

export interface SheetUpsertInput {
  spreadsheetId: string;
  key: string;
  values: SheetUpsertRow[];
  sheet?: string;
  range?: string;
  valueInputOption?: 'RAW' | 'USER_ENTERED';
  dryRun?: boolean;
}

export interface SheetUpsertResult {
  spreadsheetId: string;
  sheetTitle: string;
  key: string;
  keyColumnIndex: number;
  updated: number;
  inserted: number;
  totalRows: number;
  note?: string;
  dryRun?: boolean;
}

export interface CreateSpreadsheetInput {
  title: string;
  sheetTitles?: string[];
  dryRun?: boolean;
}

export interface CreateSpreadsheetResult {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
  dryRun?: boolean;
}

export interface SlideOutlineItem {
  title: string;
  bullets: string[];
}

export interface SlidePageText {
  objectId: string;
  index: number;
  title: string;
  bodyText: string;
  notesText?: string;
}

export interface PresentationContent {
  presentationId: string;
  title: string;
  slideCount: number;
  slides: SlidePageText[];
  presentationUrl: string;
}

export interface CreatePresentationInput {
  title: string;
  outlineMarkdown?: string;
  dryRun?: boolean;
}

export interface CreatePresentationResult {
  presentationId: string;
  title: string;
  presentationUrl: string;
  slideCount: number;
  slides: SlideOutlineItem[];
  dryRun?: boolean;
}

export interface DriveQuota {
  limitBytes: number;
  usageBytes: number;
  usageInDriveBytes: number;
  usageInDriveTrashBytes: number;
  usageInPhotosBytes: number;
  usageInGmailBytes: number;
  usagePercent: number;
  planLabel: string;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  modifiedTime: string;
  webViewLink?: string;
  parents?: string[];
  folderLabel?: string;
}

export interface DriveReadInput {
  fileId: string;
  downloadPath?: string;
}

export interface DriveReadResult {
  fileId: string;
  name: string;
  mimeType: string;
  text?: string;
  exportedMimeType?: string;
  downloadedTo?: string;
  sizeBytes?: number;
  truncated?: boolean;
  note?: string;
}

export interface DriveUploadInput {
  localPath: string;
  folderId?: string;
  name?: string;
  convert?: boolean;
  dryRun?: boolean;
}

export interface DriveUploadResult {
  id: string;
  name: string;
  mimeType: string;
  sourceMimeType: string;
  sizeBytes: number;
  folderId?: string;
  webViewLink?: string;
  converted?: boolean;
  dryRun?: boolean;
}

export interface DriveMkdirInput {
  name: string;
  parentId?: string;
  dryRun?: boolean;
}

export interface DriveMoveInput {
  fileId: string;
  folderId: string;
  dryRun?: boolean;
}

export interface DriveMoveResult {
  fileId: string;
  name?: string;
  fromFolderIds?: string[];
  toFolderId: string;
  mimeType?: string;
  webViewLink?: string;
  status: 'moved' | 'dry_run';
  dryRun?: boolean;
}

export type DriveShareRole = 'reader' | 'commenter' | 'writer';

export interface DriveShareInput {
  fileId: string;
  emails: string[];
  role: DriveShareRole;
  dryRun?: boolean;
}

export interface DriveSharePermission {
  email: string;
  role: DriveShareRole;
  permissionId?: string;
  status: 'shared' | 'dry_run';
}

export interface DriveShareResult {
  fileId: string;
  role: DriveShareRole;
  permissions: DriveSharePermission[];
  dryRun?: boolean;
}

export interface EnsureFoldersResult {
  folders: DriveStandardFolders;
  created: string[];
  existing: string[];
  dryRun?: boolean;
}

export interface GoogleDocCommentReply {
  id?: string;
  content: string;
  author?: string;
  createdTime?: string;
}

export interface GoogleDocComment {
  id: string;
  content: string;
  author?: string;
  createdTime?: string;
  resolved?: boolean;
  quotedText?: string;
  replies?: GoogleDocCommentReply[];
}

export interface GoogleDocSuggestion {
  id: string;
  type: 'insertion' | 'deletion' | 'style' | 'mixed';
  text: string;
}

export interface GoogleDocContent {
  documentId: string;
  title: string;
  markdown: string;
  wordCount: number;
  revisionId?: string;
  webViewLink?: string;
  modifiedTime?: string;
  comments?: GoogleDocComment[];
  commentsError?: string;
  suggestions?: GoogleDocSuggestion[];
}

export interface AppendDocInput {
  documentId: string;
  content: string;
  dryRun?: boolean;
}

export interface AppendDocResult {
  documentId: string;
  appendedChars: number;
  insertedIndex?: number;
  revisionId?: string;
  dryRun?: boolean;
}

export interface DocReplacePair {
  old: string;
  new: string;
}

export interface DocReplaceInput {
  documentId: string;
  pairs: DocReplacePair[];
  suggest?: boolean;
  dryRun?: boolean;
}

export interface DocReplacePairResult extends DocReplacePair {
  occurrences: number;
}

export interface DocReplaceResult {
  documentId: string;
  mode: 'replace' | 'suggestion';
  pairs: DocReplacePairResult[];
  totalOccurrences: number;
  commentsCreated?: number;
  note?: string;
  revisionId?: string;
  dryRun?: boolean;
}

export interface DocCommentInput {
  documentId: string;
  quote: string;
  body: string;
  dryRun?: boolean;
}

export interface DocCommentResult {
  documentId: string;
  commentId?: string;
  quote: string;
  body: string;
  anchored: boolean;
  status: 'commented' | 'dry_run';
  dryRun?: boolean;
}

export interface CreateDocInput {
  title: string;
  content?: string;
  folderId?: string;
  dryRun?: boolean;
}

export interface CreateDocResult {
  documentId: string;
  title: string;
  webViewLink?: string;
  folderId?: string;
  wordCount: number;
  dryRun?: boolean;
}

export interface TaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface TaskItem {
  id: string;
  taskListId: string;
  title: string;
  notes?: string;
  due?: string;
  completed: boolean;
  updated?: string;
}

export interface CreateTaskInput {
  taskListId?: string;
  title: string;
  notes?: string;
  due?: string;
  dryRun?: boolean;
}

export interface ContactSummary {
  resourceName: string;
  name: string;
  email?: string;
  phone?: string;
  organization?: string;
  title?: string;
  birthday?: string;
}

export interface UpcomingBirthday {
  resourceName: string;
  name: string;
  email?: string;
  birthday: string;
  nextOccurrence: string;
  daysUntil: number;
  turningAge?: number;
}

export interface NotebookItem {
  id: string;
  name: string;
  title: string;
  sourceCount: number;
  updatedAt: string;
  description?: string;
  chromeUrl: string;
}

export interface NotebookSource {
  id: string;
  notebookId: string;
  title: string;
  type: 'url' | 'youtube' | 'text' | 'drive_doc';
  url?: string;
  preview?: string;
  status: 'ready' | 'processing' | 'failed';
  createdAt: string;
}

export interface AntigravityBucket {
  id: string;
  groupName: string;
  name: string;
  window: '5h' | 'weekly' | 'other';
  remainingFraction: number;
  remainingPercent: number;
  resetTime: string | null;
  description?: string;
}

export interface AntigravityUsage {
  available: boolean;
  source: 'cli' | 'demo' | 'unavailable';
  probedAt: string;
  reason?: string;
  errorMessage?: string;
  description?: string;
  buckets: AntigravityBucket[];
}

export interface AntigravityRecommendation {
  tier: 'heavy' | 'balanced' | 'conserve' | 'use_3p' | 'unavailable';
  suggestedModel: string;
  headlineZh: string;
  headlineEn: string;
  detailZh: string;
  detailEn: string;
}

export interface AntigravityQuotaPlanResult {
  mode: HubMode;
  generatedAt: string;
  language: 'en' | 'zh';
  usage: AntigravityUsage;
  recommendation: AntigravityRecommendation;
  remoteAgentsUrl: string;
  summary: string;
}

export interface AntigravityModelInfo {
  id: string;
  displayName: string;
  pool: 'gemini' | '3p';
}

export interface AntigravityRemoteStatus {
  available: boolean;
  running: boolean;
  daemonStatus: string;
  instanceName?: string;
  raw: string;
  errorMessage?: string;
}

export interface AntigravityRemoteRunInput {
  prompt: string;
  model?: string;
  timeoutS?: number;
  connectTimeoutMs?: number;
  confirm?: boolean;
  dryRun?: boolean;
}

export interface AntigravityRemoteRunResult {
  status: 'succeeded' | 'dry_run' | 'confirmation_required' | 'unsupported';
  confirmed: boolean;
  model: string;
  quotaPool: {
    id: 'gemini' | '3p';
    name: string;
    fiveHourRemainingPercent: number | null;
    weeklyRemainingPercent: number | null;
  };
  conversationId?: string;
  response?: string;
  durationMs?: number;
  reason?: string;
  promptFile?: string;
  manualCommand?: string;
  remoteAgentsUrl?: string;
  message?: string;
}

export type AgentCapabilityDomain =
  | 'core'
  | 'gmail'
  | 'calendar'
  | 'meet'
  | 'drive'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'tasks'
  | 'people'
  | 'notebook'
  | 'flow'
  | 'antigravity'
  | 'scenarios';

export type AgentCapabilityStatus =
  | 'connected'
  | 'demo'
  | 'limited'
  | 'needs_reauth'
  | 'warning'
  | 'unconfigured'
  | 'error';

export interface AgentCapabilityEntry {
  id: string;
  domain: AgentCapabilityDomain;
  capabilityEn: string;
  capabilityZh: string;
  cliCommand: string;
  mcpTool: string;
  humanStepEn: string | null;
  humanStepZh: string | null;
  requiredScopes?: string[];
  serviceHealthId?: ServiceHealthItem['id'];
  supportsDryRun?: boolean;
  statusOverride?: 'limited';
  limitedDetail?: string;
}

export interface AgentSurfaceItem extends AgentCapabilityEntry {
  status: AgentCapabilityStatus;
  detail?: string;
}

export interface UsWebBenefit {
  id: string;
  nameEn: string;
  nameZh: string;
  category: 'creative' | 'developer' | 'browser' | 'credits';
  summaryEn: string;
  summaryZh: string;
  url: string;
  humanRequired: true;
  usRegion?: boolean;
}

export interface AgentSurfaceReport {
  mode: HubMode;
  generatedAt: string;
  totalCapabilities: number;
  items: AgentSurfaceItem[];
  usWebBenefits: UsWebBenefit[];
  needsReauth: boolean;
  missingScopes: string[];
}

export interface ServiceHealthItem {
  id:
    | 'oauth'
    | 'gmail'
    | 'calendar'
    | 'drive'
    | 'docs'
    | 'tasks'
    | 'notebook'
    | 'antigravity'
    | 'flow';
  name: string;
  status: 'connected' | 'demo' | 'warning' | 'unconfigured' | 'error';
  latencyMs?: number;
  detail: string;
  actionHint?: string;
}

export interface ProRadarReport {
  mode: HubMode;
  generatedAt: string;
  accountEmail?: string;
  services: ServiceHealthItem[];
  antigravity: AntigravityUsage;
  driveQuota: DriveQuota | null;
  flow: FlowStatus;
  priorityEmails: GmailMessageSummary[];
  todayEvents: CalendarEvent[];
  openTasks: TaskItem[];
  notebooks: NotebookItem[];
  recentDocs: DriveFile[];
}

export interface MorningBriefResult {
  mode: HubMode;
  language: 'en' | 'zh';
  generatedAt: string;
  headline: string;
  markdown: string;
  stats: {
    unreadEmails: number;
    todayEvents: number;
    openTasks: number;
    flowReady: boolean;
    gemini5hPercent: number | null;
    geminiWeeklyPercent: number | null;
    thirdParty5hPercent: number | null;
  };
}

export interface DeepResearchIngestResult {
  mode: HubMode;
  documentId: string;
  documentTitle: string;
  wordCount: number;
  notebookId: string;
  notebookTitle: string;
  source: NotebookSource;
  chromeNotebookUrl: string;
  steps: Array<{ label: string; status: 'done' | 'dry_run' | 'skipped'; detail: string }>;
  dryRun?: boolean;
}

export interface FlowDailyBridgeResult {
  mode: HubMode;
  checkedIn: boolean;
  flowStatus: FlowStatus;
  pack: FlowPromptPack;
  chromeFlowUrl: string;
  dryRun?: boolean;
}

export interface VaultPermissionReport {
  vaultDir: string;
  exists: boolean;
  dirMode: string | null;
  dirSecure: boolean;
  files: Array<{
    name: string;
    exists: boolean;
    mode: string | null;
    secure: boolean;
  }>;
}

export interface SetupStatus {
  mode: HubMode;
  preferredMode: HubModeOption;
  canUseLive: boolean;
  vault: VaultPermissionReport;
  clientSecret: {
    configured: boolean;
    projectId?: string;
    clientIdMasked?: string;
    type?: 'installed' | 'web';
    importedAt?: string;
  };
  oauth: {
    connected: boolean;
    email?: string;
    scopePreset: ScopePreset;
    scopes: string[];
    hasRefreshToken: boolean;
    expiresAt?: number;
    needsReauth: boolean;
    missingScopes: string[];
    reauthUrl?: string;
  };
  antigravity: AntigravityUsage;
  proxy: ProxyStatus;
  flow: {
    hotfolderPath: string;
    counts: { prompts: number; references: number; outputs: number };
    checkedInToday: boolean;
    streakDays: number;
  };
  links: {
    gcpCreateProject: string;
    gcpEnableApis: string;
    gcpOAuthConsent: string;
    gcpCredentials: string;
    antigravityRemote: string;
    googleFlow: string;
    notebookLm: string;
    geminiDeepResearch: string;
    apiEnablement: Array<{ id: string; label: string; url: string }>;
  };
  integrations: {
    mcpJson: string;
    cliQuickstart: string;
    orcaSkillPath: string;
  };
}
