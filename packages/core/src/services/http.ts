import { buildReauthUrl, findMissingScopes, parseScopeList } from '../auth/oauth.js';
import { proxyFetch } from '../net/proxy.js';
import type { NeedsReauthPayload, ScopePreset } from '../types.js';
import { readConfig, readTokens } from '../vault/index.js';

export class GoogleApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly service: string;
  readonly hint?: string;

  constructor(options: {
    message: string;
    status?: number;
    code?: string;
    service: string;
    hint?: string;
  }) {
    super(options.message);
    this.name = 'GoogleApiError';
    this.status = options.status ?? 500;
    this.code = options.code ?? 'API_ERROR';
    this.service = options.service;
    this.hint = options.hint;
  }
}

export class NeedsReauthError extends GoogleApiError {
  readonly state = 'needs_reauth' as const;
  readonly missingScopes: string[];
  readonly requiredScopes: string[];
  readonly grantedScopes: string[];
  readonly authUrl: string;
  readonly preset: ScopePreset;

  constructor(options: {
    service: string;
    missingScopes: string[];
    requiredScopes: string[];
    grantedScopes: string[];
    authUrl: string;
    preset: ScopePreset;
    message?: string;
    hint?: string;
  }) {
    const scopeList = options.missingScopes.join(', ') || options.requiredScopes.join(', ');
    super({
      service: options.service,
      status: 403,
      code: 'NEEDS_REAUTH',
      message:
        options.message ??
        `Missing OAuth scope(s) for ${options.service}: ${scopeList}. Re-authorize in Chrome to grant the new permissions.`,
      hint:
        options.hint ??
        'Open Needs You in gpro-hub or run Setup Wizard authorization to grant the updated scopes.',
    });
    this.name = 'NeedsReauthError';
    this.missingScopes = options.missingScopes;
    this.requiredScopes = options.requiredScopes;
    this.grantedScopes = options.grantedScopes;
    this.authUrl = options.authUrl;
    this.preset = options.preset;
  }

  toPayload(): NeedsReauthPayload {
    return {
      state: 'needs_reauth',
      service: this.service,
      missingScopes: this.missingScopes,
      requiredScopes: this.requiredScopes,
      grantedScopes: this.grantedScopes,
      authUrl: this.authUrl,
      preset: this.preset,
      message: this.message,
    };
  }
}

export function isInsufficientScopeResponse(
  status: number,
  code: string,
  message: string,
  rawBody: string
): boolean {
  if (status !== 403) return false;
  const hay = `${code} ${message} ${rawBody}`;
  return /ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions|insufficient\s+permission|insufficient\s+authentication\s+scopes/i.test(
    hay
  );
}

export function sanitizeErrorResponseBody(
  text: string,
  status: number,
  statusText?: string
): { message: string; code: string } {
  const trimmed = text.trim();
  const fallbackCode = `HTTP_${status}`;

  if (!trimmed) {
    return {
      code: fallbackCode,
      message: statusText || `HTTP ${status} request failed.`,
    };
  }

  try {
    const json = JSON.parse(trimmed) as {
      error?: { message?: string; status?: string; code?: number };
    };
    if (json.error?.message || json.error?.status) {
      return {
        code: json.error.status ?? fallbackCode,
        message: json.error.message ?? statusText ?? `HTTP ${status} request failed.`,
      };
    }
  } catch {
    // Non-JSON response falls through to HTML / plain-text handling.
  }

  if (/<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
    const label = statusText ? ` (${statusText})` : '';
    return {
      code: fallbackCode,
      message: `Google API returned HTTP ${status}${label} — endpoint unavailable or preview access not enabled.`,
    };
  }

  return {
    code: fallbackCode,
    message: trimmed.slice(0, 320),
  };
}

export async function googleJsonFetch<T>(
  url: string,
  init: RequestInit & {
    service: string;
    timeoutMs?: number;
    hintOnStatus?: Record<number, string>;
    vaultDir?: string;
    requiredScopes?: string[];
  }
): Promise<T> {
  const { service, timeoutMs = 20_000, hintOnStatus, vaultDir, requiredScopes, ...fetchInit } = init;

  let response: Response;
  try {
    response = await proxyFetch(url, { ...fetchInit, timeoutMs });
  } catch (err) {
    const e = err as Error & { name?: string; cause?: { code?: string } };
    const isTimeout = e.name === 'TimeoutError' || e.name === 'AbortError';
    throw new GoogleApiError({
      service,
      status: isTimeout ? 504 : 502,
      code: isTimeout ? 'NETWORK_TIMEOUT' : e.cause?.code ?? 'NETWORK_ERROR',
      message: isTimeout
        ? `Request to Google ${service} timed out after ${Math.round(timeoutMs / 1000)}s.`
        : `Unable to reach Google ${service}: ${e.message || 'network error'}`,
      hint: 'Check your system proxy (macOS Network settings / Windows Internet Options) or set GPRO_HUB_PROXY (for example http://127.0.0.1:7890).',
    });
  }

  const text = await response.text();

  if (!response.ok) {
    const parsed = sanitizeErrorResponseBody(text, response.status, response.statusText);
    if (response.status === 403) {
      const grantedScopes = vaultDir ? parseScopeList(readTokens(vaultDir)?.scope) : [];
      const missingScopes =
        requiredScopes && grantedScopes.length > 0
          ? findMissingScopes(grantedScopes, requiredScopes)
          : requiredScopes && vaultDir && readTokens(vaultDir)
            ? [...requiredScopes]
            : [];
      const isScopeError = isInsufficientScopeResponse(response.status, parsed.code, parsed.message, text);
      if (isScopeError || missingScopes.length > 0) {
        const preset: ScopePreset = vaultDir ? readConfig(vaultDir).scopePreset : 'workspace';
        const effectiveMissing = missingScopes.length > 0 ? missingScopes : (requiredScopes ?? []);
        throw new NeedsReauthError({
          service,
          missingScopes: effectiveMissing,
          requiredScopes: requiredScopes ?? [],
          grantedScopes,
          authUrl: vaultDir ? buildReauthUrl(vaultDir, preset) : '',
          preset,
          message: parsed.message,
          hint: hintOnStatus?.[403],
        });
      }
    }
    throw new GoogleApiError({
      service,
      status: response.status,
      code: parsed.code,
      message: parsed.message,
      hint: hintOnStatus?.[response.status],
    });
  }

  if (!text.trim()) {
    return {} as T;
  }
  return JSON.parse(text) as T;
}

async function throwGoogleErrorResponse(params: {
  response: Response;
  text: string;
  service: string;
  vaultDir?: string;
  requiredScopes?: string[];
  hintOnStatus?: Record<number, string>;
}): Promise<never> {
  const { response, text, service, vaultDir, requiredScopes, hintOnStatus } = params;
  const parsed = sanitizeErrorResponseBody(text, response.status, response.statusText);
  if (response.status === 403) {
    const grantedScopes = vaultDir ? parseScopeList(readTokens(vaultDir)?.scope) : [];
    const missingScopes =
      requiredScopes && grantedScopes.length > 0
        ? findMissingScopes(grantedScopes, requiredScopes)
        : requiredScopes && vaultDir && readTokens(vaultDir)
          ? [...requiredScopes]
          : [];
    const isScopeError = isInsufficientScopeResponse(response.status, parsed.code, parsed.message, text);
    if (isScopeError || missingScopes.length > 0) {
      const preset: ScopePreset = vaultDir ? readConfig(vaultDir).scopePreset : 'workspace';
      const effectiveMissing = missingScopes.length > 0 ? missingScopes : (requiredScopes ?? []);
      throw new NeedsReauthError({
        service,
        missingScopes: effectiveMissing,
        requiredScopes: requiredScopes ?? [],
        grantedScopes,
        authUrl: vaultDir ? buildReauthUrl(vaultDir, preset) : '',
        preset,
        message: parsed.message,
        hint: hintOnStatus?.[403],
      });
    }
  }
  throw new GoogleApiError({
    service,
    status: response.status,
    code: parsed.code,
    message: parsed.message,
    hint: hintOnStatus?.[response.status],
  });
}

export async function googleTextFetch(
  url: string,
  init: {
    service: string;
    method?: string;
    headers?: Record<string, string>;
    timeoutMs?: number;
    vaultDir?: string;
    requiredScopes?: string[];
    hintOnStatus?: Record<number, string>;
  }
): Promise<string> {
  const { service, timeoutMs = 20_000, vaultDir, requiredScopes, hintOnStatus, ...rest } = init;
  let response: Response;
  try {
    response = await proxyFetch(url, { ...rest, timeoutMs });
  } catch (err) {
    const e = err as Error & { name?: string; cause?: { code?: string } };
    const isTimeout = e.name === 'TimeoutError' || e.name === 'AbortError';
    throw new GoogleApiError({
      service,
      status: isTimeout ? 504 : 502,
      code: isTimeout ? 'NETWORK_TIMEOUT' : e.cause?.code ?? 'NETWORK_ERROR',
      message: isTimeout
        ? `Request to Google ${service} timed out after ${Math.round(timeoutMs / 1000)}s.`
        : `Unable to reach Google ${service}: ${e.message || 'network error'}`,
      hint: 'Check your system proxy (macOS Network settings / Windows Internet Options) or set GPRO_HUB_PROXY (for example http://127.0.0.1:7890).',
    });
  }
  const text = await response.text();
  if (!response.ok) {
    await throwGoogleErrorResponse({ response, text, service, vaultDir, requiredScopes, hintOnStatus });
  }
  return text;
}

export async function googleBytesFetch(
  url: string,
  init: {
    service: string;
    method?: string;
    headers?: Record<string, string>;
    timeoutMs?: number;
    vaultDir?: string;
    requiredScopes?: string[];
    hintOnStatus?: Record<number, string>;
  }
): Promise<{ data: Buffer; contentType: string }> {
  const { service, timeoutMs = 30_000, vaultDir, requiredScopes, hintOnStatus, ...rest } = init;
  let response: Response;
  try {
    response = await proxyFetch(url, { ...rest, timeoutMs });
  } catch (err) {
    const e = err as Error & { name?: string; cause?: { code?: string } };
    const isTimeout = e.name === 'TimeoutError' || e.name === 'AbortError';
    throw new GoogleApiError({
      service,
      status: isTimeout ? 504 : 502,
      code: isTimeout ? 'NETWORK_TIMEOUT' : e.cause?.code ?? 'NETWORK_ERROR',
      message: isTimeout
        ? `Request to Google ${service} timed out after ${Math.round(timeoutMs / 1000)}s.`
        : `Unable to reach Google ${service}: ${e.message || 'network error'}`,
      hint: 'Check your system proxy (macOS Network settings / Windows Internet Options) or set GPRO_HUB_PROXY (for example http://127.0.0.1:7890).',
    });
  }
  const arrayBuffer = await response.arrayBuffer();
  const data = Buffer.from(arrayBuffer);
  if (!response.ok) {
    await throwGoogleErrorResponse({
      response,
      text: data.toString('utf8'),
      service,
      vaultDir,
      requiredScopes,
      hintOnStatus,
    });
  }
  return { data, contentType: response.headers.get('content-type') ?? '' };
}
