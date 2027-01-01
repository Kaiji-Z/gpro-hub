import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { AGENT_SURFACE_REGISTRY } from '@gpro-hub/core';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterEach, describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliPath = path.resolve(__dirname, '../dist/cli.js');

const tmpDirs: string[] = [];
function makeTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpro-hub-cli-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('gpro-hub CLI & MCP stdio server', () => {
  it('outputs structured JSON for CLI --demo --json and honors --dry-run', async () => {
    const vault = makeTmp();
    const { stdout: radarOut } = await execFileAsync('node', [
      cliPath,
      'radar',
      '--demo',
      '--json',
      '--vault',
      vault,
    ]);
    const radar = JSON.parse(radarOut);
    expect(radar.mode).toBe('demo');
    expect(radar.driveQuota.planLabel).toContain('5 TB');

    const { stdout: draftOut } = await execFileAsync('node', [
      cliPath,
      'gmail',
      'draft',
      '--demo',
      '--json',
      '--vault',
      vault,
      '--to',
      'maya@arcstudio.dev',
      '--subject',
      'Dry run test',
      '--body',
      'Checking safety rail',
      '--dry-run',
    ]);
    const draft = JSON.parse(draftOut);
    expect(draft.status).toBe('dry_run');

    const { stdout: planOut } = await execFileAsync('node', [
      cliPath,
      'scenario',
      'quota-plan',
      '--demo',
      '--json',
      '--vault',
      vault,
    ]);
    const plan = JSON.parse(planOut);
    expect(plan.remoteAgentsUrl).toBe('https://antigravity.google/');
    expect(plan.recommendation.tier).toBe('heavy');

    // New V0.1.4 CLI commands
    const { stdout: sheetOut } = await execFileAsync('node', [
      cliPath, 'sheets', 'read', 'demo-sheet-1', '--range', 'Summary!A1:C3', '--demo', '--json', '--vault', vault,
    ]);
    expect(JSON.parse(sheetOut).values.length).toBeGreaterThan(0);

    const { stdout: bdayOut } = await execFileAsync('node', [
      cliPath, 'people', 'birthdays', '--days', '30', '--demo', '--json', '--vault', vault,
    ]);
    expect(JSON.parse(bdayOut).length).toBeGreaterThanOrEqual(2);

    const { stdout: meetOut } = await execFileAsync('node', [
      cliPath, 'meet', 'create', '--title', 'CLI Sync', '--demo', '--json', '--vault', vault, '--dry-run',
    ]);
    expect(JSON.parse(meetOut).meetingUri).toContain('meet.google.com');

    const { stdout: calMeetOut } = await execFileAsync('node', [
      cliPath, 'calendar', 'create', '--summary', 'With Meet', '--start', '2026-12-30T10:00:00Z', '--end', '2026-12-30T10:30:00Z', '--meet', '--demo', '--json', '--vault', vault, '--dry-run',
    ]);
    expect(JSON.parse(calMeetOut).meetLink).toContain('meet.google.com');

    const promptFile = path.join(vault, 'prompt.md');
    fs.writeFileSync(promptFile, 'Check remote agent status');
    const { stdout: agyRunOut } = await execFileAsync('node', [
      cliPath, 'antigravity', 'remote-run', '--prompt-file', promptFile, '--demo', '--json', '--vault', vault, '--dry-run',
    ]);
    expect(JSON.parse(agyRunOut).status).toBe('dry_run');

    // Workspace parity commands (demo mode)
    const { stdout: suggestOut } = await execFileAsync('node', [
      cliPath, 'calendar', 'suggest-time', '--with', 'maya@arcstudio.dev', '--duration', '30', '--max', '2', '--demo', '--json', '--vault', vault,
    ]);
    expect(JSON.parse(suggestOut).suggestions).toHaveLength(2);

    const { stdout: archiveOut } = await execFileAsync('node', [
      cliPath, 'gmail', 'archive', 'demo-mail-1', '--demo', '--json', '--vault', vault, '--dry-run',
    ]);
    expect(JSON.parse(archiveOut).status).toBe('dry_run');

    const { stdout: mkdirOut } = await execFileAsync('node', [
      cliPath, 'drive', 'mkdir', 'Reports', '--demo', '--json', '--vault', vault, '--dry-run',
    ]);
    expect(JSON.parse(mkdirOut).name).toBe('Reports');

    const { stdout: docsAppendOut } = await execFileAsync('node', [
      cliPath, 'docs', 'append', 'demo-doc-1', '--content', 'Appendix', '--demo', '--json', '--vault', vault, '--dry-run',
    ]);
    expect(JSON.parse(docsAppendOut).dryRun).toBe(true);

    const pairsFile = path.join(vault, 'pairs.json');
    fs.writeFileSync(pairsFile, JSON.stringify([{ old: 'Executive Summary', new: 'Summary' }]));
    const { stdout: docsReplaceOut } = await execFileAsync('node', [
      cliPath, 'docs', 'replace', 'demo-doc-1', '--pairs-file', pairsFile, '--suggest', '--demo', '--json', '--vault', vault, '--dry-run',
    ]);
    expect(JSON.parse(docsReplaceOut).mode).toBe('suggestion');

    const { stdout: sheetsUpsertOut } = await execFileAsync('node', [
      cliPath, 'sheets', 'upsert', 'demo-sheet-1', '--key', 'Product', '--values', JSON.stringify([{ Product: 'Google AI Pro', Status: 'Renewed' }]), '--demo', '--json', '--vault', vault, '--dry-run',
    ]);
    expect(JSON.parse(sheetsUpsertOut).dryRun).toBe(true);

    // gmail send must refuse without explicit --confirm-send and exit non-zero
    await expect(
      execFileAsync('node', [
        cliPath, 'gmail', 'send', 'demo-draft-1', '--demo', '--json', '--vault', vault, '--dry-run',
      ])
    ).rejects.toMatchObject({ code: 1 });
  });

  it('connects via MCP stdio transport, lists tools, and invokes demo tools', async () => {
    const vault = makeTmp();
    const transport = new StdioClientTransport({
      command: 'node',
      args: [cliPath, 'mcp', '--demo', '--vault', vault],
    });
    const client = new Client({ name: 'vitest-mcp-client', version: '1.0.0' });
    await client.connect(transport);

    try {
      const list = await client.listTools();
      const names = list.tools.map((t) => t.name);
      expect(names).toContain('gpro_radar');
      expect(names).toContain('gpro_gmail_create_draft');
      expect(names).toContain('gpro_scenario_morning_brief');
      expect(names).toContain('gpro_flow_create_pack');
      expect(names).toContain('gpro_gmail_send');
      expect(names).toContain('gpro_calendar_suggest_time');
      expect(names).toContain('gpro_drive_upload');
      expect(names).toContain('gpro_docs_replace');
      expect(names).toContain('gpro_sheets_upsert');
      expect(names.some((n) => n.includes('jules'))).toBe(false);
      expect(names).toHaveLength(58);
      const registryNames = AGENT_SURFACE_REGISTRY.map((e) => e.mcpTool).sort();
      expect([...names].sort()).toEqual(registryNames);

      const remoteRunTool = list.tools.find((t) => t.name === 'gpro_antigravity_remote_run');
      expect(remoteRunTool?.description).toContain('unsupported');
      expect(remoteRunTool?.description).toContain('agy <= 1.6.5');

      const sheetsRes = await client.callTool({
        name: 'gpro_sheets_write',
        arguments: { spreadsheetId: 'demo-sheet-1', range: 'A1:B2', values: 'A,B\n1,2', dryRun: true },
      });
      expect(JSON.parse((sheetsRes.content as Array<{ text: string }>)[0].text).dryRun).toBe(true);

      const slidesRes = await client.callTool({
        name: 'gpro_slides_create',
        arguments: { title: 'Deck', outlineMarkdown: '# One\n- Bullet', dryRun: true },
      });
      expect(JSON.parse((slidesRes.content as Array<{ text: string }>)[0].text).slideCount).toBe(1);

      const bdayRes = await client.callTool({ name: 'gpro_people_birthdays', arguments: { days: 30 } });
      expect(JSON.parse((bdayRes.content as Array<{ text: string }>)[0].text).length).toBeGreaterThanOrEqual(2);

      const meetRes = await client.callTool({ name: 'gpro_meet_create', arguments: { dryRun: true } });
      expect(JSON.parse((meetRes.content as Array<{ text: string }>)[0].text).meetingUri).toContain('meet.google.com');

      const modelsRes = await client.callTool({ name: 'gpro_antigravity_models', arguments: {} });
      expect(JSON.parse((modelsRes.content as Array<{ text: string }>)[0].text).length).toBeGreaterThan(0);

      const unconfirmedRun = await client.callTool({
        name: 'gpro_antigravity_remote_run',
        arguments: { prompt: 'Test task', model: 'gemini-4-neon-high' },
      });
      const unconfirmedJson = JSON.parse((unconfirmedRun.content as Array<{ text: string }>)[0].text);
      expect(unconfirmedJson.status).toBe('confirmation_required');
      expect(unconfirmedJson.quotaPool.id).toBe('gemini');

      const confirmedRun = await client.callTool({
        name: 'gpro_antigravity_remote_run',
        arguments: { prompt: 'Test task', model: 'gemini-4-neon-high', confirm: true },
      });
      expect(JSON.parse((confirmedRun.content as Array<{ text: string }>)[0].text).status).toBe('succeeded');

      const radarRes = await client.callTool({ name: 'gpro_radar', arguments: {} });
      const radarText = (radarRes.content as Array<{ text: string }>)[0].text;
      expect(JSON.parse(radarText).mode).toBe('demo');

      const draftRes = await client.callTool({
        name: 'gpro_gmail_create_draft',
        arguments: {
          to: 'alex@northstar.ai',
          subject: 'MCP Draft Test',
          body: 'Safe draft only.',
          dryRun: true,
        },
      });
      const draftText = (draftRes.content as Array<{ text: string }>)[0].text;
      expect(JSON.parse(draftText).status).toBe('dry_run');

      const replyDraftRes = await client.callTool({
        name: 'gpro_gmail_create_draft',
        arguments: { replyTo: 'demo-mail-1', replyAll: true, body: 'Reply body', dryRun: true },
      });
      const replyDraft = JSON.parse((replyDraftRes.content as Array<{ text: string }>)[0].text);
      expect(replyDraft.subject.startsWith('Re: ')).toBe(true);

      const unconfirmedSend = await client.callTool({
        name: 'gpro_gmail_send',
        arguments: { draftId: 'demo-draft-1' },
      });
      expect(unconfirmedSend.isError).toBe(true);
      expect((unconfirmedSend.content as Array<{ text: string }>)[0].text).toMatch(/confirmation/i);

      const confirmedDrySend = await client.callTool({
        name: 'gpro_gmail_send',
        arguments: { draftId: 'demo-draft-1', confirmSend: true, dryRun: true },
      });
      expect(JSON.parse((confirmedDrySend.content as Array<{ text: string }>)[0].text).status).toBe('dry_run');

      const suggestRes = await client.callTool({
        name: 'gpro_calendar_suggest_time',
        arguments: { attendees: ['maya@arcstudio.dev'], durationMinutes: 30, maxSuggestions: 2 },
      });
      expect(JSON.parse((suggestRes.content as Array<{ text: string }>)[0].text).suggestions.length).toBe(2);

      const upsertRes = await client.callTool({
        name: 'gpro_sheets_upsert',
        arguments: {
          spreadsheetId: 'demo-sheet-1',
          key: 'Product',
          values: [{ Product: 'Google AI Pro', Status: 'Renewed' }],
          dryRun: true,
        },
      });
      expect(JSON.parse((upsertRes.content as Array<{ text: string }>)[0].text).dryRun).toBe(true);

      const briefRes = await client.callTool({
        name: 'gpro_scenario_morning_brief',
        arguments: { language: 'en' },
      });
      const briefText = (briefRes.content as Array<{ text: string }>)[0].text;
      expect(JSON.parse(briefText).markdown).toContain('Morning Brief');
    } finally {
      await client.close();
    }
  });
});
