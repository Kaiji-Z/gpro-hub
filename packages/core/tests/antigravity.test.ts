import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createHubClient } from '../src/client.js';
import {
  inferQuotaPool,
  parseAntigravityModels,
  parseAntigravityRemoteStatus,
  parseAntigravityUsage,
  probeAntigravityUsage,
  recommendAntigravityTier,
  runAntigravityRemoteAgent,
  sanitizeAgyOutput,
} from '../src/services/antigravity.js';

const tmpDirs: string[] = [];
function makeTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpro-hub-agy-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

const REAL_SAMPLE = JSON.stringify({
  conversation_id: '',
  status: 'SUCCESS',
  response:
    'Gemini Models\tWeekly Limit Remaining\t94%\t2027-01-04T12:31:31Z\nGemini Models\tFive Hour Limit Remaining\t96%\t2026-12-29T12:11:22Z\nClaude and GPT models\tWeekly Limit Remaining\t100%\t\nClaude and GPT models\tFive Hour Limit Remaining\t100%\t\n',
  command: {
    name: 'usage',
    data: {
      description: 'Quota summary',
      groups: [
        {
          name: 'Gemini Models',
          buckets: [
            {
              id: 'gemini-weekly',
              name: 'Weekly Limit Remaining',
              window: 'weekly',
              remaining_fraction: 0.9392,
              reset_time: '2027-01-04T12:31:31Z',
            },
            {
              id: 'gemini-5h',
              name: 'Five Hour Limit Remaining',
              window: '5h',
              remaining_fraction: 0.9624,
              reset_time: '2026-12-29T12:11:22Z',
            },
          ],
        },
        {
          name: 'Claude and GPT models',
          buckets: [
            {
              id: '3p-weekly',
              name: 'Weekly Limit Remaining',
              window: 'weekly',
              remaining_fraction: 1,
            },
            {
              id: '3p-5h',
              name: 'Five Hour Limit Remaining',
              window: '5h',
              remaining_fraction: 1,
            },
          ],
        },
      ],
    },
  },
});

describe('Antigravity CLI /usage parser', () => {
  it('parses real structured command.data.groups output including omitted reset_time', () => {
    const parsed = parseAntigravityUsage(REAL_SAMPLE);
    expect(parsed.available).toBe(true);
    expect(parsed.source).toBe('cli');
    expect(parsed.buckets).toHaveLength(4);

    const g5 = parsed.buckets.find((b) => b.id === 'gemini-5h');
    expect(g5?.remainingPercent).toBe(96);
    expect(g5?.resetTime).toBe('2026-12-29T12:11:22Z');
    expect(g5?.window).toBe('5h');

    const gw = parsed.buckets.find((b) => b.id === 'gemini-weekly');
    expect(gw?.remainingPercent).toBe(94);

    const tp = parsed.buckets.find((b) => b.id === '3p-5h');
    expect(tp?.remainingPercent).toBe(100);
    expect(tp?.resetTime).toBeNull();
  });

  it('falls back to TSV response parsing when command.data.groups is absent', () => {
    const payload = JSON.stringify({
      response: 'Gemini Models\tFive Hour Limit Remaining\t82%\t2026-12-30T00:00:00Z\n',
    });
    const parsed = parseAntigravityUsage(payload);
    expect(parsed.available).toBe(true);
    expect(parsed.buckets[0]).toMatchObject({
      id: 'gemini-5h',
      remainingPercent: 82,
      resetTime: '2026-12-30T00:00:00Z',
    });
  });

  it('gracefully reports unavailable when agy binary is missing', async () => {
    const result = await probeAntigravityUsage({ binPath: '/nonexistent/agy-binary-check' });
    expect(result.available).toBe(false);
    expect(result.source).toBe('unavailable');
    expect(result.reason).toBe('not_installed');
    expect(result.buckets).toEqual([]);
    expect(recommendAntigravityTier(result).tier).toBe('unavailable');
  });

  it('recommends model tiers accurately across quota states', () => {
    const mkUsage = (g5: number, gw: number, p3: number) => ({
      available: true,
      source: 'demo' as const,
      probedAt: new Date().toISOString(),
      buckets: [
        { id: 'gemini-5h', groupName: 'Gemini', name: '5h', window: '5h' as const, remainingFraction: g5 / 100, remainingPercent: g5, resetTime: null },
        { id: 'gemini-weekly', groupName: 'Gemini', name: 'Weekly', window: 'weekly' as const, remainingFraction: gw / 100, remainingPercent: gw, resetTime: null },
        { id: '3p-5h', groupName: '3P', name: '5h', window: '5h' as const, remainingFraction: p3 / 100, remainingPercent: p3, resetTime: null },
      ],
    });

    expect(recommendAntigravityTier(mkUsage(80, 70, 90)).tier).toBe('heavy');
    expect(recommendAntigravityTier(mkUsage(40, 60, 90)).tier).toBe('conserve');
    expect(recommendAntigravityTier(mkUsage(15, 60, 85)).tier).toBe('use_3p');
  });

  it('parses agy models, remote-control status, and sanitizes leaked tokens', () => {
    const models = parseAntigravityModels(
      'Fetching available models...\ngemini-4-neon-high\tGemini Neon (High)\nclaude-sonnet-5-5-medium\tClaude Sonnet 5.5 (Medium)\n'
    );
    expect(models).toEqual([
      { id: 'gemini-4-neon-high', displayName: 'Gemini Neon (High)', pool: 'gemini' },
      { id: 'claude-sonnet-5-5-medium', displayName: 'Claude Sonnet 5.5 (Medium)', pool: '3p' },
    ]);
    expect(inferQuotaPool('claude-opus-5-5-high').id).toBe('3p');
    expect(inferQuotaPool('gemini-4-helium-low').id).toBe('gemini');

    const status = parseAntigravityRemoteStatus(
      'Daemon status: not running\nInstance name: not assigned yet'
    );
    expect(status.running).toBe(false);
    expect(status.daemonStatus).toBe('not running');

    const dirty =
      'Bearer ya29.abc123SECRET refresh=1//refresh_token_xyz GOCSPX-secretValue {"access_token":"tok123"}';
    const clean = sanitizeAgyOutput(dirty);
    expect(clean).not.toContain('ya29.abc123SECRET');
    expect(clean).not.toContain('1//refresh_token_xyz');
    expect(clean).not.toContain('GOCSPX-secretValue');
    expect(clean).not.toContain('tok123');
    expect(clean).toContain('[REDACTED]');
  });

  it('runs mocked agy --remote-agent, sanitizes output, handles missing binary and timeouts', async () => {
    const dir = makeTmp();
    const mockBin = path.join(dir, 'mock-agy');
    fs.writeFileSync(
      mockBin,
      `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args.includes('SLOW_TEST')) {
  setTimeout(() => process.exit(0), 5000);
} else {
  console.log(JSON.stringify({ conversation_id: 'conv-42', response: 'Done with Bearer ya29.should_redact' }));
}
`,
      { mode: 0o755 }
    );

    const ok = await runAntigravityRemoteAgent({
      prompt: 'Fix lint warning',
      model: 'gemini-4-neon-high',
      timeoutS: 10,
      binPath: mockBin,
    });
    expect(ok.status).toBe('succeeded');
    expect(ok.conversationId).toBe('conv-42');
    expect(ok.response).not.toContain('ya29.should_redact');
    expect(ok.response).toContain('[REDACTED]');

    await expect(
      runAntigravityRemoteAgent({
        prompt: 'Hi',
        binPath: path.join(dir, 'does-not-exist-agy'),
      })
    ).rejects.toThrow(/not installed/i);

    await expect(
      runAntigravityRemoteAgent({
        prompt: 'SLOW_TEST',
        timeoutS: 1,
        binPath: mockBin,
      })
    ).rejects.toThrow(/timeout/i);
  });

  it('gates HubClient.runAntigravityRemoteAgent behind confirm:true when requireConfirm is set', async () => {
    const hub = createHubClient({ mode: 'demo', vaultDir: makeTmp() });
    const unconfirmed = await hub.runAntigravityRemoteAgent({
      prompt: 'Refactor module',
      model: 'claude-sonnet-5-5-medium',
      requireConfirm: true,
    });
    expect(unconfirmed.status).toBe('confirmation_required');
    expect(unconfirmed.confirmed).toBe(false);
    expect(unconfirmed.quotaPool.id).toBe('3p');
    expect(unconfirmed.quotaPool.fiveHourRemainingPercent).toBe(92);

    const confirmed = await hub.runAntigravityRemoteAgent({
      prompt: 'Refactor module',
      model: 'claude-sonnet-5-5-medium',
      requireConfirm: true,
      confirm: true,
    });
    expect(confirmed.status).toBe('succeeded');
    expect(confirmed.confirmed).toBe(true);
  });

  it('returns structured unsupported result when agy exits 2 without print support in --remote-agent', async () => {
    const dir = makeTmp();
    const mockBin = path.join(dir, 'mock-agy-unsupported');
    fs.writeFileSync(
      mockBin,
      `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args.includes('OTHER_ERR')) {
  console.error('error: unexpected backend failure');
  process.exit(2);
}
console.error('error: --remote-agent does not support --print yet');
process.exit(2);
`,
      { mode: 0o755 }
    );

    const res = await runAntigravityRemoteAgent({
      prompt: 'Analyze repo with Bearer ya29.secret_prompt_token',
      model: 'gemini-4-neon-high',
      timeoutS: 10,
      binPath: mockBin,
      usage: {
        available: true,
        source: 'cli',
        probedAt: new Date().toISOString(),
        buckets: [
          {
            id: 'gemini-5h',
            groupName: 'Gemini Models',
            name: '5h',
            window: '5h',
            remainingFraction: 0.9,
            remainingPercent: 90,
            resetTime: null,
          },
          {
            id: 'gemini-weekly',
            groupName: 'Gemini Models',
            name: 'weekly',
            window: 'weekly',
            remainingFraction: 0.7,
            remainingPercent: 70,
            resetTime: null,
          },
        ],
      },
    });

    expect(res.status).toBe('unsupported');
    expect(res.reason).toBe(
      'Antigravity CLI does not support print mode in --remote-agent sessions yet (official limitation)'
    );
    expect(res.model).toBe('gemini-4-neon-high');
    expect(res.quotaPool).toEqual({
      id: 'gemini',
      name: 'Gemini Models',
      fiveHourRemainingPercent: 90,
      weeklyRemainingPercent: 70,
    });
    expect(res.manualCommand).toBe('agy --remote-agent --model gemini-4-neon-high');
    expect(res.remoteAgentsUrl).toBe('https://antigravity.google.com/');
    expect(res.message).toContain('agy --remote-agent --model gemini-4-neon-high');
    expect(res.promptFile).toBeDefined();
    expect(fs.existsSync(res.promptFile!)).toBe(true);
    const savedPrompt = fs.readFileSync(res.promptFile!, 'utf8');
    expect(savedPrompt).not.toContain('ya29.secret_prompt_token');
    expect(savedPrompt).toContain('[REDACTED]');
    fs.unlinkSync(res.promptFile!);

    await expect(
      runAntigravityRemoteAgent({
        prompt: 'OTHER_ERR',
        model: 'gemini-4-neon-high',
        timeoutS: 10,
        binPath: mockBin,
      })
    ).rejects.toThrow(/unexpected backend failure/i);
  });
});
