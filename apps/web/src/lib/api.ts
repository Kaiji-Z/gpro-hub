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
  folderLabel?: string;
}

export interface FlowPromptPack {
  id: string;
  title: string;
  filePath: string;
  scenePrompt: string;
  style: string;
  aspectRatio: string;
  model: string;
  content: string;
  createdAt: string;
}

export interface FlowStatus {
  today: string;
  dailyCreditsQuota: number;
  checkedInToday: boolean;
  creditsAvailableToday: number;
  streakDays: number;
  totalCheckins: number;
  hotfolderPath: string;
  counts: { prompts: number; references: number; outputs: number };
  recentPacks: FlowPromptPack[];
  chromeUrl: string;
}

export interface GmailSummary {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  date: string;
  unread: boolean;
}

export interface GmailDetail extends GmailSummary {
  bodyText: string;
}

export interface CalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  meetLink?: string;
  status?: string;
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

export interface AgentSurfaceItem {
  id: string;
  domain: string;
  capabilityEn: string;
  capabilityZh: string;
  cliCommand: string;
  mcpTool: string;
  humanStepEn: string | null;
  humanStepZh: string | null;
  status: 'connected' | 'demo' | 'limited' | 'needs_reauth' | 'warning' | 'unconfigured' | 'error';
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
  mode: 'demo' | 'live';
  generatedAt: string;
  totalCapabilities: number;
  items: AgentSurfaceItem[];
  usWebBenefits: UsWebBenefit[];
  needsReauth: boolean;
  missingScopes: string[];
}

export interface TaskItem {
  id: string;
  taskListId: string;
  title: string;
  notes?: string;
  due?: string;
  completed: boolean;
}

export interface NotebookItem {
  id: string;
  title: string;
  description?: string;
  sourceCount: number;
  updatedAt: string;
  chromeUrl: string;
}

export interface NotebookSource {
  id: string;
  notebookId: string;
  title: string;
  type: 'url' | 'youtube' | 'text' | 'drive_doc';
  url?: string;
  preview?: string;
  status: string;
  createdAt: string;
}

export interface AntigravityRecommendation {
  tier: 'heavy' | 'balanced' | 'conserve' | 'use_3p' | 'unavailable';
  suggestedModel: string;
  headlineZh: string;
  headlineEn: string;
  detailZh: string;
  detailEn: string;
}

export interface AntigravityQuotaPlan {
  mode: 'demo' | 'live';
  generatedAt: string;
  language: 'en' | 'zh';
  usage: AntigravityUsage;
  recommendation: AntigravityRecommendation;
  remoteAgentsUrl: string;
  summary: string;
}

export interface ServiceHealthItem {
  id: string;
  name: string;
  status: 'connected' | 'demo' | 'warning' | 'unconfigured' | 'error';
  latencyMs?: number;
  detail: string;
  actionHint?: string;
}

export interface ProRadarReport {
  mode: 'demo' | 'live';
  generatedAt: string;
  accountEmail?: string;
  services: ServiceHealthItem[];
  antigravity: AntigravityUsage;
  driveQuota: DriveQuota | null;
  flow: FlowStatus;
  priorityEmails: GmailSummary[];
  todayEvents: CalendarEvent[];
  openTasks: TaskItem[];
  notebooks: NotebookItem[];
  recentDocs: DriveFile[];
}

export interface SetupStatus {
  mode: 'demo' | 'live';
  preferredMode: 'auto' | 'demo' | 'live';
  canUseLive: boolean;
  vault: {
    vaultDir: string;
    exists: boolean;
    dirMode: string | null;
    dirSecure: boolean;
    files: Array<{ name: string; exists: boolean; mode: string | null; secure: boolean }>;
  };
  clientSecret: {
    configured: boolean;
    projectId?: string;
    clientIdMasked?: string;
    type?: string;
    importedAt?: string;
  };
  oauth: {
    connected: boolean;
    email?: string;
    scopePreset: 'core' | 'workspace' | 'notebook' | 'all';
    scopes: string[];
    hasRefreshToken: boolean;
    needsReauth: boolean;
    missingScopes: string[];
    reauthUrl?: string;
  };
  antigravity: AntigravityUsage;
  proxy?: {
    active: boolean;
    url: string | null;
    source: 'config' | 'env' | 'macos-system' | 'windows-system' | 'none';
    noProxy: string;
  };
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

export class ApiClient {
  constructor(private baseUrl: string) {}

  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) {
      const msg = json?.error?.message || `HTTP ${res.status}`;
      const hint = json?.error?.hint;
      throw new Error(hint ? `${msg} — ${hint}` : msg);
    }
    return json as T;
  }

  getRadar() {
    return this.request<ProRadarReport>('/api/radar');
  }
  getAgentSurface() {
    return this.request<AgentSurfaceReport>('/api/surface');
  }
  getAntigravityModels() {
    return this.request<{ models: AntigravityModelInfo[] }>('/api/antigravity/models');
  }
  getAntigravityRemoteStatus() {
    return this.request<AntigravityRemoteStatus>('/api/antigravity/remote-status');
  }
  setMode(mode: 'auto' | 'demo' | 'live', persist = false) {
    return this.request<{ mode: 'demo' | 'live'; canUseLive: boolean }>('/api/mode', {
      method: 'POST',
      body: JSON.stringify({ mode, persist }),
    });
  }
  getSetupStatus() {
    return this.request<SetupStatus>('/api/setup/status');
  }
  importClientSecret(json: string) {
    return this.request<{ configured: boolean; projectId?: string; clientIdMasked?: string }>(
      '/api/setup/client-secret',
      { method: 'POST', body: JSON.stringify({ json }) }
    );
  }
  importClientSecretFromDownloads(keepSource = false) {
    return this.request<{
      ok: true;
      projectId: string;
      clientIdMasked?: string;
      importedAt: string;
      removedSource: boolean;
      sourceFileName: string;
    }>('/api/setup/import-downloads', {
      method: 'POST',
      body: JSON.stringify({ keepSource }),
    });
  }
  startOAuth(preset: 'core' | 'workspace' | 'notebook' | 'all') {
    return this.request<{ authUrl: string; redirectUri: string }>('/api/setup/oauth/start', {
      method: 'POST',
      body: JSON.stringify({ preset }),
    });
  }
  disconnectOAuth() {
    return this.request<{ disconnected: boolean }>('/api/setup/oauth/disconnect', { method: 'POST' });
  }

  getGmailMessages(q = 'in:inbox') {
    return this.request<{ messages: GmailSummary[] }>(`/api/gmail/messages?q=${encodeURIComponent(q)}`);
  }
  getGmailMessage(id: string) {
    return this.request<GmailDetail>(`/api/gmail/messages/${encodeURIComponent(id)}`);
  }
  createGmailDraft(payload: { to: string; subject: string; body: string; threadId?: string }) {
    return this.request<{ id: string; status: string; safetyNote: string }>('/api/gmail/drafts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getCalendarEvents() {
    return this.request<{ events: CalendarEvent[] }>('/api/calendar/events');
  }
  createCalendarEvent(payload: { summary: string; start: string; end: string; description?: string; location?: string }) {
    return this.request<CalendarEvent>('/api/calendar/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getDriveQuota() {
    return this.request<DriveQuota>('/api/drive/quota');
  }
  getDriveFiles(q?: string) {
    const query = q ? `?q=${encodeURIComponent(q)}` : '';
    return this.request<{ files: DriveFile[]; folders: Record<string, string> }>(`/api/drive/files${query}`);
  }
  initDriveFolders() {
    return this.request<{ created: string[]; existing: string[]; folders: Record<string, string> }>(
      '/api/drive/init-folders',
      { method: 'POST', body: '{}' }
    );
  }
  readDoc(id: string) {
    return this.request<{ documentId: string; title: string; markdown: string; wordCount: number; webViewLink?: string }>(
      `/api/docs/${encodeURIComponent(id)}`
    );
  }

  getTasks() {
    return this.request<{ tasks: TaskItem[] }>('/api/tasks');
  }
  createTask(payload: { title: string; notes?: string; due?: string }) {
    return this.request<TaskItem>('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
  }
  toggleTask(id: string, completed: boolean, taskListId?: string) {
    return this.request<TaskItem>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed, taskListId }),
    });
  }

  getNotebooks() {
    return this.request<{ notebooks: NotebookItem[] }>('/api/notebooks');
  }
  createNotebook(title: string, description?: string) {
    return this.request<NotebookItem>('/api/notebooks', {
      method: 'POST',
      body: JSON.stringify({ title, description }),
    });
  }
  getNotebookSources(id: string) {
    return this.request<{ sources: NotebookSource[] }>(`/api/notebooks/${encodeURIComponent(id)}/sources`);
  }
  addNotebookUrl(id: string, url: string, title?: string) {
    return this.request<NotebookSource>(`/api/notebooks/${encodeURIComponent(id)}/sources/url`, {
      method: 'POST',
      body: JSON.stringify({ url, title }),
    });
  }
  addNotebookText(id: string, title: string, content: string) {
    return this.request<NotebookSource>(`/api/notebooks/${encodeURIComponent(id)}/sources/text`, {
      method: 'POST',
      body: JSON.stringify({ title, content }),
    });
  }

  checkinFlow(note?: string) {
    return this.request<FlowStatus>('/api/flow/checkin', {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  morningBrief(language: 'en' | 'zh') {
    return this.request<{ headline: string; markdown: string; generatedAt: string; stats: Record<string, unknown> }>(
      '/api/scenarios/morning-brief',
      { method: 'POST', body: JSON.stringify({ language }) }
    );
  }
  ingestDeepResearch(payload: { documentId: string; notebookId?: string; newNotebookTitle?: string }) {
    return this.request<{
      documentTitle: string;
      notebookTitle: string;
      chromeNotebookUrl: string;
      steps: Array<{ label: string; status: string; detail: string }>;
    }>('/api/scenarios/deep-research-to-notebook', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  flowDailyBridge(payload: { title: string; scenePrompt: string; style?: string; aspectRatio?: string; checkin?: boolean }) {
    return this.request<{
      checkedIn: boolean;
      chromeFlowUrl: string;
      pack: FlowPromptPack;
      flowStatus: FlowStatus;
    }>('/api/scenarios/flow-daily-bridge', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  antigravityPlan(language: 'en' | 'zh') {
    return this.request<AntigravityQuotaPlan>('/api/scenarios/antigravity-plan', {
      method: 'POST',
      body: JSON.stringify({ language }),
    });
  }
}

export function formatBytes(bytes: number): string {
  const tb = 1024 ** 4;
  const gb = 1024 ** 3;
  const mb = 1024 ** 2;
  if (bytes >= tb) return `${(bytes / tb).toFixed(2)} TB`;
  if (bytes >= gb) return `${(bytes / gb).toFixed(1)} GB`;
  return `${(bytes / mb).toFixed(0)} MB`;
}

export function formatCountdown(iso?: string | null): string {
  if (!iso) return 'Full';
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return 'Resetting';
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${mins % 60}m`;
  return `${mins}m`;
}
