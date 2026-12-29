import type { CreateJulesSessionInput, JulesSession, JulesSource } from '../types.js';
import { readJulesCredentials } from '../vault/index.js';
import { GoogleApiError, googleJsonFetch } from './http.js';

const JULES_API = 'https://jules.googleapis.com/v1alpha';

function getApiKey(vaultDir: string): string {
  const creds = readJulesCredentials(vaultDir);
  if (!creds?.apiKey) {
    throw new GoogleApiError({
      service: 'jules',
      status: 401,
      code: 'MISSING_API_KEY',
      message: 'Jules API key is not configured.',
      hint: 'Generate an API key at https://jules.google.com/settings#api and save it in the Setup Wizard.',
    });
  }
  return creds.apiKey;
}

interface RawJulesSource {
  name: string;
  id?: string;
  githubRepo?: {
    owner?: string;
    repo?: string;
    defaultBranch?: { displayName?: string };
  };
}

interface RawJulesSession {
  name: string;
  id?: string;
  title?: string;
  prompt?: string;
  state?: JulesSession['state'];
  sourceContext?: {
    source?: string;
    githubRepoContext?: { startingBranch?: string };
  };
  outputs?: Array<{
    pullRequest?: { url?: string; title?: string; description?: string };
  }>;
  createTime?: string;
  updateTime?: string;
}

function mapSession(raw: RawJulesSession): JulesSession {
  const id = raw.id ?? raw.name.split('/').pop() ?? raw.name;
  const prUrl = raw.outputs?.find((o) => o.pullRequest?.url)?.pullRequest?.url;
  const prNumberMatch = prUrl?.match(/\/pull\/(\d+)/);
  return {
    id,
    name: raw.name,
    title: raw.title ?? (raw.prompt ? raw.prompt.slice(0, 64) : 'Jules Session'),
    prompt: raw.prompt ?? '',
    source: raw.sourceContext?.source ?? '',
    branch: raw.sourceContext?.githubRepoContext?.startingBranch ?? 'main',
    state: raw.state ?? 'QUEUED',
    prUrl,
    prNumber: prNumberMatch ? Number(prNumberMatch[1]) : undefined,
    summary: raw.outputs?.find((o) => o.pullRequest?.title)?.pullRequest?.title,
    createdAt: raw.createTime ?? new Date().toISOString(),
    updatedAt: raw.updateTime ?? new Date().toISOString(),
  };
}

export async function listSources(vaultDir: string): Promise<JulesSource[]> {
  const apiKey = getApiKey(vaultDir);
  const res = await googleJsonFetch<{ sources?: RawJulesSource[] }>(`${JULES_API}/sources`, {
    service: 'jules',
    headers: { 'X-Goog-Api-Key': apiKey },
    hintOnStatus: {
      401: 'Verify your Jules API key at https://jules.google.com/settings#api.',
      403: 'Confirm the Jules API key is active and linked to your GitHub app installation.',
    },
  });

  return (res.sources ?? []).map((src) => {
    const owner = src.githubRepo?.owner ?? 'unknown';
    const repo = src.githubRepo?.repo ?? src.name.split('/').pop() ?? 'repo';
    return {
      name: src.name,
      id: src.id ?? src.name.split('/').pop() ?? src.name,
      owner,
      repo,
      defaultBranch: src.githubRepo?.defaultBranch?.displayName ?? 'main',
      url: owner !== 'unknown' ? `https://github.com/${owner}/${repo}` : undefined,
    };
  });
}

export async function listSessions(vaultDir: string): Promise<JulesSession[]> {
  const apiKey = getApiKey(vaultDir);
  const res = await googleJsonFetch<{ sessions?: RawJulesSession[] }>(`${JULES_API}/sessions`, {
    service: 'jules',
    headers: { 'X-Goog-Api-Key': apiKey },
  });
  return (res.sessions ?? []).map(mapSession);
}

export async function getSession(vaultDir: string, sessionId: string): Promise<JulesSession> {
  const apiKey = getApiKey(vaultDir);
  const raw = await googleJsonFetch<RawJulesSession>(
    `${JULES_API}/sessions/${encodeURIComponent(sessionId)}`,
    {
      service: 'jules',
      headers: { 'X-Goog-Api-Key': apiKey },
    }
  );
  return mapSession(raw);
}

export async function createSession(
  vaultDir: string,
  input: CreateJulesSessionInput
): Promise<JulesSession> {
  const title = input.title?.trim() || input.prompt.slice(0, 64);
  const branch = input.branch?.trim() || 'main';

  if (input.dryRun) {
    const id = `dryrun-jules-${Date.now()}`;
    return {
      id,
      name: `sessions/${id}`,
      title,
      prompt: input.prompt,
      source: input.source,
      branch,
      state: 'QUEUED',
      summary: 'Dry-run preview: no remote Jules session created.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  const apiKey = getApiKey(vaultDir);
  const raw = await googleJsonFetch<RawJulesSession>(`${JULES_API}/sessions`, {
    service: 'jules',
    method: 'POST',
    headers: {
      'X-Goog-Api-Key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title,
      prompt: input.prompt,
      sourceContext: {
        source: input.source,
        githubRepoContext: { startingBranch: branch },
      },
    }),
  });

  return mapSession(raw);
}
