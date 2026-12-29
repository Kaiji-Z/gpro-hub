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

  it('enforces draft-only Gmail guardrail (no send method exists)', async () => {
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
  });
});
