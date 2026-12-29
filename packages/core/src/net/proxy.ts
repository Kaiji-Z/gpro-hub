import { execFileSync } from 'node:child_process';
import { EnvHttpProxyAgent, fetch as undiciFetch, setGlobalDispatcher, type Dispatcher } from 'undici';
import type { ProxySource, ProxyStatus } from '../types.js';

const REQUIRED_NO_PROXY = ['127.0.0.1', 'localhost', '::1'];

let activeDispatcher: Dispatcher | null = null;
let autoSetEnvProxyUrl: string | null = null;
let autoSetEnvProxySource: ProxySource | null = null;
let cachedStatus: ProxyStatus = {
  active: false,
  url: null,
  source: 'none',
  noProxy: REQUIRED_NO_PROXY.join(','),
};

export function sanitizeProxyUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) {
      parsed.username = '';
      parsed.password = '';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return raw.replace(/\/\/[^@/]+@/, '//').replace(/\/+$/, '');
  }
}

export function ensureLocalNoProxy(existing?: string): string {
  const entries = (existing ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const host of REQUIRED_NO_PROXY) {
    if (!entries.some((e) => e.toLowerCase() === host.toLowerCase())) {
      entries.push(host);
    }
  }
  return entries.join(',');
}

/**
 * Parse macOS `scutil --proxy` output and return an HTTP proxy URL when enabled.
 * Prefers HTTPSProxy when HTTPSEnable = 1, otherwise falls back to HTTPProxy.
 */
export function parseScutilProxyOutput(raw: string): string | null {
  if (!raw) return null;
  const map = new Map<string, string>();
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*:\s*(.+?)\s*$/);
    if (match) {
      map.set(match[1], match[2]);
    }
  }

  const httpsEnabled = map.get('HTTPSEnable') === '1';
  const httpsHost = map.get('HTTPSProxy');
  const httpsPort = map.get('HTTPSPort');
  if (httpsEnabled && httpsHost && httpsPort && /^\d+$/.test(httpsPort)) {
    return `http://${httpsHost}:${httpsPort}`;
  }

  const httpEnabled = map.get('HTTPEnable') === '1';
  const httpHost = map.get('HTTPProxy');
  const httpPort = map.get('HTTPPort');
  if (httpEnabled && httpHost && httpPort && /^\d+$/.test(httpPort)) {
    return `http://${httpHost}:${httpPort}`;
  }

  return null;
}

function defaultScutilRunner(): string | null {
  try {
    return execFileSync('scutil', ['--proxy'], {
      timeout: 2000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

/**
 * Parse Windows `reg query "HKCU\...\Internet Settings" /v ProxyEnable` (+ `/v ProxyServer`)
 * output and return a `host:port` proxy when manual proxying is enabled.
 * Handles per-protocol values such as `http=127.0.0.1:7890;https=127.0.0.1:7890`.
 * SOCKS-only proxies return null because the undici dispatcher here speaks HTTP proxies.
 */
export function parseWindowsProxyOutput(raw: string): string | null {
  if (!raw) return null;
  const values = new Map<string, string>();
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s+REG_[A-Z_]+\s+(.+?)\s*$/);
    if (match) {
      values.set(match[1], match[2]);
    }
  }

  if (values.get('ProxyEnable') !== '0x1') return null;
  const server = values.get('ProxyServer')?.trim();
  if (!server) return null;

  const pick = server.includes('=')
    ? Object.fromEntries(
        server
          .split(';')
          .map((part) => part.split('='))
          .map(([scheme, address]) => [scheme.trim().toLowerCase(), address?.trim() ?? ''])
      )
    : null;
  const candidate = pick ? (pick.https || pick.http || '') : server;
  if (!candidate || /^socks/i.test(candidate)) return null;

  return candidate.replace(/^https?:\/\//i, '');
}

function defaultRegRunner(): string | null {
  const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
  const query = (valueName: string): string => {
    try {
      return execFileSync('reg', ['query', key, '/v', valueName], {
        timeout: 2000,
        encoding: 'utf8',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      return '';
    }
  };
  const combined = query('ProxyEnable') + query('ProxyServer');
  return combined.trim() ? combined : null;
}

export function detectSystemProxy(options: {
  configProxyUrl?: string;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  scutilRunner?: () => string | null;
  regRunner?: () => string | null;
} = {}): ProxyStatus {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const noProxy = ensureLocalNoProxy(env.NO_PROXY || env.no_proxy);

  const normalize = (candidate: string | undefined | null, source: ProxySource): ProxyStatus | null => {
    const trimmed = candidate?.trim();
    if (!trimmed) return null;
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
    return {
      active: true,
      url: withScheme,
      source,
      noProxy,
    };
  };

  const fromConfig = normalize(options.configProxyUrl, 'config');
  if (fromConfig) return fromConfig;

  const envCandidate =
    env.GPRO_HUB_PROXY ||
    env.HTTPS_PROXY ||
    env.https_proxy ||
    env.HTTP_PROXY ||
    env.http_proxy;
  const fromEnv = normalize(envCandidate, 'env');
  if (fromEnv) return fromEnv;

  if (platform === 'darwin') {
    const raw = (options.scutilRunner ?? defaultScutilRunner)();
    const fromScutil = raw ? parseScutilProxyOutput(raw) : null;
    const status = normalize(fromScutil, 'macos-system');
    if (status) return status;
  }

  if (platform === 'win32') {
    const raw = (options.regRunner ?? defaultRegRunner)();
    const fromReg = raw ? parseWindowsProxyOutput(raw) : null;
    const status = normalize(fromReg, 'windows-system');
    if (status) return status;
  }

  return {
    active: false,
    url: null,
    source: 'none',
    noProxy,
  };
}

/**
 * Configure Node/undici global fetch dispatcher and env vars so Google API and OAuth
 * calls respect explicit config, environment variables, or the OS proxy settings
 * (macOS `scutil`, Windows Internet Settings registry).
 * Loopback addresses (127.0.0.1, localhost, ::1) are always bypassed.
 */
export function initProxySupport(configProxyUrl?: string): ProxyStatus {
  const detected = detectSystemProxy({ configProxyUrl });
  const noProxy = ensureLocalNoProxy(process.env.NO_PROXY || process.env.no_proxy);
  process.env.NO_PROXY = noProxy;
  process.env.no_proxy = noProxy;

  // Preserve the original detected source (e.g. 'macos-system') on repeat calls when the
  // env vars match the value we populated earlier, rather than flipping to 'env'.
  let effectiveSource: ProxySource = detected.source;
  if (
    detected.active &&
    detected.source === 'env' &&
    !configProxyUrl?.trim() &&
    !process.env.GPRO_HUB_PROXY?.trim() &&
    autoSetEnvProxyUrl &&
    autoSetEnvProxySource &&
    detected.url === autoSetEnvProxyUrl
  ) {
    effectiveSource = autoSetEnvProxySource;
  }

  if (detected.active && detected.url) {
    if (!process.env.HTTPS_PROXY && !process.env.https_proxy) {
      process.env.HTTPS_PROXY = detected.url;
      autoSetEnvProxyUrl = detected.url;
      autoSetEnvProxySource = effectiveSource;
    }
    if (!process.env.HTTP_PROXY && !process.env.http_proxy) {
      process.env.HTTP_PROXY = detected.url;
      if (!autoSetEnvProxyUrl) {
        autoSetEnvProxyUrl = detected.url;
        autoSetEnvProxySource = effectiveSource;
      }
    }
    try {
      const agent = new EnvHttpProxyAgent({
        httpProxy: detected.url,
        httpsProxy: detected.url,
        noProxy,
      });
      activeDispatcher = agent;
      setGlobalDispatcher(agent);
    } catch {
      activeDispatcher = null;
    }
    cachedStatus = {
      active: true,
      url: sanitizeProxyUrl(detected.url),
      source: effectiveSource,
      noProxy,
    };
  } else {
    activeDispatcher = null;
    cachedStatus = {
      active: false,
      url: null,
      source: 'none',
      noProxy,
    };
  }

  return { ...cachedStatus };
}

export function getProxyStatus(): ProxyStatus {
  return { ...cachedStatus };
}

/**
 * Fetch wrapper honoring the detected proxy dispatcher and enforcing a default timeout
 * so requests never hang indefinitely when a proxy is misconfigured or unreachable.
 */
export async function proxyFetch(
  url: string | URL,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = 20_000, signal, ...rest } = init;
  const effectiveSignal = signal ?? AbortSignal.timeout(timeoutMs);

  if (activeDispatcher) {
    return (await undiciFetch(url, {
      ...(rest as Parameters<typeof undiciFetch>[1]),
      signal: effectiveSignal,
      dispatcher: activeDispatcher,
    })) as unknown as Response;
  }
  return globalThis.fetch(url, { ...rest, signal: effectiveSignal });
}
