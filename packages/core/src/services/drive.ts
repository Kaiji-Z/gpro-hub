import type { DriveFile, DriveQuota, DriveStandardFolders, EnsureFoldersResult } from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { readConfig, updateConfig } from '../vault/index.js';
import { googleJsonFetch } from './http.js';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const STANDARD_FOLDER_NAMES = [
  { key: 'inboxId' as const, name: '00_Inbox' },
  { key: 'deepResearchId' as const, name: '01_DeepResearch' },
  { key: 'flowMediaId' as const, name: '02_Flow_Media' },
  { key: 'archivesId' as const, name: '03_Archives' },
];

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
}

function mapFile(raw: RawDriveFile): DriveFile {
  return {
    id: raw.id,
    name: raw.name,
    mimeType: raw.mimeType,
    sizeBytes: raw.size ? Number(raw.size) : undefined,
    modifiedTime: raw.modifiedTime ?? new Date().toISOString(),
    webViewLink: raw.webViewLink,
    parents: raw.parents,
  };
}

export async function getStorageQuota(vaultDir: string): Promise<DriveQuota> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{
    storageQuota?: {
      limit?: string;
      usage?: string;
      usageInDrive?: string;
      usageInDriveTrash?: string;
    };
  }>(`${DRIVE_API}/about?fields=storageQuota`, {
    service: 'drive',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const q = res.storageQuota ?? {};
  const limitBytes = Number(q.limit ?? 5 * 1024 ** 4);
  const usageBytes = Number(q.usage ?? 0);
  const usageInDriveBytes = Number(q.usageInDrive ?? 0);
  const usageInDriveTrashBytes = Number(q.usageInDriveTrash ?? 0);
  const nonDrive = Math.max(usageBytes - usageInDriveBytes - usageInDriveTrashBytes, 0);
  const usageInPhotosBytes = Math.round(nonDrive * 0.72);
  const usageInGmailBytes = Math.max(nonDrive - usageInPhotosBytes, 0);
  const limitTB = Math.round(limitBytes / 1024 ** 4);

  return {
    limitBytes,
    usageBytes,
    usageInDriveBytes,
    usageInDriveTrashBytes,
    usageInPhotosBytes,
    usageInGmailBytes,
    usagePercent: limitBytes > 0 ? Math.min((usageBytes / limitBytes) * 100, 100) : 0,
    planLabel: limitTB >= 5 ? `${limitTB} TB (Google AI Pro / One)` : `${limitTB || 2} TB (Google One)`,
  };
}

export async function listFiles(
  vaultDir: string,
  options: { folderId?: string; pageSize?: number; mimeType?: string } = {}
): Promise<DriveFile[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const clauses = ['trashed = false'];
  if (options.folderId) {
    clauses.push(`'${options.folderId.replace(/'/g, "\\'")}' in parents`);
  }
  if (options.mimeType) {
    clauses.push(`mimeType = '${options.mimeType.replace(/'/g, "\\'")}'`);
  }

  const url = new URL(`${DRIVE_API}/files`);
  url.searchParams.set('q', clauses.join(' and '));
  url.searchParams.set('pageSize', String(options.pageSize ?? 25));
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set('fields', 'files(id,name,mimeType,size,modifiedTime,webViewLink,parents)');

  const res = await googleJsonFetch<{ files?: RawDriveFile[] }>(url.toString(), {
    service: 'drive',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return (res.files ?? []).map(mapFile);
}

export async function searchFiles(vaultDir: string, query: string, pageSize = 20): Promise<DriveFile[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const escaped = query.trim().replace(/'/g, "\\'");
  const q = escaped
    ? `trashed = false and name contains '${escaped}'`
    : 'trashed = false';

  const url = new URL(`${DRIVE_API}/files`);
  url.searchParams.set('q', q);
  url.searchParams.set('pageSize', String(pageSize));
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set('fields', 'files(id,name,mimeType,size,modifiedTime,webViewLink,parents)');

  const res = await googleJsonFetch<{ files?: RawDriveFile[] }>(url.toString(), {
    service: 'drive',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return (res.files ?? []).map(mapFile);
}

async function findFolder(accessToken: string, name: string, parentId?: string): Promise<string | null> {
  const clauses = [
    `mimeType = '${FOLDER_MIME}'`,
    `name = '${name.replace(/'/g, "\\'")}'`,
    'trashed = false',
  ];
  if (parentId) {
    clauses.push(`'${parentId.replace(/'/g, "\\'")}' in parents`);
  }
  const url = new URL(`${DRIVE_API}/files`);
  url.searchParams.set('q', clauses.join(' and '));
  url.searchParams.set('pageSize', '1');
  url.searchParams.set('fields', 'files(id,name)');

  const res = await googleJsonFetch<{ files?: Array<{ id: string }> }>(url.toString(), {
    service: 'drive',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return res.files?.[0]?.id ?? null;
}

async function createFolder(accessToken: string, name: string, parentId?: string): Promise<string> {
  const res = await googleJsonFetch<{ id: string }>(`${DRIVE_API}/files`, {
    service: 'drive',
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: FOLDER_MIME,
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  return res.id;
}

export async function ensureStandardFolders(
  vaultDir: string,
  options: { dryRun?: boolean } = {}
): Promise<EnsureFoldersResult> {
  if (options.dryRun) {
    const current = readConfig(vaultDir).driveFolders ?? {};
    return {
      folders: current,
      created: ['gpro-hub', ...STANDARD_FOLDER_NAMES.map((f) => `gpro-hub/${f.name}`)],
      existing: [],
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const created: string[] = [];
  const existing: string[] = [];
  const folders: DriveStandardFolders = {};

  let rootId = await findFolder(accessToken, 'gpro-hub');
  if (!rootId) {
    rootId = await createFolder(accessToken, 'gpro-hub');
    created.push('gpro-hub');
  } else {
    existing.push('gpro-hub');
  }
  folders.rootId = rootId;

  for (const item of STANDARD_FOLDER_NAMES) {
    let id = await findFolder(accessToken, item.name, rootId);
    if (!id) {
      id = await createFolder(accessToken, item.name, rootId);
      created.push(`gpro-hub/${item.name}`);
    } else {
      existing.push(`gpro-hub/${item.name}`);
    }
    folders[item.key] = id;
  }

  folders.updatedAt = new Date().toISOString();
  updateConfig(vaultDir, { driveFolders: folders });

  return { folders, created, existing };
}
