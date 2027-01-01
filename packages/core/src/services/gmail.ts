import fs from 'node:fs';
import path from 'node:path';
import type {
  GmailAttachment,
  GmailDownloadAttachmentResult,
  GmailDraftInput,
  GmailDraftResult,
  GmailMessageDetail,
  GmailMessageSummary,
  GmailModifyResult,
  GmailSendResult,
  GmailTrashDraftResult,
  GmailUpdateDraftInput,
} from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { readTokens } from '../vault/index.js';
import { googleJsonFetch } from './http.js';

const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const GMAIL_MODIFY_SCOPES = ['https://www.googleapis.com/auth/gmail.modify'];
const GMAIL_COMPOSE_SCOPES = ['https://www.googleapis.com/auth/gmail.compose'];

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPayloadPart {
  mimeType?: string;
  filename?: string;
  body?: { data?: string; attachmentId?: string; size?: number };
  parts?: GmailPayloadPart[];
  headers?: GmailHeader[];
}

interface GmailMessageRaw {
  id: string;
  threadId: string;
  snippet?: string;
  labelIds?: string[];
  internalDate?: string;
  payload?: GmailPayloadPart;
}

interface GmailDraftRaw {
  id: string;
  message?: {
    id?: string;
    threadId?: string;
    payload?: GmailPayloadPart;
  };
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  const lower = name.toLowerCase();
  return headers?.find((h) => h.name.toLowerCase() === lower)?.value ?? '';
}

function decodeBase64Url(data?: string): string {
  if (!data) return '';
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractBody(part?: GmailPayloadPart): { text: string; html?: string } {
  if (!part) return { text: '' };
  if (part.mimeType === 'text/plain' && part.body?.data) {
    return { text: decodeBase64Url(part.body.data) };
  }
  if (part.mimeType === 'text/html' && part.body?.data) {
    const html = decodeBase64Url(part.body.data);
    return { text: stripHtml(html), html };
  }
  if (part.parts?.length) {
    let text = '';
    let html: string | undefined;
    for (const child of part.parts) {
      const extracted = extractBody(child);
      if (!text && extracted.text) text = extracted.text;
      if (!html && extracted.html) html = extracted.html;
    }
    return { text: text || (html ? stripHtml(html) : ''), html };
  }
  if (part.body?.data) {
    return { text: decodeBase64Url(part.body.data) };
  }
  return { text: '' };
}

function collectAttachments(part?: GmailPayloadPart, out: GmailAttachment[] = []): GmailAttachment[] {
  if (!part) return out;
  if (part.filename && part.body?.attachmentId) {
    out.push({
      id: part.body.attachmentId,
      filename: part.filename,
      mimeType: part.mimeType,
      sizeBytes: part.body.size,
    });
  }
  for (const child of part.parts ?? []) collectAttachments(child, out);
  return out;
}

function encodeMimeSubject(subject: string): string {
  if (/^[\x20-\x7E]*$/.test(subject)) return subject;
  return `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
}

function toSummary(raw: GmailMessageRaw): GmailMessageSummary {
  const headers = raw.payload?.headers;
  const labels = raw.labelIds ?? [];
  const rawDate = getHeader(headers, 'Date');
  const parsedDate = rawDate
    ? new Date(rawDate).toISOString()
    : raw.internalDate
      ? new Date(Number(raw.internalDate)).toISOString()
      : new Date().toISOString();

  return {
    id: raw.id,
    threadId: raw.threadId,
    from: getHeader(headers, 'From') || 'Unknown sender',
    to: getHeader(headers, 'To'),
    subject: getHeader(headers, 'Subject') || '(no subject)',
    snippet: raw.snippet ?? '',
    date: parsedDate,
    unread: labels.includes('UNREAD'),
    labels,
  };
}

function encodeMimeRaw(input: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
  inReplyTo?: string;
  references?: string;
}): string {
  const lines = [`To: ${input.to}`];
  if (input.cc?.trim()) lines.push(`Cc: ${input.cc.trim()}`);
  lines.push(
    `Subject: ${encodeMimeSubject(input.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit'
  );
  if (input.inReplyTo) {
    lines.push(`In-Reply-To: ${input.inReplyTo}`);
    lines.push(`References: ${input.references || input.inReplyTo}`);
  }
  lines.push('', input.body);
  return Buffer.from(lines.join('\r\n'), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function extractEmailAddress(headerValue: string): string {
  const angle = headerValue.match(/<([^<>]+)>/);
  return (angle ? angle[1] : headerValue).trim();
}

function splitAddresses(value?: string): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

function prefixSubject(prefix: 'Re' | 'Fwd', subject: string): string {
  const trimmed = subject.trim() || '(no subject)';
  const re = prefix === 'Re' ? /^re\s*:/i : /^fwd?\s*:/i;
  return re.test(trimmed) ? trimmed : `${prefix}: ${trimmed}`;
}

async function fetchRawMessage(
  accessToken: string,
  id: string,
  format: 'full' | 'metadata' = 'full'
): Promise<GmailMessageRaw> {
  const query =
    format === 'metadata'
      ? '?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=Message-ID&metadataHeaders=References'
      : '?format=full';
  return googleJsonFetch<GmailMessageRaw>(
    `${GMAIL_API}/messages/${encodeURIComponent(id)}${query}`,
    {
      service: 'gmail',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
}

interface ResolvedDraft {
  to: string;
  cc?: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
}

async function resolveDraftFields(
  vaultDir: string,
  accessToken: string,
  input: GmailDraftInput
): Promise<ResolvedDraft> {
  if (input.replyTo) {
    const original = await fetchRawMessage(accessToken, input.replyTo);
    const headers = original.payload?.headers;
    const from = getHeader(headers, 'From');
    const originalTo = getHeader(headers, 'To');
    const originalCc = getHeader(headers, 'Cc');
    const subject = input.subject ?? prefixSubject('Re', getHeader(headers, 'Subject'));

    let cc: string | undefined;
    let to = input.to || from;
    if (input.replyAll) {
      const ownEmail = readTokens(vaultDir)?.email?.toLowerCase();
      const recipients: string[] = [];
      const add = (addr: string) => {
        const trimmed = addr.trim();
        if (!trimmed) return;
        const email = extractEmailAddress(trimmed).toLowerCase();
        if (ownEmail && email === ownEmail) return;
        if (recipients.some((r) => extractEmailAddress(r).toLowerCase() === email)) return;
        recipients.push(trimmed);
      };
      if (input.to) {
        to = input.to;
      } else {
        const fromAddr = extractEmailAddress(from);
        const candidates = splitAddresses(fromAddr).concat(splitAddresses(originalTo), splitAddresses(originalCc));
        for (const candidate of candidates) {
          const email = extractEmailAddress(candidate).toLowerCase();
          if (recipients.some((r) => extractEmailAddress(r).toLowerCase() === email)) continue;
          if (ownEmail && email === ownEmail) continue;
          recipients.push(candidate);
        }
        to = recipients.shift() ?? from;
        cc = recipients.join(', ') || undefined;
      }
    } else if (!input.to && !to) {
      throw new Error('Reply draft could not resolve a recipient from the original message.');
    }

    const messageIdHeader = getHeader(headers, 'Message-ID');
    const priorReferences = getHeader(headers, 'References');
    const references = [priorReferences, messageIdHeader].filter(Boolean).join(' ').trim() || undefined;
    return {
      to,
      cc,
      subject,
      body: input.body,
      threadId: input.threadId ?? original.threadId,
      inReplyTo: messageIdHeader || undefined,
      references,
    };
  }

  if (input.forward) {
    if (!input.to?.trim()) {
      throw new Error('Forward draft requires --to <email> (to) recipient.');
    }
    const original = await fetchRawMessage(accessToken, input.forward);
    const headers = original.payload?.headers;
    const originalBody = extractBody(original.payload).text || original.snippet || '';
    const forwarded = [
      '---------- Forwarded message ----------',
      `From: ${getHeader(headers, 'From')}`,
      `Date: ${getHeader(headers, 'Date')}`,
      `Subject: ${getHeader(headers, 'Subject')}`,
      `To: ${getHeader(headers, 'To')}`,
      '',
      originalBody,
    ].join('\n');
    const body = input.body.trim() ? `${input.body}\n\n${forwarded}` : forwarded;
    return {
      to: input.to,
      subject: input.subject ?? prefixSubject('Fwd', getHeader(headers, 'Subject')),
      body,
      threadId: input.threadId,
    };
  }

  if (!input.to?.trim()) throw new Error('Draft requires --to <email> (or use --reply-to / --forward).');
  if (!input.subject?.trim()) throw new Error('Draft requires --subject <subject> (or use --reply-to / --forward).');

  return {
    to: input.to,
    subject: input.subject,
    body: input.body,
    threadId: input.threadId,
    inReplyTo: input.inReplyTo,
    references: input.inReplyTo,
  };
}

export async function searchMessages(
  vaultDir: string,
  options: { query?: string; maxResults?: number } = {}
): Promise<GmailMessageSummary[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const { query = 'in:inbox', maxResults = 15 } = options;

  const listUrl = new URL(`${GMAIL_API}/messages`);
  if (query.trim()) listUrl.searchParams.set('q', query.trim());
  listUrl.searchParams.set('maxResults', String(Math.min(Math.max(maxResults, 1), 50)));

  const listRes = await googleJsonFetch<{ messages?: Array<{ id: string }> }>(listUrl.toString(), {
    service: 'gmail',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const ids = listRes.messages ?? [];
  if (ids.length === 0) return [];

  const details = await Promise.all(
    ids.map(async ({ id }) => {
      const msgUrl = `${GMAIL_API}/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`;
      const raw = await googleJsonFetch<GmailMessageRaw>(msgUrl, {
        service: 'gmail',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      return toSummary(raw);
    })
  );

  return details;
}

export async function getMessage(vaultDir: string, id: string): Promise<GmailMessageDetail> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await fetchRawMessage(accessToken, id, 'full');
  const summary = toSummary(raw);
  const extracted = extractBody(raw.payload);
  const attachments = collectAttachments(raw.payload);
  return {
    ...summary,
    bodyText: extracted.text || summary.snippet,
    bodyHtml: extracted.html,
    cc: getHeader(raw.payload?.headers, 'Cc') || undefined,
    messageIdHeader: getHeader(raw.payload?.headers, 'Message-ID') || undefined,
    ...(attachments.length ? { attachments } : {}),
  };
}

export async function downloadAttachment(
  vaultDir: string,
  options: { messageId: string; attachmentId: string; outPath: string }
): Promise<GmailDownloadAttachmentResult> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{ data?: string; size?: number }>(
    `${GMAIL_API}/messages/${encodeURIComponent(options.messageId)}/attachments/${encodeURIComponent(options.attachmentId)}`,
    {
      service: 'gmail',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.data) throw new Error(`Attachment "${options.attachmentId}" returned no data.`);
  const normalized = res.data.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Buffer.from(normalized, 'base64');
  const outPath = path.resolve(options.outPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, bytes);
  return {
    messageId: options.messageId,
    attachmentId: options.attachmentId,
    path: outPath,
    sizeBytes: bytes.length,
  };
}

/**
 * Draft-first guardrail: creating/updating a draft never sends.
 * The single send path is sendDraft(), which requires explicit confirmSend: true
 * and only submits an already-saved draft via users.drafts.send.
 */
export async function createDraft(
  vaultDir: string,
  input: GmailDraftInput
): Promise<GmailDraftResult> {
  const safetyNote =
    'Draft-first safety rail active: saved to Gmail Drafts, never auto-sent. Sending requires explicit gmail send --confirm-send / confirmSend: true.';
  const { accessToken } = await getValidAccessToken(vaultDir);
  const resolved = await resolveDraftFields(vaultDir, accessToken, input);

  if (input.dryRun) {
    return {
      id: `dryrun-draft-${Date.now()}`,
      threadId: resolved.threadId,
      to: resolved.to,
      subject: resolved.subject,
      body: resolved.body,
      cc: resolved.cc,
      status: 'dry_run',
      safetyNote,
      createdAt: new Date().toISOString(),
    };
  }

  const rawMime = encodeMimeRaw({
    to: resolved.to,
    cc: resolved.cc,
    subject: resolved.subject,
    body: resolved.body,
    inReplyTo: resolved.inReplyTo,
    references: resolved.references,
  });

  const res = await googleJsonFetch<{ id: string; message?: { threadId?: string } }>(
    `${GMAIL_API}/drafts`,
    {
      service: 'gmail',
      method: 'POST',
      vaultDir,
      requiredScopes: GMAIL_COMPOSE_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          raw: rawMime,
          ...(resolved.threadId ? { threadId: resolved.threadId } : {}),
        },
      }),
    }
  );

  return {
    id: res.id,
    threadId: res.message?.threadId ?? resolved.threadId,
    to: resolved.to,
    subject: resolved.subject,
    body: resolved.body,
    cc: resolved.cc,
    status: 'draft_created',
    safetyNote,
    createdAt: new Date().toISOString(),
  };
}

export async function updateDraft(
  vaultDir: string,
  input: GmailUpdateDraftInput
): Promise<GmailDraftResult> {
  const safetyNote =
    'Draft-first safety rail active: updated draft stays in Gmail Drafts, never auto-sent. Sending requires explicit gmail send --confirm-send / confirmSend: true.';
  const { accessToken } = await getValidAccessToken(vaultDir);

  let to = input.to;
  let subject = input.subject;
  let cc = input.cc;
  let threadId = input.threadId;

  if (!to || !subject) {
    const existing = await googleJsonFetch<GmailDraftRaw>(
      `${GMAIL_API}/drafts/${encodeURIComponent(input.draftId)}?format=full`,
      {
        service: 'gmail',
        vaultDir,
        requiredScopes: GMAIL_COMPOSE_SCOPES,
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    const headers = existing.message?.payload?.headers;
    to = to ?? getHeader(headers, 'To');
    subject = subject ?? getHeader(headers, 'Subject');
    cc = cc ?? (getHeader(headers, 'Cc') || undefined);
    threadId = threadId ?? existing.message?.threadId;
  }
  if (!to) throw new Error('Updated draft requires a recipient (--to).');
  if (!subject) throw new Error('Updated draft requires a subject (--subject).');

  if (input.dryRun) {
    return {
      id: `dryrun-draft-${Date.now()}`,
      threadId,
      to,
      subject,
      body: input.body,
      cc,
      status: 'dry_run',
      safetyNote,
      createdAt: new Date().toISOString(),
    };
  }

  const rawMime = encodeMimeRaw({ to, cc, subject, body: input.body });
  const res = await googleJsonFetch<{ id: string; message?: { threadId?: string } }>(
    `${GMAIL_API}/drafts/${encodeURIComponent(input.draftId)}`,
    {
      service: 'gmail',
      method: 'PUT',
      vaultDir,
      requiredScopes: GMAIL_COMPOSE_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          raw: rawMime,
          ...(threadId ? { threadId } : {}),
        },
      }),
    }
  );

  return {
    id: res.id ?? input.draftId,
    threadId: res.message?.threadId ?? threadId,
    to,
    subject,
    body: input.body,
    cc,
    status: 'draft_updated',
    safetyNote,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Move a draft's underlying message to Gmail Trash (recoverable).
 * Gmail's drafts.delete endpoint permanently destroys a draft, so we never call it.
 */
export async function trashDraft(
  vaultDir: string,
  draftId: string,
  options: { dryRun?: boolean } = {}
): Promise<GmailTrashDraftResult> {
  const safetyNote =
    'Draft moved to Gmail Trash (recoverable); gpro-hub never permanently deletes drafts.';
  if (options.dryRun) {
    return { draftId, status: 'dry_run', dryRun: true, safetyNote };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  const draft = await googleJsonFetch<GmailDraftRaw>(
    `${GMAIL_API}/drafts/${encodeURIComponent(draftId)}?fields=id,message(id)`,
    {
      service: 'gmail',
      vaultDir,
      requiredScopes: GMAIL_MODIFY_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const messageId = draft.message?.id;
  if (!messageId) throw new Error(`Draft "${draftId}" has no underlying message to trash.`);
  await googleJsonFetch(`${GMAIL_API}/messages/${encodeURIComponent(messageId)}/trash`, {
    service: 'gmail',
    method: 'POST',
    vaultDir,
    requiredScopes: GMAIL_MODIFY_SCOPES,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return { draftId, status: 'trashed', safetyNote };
}

export async function sendDraft(
  vaultDir: string,
  input: { draftId: string; confirmSend?: boolean; dryRun?: boolean }
): Promise<GmailSendResult> {
  if (input.confirmSend !== true) {
    throw new Error(
      'Refusing to send email: explicit confirmation is required (CLI: --confirm-send, MCP: confirmSend: true). Default workflow is draft-first; only send when the Owner explicitly instructs you to send this existing draft.'
    );
  }
  const safetyNote =
    'Sent an existing Gmail draft only after explicit confirmation (--confirm-send / confirmSend: true).';
  if (input.dryRun) {
    return {
      draftId: input.draftId,
      status: 'dry_run',
      confirmed: true,
      safetyNote,
      dryRun: true,
    };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{ id?: string; threadId?: string }>(
    `${GMAIL_API}/drafts/${encodeURIComponent(input.draftId)}/send`,
    {
      service: 'gmail',
      method: 'POST',
      vaultDir,
      requiredScopes: GMAIL_COMPOSE_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }
  );
  return {
    draftId: input.draftId,
    status: 'sent',
    confirmed: true,
    messageId: res.id,
    threadId: res.threadId,
    safetyNote,
  };
}

async function modifyMessages(
  vaultDir: string,
  options: {
    messageIds: string[];
    mode: GmailModifyResult['mode'];
    addLabelIds?: string[];
    removeLabelIds?: string[];
    dryRun?: boolean;
  }
): Promise<GmailModifyResult> {
  if (options.messageIds.length === 0) throw new Error('At least one Gmail message ID is required.');
  const add = options.addLabelIds?.filter(Boolean) ?? [];
  const remove = options.removeLabelIds?.filter(Boolean) ?? [];
  if (options.mode === 'label' && add.length === 0 && remove.length === 0) {
    throw new Error('Label command requires at least one --add or --remove label.');
  }
  if (options.dryRun) {
    return {
      messageIds: options.messageIds,
      mode: options.mode,
      status: 'dry_run',
      addedLabels: add,
      removedLabels: remove,
      dryRun: true,
    };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  await googleJsonFetch(`${GMAIL_API}/messages/batchModify`, {
    service: 'gmail',
    method: 'POST',
    vaultDir,
    requiredScopes: GMAIL_MODIFY_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ids: options.messageIds,
      ...(add.length ? { addLabelIds: add } : {}),
      ...(remove.length ? { removeLabelIds: remove } : {}),
    }),
  });
  return {
    messageIds: options.messageIds,
    mode: options.mode,
    status: 'updated',
    addedLabels: add,
    removedLabels: remove,
  };
}

export async function archiveMessages(
  vaultDir: string,
  messageIds: string[],
  options: { dryRun?: boolean } = {}
): Promise<GmailModifyResult> {
  return modifyMessages(vaultDir, {
    messageIds,
    mode: 'archive',
    removeLabelIds: ['INBOX'],
    dryRun: options.dryRun,
  });
}

export async function markMessagesRead(
  vaultDir: string,
  messageIds: string[],
  options: { dryRun?: boolean } = {}
): Promise<GmailModifyResult> {
  return modifyMessages(vaultDir, {
    messageIds,
    mode: 'mark_read',
    removeLabelIds: ['UNREAD'],
    dryRun: options.dryRun,
  });
}

export async function labelMessages(
  vaultDir: string,
  messageIds: string[],
  options: { add?: string[]; remove?: string[]; dryRun?: boolean } = {}
): Promise<GmailModifyResult> {
  return modifyMessages(vaultDir, {
    messageIds,
    mode: 'label',
    addLabelIds: options.add,
    removeLabelIds: options.remove,
    dryRun: options.dryRun,
  });
}
