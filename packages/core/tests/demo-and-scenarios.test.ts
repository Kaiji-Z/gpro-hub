import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createHubClient } from '../src/client.js';

const tmpDirs: string[] = [];
function makeTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpro-hub-demo-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('Demo Mode provider & composite scenarios', () => {
  it('defaults to demo mode when unconfigured and aggregates full Pro Radar', async () => {
    const hub = createHubClient({ vaultDir: makeTmp() });
    expect(hub.getMode()).toBe('demo');

    const radar = await hub.getProRadar();
    expect(radar.mode).toBe('demo');
    expect(radar.services).toHaveLength(9);
    expect(radar.services.map((s) => s.id)).not.toContain('jules');
    expect(radar.antigravity.available).toBe(true);
    expect(radar.driveQuota?.limitBytes).toBe(5 * 1024 ** 4);
    expect(radar.priorityEmails.length).toBeGreaterThan(0);
    expect(radar.todayEvents.length).toBeGreaterThan(0);
    expect(radar.openTasks.length).toBeGreaterThan(0);
    expect(radar.notebooks.length).toBeGreaterThan(0);
  });

  it('builds EN and ZH morning briefings', async () => {
    const hub = createHubClient({ mode: 'demo', vaultDir: makeTmp() });
    const en = await hub.buildMorningBrief({ language: 'en' });
    const zh = await hub.buildMorningBrief({ language: 'zh' });
    expect(en.markdown).toContain('Google AI Pro Morning Brief');
    expect(zh.markdown).toContain('Google AI Pro 每日早报');
  });

  it('chains Deep Research Doc -> Gemini Notebook workflow', async () => {
    const hub = createHubClient({ mode: 'demo', vaultDir: makeTmp() });
    const res = await hub.ingestDeepResearchToNotebook({
      documentId: 'demo-doc-1',
      notebookId: 'nb-agent-benchmarks',
    });
    expect(res.documentTitle).toContain('Multimodal Agent Benchmarks');
    expect(res.chromeNotebookUrl).toContain('notebooklm.google.com');
    const sources = await hub.listNotebookSources('nb-agent-benchmarks');
    expect(sources.some((s) => s.title === res.documentTitle)).toBe(true);
  });

  it('builds an Antigravity quota plan with Remote Agents URL', async () => {
    const hub = createHubClient({ mode: 'demo', vaultDir: makeTmp() });
    const plan = await hub.buildAntigravityQuotaPlan({ language: 'zh' });
    expect(plan.remoteAgentsUrl).toBe('https://antigravity.google/');
    expect(plan.recommendation.tier).toBe('heavy');
    expect(plan.summary).toContain('Gemini');
  });

  it('enforces draft-first Gmail guardrail and explicit confirmed send of existing drafts', async () => {
    const hub = createHubClient({ mode: 'demo', vaultDir: makeTmp() });
    expect('sendGmail' in hub).toBe(false);
    expect('sendMessage' in hub).toBe(false);
    const draft = await hub.createGmailDraft({
      to: 'maya@arcstudio.dev',
      subject: 'Re: Beta Feedback',
      body: 'Thanks for testing!',
    });
    expect(draft.status).toBe('draft_created');
    expect(draft.safetyNote).toMatch(/never auto-sent/i);

    await expect(hub.sendGmailDraft({ draftId: draft.id })).rejects.toThrow(/explicit confirmation/i);
    const dry = await hub.sendGmailDraft({ draftId: draft.id, confirmSend: true, dryRun: true });
    expect(dry.status).toBe('dry_run');
    await expect(hub.sendGmailDraft({ draftId: draft.id, confirmSend: true, dryRun: false })).resolves.toMatchObject({
      status: 'sent',
      confirmed: true,
    });
    await expect(hub.sendGmailDraft({ draftId: draft.id, confirmSend: true })).rejects.toThrow(/not found/i);
  });

  it('covers demo parity flows for Gmail, Calendar, Drive, Docs, and Sheets', async () => {
    const hub = createHubClient({ mode: 'demo', vaultDir: makeTmp() });

    // Gmail reply/forward/update/trash/labels
    const reply = await hub.createGmailDraft({ replyTo: 'demo-mail-1', body: 'Thanks Maya' });
    expect(reply.subject.startsWith('Re: ')).toBe(true);
    expect(reply.to).toBe('maya@arcstudio.dev');
    const fwd = await hub.createGmailDraft({ forward: 'demo-mail-1', to: 'alex@northstar.ai', body: 'FYI' });
    expect(fwd.subject.startsWith('Fwd: ')).toBe(true);
    expect(fwd.body).toContain('Forwarded message');
    const updated = await hub.updateGmailDraft({ draftId: reply.id, body: 'Updated body' });
    expect(updated.status).toBe('draft_updated');
    const trashed = await hub.trashGmailDraft(reply.id);
    expect(trashed.status).toBe('trashed');
    const archived = await hub.archiveGmailMessages(['demo-mail-1']);
    expect(archived.status).toBe('updated');
    const labeled = await hub.labelGmailMessages(['demo-mail-2'], { add: ['STARRED'], remove: ['UNREAD'] });
    expect(labeled.addedLabels).toEqual(['STARRED']);
    const read = await hub.markGmailMessagesRead(['demo-mail-2']);
    expect(read.mode).toBe('mark_read');

    // Calendar
    const evt = await hub.getCalendarEvent('demo-evt-2');
    expect(evt.meetLink).toContain('meet.google.com');
    const updatedEvt = await hub.updateCalendarEvent({ eventId: 'demo-evt-2', summary: 'Updated Title' });
    expect(updatedEvt.summary).toBe('Updated Title');
    const responded = await hub.respondCalendarEvent({ eventId: 'demo-evt-2', response: 'accepted' });
    expect(responded.myResponseStatus).toBe('accepted');
    const suggested = await hub.suggestCalendarTime({
      attendees: ['maya@arcstudio.dev'],
      durationMinutes: 30,
      maxSuggestions: 2,
    });
    expect(suggested.suggestions.length).toBe(2);
    const deleted = await hub.deleteCalendarEvent('demo-evt-4', { dryRun: true });
    expect(deleted.status).toBe('dry_run');

    // Drive
    const driveDoc = await hub.readDriveFile({ fileId: 'demo-doc-1' });
    expect(driveDoc.text).toContain('Multimodal Agent Benchmarks');
    const tmp = makeTmp();
    const uploadPath = path.join(tmp, 'notes.md');
    fs.writeFileSync(uploadPath, '# Demo upload');
    const uploaded = await hub.uploadDriveFile({ localPath: uploadPath, convert: true, folderId: 'demo-folder-inbox' });
    expect(uploaded.converted).toBe(true);
    expect(uploaded.mimeType).toBe('application/vnd.google-apps.document');
    const folder = await hub.mkdirDriveFolder({ name: 'Demo Folder' });
    expect(folder.mimeType).toBe('application/vnd.google-apps.folder');
    const moved = await hub.moveDriveFile({ fileId: uploaded.id, folderId: folder.id });
    expect(moved.status).toBe('moved');
    const shared = await hub.shareDriveFile({ fileId: uploaded.id, emails: ['a@example.com'], role: 'reader' });
    expect(shared.permissions[0].status).toBe('shared');

    // Docs
    const doc = await hub.readDoc('demo-doc-1');
    expect(doc.comments?.length).toBeGreaterThan(0);
    expect(doc.suggestions?.length).toBeGreaterThan(0);
    const appended = await hub.appendDoc({ documentId: 'demo-doc-1', content: '## New Section' });
    expect(appended.appendedChars).toBe(14);
    const replaced = await hub.replaceDoc({
      documentId: 'demo-doc-1',
      pairs: [{ old: '41% latency reduction', new: '45% latency reduction' }],
    });
    expect(replaced.mode).toBe('replace');
    await expect(
      hub.replaceDoc({ documentId: 'demo-doc-1', pairs: [{ old: 'no-such-text', new: 'x' }] })
    ).rejects.toThrow(/Exact match not found/i);
    const commented = await hub.commentDoc({
      documentId: 'demo-doc-1',
      quote: 'Executive Summary',
      body: 'Looks good',
    });
    expect(commented.status).toBe('commented');
    await expect(
      hub.commentDoc({ documentId: 'demo-doc-1', quote: 'missing quote', body: 'x' })
    ).rejects.toThrow(/Exact quote not found/i);

    // Sheets
    const sheetAppend = await hub.appendSheet({
      spreadsheetId: 'demo-sheet-1',
      range: 'Summary!A1:C1',
      values: [['Extra', '$1', 'New']],
    });
    expect(sheetAppend.updatedRows).toBe(1);
    const upsertExisting = await hub.upsertSheet({
      spreadsheetId: 'demo-sheet-1',
      key: 'Product',
      values: [{ Product: 'Google AI Pro', Status: 'Renewed' }],
    });
    expect(upsertExisting.updated).toBe(1);
    expect(upsertExisting.inserted).toBe(0);
    const upsertNew = await hub.upsertSheet({
      spreadsheetId: 'demo-sheet-1',
      key: 'Product',
      values: [{ Product: 'Gemini Ultra', 'Monthly Value': '$249', Status: 'Trial' }],
    });
    expect(upsertNew.inserted).toBe(1);
  });
});
