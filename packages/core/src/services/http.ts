import { proxyFetch } from '../net/proxy.js';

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
  init: RequestInit & { service: string; timeoutMs?: number; hintOnStatus?: Record<number, string> }
): Promise<T> {
  const { service, timeoutMs = 20_000, hintOnStatus, ...fetchInit } = init;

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
      hint: 'Check your macOS system proxy or set GPRO_HUB_PROXY (for example http://127.0.0.1:7890).',
    });
  }

  const text = await response.text();

  if (!response.ok) {
    const parsed = sanitizeErrorResponseBody(text, response.status, response.statusText);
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
