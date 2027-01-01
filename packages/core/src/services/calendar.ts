import crypto from 'node:crypto';
import type {
  CalendarEvent,
  CalendarResponseStatus,
  CalendarTimeSuggestion,
  CreateCalendarEventInput,
  DeleteCalendarEventResult,
  RespondCalendarEventInput,
  SuggestCalendarTimeInput,
  SuggestCalendarTimeResult,
  UpdateCalendarEventInput,
} from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { readTokens } from '../vault/index.js';
import { googleJsonFetch } from './http.js';

const CALENDAR_API = 'https://www.googleapis.com/calendar/v3/calendars/primary';
const FREE_BUSY_API = 'https://www.googleapis.com/calendar/v3/freeBusy';
const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar'];
const CALENDAR_WRITE_SCOPES = ['https://www.googleapis.com/auth/calendar'];

interface RawAttendee {
  email?: string;
  responseStatus?: string;
  self?: boolean;
  organizer?: boolean;
  displayName?: string;
}

interface RawCalendarEvent {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  location?: string;
  description?: string;
  attendees?: RawAttendee[];
  htmlLink?: string;
  hangoutLink?: string;
  conferenceData?: {
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
  };
  status?: string;
}

function mapEvent(raw: RawCalendarEvent): CalendarEvent {
  const videoEntry = raw.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri;
  const selfAttendee = raw.attendees?.find((a) => a.self);
  return {
    id: raw.id,
    summary: raw.summary ?? '(untitled event)',
    start: raw.start?.dateTime ?? raw.start?.date ?? '',
    end: raw.end?.dateTime ?? raw.end?.date ?? '',
    location: raw.location,
    description: raw.description,
    attendees: raw.attendees?.map((a) => a.email).filter((e): e is string => Boolean(e)),
    htmlLink: raw.htmlLink,
    meetLink: raw.hangoutLink ?? videoEntry,
    status: raw.status,
    ...(selfAttendee?.responseStatus ? { myResponseStatus: selfAttendee.responseStatus } : {}),
  };
}

export async function listEvents(
  vaultDir: string,
  options: { timeMin?: string; timeMax?: string; maxResults?: number } = {}
): Promise<CalendarEvent[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const now = new Date();
  const timeMin = options.timeMin ?? now.toISOString();
  const timeMax = options.timeMax ?? new Date(now.getTime() + 7 * 86_400_000).toISOString();

  const url = new URL(`${CALENDAR_API}/events`);
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('timeMin', timeMin);
  url.searchParams.set('timeMax', timeMax);
  url.searchParams.set('maxResults', String(options.maxResults ?? 25));

  const res = await googleJsonFetch<{ items?: RawCalendarEvent[] }>(url.toString(), {
    service: 'calendar',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return (res.items ?? []).map(mapEvent);
}

export async function getEvent(vaultDir: string, eventId: string): Promise<CalendarEvent> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawCalendarEvent>(
    `${CALENDAR_API}/events/${encodeURIComponent(eventId)}`,
    {
      service: 'calendar',
      vaultDir,
      requiredScopes: CALENDAR_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  return mapEvent(raw);
}

export async function createEvent(
  vaultDir: string,
  input: CreateCalendarEventInput
): Promise<CalendarEvent> {
  if (input.dryRun) {
    return {
      id: `dryrun-event-${Date.now()}`,
      summary: input.summary,
      start: input.start,
      end: input.end,
      location: input.location,
      description: input.description,
      attendees: input.attendees,
      ...(input.withMeet ? { meetLink: 'https://meet.google.com/dry-run-meet' } : {}),
      status: 'dry_run',
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const url = input.withMeet
    ? `${CALENDAR_API}/events?conferenceDataVersion=1`
    : `${CALENDAR_API}/events`;
  const raw = await googleJsonFetch<RawCalendarEvent>(url, {
    service: 'calendar',
    method: 'POST',
    vaultDir,
    requiredScopes: CALENDAR_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: input.summary,
      description: input.description,
      location: input.location,
      start: { dateTime: input.start },
      end: { dateTime: input.end },
      ...(input.attendees?.length
        ? { attendees: input.attendees.map((email) => ({ email })) }
        : {}),
      ...(input.withMeet
        ? {
            conferenceData: {
              createRequest: {
                requestId: crypto.randomUUID(),
                conferenceSolutionKey: { type: 'hangoutsMeet' },
              },
            },
          }
        : {}),
    }),
  });

  return mapEvent(raw);
}

export async function updateEvent(
  vaultDir: string,
  input: UpdateCalendarEventInput
): Promise<CalendarEvent> {
  const hasChange =
    input.summary !== undefined ||
    input.start !== undefined ||
    input.end !== undefined ||
    input.description !== undefined ||
    input.location !== undefined ||
    input.attendees !== undefined;
  if (!hasChange) {
    throw new Error('calendar update requires at least one field to change (summary/start/end/description/location/attendees).');
  }

  if (input.dryRun) {
    return {
      id: input.eventId,
      summary: input.summary ?? '(dry-run update)',
      start: input.start ?? '',
      end: input.end ?? '',
      location: input.location,
      description: input.description,
      attendees: input.attendees,
      status: 'dry_run',
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const body: Record<string, unknown> = {};
  if (input.summary !== undefined) body.summary = input.summary;
  if (input.description !== undefined) body.description = input.description;
  if (input.location !== undefined) body.location = input.location;
  if (input.start !== undefined) body.start = { dateTime: input.start };
  if (input.end !== undefined) body.end = { dateTime: input.end };
  if (input.attendees !== undefined) body.attendees = input.attendees.map((email) => ({ email }));

  const raw = await googleJsonFetch<RawCalendarEvent>(
    `${CALENDAR_API}/events/${encodeURIComponent(input.eventId)}`,
    {
      service: 'calendar',
      method: 'PATCH',
      vaultDir,
      requiredScopes: CALENDAR_WRITE_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );
  return mapEvent(raw);
}

export async function deleteEvent(
  vaultDir: string,
  eventId: string,
  options: { dryRun?: boolean } = {}
): Promise<DeleteCalendarEventResult> {
  if (options.dryRun) {
    return { eventId, deleted: false, status: 'dry_run', dryRun: true };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  await googleJsonFetch(`${CALENDAR_API}/events/${encodeURIComponent(eventId)}`, {
    service: 'calendar',
    method: 'DELETE',
    vaultDir,
    requiredScopes: CALENDAR_WRITE_SCOPES,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return { eventId, deleted: true, status: 'deleted' };
}

export async function respondToEvent(
  vaultDir: string,
  input: RespondCalendarEventInput
): Promise<CalendarEvent> {
  const allowed: CalendarResponseStatus[] = ['accepted', 'declined', 'tentative'];
  if (!allowed.includes(input.response)) {
    throw new Error(`Invalid response "${input.response}". Use accepted, declined, or tentative.`);
  }
  if (input.dryRun) {
    return {
      id: input.eventId,
      summary: '(dry-run respond)',
      start: '',
      end: '',
      status: 'dry_run',
      myResponseStatus: input.response,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawCalendarEvent>(
    `${CALENDAR_API}/events/${encodeURIComponent(input.eventId)}`,
    {
      service: 'calendar',
      vaultDir,
      requiredScopes: CALENDAR_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const attendees = raw.attendees ?? [];
  if (attendees.length === 0) {
    throw new Error(`Calendar event "${input.eventId}" has no attendees to respond to.`);
  }
  const ownEmail = readTokens(vaultDir)?.email?.toLowerCase();
  let targetIndex = attendees.findIndex((a) => a.self);
  if (targetIndex === -1 && ownEmail) {
    targetIndex = attendees.findIndex((a) => a.email?.toLowerCase() === ownEmail);
  }
  if (targetIndex === -1) {
    throw new Error(`Could not identify your attendee entry on event "${input.eventId}".`);
  }
  const updatedAttendees = attendees.map((a, idx) =>
    idx === targetIndex ? { ...a, responseStatus: input.response } : a
  );

  const updated = await googleJsonFetch<RawCalendarEvent>(
    `${CALENDAR_API}/events/${encodeURIComponent(input.eventId)}`,
    {
      service: 'calendar',
      method: 'PATCH',
      vaultDir,
      requiredScopes: CALENDAR_WRITE_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ attendees: updatedAttendees }),
    }
  );
  return { ...mapEvent(updated), myResponseStatus: input.response };
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export async function suggestTime(
  vaultDir: string,
  input: SuggestCalendarTimeInput
): Promise<SuggestCalendarTimeResult> {
  const attendees = Array.from(new Set(input.attendees.map((e) => e.trim()).filter(Boolean)));
  if (attendees.length === 0) throw new Error('suggest-time requires at least one attendee email (--with).');
  const duration = Number(input.durationMinutes);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error('suggest-time requires a positive --duration <minutes>.');
  }
  const now = new Date();
  const defaultStart = new Date(now.getTime() + 60 * 60_000);
  defaultStart.setUTCMinutes(Math.ceil(defaultStart.getUTCMinutes() / 30) * 30, 0, 0);
  const timeMin = input.timeMin ?? defaultStart.toISOString();
  const timeMax = input.timeMax ?? new Date(new Date(timeMin).getTime() + 7 * 86_400_000).toISOString();
  if (new Date(timeMax).getTime() <= new Date(timeMin).getTime()) {
    throw new Error('timeMax must be after timeMin.');
  }
  const maxSuggestions = Math.max(1, Math.min(input.maxSuggestions ?? 5, 20));

  const { accessToken } = await getValidAccessToken(vaultDir);
  const res = await googleJsonFetch<{
    calendars?: Record<string, { busy?: Array<{ start: string; end: string }> }>;
  }>(FREE_BUSY_API, {
    service: 'calendar',
    method: 'POST',
    vaultDir,
    requiredScopes: CALENDAR_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      timeMin,
      timeMax,
      timeZone: 'UTC',
      items: [{ id: 'primary' }, ...attendees.map((id) => ({ id }))],
    }),
  });

  const busy: Array<{ calendar: string; start: string; end: string }> = [];
  for (const [calendar, info] of Object.entries(res.calendars ?? {})) {
    for (const interval of info.busy ?? []) {
      busy.push({ calendar, start: interval.start, end: interval.end });
    }
  }
  const busyRanges = busy.map((b) => ({ start: new Date(b.start).getTime(), end: new Date(b.end).getTime() }));

  const suggestions: CalendarTimeSuggestion[] = [];
  const startMs = new Date(timeMin).getTime();
  const endMs = new Date(timeMax).getTime();
  const durationMs = duration * 60_000;
  const slotStep = 30 * 60_000;
  let cursor = Math.ceil(startMs / slotStep) * slotStep;
  while (cursor + durationMs <= endMs && suggestions.length < maxSuggestions) {
    const startDate = new Date(cursor);
    const endDate = new Date(cursor + durationMs);
    const hour = startDate.getUTCHours();
    const endHour = endDate.getUTCHours();
    const sameUtcDay = startDate.getUTCDate() === endDate.getUTCDate();
    if (hour >= 9 && (endHour < 18 || (endHour === 18 && endDate.getUTCMinutes() === 0)) && sameUtcDay) {
      const slotStart = cursor;
      const slotEnd = cursor + durationMs;
      const conflict = busyRanges.some((b) => overlaps(slotStart, slotEnd, b.start, b.end));
      if (!conflict) {
        suggestions.push({ start: startDate.toISOString(), end: endDate.toISOString() });
      }
    }
    cursor += slotStep;
  }

  return {
    timeMin,
    timeMax,
    durationMinutes: duration,
    attendees,
    suggestions,
    busy,
    note: 'Simplified free/busy search: scans 30-minute steps within 09:00-18:00 UTC across primary and attendee calendars.',
  };
}
