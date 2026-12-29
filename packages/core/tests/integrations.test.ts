import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockProxyFetch = vi.hoisted(() => vi.fn());
vi.mock('../src/net/proxy.js', () => ({
  initProxySupport: () => ({ active: false, url: null, source: 'none', noProxy: '127.0.0.1,localhost,::1' }),
  getProxyStatus: () => ({ active: false, url: null, source: 'none', noProxy: '127.0.0.1,localhost,::1' }),
  proxyFetch: mockProxyFetch,
}));

import {
  SCOPE_PRESETS,
  findMissingScopes,
  getOAuthReauthState,
  normalizeScope,
} from '../src/auth/oauth.js';
import { createEvent } from '../src/services/calendar.js';
import { computeUpcomingBirthdays, listUpcomingBirthdays, searchContacts } from '../src/services/contacts.js';
import { NeedsReauthError, isInsufficientScopeResponse } from '../src/services/http.js';
import { createMeetSpace } from '../src/services/meet.js';
import {
  createSpreadsheet,
  parseTabularValues,
  readSheet,
  writeSheet,
} from '../src/services/sheets.js';
import {
  createPresentation,
  parseMarkdownOutline,
  readPresentation,
} from '../src/services/slides.js';
import { saveClientSecret, saveTokens, updateConfig } from '../src/vault/index.js';

const tmpDirs: string[] = [];
function makeVault(scope = 'openid email profile'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpro-hub-int-'));
  tmpDirs.push(dir);
  saveClientSecret(dir, {
    installed: {
      client_id: '12345-test.apps.googleusercontent.com',
      project_id: 'gpro-test',
      client_secret: 'GOCSPX-TEST-NEVER-LEAK',
      redirect_uris: ['http://127.0.0.1'],
    },
  });
  saveTokens(dir, {
    access_token: 'ya29.valid-test-token',
    refresh_token: '1//refresh-test',
    expiry_date: Date.now() + 3600_000,
    scope,
  });
  return dir;
}

function mockJsonResponse(body: unknown, status = 200, statusText = 'OK'): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  mockProxyFetch.mockReset();
});

afterEach(() => {
  while (tmpDirs.length > 0) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('Sheets integration', () => {
  it('parses JSON 2D arrays and RFC-4180 CSV with quotes and escaped quotes', () => {
    expect(parseTabularValues('[["A",1],["B",null]]')).toEqual([
      ['A', '1'],
      ['B', ''],
    ]);
    expect(parseTabularValues('Name,Note\n"Chen, Maya","Said ""hi"""\r\nAlex,Ready')).toEqual([
      ['Name', 'Note'],
      ['Chen, Maya', 'Said "hi"'],
      ['Alex', 'Ready'],
    ]);
    expect(() => parseTabularValues('')).toThrow(/empty/i);
  });

  it('supports dryRun and mocked live read/write/create calls', async () => {
    const vault = makeVault('openid https://www.googleapis.com/auth/spreadsheets');
    const dryWrite = await writeSheet(vault, {
      spreadsheetId: 'sheet-1',
      range: 'Sheet1!A1:B2',
      values: [['k', 'v'], ['a', '1']],
      dryRun: true,
    });
    expect(dryWrite).toMatchObject({ dryRun: true, updatedRows: 2, updatedCells: 4 });

    const dryCreate = await createSpreadsheet(vault, { title: 'Dry Sheet', dryRun: true });
    expect(dryCreate.dryRun).toBe(true);
    expect(dryCreate.spreadsheetUrl).toContain('spreadsheets/d/');

    const fetchMock = mockProxyFetch
      .mockResolvedValueOnce(
        mockJsonResponse({
          range: 'Sheet1!A1:B2',
          majorDimension: 'ROWS',
          values: [['Product', 'Price'], ['AI Pro', '$19.99']],
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          spreadsheetId: 'sheet-1',
          updatedRange: 'Sheet1!A1:B2',
          updatedRows: 2,
          updatedColumns: 2,
          updatedCells: 4,
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          spreadsheetId: 'sheet-new',
          spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-new/edit',
          properties: { title: 'Live Sheet' },
          sheets: [{ properties: { title: 'Data' } }],
        })
      );

    const read = await readSheet(vault, { spreadsheetId: 'sheet-1', range: 'Sheet1!A1:B2' });
    expect(read.values[1]).toEqual(['AI Pro', '$19.99']);

    const wrote = await writeSheet(vault, {
      spreadsheetId: 'sheet-1',
      range: 'Sheet1!A1:B2',
      values: [['k', 'v'], ['a', '1']],
    });
    expect(wrote.updatedCells).toBe(4);
    expect(String(fetchMock.mock.calls[1][0])).toContain('valueInputOption=USER_ENTERED');

    const created = await createSpreadsheet(vault, { title: 'Live Sheet', sheetTitles: ['Data'] });
    expect(created.spreadsheetId).toBe('sheet-new');
    expect(created.sheetTitles).toEqual(['Data']);
  });
});

describe('Slides integration', () => {
  it('parses Markdown outline into slides', () => {
    const slides = parseMarkdownOutline(
      '# Title Slide\n- One\n- Two\n\n## Second\nParagraph line\n---\n### Third\n* Bullet A'
    );
    expect(slides).toHaveLength(3);
    expect(slides[0]).toEqual({ title: 'Title Slide', bullets: ['One', 'Two'] });
    expect(slides[1]).toEqual({ title: 'Second', bullets: ['Paragraph line'] });
    expect(slides[2]).toEqual({ title: 'Third', bullets: ['Bullet A'] });
  });

  it('builds placeholderIdMappings batchUpdate on create and reads slide text', async () => {
    const vault = makeVault('openid https://www.googleapis.com/auth/presentations');
    const dry = await createPresentation(vault, {
      title: 'Dry Deck',
      outlineMarkdown: '# Intro\n- Point',
      dryRun: true,
    });
    expect(dry.dryRun).toBe(true);
    expect(dry.slideCount).toBe(1);

    const fetchMock = mockProxyFetch
      .mockResolvedValueOnce(
        mockJsonResponse({
          presentationId: 'pres-123',
          title: 'Launch Deck',
          slides: [{ objectId: 'default_p1' }],
        })
      )
      .mockResolvedValueOnce(mockJsonResponse({ replies: [] }))
      .mockResolvedValueOnce(
        mockJsonResponse({
          presentationId: 'pres-123',
          title: 'Launch Deck',
          slides: [
            {
              objectId: 'gpro_slide_1',
              pageElements: [
                {
                  shape: {
                    placeholder: { type: 'TITLE' },
                    text: { textElements: [{ textRun: { content: 'Welcome\n' } }] },
                  },
                },
                {
                  shape: {
                    placeholder: { type: 'BODY' },
                    text: { textElements: [{ textRun: { content: '• Hello world\n' } }] },
                  },
                },
              ],
              slideProperties: {
                notesPage: {
                  pageElements: [
                    {
                      shape: {
                        placeholder: { type: 'BODY' },
                        text: { textElements: [{ textRun: { content: 'Speaker note' } }] },
                      },
                    },
                  ],
                },
              },
            },
          ],
        })
      );

    const created = await createPresentation(vault, {
      title: 'Launch Deck',
      outlineMarkdown: '# Welcome\n- Hello world',
    });
    expect(created.presentationId).toBe('pres-123');
    const batchBody = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    expect(batchBody.requests[0].createSlide.placeholderIdMappings).toBeDefined();
    expect(batchBody.requests.some((r: { deleteObject?: { objectId: string } }) => r.deleteObject?.objectId === 'default_p1')).toBe(true);

    const read = await readPresentation(vault, 'pres-123');
    expect(read.slides[0]).toMatchObject({
      title: 'Welcome',
      bodyText: '• Hello world',
      notesText: 'Speaker note',
    });
  });
});

describe('People (Contacts) integration', () => {
  it('handles Dec -> Jan year wrap-around, Feb 29, and turningAge in computeUpcomingBirthdays', () => {
    const now = new Date('2026-12-29T00:00:00Z');
    const list = computeUpcomingBirthdays(
      [
        {
          resourceName: 'people/1',
          names: [{ displayName: 'January Friend' }],
          birthdays: [{ date: { year: 1990, month: 1, day: 10 } }],
        },
        {
          resourceName: 'people/2',
          names: [{ displayName: 'Today Friend' }],
          birthdays: [{ date: { month: 12, day: 29 } }],
        },
        {
          resourceName: 'people/3',
          names: [{ displayName: 'Too Far' }],
          birthdays: [{ date: { year: 1985, month: 4, day: 15 } }],
        },
      ],
      30,
      now
    );
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ name: 'Today Friend', daysUntil: 0, nextOccurrence: '2026-12-29' });
    expect(list[1]).toMatchObject({
      name: 'January Friend',
      daysUntil: 12,
      nextOccurrence: '2027-01-10',
      turningAge: 37,
    });

    const leapList = computeUpcomingBirthdays(
      [{ resourceName: 'people/4', names: [{ displayName: 'Leap' }], birthdays: [{ date: { month: 2, day: 29 } }] }],
      5,
      new Date('2026-02-26T00:00:00Z')
    );
    expect(leapList[0]).toMatchObject({ name: 'Leap', nextOccurrence: '2026-02-28', daysUntil: 2 });
  });

  it('calls People search and connections endpoints cleanly', async () => {
    const vault = makeVault('openid https://www.googleapis.com/auth/contacts.readonly');
    mockProxyFetch
      .mockResolvedValueOnce(
        mockJsonResponse({
          results: [
            {
              person: {
                resourceName: 'people/c1',
                names: [{ displayName: 'Maya Chen' }],
                emailAddresses: [{ value: 'maya@example.com' }],
                birthdays: [{ date: { year: 1994, month: 1, day: 5 } }],
              },
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          connections: [
            {
              resourceName: 'people/c1',
              names: [{ displayName: 'Maya Chen' }],
              birthdays: [{ date: { year: 1994, month: 1, day: 5 } }],
            },
          ],
        })
      );

    const contacts = await searchContacts(vault, 'Maya');
    expect(contacts[0]).toMatchObject({ name: 'Maya Chen', birthday: '1994-01-05' });

    const bdays = await listUpcomingBirthdays(vault, { days: 15, now: new Date('2026-12-29T00:00:00Z') });
    expect(bdays[0]).toMatchObject({ name: 'Maya Chen', daysUntil: 7 });
  });
});

describe('Meet & Calendar --meet integration', () => {
  it('supports dryRun and mocked live Meet v2 space creation plus Calendar conferenceData', async () => {
    const vault = makeVault(
      'openid https://www.googleapis.com/auth/meetings.space.created https://www.googleapis.com/auth/calendar'
    );
    const dryMeet = await createMeetSpace(vault, { title: 'Standup', dryRun: true });
    expect(dryMeet.dryRun).toBe(true);
    expect(dryMeet.meetingUri).toContain('meet.google.com');

    const dryCal = await createEvent(vault, {
      summary: 'Sync',
      start: '2026-12-30T10:00:00Z',
      end: '2026-12-30T10:30:00Z',
      withMeet: true,
      dryRun: true,
    });
    expect(dryCal.meetLink).toContain('meet.google.com');

    const fetchMock = mockProxyFetch
      .mockResolvedValueOnce(
        mockJsonResponse({
          name: 'spaces/abc-space',
          meetingCode: 'abc-defg-hij',
          meetingUri: 'https://meet.google.com/abc-defg-hij',
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: 'evt-1',
          summary: 'Sync',
          start: { dateTime: '2026-12-30T10:00:00Z' },
          end: { dateTime: '2026-12-30T10:30:00Z' },
          hangoutLink: 'https://meet.google.com/cal-meet-xyz',
        })
      );

    const space = await createMeetSpace(vault, { title: 'Standup' });
    expect(space).toMatchObject({
      endpoint: 'meet_v2',
      meetingUri: 'https://meet.google.com/abc-defg-hij',
    });

    const evt = await createEvent(vault, {
      summary: 'Sync',
      start: '2026-12-30T10:00:00Z',
      end: '2026-12-30T10:30:00Z',
      withMeet: true,
    });
    expect(String(fetchMock.mock.calls[1][0])).toContain('conferenceDataVersion=1');
    const calBody = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    expect(calBody.conferenceData.createRequest.conferenceSolutionKey.type).toBe('hangoutsMeet');
    expect(evt.meetLink).toBe('https://meet.google.com/cal-meet-xyz');
  });
});

describe('needs_reauth detection and structured error path', () => {
  it('detects missing scopes and returns structured NeedsReauthError without leaking client_secret', async () => {
    const vault = makeVault('openid email profile https://www.googleapis.com/auth/drive');
    const state = getOAuthReauthState(vault);
    expect(state.needsReauth).toBe(true);
    expect(state.missingScopes).toContain('https://www.googleapis.com/auth/spreadsheets');
    expect(state.missingScopes).toContain('https://www.googleapis.com/auth/presentations');
    expect(state.missingScopes).toContain('https://www.googleapis.com/auth/meetings.space.created');
    expect(state.reauthUrl).toContain('accounts.google.com');
    expect(state.reauthUrl).not.toContain('GOCSPX-TEST-NEVER-LEAK');

    expect(
      isInsufficientScopeResponse(403, 'PERMISSION_DENIED', 'Request had insufficient authentication scopes.', '')
    ).toBe(true);

    mockProxyFetch.mockResolvedValueOnce(
      mockJsonResponse(
        {
          error: {
            code: 403,
            status: 'PERMISSION_DENIED',
            message: 'Request had insufficient authentication scopes.',
            details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }],
          },
        },
        403,
        'Forbidden'
      )
    );

    let caught: unknown;
    try {
      await readSheet(vault, { spreadsheetId: 's1', range: 'A1:B2' });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(NeedsReauthError);
    const payload = (caught as NeedsReauthError).toPayload();
    expect(payload.state).toBe('needs_reauth');
    expect(payload.missingScopes).toContain('https://www.googleapis.com/auth/spreadsheets');
    expect(payload.authUrl).toContain('accounts.google.com');
    expect(JSON.stringify(payload)).not.toContain('GOCSPX-TEST-NEVER-LEAK');
  });

  it('treats OIDC email/profile aliases and userinfo.* scopes as equivalent', () => {
    expect(normalizeScope('email')).toBe('https://www.googleapis.com/auth/userinfo.email');
    expect(normalizeScope('profile')).toBe('https://www.googleapis.com/auth/userinfo.profile');
    expect(normalizeScope('https://www.googleapis.com/auth/userinfo.email')).toBe(
      'https://www.googleapis.com/auth/userinfo.email'
    );

    expect(
      findMissingScopes(
        ['openid', 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/userinfo.profile'],
        ['openid', 'email', 'profile']
      )
    ).toEqual([]);
    expect(
      findMissingScopes(
        ['openid', 'email', 'profile'],
        ['openid', 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/userinfo.profile']
      )
    ).toEqual([]);

    const expandedWorkspace = SCOPE_PRESETS.workspace.map((s) =>
      s === 'email'
        ? 'https://www.googleapis.com/auth/userinfo.email'
        : s === 'profile'
          ? 'https://www.googleapis.com/auth/userinfo.profile'
          : s
    );
    const completeVault = makeVault(expandedWorkspace.join(' '));
    updateConfig(completeVault, { scopePreset: 'workspace' });
    const okState = getOAuthReauthState(completeVault);
    expect(okState.missingScopes).toEqual([]);
    expect(okState.needsReauth).toBe(false);

    const missingSheetsVault = makeVault(
      expandedWorkspace.filter((s) => s !== 'https://www.googleapis.com/auth/spreadsheets').join(' ')
    );
    updateConfig(missingSheetsVault, { scopePreset: 'workspace' });
    const missingState = getOAuthReauthState(missingSheetsVault);
    expect(missingState.needsReauth).toBe(true);
    expect(missingState.missingScopes).toEqual(['https://www.googleapis.com/auth/spreadsheets']);
  });
});
