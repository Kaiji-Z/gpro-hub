import type { NotebookItem, NotebookSource } from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { googleJsonFetch } from './http.js';

export const NOTEBOOK_API = 'https://notebook.googleapis.com/v1';

const PREVIEW_HINT =
  'Enable Gemini Notebook API (notebook.googleapis.com) in your Google Cloud project if your account has access, or click Open in NotebookLM Chrome (https://notebooklm.google.com/) as a zero-friction fallback.';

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

export interface RawNotebook {
  name?: string;
  id?: string;
  title?: string;
  displayName?: string;
  description?: string;
  sourceCount?: number;
  updateTime?: string;
  createTime?: string;
}

export interface RawSource {
  name?: string;
  id?: string;
  title?: string;
  displayName?: string;
  webUrl?: string;
  uri?: string;
  url?: string;
  textContent?: string;
  status?: string;
  createTime?: string;
}

function mapNotebook(nb: RawNotebook): NotebookItem {
  const rawName = nb.name ?? (nb.id ? `notebooks/${nb.id}` : 'notebooks/unknown');
  const id = nb.id ?? extractId(rawName);
  return {
    id,
    name: rawName,
    title: nb.title ?? nb.displayName ?? 'Untitled Notebook',
    description: nb.description,
    sourceCount: nb.sourceCount ?? 0,
    updatedAt: nb.updateTime ?? nb.createTime ?? new Date().toISOString(),
    chromeUrl: `https://notebooklm.google.com/notebook/${encodeURIComponent(id)}`,
  };
}

function mapSource(src: RawSource, notebookId: string): NotebookSource {
  const rawName = src.name ?? (src.id ? `notebooks/${notebookId}/sources/${src.id}` : `sources/unknown`);
  const webUrl = src.webUrl ?? src.uri ?? src.url;
  const isYoutube = Boolean(webUrl && /youtube\.com|youtu\.be/i.test(webUrl));
  return {
    id: src.id ?? extractId(rawName),
    notebookId,
    title: src.title ?? src.displayName ?? webUrl ?? 'Source',
    type: webUrl ? (isYoutube ? 'youtube' : 'url') : 'text',
    url: webUrl,
    preview: src.textContent?.slice(0, 180),
    status: src.status === 'PROCESSING' ? 'processing' : src.status === 'FAILED' ? 'failed' : 'ready',
    createdAt: src.createTime ?? new Date().toISOString(),
  };
}

export function parseNotebookListResponse(res: {
  notebooks?: RawNotebook[];
  items?: RawNotebook[];
}): NotebookItem[] {
  const list = Array.isArray(res.notebooks)
    ? res.notebooks
    : Array.isArray(res.items)
      ? res.items
      : [];
  return list.map(mapNotebook);
}

export function parseNotebookSourcesResponse(
  res: { sources?: RawSource[]; items?: RawSource[] },
  notebookId: string
): NotebookSource[] {
  const list = Array.isArray(res.sources)
    ? res.sources
    : Array.isArray(res.items)
      ? res.items
      : [];
  return list.map((src) => mapSource(src, notebookId));
}

export async function listNotebooks(vaultDir: string): Promise<NotebookItem[]> {
  const { accessToken, projectId } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{ notebooks?: RawNotebook[]; items?: RawNotebook[] }>(
    `${NOTEBOOK_API}/notebooks`,
    {
      service: 'notebook',
      headers: buildHeaders(accessToken, projectId),
      hintOnStatus: HINT_MAP,
    }
  );
  return parseNotebookListResponse(res);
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

  const mapped = mapNotebook(raw);
  return {
    ...mapped,
    title: raw.title ?? raw.displayName ?? options.title,
    description: raw.description ?? options.description,
  };
}

export async function listSources(vaultDir: string, notebookId: string): Promise<NotebookSource[]> {
  const { accessToken, projectId } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{ sources?: RawSource[]; items?: RawSource[] }>(
    `${NOTEBOOK_API}/notebooks/${encodeURIComponent(notebookId)}/sources`,
    {
      service: 'notebook',
      headers: buildHeaders(accessToken, projectId),
      hintOnStatus: HINT_MAP,
    }
  );
  return parseNotebookSourcesResponse(res, notebookId);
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

  const mapped = mapSource(raw, options.notebookId);
  return {
    ...mapped,
    title: raw.title ?? raw.displayName ?? options.title ?? options.url,
    type: isYoutube ? 'youtube' : 'url',
    url: options.url,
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

  const mapped = mapSource(raw, options.notebookId);
  return {
    ...mapped,
    title: raw.title ?? raw.displayName ?? options.title,
    type: 'text',
    preview: options.content.slice(0, 180),
  };
}
