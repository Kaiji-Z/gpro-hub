import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { AntigravityBucket, AntigravityRecommendation, AntigravityUsage } from '../types.js';

export const ANTIGRAVITY_REMOTE_URL = 'https://antigravity.google/';

export function recommendAntigravityTier(usage: AntigravityUsage): AntigravityRecommendation {
  if (!usage.available || usage.buckets.length === 0) {
    return {
      tier: 'unavailable',
      suggestedModel: 'agy CLI',
      headlineZh: '未检测到本地 Antigravity 额度信息',
      headlineEn: 'Local Antigravity quota unavailable',
      detailZh: '安装并登录 Antigravity CLI（agy）后即可查看实时 5 小时与每周额度，也可以直接打开云端代理。',
      detailEn: 'Install and sign in to Antigravity CLI (agy) to view live 5-hour and weekly pools, or launch Remote Agents directly.',
    };
  }

  const g5 = usage.buckets.find((b) => b.id === 'gemini-5h')?.remainingPercent ?? 100;
  const gw = usage.buckets.find((b) => b.id === 'gemini-weekly')?.remainingPercent ?? 100;
  const p3Five = usage.buckets.find((b) => b.id === '3p-5h')?.remainingPercent ?? 100;

  if (g5 < 25 && p3Five >= 50) {
    return {
      tier: 'use_3p',
      suggestedModel: 'Claude / GPT Pool',
      headlineZh: 'Gemini 5 小时余量偏低，建议先切到 Claude / GPT 池',
      headlineEn: 'Gemini 5h pool is low — switch to Claude / GPT pool',
      detailZh: `Gemini 5h 仅剩 ${g5}%，而独立的 Claude / GPT 5h 仍剩 ${p3Five}%，先用第三方池扛过恢复窗口。`,
      detailEn: `Gemini 5h is down to ${g5}% while the separate Claude / GPT 5h pool still has ${p3Five}% left.`,
    };
  }

  if (g5 < 50 || gw < 35) {
    return {
      tier: 'conserve',
      suggestedModel: 'Gemini Helium',
      headlineZh: '额度趋紧，日常任务优先选轻量模型 Gemini Helium',
      headlineEn: 'Quota tightening — prefer lightweight Gemini Helium',
      detailZh: `当前 Gemini 5h 剩 ${g5}%、周剩 ${gw}%。把重型 Orchestrator / Neon 留给复杂架构与调试步骤。`,
      detailEn: `Gemini is at ${g5}% (5h) and ${gw}% (weekly). Save Neon / Orchestrator for complex reasoning tasks.`,
    };
  }

  return {
    tier: 'heavy',
    suggestedModel: 'Gemini Neon / Orchestrator',
    headlineZh: '当前双池额度充裕，适合重型研发与云端异步任务',
    headlineEn: 'Healthy headroom across pools — great for deep work',
    detailZh: `Gemini 5h 剩 ${g5}%、周剩 ${gw}%，独立 Claude / GPT 5h 剩 ${p3Five}%，可放心使用深度推理或 Remote Agents。`,
    detailEn: `Gemini is at ${g5}% (5h) / ${gw}% (weekly) and Claude / GPT 5h is at ${p3Five}%.`,
  };
}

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
