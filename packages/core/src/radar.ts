import { recommendAntigravityTier } from './services/antigravity.js';
import type {
  AntigravityUsage,
  CalendarEvent,
  DriveFile,
  DriveQuota,
  FlowStatus,
  GmailMessageSummary,
  HubMode,
  NotebookItem,
  ProRadarReport,
  ServiceHealthItem,
  TaskItem,
} from './types.js';

export interface RadarDependencies {
  mode: HubMode;
  accountEmail?: string;
  oauthConfigured: boolean;
  getAntigravity: () => Promise<AntigravityUsage>;
  getDriveQuota: () => Promise<DriveQuota>;
  getRecentDocs: () => Promise<DriveFile[]>;
  getFlow: () => Promise<FlowStatus>;
  getGmail: () => Promise<GmailMessageSummary[]>;
  getEvents: () => Promise<CalendarEvent[]>;
  getTasks: () => Promise<TaskItem[]>;
  getNotebooks: () => Promise<NotebookItem[]>;
}

async function timed<T>(
  fn: () => Promise<T>
): Promise<{ ok: true; value: T; latencyMs: number } | { ok: false; error: string; hint?: string; latencyMs: number }> {
  const start = Date.now();
  try {
    const value = await fn();
    return { ok: true, value, latencyMs: Date.now() - start };
  } catch (err) {
    const e = err as Error & { hint?: string };
    return { ok: false, error: e.message || 'Unknown error', hint: e.hint, latencyMs: Date.now() - start };
  }
}

export async function aggregateProRadar(deps: RadarDependencies): Promise<ProRadarReport> {
  const [agy, quota, docs, flow, gmail, events, tasks, notebooks] = await Promise.all([
    timed(deps.getAntigravity),
    timed(deps.getDriveQuota),
    timed(deps.getRecentDocs),
    timed(deps.getFlow),
    timed(deps.getGmail),
    timed(deps.getEvents),
    timed(deps.getTasks),
    timed(deps.getNotebooks),
  ]);

  const isDemo = deps.mode === 'demo';
  const okStatus: ServiceHealthItem['status'] = isDemo ? 'demo' : 'connected';
  const services: ServiceHealthItem[] = [];

  services.push({
    id: 'oauth',
    name: 'Google OAuth',
    status: isDemo ? 'demo' : deps.oauthConfigured ? 'connected' : 'unconfigured',
    detail: isDemo
      ? 'Interactive Demo Mode active'
      : deps.oauthConfigured
        ? deps.accountEmail ?? 'Loopback tokens stored (0600)'
        : 'Import client_secret.json to connect live Google services',
  });

  services.push({
    id: 'gmail',
    name: 'Gmail (Draft-First)',
    status: gmail.ok ? okStatus : deps.oauthConfigured ? 'error' : 'unconfigured',
    latencyMs: gmail.latencyMs,
    detail: gmail.ok ? `${gmail.value.filter((m) => m.unread).length} unread · ${gmail.value.length} fetched` : gmail.error,
    actionHint: !gmail.ok ? gmail.hint : undefined,
  });

  services.push({
    id: 'calendar',
    name: 'Calendar',
    status: events.ok ? okStatus : deps.oauthConfigured ? 'error' : 'unconfigured',
    latencyMs: events.latencyMs,
    detail: events.ok ? `${events.value.length} upcoming events` : events.error,
    actionHint: !events.ok ? events.hint : undefined,
  });

  services.push({
    id: 'drive',
    name: 'Drive (5TB)',
    status: quota.ok ? okStatus : deps.oauthConfigured ? 'error' : 'unconfigured',
    latencyMs: quota.latencyMs,
    detail: quota.ok ? `${quota.value.usagePercent.toFixed(1)}% of ${quota.value.planLabel}` : quota.error,
    actionHint: !quota.ok ? quota.hint : undefined,
  });

  services.push({
    id: 'docs',
    name: 'Docs Bridge',
    status: docs.ok ? okStatus : deps.oauthConfigured ? 'error' : 'unconfigured',
    latencyMs: docs.latencyMs,
    detail: docs.ok ? `${docs.value.length} recent research docs` : docs.error,
    actionHint: !docs.ok ? docs.hint : undefined,
  });

  const openTasks = tasks.ok ? tasks.value.filter((t) => !t.completed) : [];
  services.push({
    id: 'tasks',
    name: 'Tasks',
    status: tasks.ok ? okStatus : deps.oauthConfigured ? 'error' : 'unconfigured',
    latencyMs: tasks.latencyMs,
    detail: tasks.ok ? `${openTasks.length} open tasks` : tasks.error,
    actionHint: !tasks.ok ? tasks.hint : undefined,
  });

  services.push({
    id: 'notebook',
    name: 'Gemini Notebook',
    status: notebooks.ok ? okStatus : deps.oauthConfigured ? 'warning' : 'unconfigured',
    latencyMs: notebooks.latencyMs,
    detail: notebooks.ok ? `${notebooks.value.length} notebooks` : notebooks.error,
    actionHint: !notebooks.ok
      ? notebooks.hint ?? 'Check that notebook.googleapis.com is enabled in your GCP project, or open Gemini Notebook in Chrome.'
      : undefined,
  });

  const agyData: AntigravityUsage = agy.ok
    ? agy.value
    : {
        available: false,
        source: 'unavailable',
        probedAt: new Date().toISOString(),
        reason: 'probe_failed',
        errorMessage: agy.error,
        buckets: [],
      };
  const rec = recommendAntigravityTier(agyData);
  services.push({
    id: 'antigravity',
    name: 'Antigravity CLI',
    status: agyData.available ? (agyData.source === 'demo' ? 'demo' : 'connected') : 'warning',
    latencyMs: agy.latencyMs,
    detail: agyData.available
      ? `${agyData.buckets.find((b) => b.id === 'gemini-5h')?.remainingPercent ?? '—'}% Gemini 5h · ${rec.suggestedModel}`
      : agyData.errorMessage ?? 'agy CLI not detected',
  });

  const flowData: FlowStatus = flow.ok
    ? flow.value
    : {
        today: new Date().toISOString().slice(0, 10),
        dailyCreditsQuota: 50,
        checkedInToday: false,
        creditsAvailableToday: 50,
        streakDays: 0,
        totalCheckins: 0,
        hotfolderPath: '~/.gpro-hub/flow-hotfolder',
        counts: { prompts: 0, references: 0, outputs: 0 },
        recentPacks: [],
        recentCheckins: [],
        chromeUrl: 'https://labs.google/fx/tools/flow',
      };
  services.push({
    id: 'flow',
    name: 'Flow Hotfolder',
    status: isDemo ? 'demo' : 'connected',
    latencyMs: flow.latencyMs,
    detail: flowData.checkedInToday
      ? `Checked in · ${flowData.streakDays}d streak`
      : `50 credits ready today · ${flowData.counts.prompts} prompt packs`,
  });

  return {
    mode: deps.mode,
    generatedAt: new Date().toISOString(),
    accountEmail: deps.accountEmail,
    services,
    antigravity: agyData,
    driveQuota: quota.ok ? quota.value : null,
    flow: flowData,
    priorityEmails: gmail.ok ? gmail.value.slice(0, 6) : [],
    todayEvents: events.ok ? events.value.slice(0, 6) : [],
    openTasks: openTasks.slice(0, 8),
    notebooks: notebooks.ok ? notebooks.value.slice(0, 6) : [],
    recentDocs: docs.ok ? docs.value.slice(0, 6) : [],
  };
}
