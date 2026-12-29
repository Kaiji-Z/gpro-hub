import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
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
      expect(names.some((n) => n.includes('jules'))).toBe(false);
      expect(names).toHaveLength(24);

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
