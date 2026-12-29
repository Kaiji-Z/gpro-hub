import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHubClient, saveTokens } from '@gpro-hub/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createServerApp } from '../src/app.js';

const tmpDirs: string[] = [];
function makeTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpro-hub-server-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('@gpro-hub/server HTTP API', () => {
  it('serves all active 9-pillar demo routes cleanly', async () => {
    const hub = createHubClient({ mode: 'demo', vaultDir: makeTmp() });
    const app = createServerApp({ hub });

    const health = await app.request('/api/health');
    expect(health.status).toBe(200);
    expect((await health.json()).mode).toBe('demo');

    const radar = await app.request('/api/radar');
    expect(radar.status).toBe(200);
    const radarBody = await radar.json();
    expect(radarBody.services).toHaveLength(9);

    const brief = await app.request('/api/scenarios/morning-brief?lang=zh');
    expect(brief.status).toBe(200);
    expect((await brief.json()).markdown).toContain('每日早报');

    const draft = await app.request('/api/gmail/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: 'test@example.com',
        subject: 'Draft Check',
        body: 'Saved safely as draft.',
      }),
    });
    expect(draft.status).toBe(200);
    expect((await draft.json()).status).toBe('draft_created');

    const quota = await app.request('/api/drive/quota');
    expect(quota.status).toBe(200);
    expect((await quota.json()).planLabel).toContain('5 TB');

    const tasks = await app.request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'API test task' }),
    });
    expect(tasks.status).toBe(200);
    expect((await tasks.json()).title).toBe('API test task');

    const notebooks = await app.request('/api/notebooks');
    expect(notebooks.status).toBe(200);
    expect((await notebooks.json()).notebooks.length).toBeGreaterThan(0);

    const plan = await app.request('/api/scenarios/antigravity-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'zh' }),
    });
    expect(plan.status).toBe(200);
    expect((await plan.json()).remoteAgentsUrl).toBe('https://antigravity.google/');

    const flow = await app.request('/api/flow/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: 'Server test' }),
    });
    expect(flow.status).toBe(200);
    expect((await flow.json()).checkedInToday).toBe(true);

    const ingest = await app.request('/api/scenarios/deep-research-to-notebook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentId: 'demo-doc-1', notebookId: 'nb-agent-benchmarks' }),
    });
    expect(ingest.status).toBe(200);
    expect((await ingest.json()).chromeNotebookUrl).toContain('notebooklm.google.com');

    // Retired Jules routes should return 404
    const retired = await app.request('/api/jules/sessions');
    expect(retired.status).toBe(404);
  });

  it('never leaks raw secrets through /api/setup/status and omits --demo when OAuth is connected', async () => {
    const vault = makeTmp();
    const hub = createHubClient({ mode: 'demo', vaultDir: vault });
    const app = createServerApp({ hub });

    const rawSecret = 'GOCSPX-TOP-SECRET-TOKEN-999999';
    const importRes = await app.request('/api/setup/client-secret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        json: JSON.stringify({
          installed: {
            client_id: '123456789-xyz.apps.googleusercontent.com',
            project_id: 'test-proj',
            client_secret: rawSecret,
          },
        }),
      }),
    });
    expect(importRes.status).toBe(200);
    expect(await importRes.text()).not.toContain(rawSecret);

    const rawRefresh = '1//VERY-SECRET-REFRESH-TOKEN';
    saveTokens(vault, {
      access_token: 'ya29.secret',
      refresh_token: rawRefresh,
      email: 'live@example.com',
    });

    const statusRes = await app.request('/api/setup/status');
    const statusText = await statusRes.text();
    expect(statusRes.status).toBe(200);
    expect(statusText).not.toContain(rawSecret);
    expect(statusText).not.toContain(rawRefresh);

    const statusJson = JSON.parse(statusText);
    expect(statusJson.proxy).toBeDefined();
    expect(statusJson.links.antigravityRemote).toBe('https://antigravity.google/');
    expect(statusJson.integrations.mcpJson).not.toContain('--demo');
    expect(statusJson.integrations.cliQuickstart).not.toContain('--demo');
  });

  it('blindly imports client_secret*.json via POST /api/setup/import-downloads without leaking secrets', async () => {
    const vault = makeTmp();
    const downloads = makeTmp();
    const rawSecret = 'GOCSPX-ROUTE-SECRET-XYZ789';
    const filePath = path.join(downloads, 'client_secret_route.json');
    fs.writeFileSync(
      filePath,
      JSON.stringify({
        installed: {
          client_id: '555-route.apps.googleusercontent.com',
          project_id: 'route-proj-01',
          client_secret: rawSecret,
        },
      })
    );

    const hub = createHubClient({ mode: 'demo', vaultDir: vault });
    const app = createServerApp({ hub });

    const res = await app.request('/api/setup/import-downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ downloadsDir: downloads }),
    });
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toContain(rawSecret);
    const json = JSON.parse(text);
    expect(json.ok).toBe(true);
    expect(json.projectId).toBe('route-proj-01');
    expect(json.removedSource).toBe(true);
    expect(fs.existsSync(filePath)).toBe(false);
  });
});
