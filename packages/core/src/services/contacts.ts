import { getValidAccessToken } from '../auth/oauth.js';
import type { ContactSummary, UpcomingBirthday } from '../types.js';
import { googleJsonFetch } from './http.js';

const PEOPLE_SEARCH_API = 'https://people.googleapis.com/v1/people:searchContacts';
const PEOPLE_CONNECTIONS_API = 'https://people.googleapis.com/v1/people/me/connections';
export const CONTACTS_SCOPES = ['https://www.googleapis.com/auth/contacts.readonly'];

export interface RawBirthdayEntry {
  date?: {
    year?: number;
    month?: number;
    day?: number;
  };
  text?: string;
}

export interface RawPerson {
  resourceName?: string;
  names?: Array<{ displayName?: string }>;
  emailAddresses?: Array<{ value?: string }>;
  phoneNumbers?: Array<{ value?: string }>;
  organizations?: Array<{ name?: string; title?: string }>;
  birthdays?: RawBirthdayEntry[];
}

interface RawPersonResult {
  person?: RawPerson;
}

function formatBirthdayLabel(b?: RawBirthdayEntry): string | undefined {
  const d = b?.date;
  if (!d || !d.month || !d.day) return b?.text;
  const mm = String(d.month).padStart(2, '0');
  const dd = String(d.day).padStart(2, '0');
  return d.year ? `${d.year}-${mm}-${dd}` : `${mm}-${dd}`;
}

export function searchPersonToSummary(p: RawPerson): ContactSummary {
  return {
    resourceName: p.resourceName ?? '',
    name: p.names?.[0]?.displayName ?? p.emailAddresses?.[0]?.value ?? 'Unnamed',
    email: p.emailAddresses?.[0]?.value,
    phone: p.phoneNumbers?.[0]?.value,
    organization: p.organizations?.[0]?.name,
    title: p.organizations?.[0]?.title,
    birthday: formatBirthdayLabel(p.birthdays?.[0]),
  };
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function toUtcDate(year: number, month: number, day: number): Date {
  const safeDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return new Date(Date.UTC(year, month - 1, safeDay));
}

function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Pure helper computing upcoming birthdays within the next `days` calendar days.
 * Handles Dec -> Jan year wrap-around and Feb 29 non-leap fallback cleanly.
 */
export function computeUpcomingBirthdays(
  people: RawPerson[],
  days = 30,
  now = new Date()
): UpcomingBirthday[] {
  const windowDays = Math.max(0, Math.floor(days));
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const baseYear = todayUtc.getUTCFullYear();
  const results: UpcomingBirthday[] = [];

  for (const person of people) {
    const bEntry = person.birthdays?.find((b) => b.date?.month && b.date?.day);
    if (!bEntry?.date?.month || !bEntry.date.day) continue;
    const { year: birthYear, month, day } = bEntry.date;

    let candidate = toUtcDate(baseYear, month, day);
    if (candidate.getTime() < todayUtc.getTime()) {
      candidate = toUtcDate(baseYear + 1, month, day);
    }

    const daysUntil = Math.round((candidate.getTime() - todayUtc.getTime()) / 86_400_000);
    if (daysUntil > windowDays) continue;

    const mm = String(month).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    results.push({
      resourceName: person.resourceName ?? '',
      name: person.names?.[0]?.displayName ?? person.emailAddresses?.[0]?.value ?? 'Unnamed',
      email: person.emailAddresses?.[0]?.value,
      birthday: birthYear ? `${birthYear}-${mm}-${dd}` : `${mm}-${dd}`,
      nextOccurrence: formatIsoDate(candidate),
      daysUntil,
      ...(birthYear && birthYear > 1900 ? { turningAge: candidate.getUTCFullYear() - birthYear } : {}),
    });
  }

  return results.sort((a, b) => a.daysUntil - b.daysUntil || a.name.localeCompare(b.name));
}

export async function searchContacts(
  vaultDir: string,
  query: string,
  pageSize = 10
): Promise<ContactSummary[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const url = new URL(PEOPLE_SEARCH_API);
  url.searchParams.set('query', query);
  url.searchParams.set('pageSize', String(pageSize));
  url.searchParams.set('readMask', 'names,emailAddresses,phoneNumbers,organizations,birthdays');

  const res = await googleJsonFetch<{ results?: RawPersonResult[] }>(url.toString(), {
    service: 'contacts',
    vaultDir,
    requiredScopes: CONTACTS_SCOPES,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return (res.results ?? [])
    .map((r) => r.person)
    .filter((p): p is RawPerson => Boolean(p))
    .map(searchPersonToSummary);
}

export async function listUpcomingBirthdays(
  vaultDir: string,
  options: { days?: number; now?: Date } = {}
): Promise<UpcomingBirthday[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const allConnections: RawPerson[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 5; page++) {
    const url = new URL(PEOPLE_CONNECTIONS_API);
    url.searchParams.set('personFields', 'names,emailAddresses,birthdays');
    url.searchParams.set('pageSize', '1000');
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }

    const res = await googleJsonFetch<{
      connections?: RawPerson[];
      nextPageToken?: string;
    }>(url.toString(), {
      service: 'contacts',
      vaultDir,
      requiredScopes: CONTACTS_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (Array.isArray(res.connections)) {
      allConnections.push(...res.connections);
    }
    pageToken = res.nextPageToken;
    if (!pageToken) break;
  }

  return computeUpcomingBirthdays(allConnections, options.days ?? 30, options.now ?? new Date());
}
