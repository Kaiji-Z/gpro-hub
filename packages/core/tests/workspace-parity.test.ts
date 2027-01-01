import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockProxyFetch = vi.hoisted(() => vi.fn());
vi.mock('../src/net/proxy.js', () => ({
  initProxySupport: () => ({ active: false, url: null, source: 'none', noProxy: '127.0.0.1,localhost,::1' }),
  getProxyStatus: () => ({ active: false, url: null, source: 'none', noProxy: '127.0.0.1,localhost,::1' }),
  proxyFetch: mockProxyFetch,
}));

import { createHubClient } from '../src/client.js';
import {
  archiveMessages,
  createDraft as gmailCreateDraft,
  getMessage,
  labelMessages,
  markMessagesRead,
  sendDraft,
  trashDraft,
  updateDraft,
} from '../src/services/gmail.js';
import {
  deleteEvent,
  getEvent,
  respondToEvent,
  suggestTime,
  updateEvent,
} from '../src/services/calendar.js';
import {
  extractPdfText,
  mkdirDriveFolder,
  moveDriveFile,
  readDriveFile,
  shareDriveFile,
  uploadDriveFile,
} from '../src/services/drive.js';
import {
  appendToDocument,
  commentOnDocument,
  readDocument,
  replaceInDocument,
} from '../src/services/docs.js';
import { appendSheet, parseUpsertInput, upsertSheet } from '../src/services/sheets.js';
import { saveClientSecret, saveTokens } from '../src/vault/index.js';

const tmpDirs: string[] = [];
function makeTmp(prefix = 'gpro-hub-wp-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tmpDirs.push(dir);
  return dir;
}

function makeVault(
  scope = [
    'openid',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/documents',
    'https://www.googleapis.com/auth/spreadsheets',
  ].join(' ')
): string {
  const dir = makeTmp();
  saveClientSecret(dir, {
    installed: {
      client_id: '12345-test.apps.googleusercontent.com',
      project_id: 'gpro-test',
      client_secret: 'GOCSPX-TEST-NEVER-LEAK',
      redirect_uris: ['http://127.0.0.1'],
    },
  });
  saveTokens(dir, {
    access_token: 'ya29.valid-test-token',
    refresh_token: '1//refresh-test',
    expiry_date: Date.now() + 3600_000,
    scope,
    email: 'owner@example.com',
  });
  return dir;
}

function mockJsonResponse(body: unknown, status = 200, statusText = 'OK'): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockTextResponse(text: string, contentType = 'text/plain'): Response {
  return new Response(text, {
    status: 200,
    statusText: 'OK',
    headers: { 'Content-Type': contentType },
  });
}

function decodeBase64Url(value: string): string {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}

beforeEach(() => {
  mockProxyFetch.mockReset();
});

afterEach(() => {
  while (tmpDirs.length > 0) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('Gmail parity services', () => {
  it('creates reply-all and forward drafts without ever calling a send endpoint', async () => {
    const vault = makeVault();
    const original = {
      id: 'orig-1',
      threadId: 'thread-orig',
      payload: {
        mimeType: 'multipart/alternative',
        headers: [
          { name: 'From', value: 'Maya Chen <maya@example.com>' },
          { name: 'To', value: 'owner@example.com, Alex <alex@example.com>' },
          { name: 'Cc', value: 'Liam <liam@example.com>' },
          { name: 'Subject', value: 'Beta Feedback' },
          { name: 'Message-ID', value: '<msg-1@example.com>' },
          { name: 'References', value: '<root@example.com>' },
          { name: 'Date', value: 'Fri, 01 Jan 2027 08:00:00 +0000' },
        ],
        parts: [{ mimeType: 'text/plain', body: { data: Buffer.from('Original body').toString('base64url') } }],
      },
    };
    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse(original))
      .mockResolvedValueOnce(mockJsonResponse({ id: 'draft-reply', message: { threadId: 'thread-orig' } }));

    const draft = await gmailCreateDraft(vault, {
      replyTo: 'orig-1',
      replyAll: true,
      body: 'Thanks for the feedback',
    });
    expect(draft.id).toBe('draft-reply');
    expect(draft.subject).toBe('Re: Beta Feedback');
    expect(draft.to).toContain('maya@example.com');
    expect(draft.cc).toContain('alex@example.com');
    expect(draft.cc).toContain('liam@example.com');
    expect(draft.cc).not.toContain('owner@example.com');
    expect(draft.status).toBe('draft_created');

    const draftCall = mockProxyFetch.mock.calls[1];
    expect(String(draftCall[0])).toContain('/drafts');
    expect(String(draftCall[1].method)).toBe('POST');
    const body = JSON.parse(String(draftCall[1].body));
    expect(body.message.threadId).toBe('thread-orig');
    const raw = decodeBase64Url(body.message.raw);
    expect(raw).toContain('In-Reply-To: <msg-1@example.com>');
    expect(raw).toContain('References: <root@example.com> <msg-1@example.com>');
    expect(raw).toContain('alex@example.com');
    expect(raw).toContain('liam@example.com');

    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse(original))
      .mockResolvedValueOnce(mockJsonResponse({ id: 'draft-fwd', message: { threadId: 'thread-fwd' } }));
    const fwd = await gmailCreateDraft(vault, { forward: 'orig-1', to: 'friend@example.com', body: 'FYI' });
    expect(fwd.subject).toBe('Fwd: Beta Feedback');
    expect(fwd.body).toContain('Forwarded message');
    expect(fwd.body).toContain('Original body');

    await expect(
      gmailCreateDraft(vault, { forward: 'orig-1', body: 'No recipient' })
    ).rejects.toThrow(/requires --to/i);
  });

  it('support dry-run updates, recoverable trash via messages.trash, and refuses send without confirmation', async () => {
    const vault = makeVault();
    const dry = await gmailCreateDraft(vault, {
      to: 'a@example.com',
      subject: 'Dry',
      body: 'Hi',
      dryRun: true,
    });
    expect(dry.status).toBe('dry_run');
    expect(dry.safetyNote).toMatch(/never auto-sent/i);
    expect(mockProxyFetch).not.toHaveBeenCalled();

    mockProxyFetch.mockResolvedValueOnce(mockJsonResponse({ id: 'draft-9' }));
    const updated = await updateDraft(vault, {
      draftId: 'draft-9',
      to: 'b@example.com',
      subject: 'Updated',
      body: 'New body',
    });
    expect(updated.status).toBe('draft_updated');
    expect(String(mockProxyFetch.mock.calls[0][1].method)).toBe('PUT');

    const trashDry = await trashDraft(vault, 'draft-9', { dryRun: true });
    expect(trashDry.status).toBe('dry_run');

    mockProxyFetch.mockClear();
    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse({ id: 'draft-9', message: { id: 'msg-9' } }))
      .mockResolvedValueOnce(mockJsonResponse({ id: 'msg-9', labelIds: ['TRASH'] }));
    const trashed = await trashDraft(vault, 'draft-9');
    expect(trashed.status).toBe('trashed');
    expect(String(mockProxyFetch.mock.calls[1][0])).toContain('/messages/msg-9/trash');
    expect(String(mockProxyFetch.mock.calls[1][1].method)).toBe('POST');

    mockProxyFetch.mockClear();
    await expect(sendDraft(vault, { draftId: 'draft-9' })).rejects.toThrow(/explicit confirmation/i);
    expect(mockProxyFetch).not.toHaveBeenCalled();

    const sendDry = await sendDraft(vault, { draftId: 'draft-9', confirmSend: true, dryRun: true });
    expect(sendDry.status).toBe('dry_run');
    expect(mockProxyFetch).not.toHaveBeenCalled();

    mockProxyFetch.mockResolvedValueOnce(mockJsonResponse({ id: 'sent-1', threadId: 'thread-1' }));
    const sent = await sendDraft(vault, { draftId: 'draft-9', confirmSend: true });
    expect(sent.status).toBe('sent');
    expect(sent.messageId).toBe('sent-1');
    expect(String(mockProxyFetch.mock.calls[0][0])).toContain('/drafts/draft-9/send');
  });

  it('archives, marks read, and labels messages through messages.batchModify', async () => {
    const vault = makeVault();
    const dry = await archiveMessages(vault, ['m1'], { dryRun: true });
    expect(dry).toMatchObject({ status: 'dry_run', removedLabels: ['INBOX'] });
    expect(mockProxyFetch).not.toHaveBeenCalled();

    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse({}))
      .mockResolvedValueOnce(mockJsonResponse({}))
      .mockResolvedValueOnce(mockJsonResponse({}));

    await archiveMessages(vault, ['m1']);
    expect(JSON.parse(String(mockProxyFetch.mock.calls[0][1].body))).toMatchObject({
      ids: ['m1'],
      removeLabelIds: ['INBOX'],
    });

    await markMessagesRead(vault, ['m2']);
    expect(JSON.parse(String(mockProxyFetch.mock.calls[1][1].body))).toMatchObject({
      ids: ['m2'],
      removeLabelIds: ['UNREAD'],
    });

    await labelMessages(vault, ['m3'], { add: ['STARRED'], remove: ['IMPORTANT'] });
    expect(JSON.parse(String(mockProxyFetch.mock.calls[2][1].body))).toMatchObject({
      ids: ['m3'],
      addLabelIds: ['STARRED'],
      removeLabelIds: ['IMPORTANT'],
    });

    await expect(labelMessages(vault, ['m3'], {})).rejects.toThrow(/requires at least one/i);
    await expect(archiveMessages(vault, [])).rejects.toThrow(/at least one/i);
  });

  it('returns attachments metadata and downloads attachment bytes', async () => {
    const vault = makeVault();
    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse({
        id: 'm-att',
        threadId: 't-att',
        labelIds: ['INBOX'],
        payload: {
          mimeType: 'multipart/mixed',
          headers: [
            { name: 'From', value: 'sender@example.com' },
            { name: 'Subject', value: 'Report' },
            { name: 'Cc', value: 'cc@example.com' },
          ],
          parts: [
            {
              mimeType: 'application/pdf',
              filename: 'report.pdf',
              body: { attachmentId: 'att-1', size: 12 },
            },
            { mimeType: 'text/plain', body: { data: Buffer.from('Body').toString('base64url') } },
          ],
        },
      })
    );
    const msg = await getMessage(vault, 'm-att');
    expect(msg.cc).toBe('cc@example.com');
    expect(msg.attachments).toEqual([
      { id: 'att-1', filename: 'report.pdf', mimeType: 'application/pdf', sizeBytes: 12 },
    ]);

    const out = path.join(makeTmp(), 'attachments', 'report.pdf');
    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse({ data: Buffer.from('PDFDATA').toString('base64url') })
    );
    const hub = createHubClient({ mode: 'live', vaultDir: vault });
    const res = await hub.downloadGmailAttachment({ messageId: 'm-att', attachmentId: 'att-1', outPath: out });
    expect(res.sizeBytes).toBe(7);
    expect(fs.readFileSync(out, 'utf8')).toBe('PDFDATA');
  });
});

describe('Calendar parity services', () => {
  it('supports get, update, delete, and respond with dry-run guards', async () => {
    const vault = makeVault();
    const rawEvent = {
      id: 'evt-1',
      summary: 'Standup',
      start: { dateTime: '2027-01-02T10:00:00Z' },
      end: { dateTime: '2027-01-02T10:30:00Z' },
      attendees: [
        { email: 'owner@example.com', self: true, responseStatus: 'needsAction' },
        { email: 'maya@example.com', responseStatus: 'accepted' },
      ],
    };
    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse(rawEvent))
      .mockResolvedValueOnce(mockJsonResponse({ ...rawEvent, summary: 'Updated Standup' }))
      .mockResolvedValueOnce(mockJsonResponse(rawEvent))
      .mockResolvedValueOnce(
        mockJsonResponse({
          ...rawEvent,
          attendees: [
            { email: 'owner@example.com', self: true, responseStatus: 'accepted' },
            { email: 'maya@example.com', responseStatus: 'accepted' },
          ],
        })
      )
      .mockResolvedValueOnce(mockJsonResponse({}));

    const got = await getEvent(vault, 'evt-1');
    expect(got.summary).toBe('Standup');
    expect(got.myResponseStatus).toBe('needsAction');

    const updated = await updateEvent(vault, { eventId: 'evt-1', summary: 'Updated Standup' });
    expect(updated.summary).toBe('Updated Standup');
    expect(String(mockProxyFetch.mock.calls[1][1].method)).toBe('PATCH');

    const responded = await respondToEvent(vault, { eventId: 'evt-1', response: 'accepted' });
    expect(responded.myResponseStatus).toBe('accepted');
    const respondBody = JSON.parse(String(mockProxyFetch.mock.calls[3][1].body));
    expect(respondBody.attendees[0].responseStatus).toBe('accepted');

    const deleted = await deleteEvent(vault, 'evt-1');
    expect(deleted).toMatchObject({ status: 'deleted', deleted: true });
    expect(String(mockProxyFetch.mock.calls[4][1].method)).toBe('DELETE');

    mockProxyFetch.mockClear();
    const dryUpdate = await updateEvent(vault, { eventId: 'evt-1', summary: 'Preview', dryRun: true });
    expect(dryUpdate.status).toBe('dry_run');
    const dryDelete = await deleteEvent(vault, 'evt-1', { dryRun: true });
    expect(dryDelete.dryRun).toBe(true);
    const dryRespond = await respondToEvent(vault, { eventId: 'evt-1', response: 'declined', dryRun: true });
    expect(dryRespond.myResponseStatus).toBe('declined');
    expect(mockProxyFetch).not.toHaveBeenCalled();

    await expect(updateEvent(vault, { eventId: 'evt-1' })).rejects.toThrow(/at least one field/i);
    await expect(
      respondToEvent(vault, { eventId: 'evt-1', response: 'maybe' as 'accepted' })
    ).rejects.toThrow(/Invalid response/i);
  });

  it('suggests free slots via freeBusy across attendees', async () => {
    const vault = makeVault();
    const timeMin = '2027-01-04T09:00:00.000Z';
    const timeMax = '2027-01-04T12:00:00.000Z';
    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse({
        calendars: {
          primary: { busy: [{ start: '2027-01-04T09:30:00Z', end: '2027-01-04T10:30:00Z' }] },
          'maya@example.com': { busy: [{ start: '2027-01-04T11:30:00Z', end: '2027-01-04T12:00:00Z' }] },
        },
      })
    );
    const res = await suggestTime(vault, {
      attendees: ['maya@example.com', 'maya@example.com'],
      durationMinutes: 60,
      timeMin,
      timeMax,
    });
    expect(res.attendees).toEqual(['maya@example.com']);
    const starts = res.suggestions.map((s) => s.start);
    expect(starts).toEqual(['2027-01-04T10:30:00.000Z']);
    expect(res.busy).toHaveLength(2);
    const freeBusyCall = JSON.parse(String(mockProxyFetch.mock.calls[0][1].body));
    expect(freeBusyCall.items.map((i: { id: string }) => i.id)).toEqual(['primary', 'maya@example.com']);

    await expect(suggestTime(vault, { attendees: [], durationMinutes: 30 })).rejects.toThrow(/attendee/i);
    await expect(
      suggestTime(vault, { attendees: ['a@example.com'], durationMinutes: 0 })
    ).rejects.toThrow(/duration/i);
  });
});

describe('Drive parity services', () => {
  it('exports Docs as Markdown, reads text/PDF, and optionally downloads the original', async () => {
    const vault = makeVault();
    const tmp = makeTmp();
    const out = path.join(tmp, 'export.md');
    mockProxyFetch
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: 'doc-1',
          name: 'Spec',
          mimeType: 'application/vnd.google-apps.document',
          modifiedTime: '2027-01-01T00:00:00Z',
        })
      )
      .mockResolvedValueOnce(mockTextResponse('# Spec\n\nHello', 'text/markdown'));
    const doc = await readDriveFile(vault, { fileId: 'doc-1', downloadPath: out });
    expect(doc.text).toBe('# Spec\n\nHello');
    expect(doc.exportedMimeType).toBe('text/markdown');
    expect(String(mockProxyFetch.mock.calls[1][0])).toContain('export?mimeType=text%2Fmarkdown');
    expect(fs.readFileSync(out, 'utf8')).toBe('# Spec\n\nHello');

    const pdfText = await (async () => {
      const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nstream\nBT (Hello PDF World) Tj ET\nendstream\n', 'latin1');
      mockProxyFetch
        .mockResolvedValueOnce(
          mockJsonResponse({
            id: 'pdf-1',
            name: 'Paper.pdf',
            mimeType: 'application/pdf',
            modifiedTime: '2027-01-01T00:00:00Z',
          })
        )
        .mockResolvedValueOnce(
          new Response(pdf, { status: 200, headers: { 'Content-Type': 'application/pdf' } })
        );
      return readDriveFile(vault, { fileId: 'pdf-1' });
    })();
    expect(pdfText.text).toContain('Hello PDF World');
    expect(pdfText.note).toMatch(/best-effort/i);

    expect(extractPdfText(Buffer.from('stream\nBT (Direct) Tj ET\nendstream', 'latin1'))).toContain('Direct');

    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse({
        id: 'bin-1',
        name: 'Video.mp4',
        mimeType: 'video/mp4',
        size: '2048',
        modifiedTime: '2027-01-01T00:00:00Z',
      })
    );
    const bin = await readDriveFile(vault, { fileId: 'bin-1' });
    expect(bin.text).toBeUndefined();
    expect(bin.note).toMatch(/--download/i);
  });

  it('uploads with conversion, mkdir, move, and share (dry-run and live)', async () => {
    const vault = makeVault();
    const tmp = makeTmp();
    const localFile = path.join(tmp, 'notes.md');
    fs.writeFileSync(localFile, '# Notes\n\nHello');

    const dryUpload = await uploadDriveFile(vault, { localPath: localFile, convert: true, dryRun: true });
    expect(dryUpload.dryRun).toBe(true);
    expect(dryUpload.mimeType).toBe('application/vnd.google-apps.document');
    expect(dryUpload.converted).toBe(true);

    const badFile = path.join(tmp, 'archive.bin');
    fs.writeFileSync(badFile, 'binary');
    await expect(uploadDriveFile(vault, { localPath: badFile, convert: true })).rejects.toThrow(/--convert is not supported/i);

    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse({
        id: 'uploaded-1',
        name: 'notes.md',
        mimeType: 'application/vnd.google-apps.document',
        size: '15',
      })
    );
    const uploaded = await uploadDriveFile(vault, { localPath: localFile, folderId: 'folder-1', convert: true });
    expect(uploaded.id).toBe('uploaded-1');
    expect(String(mockProxyFetch.mock.calls[0][0])).toContain('/upload/drive/v3/files?uploadType=multipart');
    expect(String(mockProxyFetch.mock.calls[0][1].headers['Content-Type'])).toContain('multipart/related');

    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse({
        id: 'folder-2',
        name: 'Reports',
        mimeType: 'application/vnd.google-apps.folder',
        modifiedTime: '2027-01-01T00:00:00Z',
      })
    );
    const dryMkdir = await mkdirDriveFolder(vault, { name: 'Reports', dryRun: true });
    expect(dryMkdir.id).toMatch(/dryrun-folder/);
    const mkdir = await mkdirDriveFolder(vault, { name: 'Reports', parentId: 'root-folder' });
    expect(mkdir.id).toBe('folder-2');

    mockProxyFetch.mockClear();
    mockProxyFetch
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: 'file-1',
          name: 'Spec',
          mimeType: 'text/plain',
          parents: ['old-folder'],
          webViewLink: 'https://drive.google.com/file/d/file-1',
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: 'file-1',
          name: 'Spec',
          mimeType: 'text/plain',
          parents: ['folder-2'],
          webViewLink: 'https://drive.google.com/file/d/file-1',
        })
      );
    const dryMove = await moveDriveFile(vault, { fileId: 'file-1', folderId: 'folder-2', dryRun: true });
    expect(dryMove.status).toBe('dry_run');
    const moved = await moveDriveFile(vault, { fileId: 'file-1', folderId: 'folder-2' });
    expect(moved.status).toBe('moved');
    expect(String(mockProxyFetch.mock.calls[1][0])).toContain('addParents=folder-2');
    expect(String(mockProxyFetch.mock.calls[1][0])).toContain('removeParents=old-folder');

    const dryShare = await shareDriveFile(vault, {
      fileId: 'file-1',
      emails: ['maya@example.com'],
      role: 'reader',
      dryRun: true,
    });
    expect(dryShare.permissions[0].status).toBe('dry_run');
    mockProxyFetch.mockResolvedValueOnce(mockJsonResponse({ id: 'perm-1' }));
    const shared = await shareDriveFile(vault, {
      fileId: 'file-1',
      emails: ['maya@example.com'],
      role: 'writer',
    });
    expect(shared.permissions[0]).toMatchObject({ email: 'maya@example.com', permissionId: 'perm-1', status: 'shared' });
    await expect(
      shareDriveFile(vault, { fileId: 'f', emails: ['a@example.com'], role: 'owner' as 'reader' })
    ).rejects.toThrow(/Invalid role/i);
    await expect(shareDriveFile(vault, { fileId: 'f', emails: [], role: 'reader' })).rejects.toThrow(/recipient/i);
  });
});

describe('Docs parity services', () => {
  function rawDoc() {
    return {
      documentId: 'doc-42',
      title: 'Team Notes',
      revisionId: 'rev-1',
      body: {
        content: [
          {
            startIndex: 1,
            endIndex: 22,
            paragraph: {
              paragraphStyle: { namedStyleType: 'HEADING_1' },
              elements: [{ textRun: { content: 'Project Plan\n' } }],
            },
          },
          {
            startIndex: 22,
            endIndex: 62,
            paragraph: {
              elements: [
                {
                  textRun: {
                    content: 'Ship the beta next Friday with 3 reviewers.\n',
                    suggestedInsertionIds: ['sug-insert-1'],
                    suggestedDeletionIds: ['sug-delete-1'],
                    suggestedTextStyleChanges: { 'sug-style-1': {} },
                  },
                },
              ],
            },
          },
        ],
      },
    };
  }

  it('reads comments and pending suggestions with the document', async () => {
    const vault = makeVault();
    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse(rawDoc()))
      .mockResolvedValueOnce(
        mockJsonResponse({
          comments: [
            {
              id: 'c-1',
              content: 'Clarify the date',
              author: { displayName: 'Maya' },
              createdTime: '2027-01-01T00:00:00Z',
              resolved: false,
              quotedFileContent: { value: 'next Friday' },
              replies: [{ id: 'r-1', content: 'Will do', author: { displayName: 'Owner' } }],
            },
          ],
        })
      );
    const doc = await readDocument(vault, 'doc-42');
    expect(doc.markdown).toContain('# Project Plan');
    expect(doc.comments?.[0]).toMatchObject({
      id: 'c-1',
      content: 'Clarify the date',
      author: 'Maya',
      quotedText: 'next Friday',
    });
    expect(doc.comments?.[0].replies?.[0]).toMatchObject({ id: 'r-1', content: 'Will do' });
    expect(doc.suggestions?.map((s) => s.id).sort()).toEqual(['sug-delete-1', 'sug-insert-1', 'sug-style-1']);
    expect(doc.suggestions?.find((s) => s.id === 'sug-delete-1')?.text).toContain('Ship the beta');
    expect(String(mockProxyFetch.mock.calls[1][0])).toContain('/comments');
  });

  it('appends content with a newline separator and supports dry-run', async () => {
    const vault = makeVault();
    const dry = await appendToDocument(vault, { documentId: 'doc-42', content: 'More', dryRun: true });
    expect(dry).toMatchObject({ dryRun: true, appendedChars: 4 });
    expect(mockProxyFetch).not.toHaveBeenCalled();

    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse(rawDoc()))
      .mockResolvedValueOnce(mockJsonResponse({ documentId: 'doc-42', revisionId: 'rev-2' }));
    const res = await appendToDocument(vault, { documentId: 'doc-42', content: '## Appendix' });
    expect(res.insertedIndex).toBe(61);
    const batch = JSON.parse(String(mockProxyFetch.mock.calls[1][1].body));
    expect(batch.requests[0].insertText.location.index).toBe(61);
    expect(batch.requests[0].insertText.text).toBe('\n## Appendix');
  });

  it('replaces exact pairs, fails when old text is missing, and --suggest posts comments without editing', async () => {
    const vault = makeVault();
    await expect(replaceInDocument(vault, { documentId: 'doc-42', pairs: [] })).rejects.toThrow(/non-empty pairs/i);

    mockProxyFetch.mockResolvedValueOnce(mockJsonResponse(rawDoc()));
    await expect(
      replaceInDocument(vault, {
        documentId: 'doc-42',
        pairs: [{ old: 'does not exist', new: 'x' }],
      })
    ).rejects.toThrow(/Exact match not found/i);
    expect(mockProxyFetch).toHaveBeenCalledTimes(1);

    mockProxyFetch.mockClear();
    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse(rawDoc()))
      .mockResolvedValueOnce(
        mockJsonResponse({ replies: [{ replaceAllText: { occurrencesChanged: 1 } }], revisionId: 'rev-2' })
      );
    const replaced = await replaceInDocument(vault, {
      documentId: 'doc-42',
      pairs: [{ old: '3 reviewers', new: '4 reviewers' }],
    });
    expect(replaced).toMatchObject({ mode: 'replace', totalOccurrences: 1 });
    const batchBody = JSON.parse(String(mockProxyFetch.mock.calls[1][1].body));
    expect(batchBody.requests[0].replaceAllText).toEqual({
      containsText: { text: '3 reviewers', matchCase: true },
      replaceText: '4 reviewers',
    });

    mockProxyFetch.mockClear();
    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse(rawDoc()))
      .mockResolvedValueOnce(mockJsonResponse({ id: 'comment-sug-1' }));
    const suggested = await replaceInDocument(vault, {
      documentId: 'doc-42',
      pairs: [{ old: '3 reviewers', new: '4 reviewers' }],
      suggest: true,
    });
    expect(suggested.mode).toBe('suggestion');
    expect(suggested.commentsCreated).toBe(1);
    expect(suggested.note).toMatch(/cannot create native suggestion/i);
    expect(String(mockProxyFetch.mock.calls[1][0])).toContain('/comments');
    const commentBody = JSON.parse(String(mockProxyFetch.mock.calls[1][1].body));
    expect(commentBody.content).toContain('Suggested edit');
    expect(commentBody.anchor).toContain('"txt"');
  });

  it('comments on an exact quote and errors when quote is absent', async () => {
    const vault = makeVault();
    mockProxyFetch.mockResolvedValueOnce(mockJsonResponse(rawDoc()));
    await expect(
      commentOnDocument(vault, { documentId: 'doc-42', quote: 'missing text', body: 'Note' })
    ).rejects.toThrow(/Exact quote not found/i);

    mockProxyFetch.mockClear();
    mockProxyFetch
      .mockResolvedValueOnce(mockJsonResponse(rawDoc()))
      .mockResolvedValueOnce(mockJsonResponse({ id: 'comment-1' }));
    const commented = await commentOnDocument(vault, {
      documentId: 'doc-42',
      quote: 'next Friday',
      body: 'Please confirm this date',
    });
    expect(commented).toMatchObject({ status: 'commented', commentId: 'comment-1', anchored: true });
    const body = JSON.parse(String(mockProxyFetch.mock.calls[1][1].body));
    expect(body.quotedFileContent.value).toBe('next Friday');
    expect(body.anchor).toContain('"r":"head"');

    const dry = await commentOnDocument(vault, {
      documentId: 'doc-42',
      quote: 'next Friday',
      body: 'Preview',
      dryRun: true,
    });
    expect(dry.status).toBe('dry_run');
  });
});

describe('Sheets parity services', () => {
  it('parses object, 2D, and CSV upsert inputs', () => {
    expect(parseUpsertInput('[{"Name":"A","Score":"1"}]')).toEqual([{ Name: 'A', Score: '1' }]);
    expect(parseUpsertInput('[["A","1"]]')).toEqual([['A', '1']]);
    expect(parseUpsertInput('Name,Score\nA,1')).toEqual([
      ['Name', 'Score'],
      ['A', '1'],
    ]);
    expect(() => parseUpsertInput('')).toThrow(/empty/i);
  });

  it('appends rows with INSERT_ROWS and supports dry-run', async () => {
    const vault = makeVault();
    const dry = await appendSheet(vault, {
      spreadsheetId: 's1',
      range: 'Sheet1!A1:B1',
      values: [['A', '1']],
      dryRun: true,
    });
    expect(dry.dryRun).toBe(true);
    expect(mockProxyFetch).not.toHaveBeenCalled();

    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse({
        spreadsheetId: 's1',
        updates: {
          updatedRange: 'Sheet1!A5:B5',
          updatedRows: 1,
          updatedColumns: 2,
          updatedCells: 2,
        },
      })
    );
    const res = await appendSheet(vault, {
      spreadsheetId: 's1',
      range: 'Sheet1!A1:B1',
      values: [['A', '1']],
    });
    expect(res.updatedRange).toBe('Sheet1!A5:B5');
    const url = String(mockProxyFetch.mock.calls[0][0]);
    expect(url).toContain(':append');
    expect(url).toContain('insertDataOption=INSERT_ROWS');
  });

  it('upserts by key header: updates existing rows and appends unknown keys', async () => {
    const vault = makeVault();
    const dry = await upsertSheet(vault, {
      spreadsheetId: 's1',
      key: 'Product',
      values: [{ Product: 'AI Pro', Status: 'Active' }],
      sheet: 'Summary',
      dryRun: true,
    });
    expect(dry.dryRun).toBe(true);
    expect(dry.inserted).toBe(1);
    expect(mockProxyFetch).not.toHaveBeenCalled();

    // Update existing row
    mockProxyFetch.mockClear();
    mockProxyFetch
      .mockResolvedValueOnce(
        mockJsonResponse({
          values: [
            ['Product', 'Status'],
            ['AI Pro', 'Active'],
            ['Flow', 'Paused'],
          ],
        })
      )
      .mockResolvedValueOnce(mockJsonResponse({}));
    const updated = await upsertSheet(vault, {
      spreadsheetId: 's1',
      key: 'Product',
      values: [{ Product: 'AI Pro', Status: 'Renewed' }],
      sheet: 'Summary',
      range: 'Summary!A1:B3',
    });
    expect(updated).toMatchObject({ updated: 1, inserted: 0, totalRows: 2, keyColumnIndex: 0 });
    const batchBody = JSON.parse(String(mockProxyFetch.mock.calls[1][1].body));
    expect(batchBody.data[0]).toMatchObject({
      range: "'Summary'!A2:B2",
      values: [['AI Pro', 'Renewed']],
    });

    // Insert new row + key by column letter
    mockProxyFetch.mockClear();
    mockProxyFetch
      .mockResolvedValueOnce(
        mockJsonResponse({
          values: [
            ['Product', 'Status'],
            ['AI Pro', 'Active'],
          ],
        })
      )
      .mockResolvedValueOnce(mockJsonResponse({ updates: { updatedRows: 1 } }));
    const inserted = await upsertSheet(vault, {
      spreadsheetId: 's1',
      key: 'A',
      values: [{ Product: 'New', Status: 'Active' }],
      sheet: 'Summary',
      range: 'Summary!A1:B2',
    });
    expect(inserted).toMatchObject({ updated: 0, inserted: 1, totalRows: 2, keyColumnIndex: 0 });
    expect(String(mockProxyFetch.mock.calls[1][0])).toContain(':append');

    mockProxyFetch.mockClear();
    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse({ values: [['Product', 'Status']] })
    );
    await expect(
      upsertSheet(vault, {
        spreadsheetId: 's1',
        key: 'Missing',
        values: [{ Product: 'A' }],
        sheet: 'Summary',
        range: 'Summary!A1:B2',
      })
    ).rejects.toThrow(/Key column/i);
  });
});
