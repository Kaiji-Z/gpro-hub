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

export type ProxySource = 'config' | 'env' | 'macos-system' | 'none';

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

export interface JulesCredentials {
  apiKey: string;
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

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
  bodyHtml?: string;
}

export interface GmailDraftInput {
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
  dryRun?: boolean;
}

export interface GmailDraftResult {
  id: string;
  threadId?: string;
  to: string;
  subject: string;
  body: string;
  status: 'draft_created' | 'dry_run';
  safetyNote: string;
  createdAt: string;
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
  status?: string;
}

export interface CreateCalendarEventInput {
  summary: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
  attendees?: string[];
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

export interface EnsureFoldersResult {
  folders: DriveStandardFolders;
  created: string[];
  existing: string[];
  dryRun?: boolean;
}

export interface GoogleDocContent {
  documentId: string;
  title: string;
  markdown: string;
  wordCount: number;
  revisionId?: string;
  webViewLink?: string;
  modifiedTime?: string;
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
  organization?: string;
  title?: string;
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

export interface JulesSource {
  name: string;
  id: string;
  owner: string;
  repo: string;
  defaultBranch: string;
  url?: string;
}

export interface JulesSession {
  id: string;
  name: string;
  title: string;
  prompt: string;
  source: string;
  branch: string;
  state: 'QUEUED' | 'PLANNING' | 'IN_PROGRESS' | 'AWAITING_USER_FEEDBACK' | 'COMPLETED' | 'FAILED';
  prUrl?: string;
  prNumber?: number;
  summary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateJulesSessionInput {
  source: string;
  prompt: string;
  title?: string;
  branch?: string;
  dryRun?: boolean;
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

export interface ServiceHealthItem {
  id:
    | 'oauth'
    | 'gmail'
    | 'calendar'
    | 'drive'
    | 'docs'
    | 'tasks'
    | 'notebook'
    | 'jules'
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
  julesSessions: JulesSession[];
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
    activeJulesSessions: number;
    flowReady: boolean;
    gemini5hPercent: number | null;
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

export interface JulesDelegationResult {
  mode: HubMode;
  session: JulesSession;
  followupTask?: TaskItem;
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
  };
  jules: {
    configured: boolean;
    apiKeyMasked?: string;
    updatedAt?: string;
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
    julesSettings: string;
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
