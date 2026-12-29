import type { CalendarEvent, CreateCalendarEventInput } from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { googleJsonFetch } from './http.js';

const CALENDAR_API = 'https://www.googleapis.com/calendar/v3/calendars/primary';

interface RawCalendarEvent {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  location?: string;
  description?: string;
  attendees?: Array<{ email?: string }>;
  htmlLink?: string;
  status?: string;
}

function mapEvent(raw: RawCalendarEvent): CalendarEvent {
  return {
    id: raw.id,
    summary: raw.summary ?? '(untitled event)',
    start: raw.start?.dateTime ?? raw.start?.date ?? '',
    end: raw.end?.dateTime ?? raw.end?.date ?? '',
    location: raw.location,
    description: raw.description,
    attendees: raw.attendees?.map((a) => a.email).filter((e): e is string => Boolean(e)),
    htmlLink: raw.htmlLink,
    status: raw.status,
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
      status: 'dry_run',
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawCalendarEvent>(`${CALENDAR_API}/events`, {
    service: 'calendar',
    method: 'POST',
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
    }),
  });

  return mapEvent(raw);
}
