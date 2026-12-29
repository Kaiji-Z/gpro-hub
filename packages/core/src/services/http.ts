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
    let parsedMessage = text || response.statusText || 'Request failed';
    let parsedCode = `HTTP_${response.status}`;
    try {
      const json = JSON.parse(text) as {
        error?: { message?: string; status?: string; code?: number };
      };
      if (json.error?.message) parsedMessage = json.error.message;
      if (json.error?.status) parsedCode = json.error.status;
    } catch {
      parsedMessage = parsedMessage.slice(0, 320);
    }

    throw new GoogleApiError({
      service,
      status: response.status,
      code: parsedCode,
      message: parsedMessage,
      hint: hintOnStatus?.[response.status],
    });
  }

  if (!text.trim()) {
    return {} as T;
  }
  return JSON.parse(text) as T;
}
