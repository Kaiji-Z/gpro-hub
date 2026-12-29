import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { AntigravityBucket, AntigravityUsage } from '../types.js';

interface RawAgyBucket {
  id?: string;
  name?: string;
  description?: string;
  window?: string;
  remaining_fraction?: number;
  reset_time?: string | null;
}

interface RawAgyOutput {
  status?: string;
  response?: string;
  command?: {
    name?: string;
    data?: {
      description?: string;
      groups?: Array<{
        name?: string;
        description?: string;
        buckets?: RawAgyBucket[];
      }>;
    };
  };
}

function normalizeWindow(value?: string, id?: string): AntigravityBucket['window'] {
  if (value === '5h' || id?.endsWith('-5h')) return '5h';
  if (value === 'weekly' || id?.endsWith('-weekly')) return 'weekly';
  return 'other';
}

function parseTsvFallback(responseText?: string): AntigravityBucket[] {
  if (!responseText) return [];
  const buckets: AntigravityBucket[] = [];
  for (const line of responseText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const cols = trimmed.split('\t');
    if (cols.length < 3) continue;
    const [groupName, label, pctRaw, resetRaw] = cols;
    const pctNum = Number(pctRaw.replace('%', '').trim());
    if (!Number.isFinite(pctNum)) continue;
    const isGemini = /gemini/i.test(groupName);
    const is5h = /five hour|5h/i.test(label);
    const prefix = isGemini ? 'gemini' : '3p';
    const window: AntigravityBucket['window'] = is5h ? '5h' : /week/i.test(label) ? 'weekly' : 'other';
    buckets.push({
      id: `${prefix}-${window}`,
      groupName,
      name: label,
      window,
      remainingFraction: Math.max(0, Math.min(1, pctNum / 100)),
      remainingPercent: Math.round(Math.max(0, Math.min(100, pctNum))),
      resetTime: resetRaw?.trim() || null,
    });
  }
  return buckets;
}

export function parseAntigravityUsage(rawOutput: string): AntigravityUsage {
  const probedAt = new Date().toISOString();
  const trimmed = rawOutput.trim();
  if (!trimmed) {
    return {
      available: false,
      source: 'unavailable',
      probedAt,
      reason: 'empty_output',
      errorMessage: 'agy returned empty output.',
      buckets: [],
    };
  }

  let parsed: RawAgyOutput;
  try {
    parsed = JSON.parse(trimmed) as RawAgyOutput;
  } catch {
    const tsv = parseTsvFallback(trimmed);
    if (tsv.length > 0) {
      return {
        available: true,
        source: 'cli',
        probedAt,
        buckets: tsv,
      };
    }
    return {
      available: false,
      source: 'unavailable',
      probedAt,
      reason: 'parse_error',
      errorMessage: 'Unable to parse JSON output from agy /usage.',
      buckets: [],
    };
  }

  const groups = parsed.command?.data?.groups;
  const buckets: AntigravityBucket[] = [];

  if (Array.isArray(groups)) {
    for (const group of groups) {
      for (const b of group.buckets ?? []) {
        const fraction =
          typeof b.remaining_fraction === 'number' && Number.isFinite(b.remaining_fraction)
            ? Math.max(0, Math.min(1, b.remaining_fraction))
            : 0;
        buckets.push({
          id: b.id ?? `${group.name ?? 'group'}-${b.window ?? 'other'}`,
          groupName: group.name ?? 'Models',
          name: b.name ?? b.id ?? 'Quota',
          window: normalizeWindow(b.window, b.id),
          remainingFraction: fraction,
          remainingPercent: Math.round(fraction * 100),
          resetTime: b.reset_time ? b.reset_time : null,
          description: b.description,
        });
      }
    }
  }

  if (buckets.length === 0) {
    buckets.push(...parseTsvFallback(parsed.response));
  }

  return {
    available: buckets.length > 0,
    source: buckets.length > 0 ? 'cli' : 'unavailable',
    probedAt,
    reason: buckets.length > 0 ? undefined : 'no_buckets',
    errorMessage: buckets.length > 0 ? undefined : 'No usage buckets returned by agy.',
    description: parsed.command?.data?.description,
    buckets,
  };
}

function getEnrichedPath(): string {
  const home = os.homedir();
  const extras = [
    path.join(home, '.local', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
  ];
  const current = process.env.PATH ?? '';
  const merged = [...extras, ...current.split(path.delimiter).filter(Boolean)];
  return Array.from(new Set(merged)).join(path.delimiter);
}

export async function probeAntigravityUsage(options: {
  timeoutMs?: number;
  binPath?: string;
} = {}): Promise<AntigravityUsage> {
  const { timeoutMs = 8000, binPath = 'agy' } = options;

  return await new Promise<AntigravityUsage>((resolve) => {
    execFile(
      binPath,
      ['--print', '/usage', '--output-format', 'json'],
      {
        timeout: timeoutMs,
        maxBuffer: 2 * 1024 * 1024,
        env: {
          ...process.env,
          PATH: getEnrichedPath(),
        },
      },
      (err, stdout) => {
        if (err) {
          const code = (err as NodeJS.ErrnoException).code;
          const isMissing = code === 'ENOENT';
          resolve({
            available: false,
            source: 'unavailable',
            probedAt: new Date().toISOString(),
            reason: isMissing ? 'not_installed' : 'exec_error',
            errorMessage: isMissing
              ? 'Local agy CLI not found in PATH. Install Antigravity CLI to display live 5h/weekly quotas.'
              : err.message,
            buckets: [],
          });
          return;
        }
        resolve(parseAntigravityUsage(stdout));
      }
    );
  });
}
