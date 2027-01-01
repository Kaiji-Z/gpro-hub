import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type {
  DriveFile,
  DriveMkdirInput,
  DriveMoveInput,
  DriveMoveResult,
  DriveQuota,
  DriveReadInput,
  DriveReadResult,
  DriveShareInput,
  DriveShareResult,
  DriveStandardFolders,
  DriveUploadInput,
  DriveUploadResult,
  EnsureFoldersResult,
} from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { readConfig, updateConfig } from '../vault/index.js';
import { NeedsReauthError, googleBytesFetch, googleJsonFetch, googleTextFetch } from './http.js';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive'];
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DOC_MIME = 'application/vnd.google-apps.document';
const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
const SLIDE_MIME = 'application/vnd.google-apps.presentation';
const MAX_TEXT_CHARS = 200_000;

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

function isTextMime(mimeType: string): boolean {
  return (
    mimeType.startsWith('text/') ||
    mimeType === 'application/json' ||
    mimeType === 'application/xml' ||
    mimeType === 'application/javascript' ||
    mimeType === 'application/x-yaml'
  );
}

function escapePdfLiteral(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\') {
      const next = raw[++i];
      if (next === undefined) break;
      if (next === 'n') out += '\n';
      else if (next === 'r') out += '\r';
      else if (next === 't') out += '\t';
      else if (next === 'b') out += '\b';
      else if (next === 'f') out += '\f';
      else if (next === '(' || next === ')' || next === '\\') out += next;
      else if (/[0-7]/.test(next)) {
        let oct = next;
        for (let j = 0; j < 2 && /[0-7]/.test(raw[i + 1] ?? ''); j++) oct += raw[++i];
        out += String.fromCharCode(parseInt(oct, 8));
      } else if (next === '\n' || next === '\r') {
        if (next === '\r' && raw[i + 1] === '\n') i++;
      } else {
        out += next;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Best-effort PDF text extraction for simple FlateDecode/plain content streams.
 * Complex CID/embedded font encodings may yield incomplete or approximate text.
 */
export function extractPdfText(data: Buffer): string {
  const latin = data.toString('latin1');
  const chunks: string[] = [];
  const streamRe = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(latin)) !== null) {
    const start = match.index + match[0].length;
    const end = latin.indexOf('endstream', start);
    if (end === -1) break;
    const rawSlice = data.subarray(start, end);
    const headerContext = latin.slice(Math.max(0, match.index - 400), match.index);
    let content = rawSlice.toString('latin1');
    if (headerContext.includes('/FlateDecode')) {
      try {
        const inflated = zlib.inflateSync(rawSlice);
        content = inflated.toString('latin1');
      } catch {
        try {
          content = zlib.inflateRawSync(rawSlice).toString('latin1');
        } catch {
          continue;
        }
      }
    }
    // Literal strings in content streams: (text) Tj / [(...)] TJ
    const literalRe = /\(((?:\\.|[^\\()])*)\)/g;
    let lit: RegExpExecArray | null;
    while ((lit = literalRe.exec(content)) !== null) {
      const text = escapePdfLiteral(lit[1]);
      if (text.trim()) chunks.push(text);
    }
    // UTF-16BE hex strings: <FEFF...>
    const hexRe = /<([0-9A-Fa-f]{4,})>/g;
    let hex: RegExpExecArray | null;
    while ((hex = hexRe.exec(content)) !== null) {
      const raw = hex[1];
      if (raw.length % 4 !== 0) continue;
      let decoded = '';
      for (let i = 0; i < raw.length; i += 4) {
        const code = parseInt(raw.slice(i, i + 4), 16);
        if (code >= 32 || code === 10 || code === 13) decoded += String.fromCharCode(code);
      }
      if (decoded.trim() && !/^[\x00-\x08\x0e-\x1f]+$/.test(decoded)) chunks.push(decoded);
    }
    streamRe.lastIndex = end + 'endstream'.length;
  }
  return chunks.join(' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

function truncateText(text: string): { text: string; truncated: boolean } {
  if (text.length <= MAX_TEXT_CHARS) return { text, truncated: false };
  return { text: text.slice(0, MAX_TEXT_CHARS), truncated: true };
}

export async function readDriveFile(vaultDir: string, input: DriveReadInput): Promise<DriveReadResult> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const meta = await googleJsonFetch<RawDriveFile>(
    `${DRIVE_API}/files/${encodeURIComponent(input.fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`,
    {
      service: 'drive',
      vaultDir,
      requiredScopes: DRIVE_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const nativeExport: Record<string, { mime: string; fallback?: string }> = {
    [DOC_MIME]: { mime: 'text/markdown', fallback: 'text/plain' },
    [SHEET_MIME]: { mime: 'text/csv' },
    [SLIDE_MIME]: { mime: 'text/plain' },
  };

  if (meta.mimeType.startsWith('application/vnd.google-apps.')) {
    const spec = nativeExport[meta.mimeType];
    if (!spec) {
      throw new Error(
        `Google Drive file type "${meta.mimeType}" cannot be exported as text by drive read. Use --download <path> to save it instead.`
      );
    }
    let exportedMime = spec.mime;
    let text: string;
    try {
      text = await googleTextFetch(
        `${DRIVE_API}/files/${encodeURIComponent(input.fileId)}/export?mimeType=${encodeURIComponent(spec.mime)}`,
        {
          service: 'drive',
          vaultDir,
          requiredScopes: DRIVE_SCOPES,
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
    } catch (err) {
      if (err instanceof NeedsReauthError || !spec.fallback) throw err;
      exportedMime = spec.fallback;
      text = await googleTextFetch(
        `${DRIVE_API}/files/${encodeURIComponent(input.fileId)}/export?mimeType=${encodeURIComponent(spec.fallback)}`,
        {
          service: 'drive',
          vaultDir,
          requiredScopes: DRIVE_SCOPES,
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
    }
    let downloadedTo: string | undefined;
    if (input.downloadPath) {
      downloadedTo = path.resolve(input.downloadPath);
      fs.mkdirSync(path.dirname(downloadedTo), { recursive: true });
      fs.writeFileSync(downloadedTo, text, 'utf8');
    }
    const truncated = truncateText(text);
    return {
      fileId: meta.id,
      name: meta.name,
      mimeType: meta.mimeType,
      text: truncated.text,
      exportedMimeType: exportedMime,
      downloadedTo,
      truncated: truncated.truncated,
      sizeBytes: meta.size ? Number(meta.size) : undefined,
      note: 'Google Workspace native files are exported as text; --download saves the exported text.',
    };
  }

  const mediaUrl = `${DRIVE_API}/files/${encodeURIComponent(input.fileId)}?alt=media`;

  if (isTextMime(meta.mimeType)) {
    const text = await googleTextFetch(mediaUrl, {
      service: 'drive',
      vaultDir,
      requiredScopes: DRIVE_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    let downloadedTo: string | undefined;
    if (input.downloadPath) {
      downloadedTo = path.resolve(input.downloadPath);
      fs.mkdirSync(path.dirname(downloadedTo), { recursive: true });
      fs.writeFileSync(downloadedTo, text, 'utf8');
    }
    const truncated = truncateText(text);
    return {
      fileId: meta.id,
      name: meta.name,
      mimeType: meta.mimeType,
      text: truncated.text,
      downloadedTo,
      truncated: truncated.truncated,
      sizeBytes: Buffer.byteLength(text, 'utf8'),
    };
  }

  if (meta.mimeType === 'application/pdf') {
    const { data } = await googleBytesFetch(mediaUrl, {
      service: 'drive',
      vaultDir,
      requiredScopes: DRIVE_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    let downloadedTo: string | undefined;
    if (input.downloadPath) {
      downloadedTo = path.resolve(input.downloadPath);
      fs.mkdirSync(path.dirname(downloadedTo), { recursive: true });
      fs.writeFileSync(downloadedTo, data);
    }
    const text = extractPdfText(data);
    const truncated = truncateText(text);
    return {
      fileId: meta.id,
      name: meta.name,
      mimeType: meta.mimeType,
      text: truncated.text,
      exportedMimeType: 'text/plain',
      downloadedTo,
      truncated: truncated.truncated,
      sizeBytes: data.length,
      note: 'PDF text extraction is best-effort (plain/FlateDecode content streams); complex encodings may be incomplete. --download saves the original PDF.',
    };
  }

  if (input.downloadPath) {
    const { data } = await googleBytesFetch(mediaUrl, {
      service: 'drive',
      vaultDir,
      requiredScopes: DRIVE_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const downloadedTo = path.resolve(input.downloadPath);
    fs.mkdirSync(path.dirname(downloadedTo), { recursive: true });
    fs.writeFileSync(downloadedTo, data);
    return {
      fileId: meta.id,
      name: meta.name,
      mimeType: meta.mimeType,
      downloadedTo,
      sizeBytes: data.length,
      note: 'Binary file downloaded; text rendering is not supported for this MIME type.',
    };
  }

  return {
    fileId: meta.id,
    name: meta.name,
    mimeType: meta.mimeType,
    sizeBytes: meta.size ? Number(meta.size) : undefined,
    note: `Binary file (${meta.mimeType}) cannot be rendered as text. Pass --download <path> to save the original.`,
  };
}

const MIME_BY_EXT: Record<string, string> = {
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.markdown': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
};

const CONVERT_BY_EXT: Record<string, string> = {
  '.txt': DOC_MIME,
  '.md': DOC_MIME,
  '.markdown': DOC_MIME,
  '.html': DOC_MIME,
  '.htm': DOC_MIME,
  '.doc': DOC_MIME,
  '.docx': DOC_MIME,
  '.csv': SHEET_MIME,
  '.xls': SHEET_MIME,
  '.xlsx': SHEET_MIME,
  '.ppt': SLIDE_MIME,
  '.pptx': SLIDE_MIME,
};

export async function uploadDriveFile(
  vaultDir: string,
  input: DriveUploadInput
): Promise<DriveUploadResult> {
  if (!input.localPath?.trim()) throw new Error('drive upload requires a local file path.');
  const localPath = path.resolve(input.localPath);
  if (!fs.existsSync(localPath) || !fs.statSync(localPath).isFile()) {
    throw new Error(`Local file not found: ${localPath}`);
  }
  const bytes = fs.readFileSync(localPath);
  const ext = path.extname(localPath).toLowerCase();
  const sourceMime = MIME_BY_EXT[ext] ?? 'application/octet-stream';
  const name = input.name?.trim() || path.basename(localPath);
  let targetMime = sourceMime;
  let converted = false;
  if (input.convert) {
    const mapped = CONVERT_BY_EXT[ext];
    if (!mapped) {
      throw new Error(
        `--convert is not supported for "${ext || 'extensionless'}" files. Supported: ${Object.keys(CONVERT_BY_EXT).join(', ')}`
      );
    }
    targetMime = mapped;
    converted = true;
  }

  if (input.dryRun) {
    return {
      id: `dryrun-file-${Date.now()}`,
      name,
      mimeType: targetMime,
      sourceMimeType: sourceMime,
      sizeBytes: bytes.length,
      folderId: input.folderId,
      converted,
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const boundary = `gpro_hub_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata: Record<string, unknown> = { name, mimeType: targetMime };
  if (input.folderId) metadata.parents = [input.folderId];
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${sourceMime}\r\n\r\n`;
  const tail = `\r\n--${boundary}--\r\n`;
  const body = Buffer.concat([Buffer.from(head, 'utf8'), bytes, Buffer.from(tail, 'utf8')]);

  const raw = await googleJsonFetch<RawDriveFile>(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`,
    {
      service: 'drive',
      method: 'POST',
      vaultDir,
      requiredScopes: DRIVE_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: body as unknown as BodyInit,
    }
  );

  return {
    id: raw.id,
    name: raw.name ?? name,
    mimeType: raw.mimeType ?? targetMime,
    sourceMimeType: sourceMime,
    sizeBytes: raw.size ? Number(raw.size) : bytes.length,
    folderId: input.folderId ?? raw.parents?.[0],
    webViewLink: raw.webViewLink,
    converted,
  };
}

export async function mkdirDriveFolder(
  vaultDir: string,
  input: DriveMkdirInput
): Promise<DriveFile> {
  const name = input.name?.trim();
  if (!name) throw new Error('drive mkdir requires a folder name.');
  if (input.dryRun) {
    return {
      id: `dryrun-folder-${Date.now()}`,
      name,
      mimeType: FOLDER_MIME,
      modifiedTime: new Date().toISOString(),
      parents: input.parentId ? [input.parentId] : undefined,
    };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawDriveFile>(`${DRIVE_API}/files?fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`, {
    service: 'drive',
    method: 'POST',
    vaultDir,
    requiredScopes: DRIVE_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: FOLDER_MIME,
      ...(input.parentId ? { parents: [input.parentId] } : {}),
    }),
  });
  return mapFile(raw);
}

export async function moveDriveFile(
  vaultDir: string,
  input: DriveMoveInput
): Promise<DriveMoveResult> {
  if (!input.fileId?.trim()) throw new Error('drive move requires a fileId.');
  if (!input.folderId?.trim()) throw new Error('drive move requires a destination folderId.');
  if (input.dryRun) {
    return {
      fileId: input.fileId,
      toFolderId: input.folderId,
      status: 'dry_run',
      dryRun: true,
    };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  const current = await googleJsonFetch<RawDriveFile>(
    `${DRIVE_API}/files/${encodeURIComponent(input.fileId)}?fields=id,name,mimeType,parents,webViewLink`,
    {
      service: 'drive',
      vaultDir,
      requiredScopes: DRIVE_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const oldParents = current.parents ?? [];
  const url = new URL(`${DRIVE_API}/files/${encodeURIComponent(input.fileId)}`);
  url.searchParams.set('addParents', input.folderId);
  if (oldParents.length > 0 && !oldParents.includes(input.folderId)) {
    url.searchParams.set('removeParents', oldParents.join(','));
  }
  url.searchParams.set('fields', 'id,name,mimeType,parents,webViewLink');
  const updated = await googleJsonFetch<RawDriveFile>(url.toString(), {
    service: 'drive',
    method: 'PATCH',
    vaultDir,
    requiredScopes: DRIVE_SCOPES,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return {
    fileId: updated.id,
    name: updated.name,
    fromFolderIds: oldParents,
    toFolderId: input.folderId,
    mimeType: updated.mimeType,
    webViewLink: updated.webViewLink,
    status: 'moved',
  };
}

export async function shareDriveFile(
  vaultDir: string,
  input: DriveShareInput
): Promise<DriveShareResult> {
  const roles = ['reader', 'commenter', 'writer'];
  if (!roles.includes(input.role)) {
    throw new Error(`Invalid role "${input.role}". Use reader, commenter, or writer.`);
  }
  const emails = Array.from(new Set(input.emails.map((e) => e.trim()).filter(Boolean)));
  if (emails.length === 0) throw new Error('drive share requires at least one recipient (--with).');
  if (input.dryRun) {
    return {
      fileId: input.fileId,
      role: input.role,
      permissions: emails.map((email) => ({ email, role: input.role, status: 'dry_run' })),
      dryRun: true,
    };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  const permissions = [];
  for (const email of emails) {
    const res = await googleJsonFetch<{ id?: string }>(
      `${DRIVE_API}/files/${encodeURIComponent(input.fileId)}/permissions?sendNotificationEmail=false&fields=id`,
      {
        service: 'drive',
        method: 'POST',
        vaultDir,
        requiredScopes: DRIVE_SCOPES,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: input.role, type: 'user', emailAddress: email }),
      }
    );
    permissions.push({
      email,
      role: input.role,
      permissionId: res.id,
      status: 'shared' as const,
    });
  }
  return { fileId: input.fileId, role: input.role, permissions };
}
