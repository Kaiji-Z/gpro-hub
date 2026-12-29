import { describe, expect, it } from 'vitest';
import {
  parseAntigravityUsage,
  probeAntigravityUsage,
  recommendAntigravityTier,
} from '../src/services/antigravity.js';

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
});
