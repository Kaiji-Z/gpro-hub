import { execFileCompat, crossSpawn, terminateProcess } from '../net/exec.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AntigravityBucket,
  AntigravityModelInfo,
  AntigravityRecommendation,
  AntigravityRemoteRunInput,
  AntigravityRemoteRunResult,
  AntigravityRemoteStatus,
  AntigravityUsage,
} from '../types.js';

export const ANTIGRAVITY_REMOTE_URL = 'https://antigravity.google/';
export const ANTIGRAVITY_REMOTE_AGENTS_WEB_URL = 'https://antigravity.google.com/';

const UNSUPPORTED_REMOTE_PRINT_RE =
  /does not support --print|not available in remote agent sessions/i;

function writeSanitizedPromptFile(sanitizedPrompt: string, outputDir?: string): string {
  const dir = outputDir ?? path.join(os.tmpdir(), 'gpro-hub-remote-prompts');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') {
    fs.chmodSync(dir, 0o700);
  }
  const filename = `prompt-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.md`;
  const filePath = path.join(dir, filename);
  fs.writeFileSync(filePath, sanitizedPrompt + '\n', { encoding: 'utf8', mode: 0o600 });
  if (process.platform !== 'win32') {
    fs.chmodSync(filePath, 0o600);
  }
  return filePath;
}

export function sanitizeAgyOutput(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/ya29\.[A-Za-z0-9\-._]+/g, '[REDACTED]')
    .replace(/1\/\/[A-Za-z0-9\-._]+/g, '[REDACTED]')
    .replace(/GOCSPX-[A-Za-z0-9\-._]+/g, '[REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED]')
    .replace(/\bsk-[A-Za-z0-9\-_]{16,}/g, '[REDACTED]')
    .replace(
      /("(?:access_token|refresh_token|id_token|client_secret|token|authorization|api_key|apiKey)"\s*:\s*")([^"]*)(")/gi,
      '$1[REDACTED]$3'
    );
}

export function inferQuotaPool(model?: string): { id: 'gemini' | '3p'; name: string } {
  if (model && /claude|gpt|openai|anthropic|sonnet|opus/i.test(model)) {
    return { id: '3p', name: 'Claude and GPT models' };
  }
  return { id: 'gemini', name: 'Gemini Models' };
}

export function parseAntigravityModels(rawOutput: string): AntigravityModelInfo[] {
  const models: AntigravityModelInfo[] = [];
  for (const line of sanitizeAgyOutput(rawOutput).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || /^fetching available models/i.test(trimmed)) continue;
    const cols = trimmed.split('\t');
    if (cols.length >= 2) {
      const id = cols[0].trim();
      const displayName = cols[1].trim();
      if (!id) continue;
      models.push({
        id,
        displayName: displayName || id,
        pool: inferQuotaPool(`${id} ${displayName}`).id,
      });
    }
  }
  return models;
}

export function parseAntigravityRemoteStatus(rawOutput: string): AntigravityRemoteStatus {
  const clean = sanitizeAgyOutput(rawOutput).trim();
  const statusMatch = clean.match(/Daemon status:\s*(.+)/i);
  const instanceMatch = clean.match(/Instance name:\s*(.+)/i);
  const daemonStatus = statusMatch?.[1]?.trim() || (clean ? clean.split(/\r?\n/)[0] : 'unknown');
  const running = /\brunning\b/i.test(daemonStatus) && !/not running/i.test(daemonStatus);
  return {
    available: true,
    running,
    daemonStatus,
    instanceName: instanceMatch?.[1]?.trim() || undefined,
    raw: clean,
  };
}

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

/**
 * Directories where GUI-launched processes (Tauri sidecar) may not see user-installed
 * CLIs such as `agy` or Node version managers, because desktop apps inherit a stale PATH.
 * Only existing directories are appended so PATH stays clean.
 */
function getEnrichedPath(): string {
  const home = os.homedir();
  const env = process.env;
  const windowsDirs = [
    env.APPDATA ? path.join(env.APPDATA, 'npm') : null,
    env.ProgramFiles ? path.join(env.ProgramFiles, 'nodejs') : null,
    env['ProgramFiles(x86)'] ? path.join(env['ProgramFiles(x86)'], 'nodejs') : null,
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Programs', 'Antigravity', 'bin') : null,
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Antigravity', 'bin') : null,
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Volta', 'bin') : null,
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links') : null,
    path.join(home, '.antigravity', 'bin'),
    path.join(home, 'scoop', 'shims'),
  ];
  const unixDirs = [
    path.join(home, '.local', 'bin'),
    path.join(home, '.npm-global', 'bin'),
    path.join(home, '.volta', 'bin'),
    path.join(home, '.local', 'share', 'fnm', 'aliases', 'default', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/snap/bin',
  ];
  const extras = (process.platform === 'win32' ? windowsDirs : unixDirs).filter(
    (dir): dir is string => dir !== null && fs.existsSync(dir)
  );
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
    execFileCompat(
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
              : sanitizeAgyOutput(err.message),
            buckets: [],
          });
          return;
        }
        resolve(parseAntigravityUsage(sanitizeAgyOutput(stdout)));
      }
    );
  });
}

export async function listAntigravityModels(options: {
  timeoutMs?: number;
  binPath?: string;
} = {}): Promise<AntigravityModelInfo[]> {
  const { timeoutMs = 20_000, binPath = 'agy' } = options;
  return await new Promise<AntigravityModelInfo[]>((resolve, reject) => {
    execFileCompat(
      binPath,
      ['models'],
      {
        timeout: timeoutMs,
        maxBuffer: 2 * 1024 * 1024,
        env: { ...process.env, PATH: getEnrichedPath() },
      },
      (err, stdout, stderr) => {
        if (err) {
          const code = (err as NodeJS.ErrnoException).code;
          if (code === 'ENOENT') {
            reject(new Error('Antigravity CLI (agy) is not installed or not in PATH. Install agy to list available models.'));
            return;
          }
          reject(new Error(`agy models failed: ${sanitizeAgyOutput(stderr || err.message).trim()}`));
          return;
        }
        resolve(parseAntigravityModels(stdout));
      }
    );
  });
}

export async function getAntigravityRemoteStatus(options: {
  timeoutMs?: number;
  binPath?: string;
} = {}): Promise<AntigravityRemoteStatus> {
  const { timeoutMs = 20_000, binPath = 'agy' } = options;
  return await new Promise<AntigravityRemoteStatus>((resolve) => {
    execFileCompat(
      binPath,
      ['remote-control', 'status'],
      {
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, PATH: getEnrichedPath() },
      },
      (err, stdout, stderr) => {
        if (err) {
          const code = (err as NodeJS.ErrnoException).code;
          const isMissing = code === 'ENOENT';
          resolve({
            available: false,
            running: false,
            daemonStatus: isMissing ? 'not installed' : 'error',
            raw: sanitizeAgyOutput(stderr || err.message).trim(),
            errorMessage: isMissing
              ? 'Antigravity CLI (agy) is not installed or not in PATH.'
              : sanitizeAgyOutput(err.message),
          });
          return;
        }
        resolve(parseAntigravityRemoteStatus(stdout));
      }
    );
  });
}

export async function runAntigravityRemoteAgent(
  input: AntigravityRemoteRunInput & {
    binPath?: string;
    usage?: AntigravityUsage;
  }
): Promise<AntigravityRemoteRunResult> {
  const model = input.model?.trim() || 'default';
  const poolInfo = inferQuotaPool(input.model);
  const fiveHour =
    input.usage?.buckets.find((b) => b.id === (poolInfo.id === '3p' ? '3p-5h' : 'gemini-5h'))
      ?.remainingPercent ?? null;
  const weekly =
    input.usage?.buckets.find((b) => b.id === (poolInfo.id === '3p' ? '3p-weekly' : 'gemini-weekly'))
      ?.remainingPercent ?? null;
  const quotaPool = {
    id: poolInfo.id,
    name: poolInfo.name,
    fiveHourRemainingPercent: fiveHour,
    weeklyRemainingPercent: weekly,
  };

  if (input.dryRun) {
    return {
      status: 'dry_run',
      confirmed: Boolean(input.confirm),
      model,
      quotaPool,
      message: `Dry run: would invoke agy --remote-agent using ${poolInfo.name} (${fiveHour ?? '—'}% 5h / ${weekly ?? '—'}% weekly remaining).`,
    };
  }

  const prompt = input.prompt.trim();
  if (!prompt) {
    throw new Error('Prompt cannot be empty.');
  }

  const binPath = input.binPath ?? 'agy';
  const timeoutS = Math.max(1, Math.min(3600, Number(input.timeoutS) || 300));
  const connectTimeoutMs = Math.max(100, Number(input.connectTimeoutMs) || 20_000);
  const overallTimeoutMs = timeoutS * 1000;
  const args = ['--remote-agent', '-p', prompt, '--output-format', 'json'];
  if (input.model?.trim()) {
    args.push('--model', input.model.trim());
  }
  args.push('--print-timeout', `${timeoutS}s`);

  const startedAt = Date.now();
  return await new Promise<AntigravityRemoteRunResult>((resolve, reject) => {
    let settled = false;
    let connected = false;
    let stdout = '';
    let stderr = '';

    const child = crossSpawn(binPath, args, {
      env: { ...process.env, PATH: getEnrichedPath() },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const clearTimers = () => {
      clearTimeout(connectTimer);
      clearTimeout(overallTimer);
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      clearTimers();
      terminateProcess(child);
      reject(new Error(sanitizeAgyOutput(message)));
    };

    const connectTimer = setTimeout(() => {
      if (!connected) {
        fail(`Antigravity remote-run timed out waiting for agy startup/connect after ${Math.round(connectTimeoutMs / 1000)}s.`);
      }
    }, connectTimeoutMs);
    connectTimer.unref?.();

    const overallTimer = setTimeout(() => {
      fail(`Antigravity remote-run exceeded overall timeout of ${timeoutS}s.`);
    }, overallTimeoutMs);
    overallTimer.unref?.();

    child.once('spawn', () => {
      connected = true;
      clearTimeout(connectTimer);
    });

    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < 4 * 1024 * 1024) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 512 * 1024) {
        stderr += chunk.toString('utf8');
      }
    });

    child.once('error', (err) => {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        fail('Antigravity CLI (agy) is not installed or not in PATH. Install agy to dispatch Remote Agents.');
        return;
      }
      fail(`Failed to start agy --remote-agent: ${err.message}`);
    });

    child.once('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimers();
      const cleanOut = sanitizeAgyOutput(stdout).trim();
      const cleanErr = sanitizeAgyOutput(stderr).trim();
      if (code !== 0) {
        if (UNSUPPORTED_REMOTE_PRINT_RE.test(cleanErr) || UNSUPPORTED_REMOTE_PRINT_RE.test(cleanOut)) {
          const promptFile = writeSanitizedPromptFile(sanitizeAgyOutput(prompt));
          const manualCommand = input.model?.trim()
            ? `agy --remote-agent --model ${input.model.trim()}`
            : 'agy --remote-agent';
          const reason =
            'Antigravity CLI does not support print mode in --remote-agent sessions yet (official limitation)';
          resolve({
            status: 'unsupported',
            confirmed: Boolean(input.confirm ?? true),
            reason,
            model,
            quotaPool,
            promptFile,
            manualCommand,
            remoteAgentsUrl: ANTIGRAVITY_REMOTE_AGENTS_WEB_URL,
            message: `Antigravity CLI does not support --print with --remote-agent yet. Run "${manualCommand}" in a terminal with the sanitized prompt at ${promptFile} or open ${ANTIGRAVITY_REMOTE_AGENTS_WEB_URL}.`,
          });
          return;
        }
        reject(new Error(`agy --remote-agent exited with code ${code}: ${cleanErr || cleanOut || 'unknown error'}`));
        return;
      }

      let conversationId: string | undefined;
      let responseText = cleanOut;
      try {
        const parsed = JSON.parse(cleanOut) as {
          conversation_id?: string;
          response?: string;
          error?: string;
        };
        if (parsed.error) {
          reject(new Error(`agy --remote-agent error: ${sanitizeAgyOutput(parsed.error)}`));
          return;
        }
        conversationId = parsed.conversation_id || undefined;
        responseText = sanitizeAgyOutput(
          typeof parsed.response === 'string' ? parsed.response : JSON.stringify(parsed)
        );
      } catch {
        // Non-JSON output falls back to sanitized stdout text.
      }

      resolve({
        status: 'succeeded',
        confirmed: true,
        model,
        quotaPool,
        conversationId,
        response: responseText,
        durationMs: Date.now() - startedAt,
      });
    });
  });
}
