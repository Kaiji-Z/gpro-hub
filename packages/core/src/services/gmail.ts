import type { GmailDraftInput, GmailDraftResult, GmailMessageDetail, GmailMessageSummary } from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { googleJsonFetch } from './http.js';

const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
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
  const raw = await googleJsonFetch<GmailMessageRaw>(
    `${GMAIL_API}/messages/${encodeURIComponent(id)}?format=full`,
    {
      service: 'gmail',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const summary = toSummary(raw);
  const extracted = extractBody(raw.payload);
  return {
    ...summary,
    bodyText: extracted.text || summary.snippet,
    bodyHtml: extracted.html,
  };
}

/**
 * Draft-only guardrail: intentionally provides NO send endpoint.
 * Humans review and send drafts directly inside Gmail.
 */
export async function createDraft(
  vaultDir: string,
  input: GmailDraftInput
): Promise<GmailDraftResult> {
  const safetyNote = 'Draft-only safety rail active: saved to Gmail Drafts, never auto-sent.';
  if (input.dryRun) {
    return {
      id: `dryrun-draft-${Date.now()}`,
      threadId: input.threadId,
      to: input.to,
      subject: input.subject,
      body: input.body,
      status: 'dry_run',
      safetyNote,
      createdAt: new Date().toISOString(),
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const lines = [
    `To: ${input.to}`,
    `Subject: ${encodeMimeSubject(input.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];
  if (input.inReplyTo) {
    lines.push(`In-Reply-To: ${input.inReplyTo}`);
    lines.push(`References: ${input.inReplyTo}`);
  }
  lines.push('', input.body);

  const rawMime = Buffer.from(lines.join('\r\n'), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const res = await googleJsonFetch<{ id: string; message?: { threadId?: string } }>(
    `${GMAIL_API}/drafts`,
    {
      service: 'gmail',
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          raw: rawMime,
          ...(input.threadId ? { threadId: input.threadId } : {}),
        },
      }),
    }
  );

  return {
    id: res.id,
    threadId: res.message?.threadId ?? input.threadId,
    to: input.to,
    subject: input.subject,
    body: input.body,
    status: 'draft_created',
    safetyNote,
    createdAt: new Date().toISOString(),
  };
}
