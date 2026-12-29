import { describe, expect, it } from 'vitest';
import { DEFAULT_OAUTH_LOOPBACK_TIMEOUT_MS } from '../src/auth/oauth.js';
import { sanitizeErrorResponseBody } from '../src/services/http.js';
import {
  NOTEBOOK_API,
  parseNotebookListResponse,
  parseNotebookSourcesResponse,
} from '../src/services/notebook.js';

describe('Gemini Notebook v1 API, HTML error sanitization, and OAuth timeout', () => {
  it('uses the official v1 base URL', () => {
    expect(NOTEBOOK_API).toBe('https://notebook.googleapis.com/v1');
  });

  it('defensively parses notebooks and items response shapes', () => {
    const standard = parseNotebookListResponse({
      notebooks: [
        { name: 'notebooks/nb-1', title: 'Alpha Research', sourceCount: 4 },
      ],
    });
    expect(standard[0]).toMatchObject({
      id: 'nb-1',
      title: 'Alpha Research',
      sourceCount: 4,
      chromeUrl: 'https://notebooklm.google.com/notebook/nb-1',
    });

    const alt = parseNotebookListResponse({
      items: [
        { id: 'nb-2', displayName: 'Beta Notes' },
      ],
    });
    expect(alt[0]).toMatchObject({
      id: 'nb-2',
      name: 'notebooks/nb-2',
      title: 'Beta Notes',
      sourceCount: 0,
    });
  });

  it('defensively parses sources and items response shapes', () => {
    const parsed = parseNotebookSourcesResponse(
      {
        items: [
          { id: 's-1', displayName: 'Talk', uri: 'https://www.youtube.com/watch?v=abc123' },
          { name: 'notebooks/nb-1/sources/s-2', title: 'Doc Notes', textContent: 'Hello world' },
        ],
      },
      'nb-1'
    );
    expect(parsed[0]).toMatchObject({
      id: 's-1',
      title: 'Talk',
      type: 'youtube',
      url: 'https://www.youtube.com/watch?v=abc123',
    });
    expect(parsed[1]).toMatchObject({
      id: 's-2',
      title: 'Doc Notes',
      type: 'text',
      preview: 'Hello world',
    });
  });

  it('sanitizes HTML error pages and preserves structured JSON API errors', () => {
    const html = '<!DOCTYPE html><html lang=en><head><title>Error 404 (Not Found)!!1</title></head><body>Not found</body></html>';
    const sanitized = sanitizeErrorResponseBody(html, 404, 'Not Found');
    expect(sanitized.code).toBe('HTTP_404');
    expect(sanitized.message).not.toMatch(/<html|<!doctype/i);
    expect(sanitized.message).toContain('HTTP 404');

    const jsonErr = sanitizeErrorResponseBody(
      JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'API has not been used' } }),
      403,
      'Forbidden'
    );
    expect(jsonErr).toEqual({
      code: 'PERMISSION_DENIED',
      message: 'API has not been used',
    });
  });

  it('sets default OAuth loopback timeout to 15 minutes', () => {
    expect(DEFAULT_OAUTH_LOOPBACK_TIMEOUT_MS).toBe(15 * 60 * 1000);
  });
});
