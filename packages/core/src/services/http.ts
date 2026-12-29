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
  init: RequestInit & { service: string; hintOnStatus?: Record<number, string> }
): Promise<T> {
  const { service, hintOnStatus, ...fetchInit } = init;
  const response = await fetch(url, fetchInit);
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
      // Keep raw error snippet trimmed.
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
