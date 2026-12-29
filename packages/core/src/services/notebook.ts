import type { NotebookItem, NotebookSource } from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { googleJsonFetch } from './http.js';

const NOTEBOOK_API = 'https://notebook.googleapis.com/v1alpha';
const PREVIEW_HINT =
  'Enable Gemini Notebook API (notebook.googleapis.com) in your Google Cloud project if your account has preview access, or click Open in NotebookLM Chrome (https://notebooklm.google.com/) as a zero-friction fallback.';

function extractId(name: string): string {
  const parts = name.split('/');
  return parts[parts.length - 1] || name;
}

function buildHeaders(accessToken: string, projectId: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  if (projectId) {
    headers['x-goog-user-project'] = projectId;
  }
  return headers;
}

const HINT_MAP: Record<number, string> = {
  403: PREVIEW_HINT,
  404: PREVIEW_HINT,
};

interface RawNotebook {
  name: string;
  title?: string;
  description?: string;
  sourceCount?: number;
  updateTime?: string;
  createTime?: string;
}

interface RawSource {
  name: string;
  title?: string;
  webUrl?: string;
  textContent?: string;
  status?: string;
  createTime?: string;
}

export async function listNotebooks(vaultDir: string): Promise<NotebookItem[]> {
  const { accessToken, projectId } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{ notebooks?: RawNotebook[] }>(
    `${NOTEBOOK_API}/notebooks`,
    {
      service: 'notebook',
      headers: buildHeaders(accessToken, projectId),
      hintOnStatus: HINT_MAP,
    }
  );

  return (res.notebooks ?? []).map((nb) => {
    const id = extractId(nb.name);
    return {
      id,
      name: nb.name,
      title: nb.title ?? 'Untitled Notebook',
      description: nb.description,
      sourceCount: nb.sourceCount ?? 0,
      updatedAt: nb.updateTime ?? nb.createTime ?? new Date().toISOString(),
      chromeUrl: `https://notebooklm.google.com/notebook/${encodeURIComponent(id)}`,
    };
  });
}

export async function createNotebook(
  vaultDir: string,
  options: { title: string; description?: string; dryRun?: boolean }
): Promise<NotebookItem> {
  if (options.dryRun) {
    const id = `dryrun-nb-${Date.now()}`;
    return {
      id,
      name: `notebooks/${id}`,
      title: options.title,
      description: options.description,
      sourceCount: 0,
      updatedAt: new Date().toISOString(),
      chromeUrl: 'https://notebooklm.google.com/',
    };
  }

  const { accessToken, projectId } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawNotebook>(`${NOTEBOOK_API}/notebooks`, {
    service: 'notebook',
    method: 'POST',
    headers: buildHeaders(accessToken, projectId),
    hintOnStatus: HINT_MAP,
    body: JSON.stringify({
      title: options.title,
      ...(options.description ? { description: options.description } : {}),
    }),
  });

  const id = extractId(raw.name);
  return {
    id,
    name: raw.name,
    title: raw.title ?? options.title,
    description: raw.description ?? options.description,
    sourceCount: 0,
    updatedAt: raw.updateTime ?? new Date().toISOString(),
    chromeUrl: `https://notebooklm.google.com/notebook/${encodeURIComponent(id)}`,
  };
}

export async function listSources(vaultDir: string, notebookId: string): Promise<NotebookSource[]> {
  const { accessToken, projectId } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{ sources?: RawSource[] }>(
    `${NOTEBOOK_API}/notebooks/${encodeURIComponent(notebookId)}/sources`,
    {
      service: 'notebook',
      headers: buildHeaders(accessToken, projectId),
      hintOnStatus: HINT_MAP,
    }
  );

  return (res.sources ?? []).map((src) => {
    const isYoutube = src.webUrl && /youtube\.com|youtu\.be/i.test(src.webUrl);
    return {
      id: extractId(src.name),
      notebookId,
      title: src.title ?? src.webUrl ?? 'Source',
      type: src.webUrl ? (isYoutube ? 'youtube' : 'url') : 'text',
      url: src.webUrl,
      preview: src.textContent?.slice(0, 180),
      status: src.status === 'PROCESSING' ? 'processing' : src.status === 'FAILED' ? 'failed' : 'ready',
      createdAt: src.createTime ?? new Date().toISOString(),
    };
  });
}

export async function addUrlSource(
  vaultDir: string,
  options: { notebookId: string; url: string; title?: string; dryRun?: boolean }
): Promise<NotebookSource> {
  const isYoutube = /youtube\.com|youtu\.be/i.test(options.url);
  if (options.dryRun) {
    return {
      id: `dryrun-src-${Date.now()}`,
      notebookId: options.notebookId,
      title: options.title ?? options.url,
      type: isYoutube ? 'youtube' : 'url',
      url: options.url,
      status: 'ready',
      createdAt: new Date().toISOString(),
    };
  }

  const { accessToken, projectId } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawSource>(
    `${NOTEBOOK_API}/notebooks/${encodeURIComponent(options.notebookId)}/sources`,
    {
      service: 'notebook',
      method: 'POST',
      headers: buildHeaders(accessToken, projectId),
      hintOnStatus: HINT_MAP,
      body: JSON.stringify({
        webUrl: options.url,
        ...(options.title ? { title: options.title } : {}),
      }),
    }
  );

  return {
    id: extractId(raw.name),
    notebookId: options.notebookId,
    title: raw.title ?? options.title ?? options.url,
    type: isYoutube ? 'youtube' : 'url',
    url: options.url,
    status: 'ready',
    createdAt: raw.createTime ?? new Date().toISOString(),
  };
}

export async function addTextSource(
  vaultDir: string,
  options: { notebookId: string; title: string; content: string; dryRun?: boolean }
): Promise<NotebookSource> {
  if (options.dryRun) {
    return {
      id: `dryrun-src-${Date.now()}`,
      notebookId: options.notebookId,
      title: options.title,
      type: 'text',
      preview: options.content.slice(0, 180),
      status: 'ready',
      createdAt: new Date().toISOString(),
    };
  }

  const { accessToken, projectId } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawSource>(
    `${NOTEBOOK_API}/notebooks/${encodeURIComponent(options.notebookId)}/sources`,
    {
      service: 'notebook',
      method: 'POST',
      headers: buildHeaders(accessToken, projectId),
      hintOnStatus: HINT_MAP,
      body: JSON.stringify({
        title: options.title,
        textContent: options.content,
      }),
    }
  );

  return {
    id: extractId(raw.name),
    notebookId: options.notebookId,
    title: raw.title ?? options.title,
    type: 'text',
    preview: options.content.slice(0, 180),
    status: 'ready',
    createdAt: raw.createTime ?? new Date().toISOString(),
  };
}
