import type { ContactSummary } from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { googleJsonFetch } from './http.js';

const PEOPLE_API = 'https://people.googleapis.com/v1/people:searchContacts';

interface RawPersonResult {
  person?: {
    resourceName?: string;
    names?: Array<{ displayName?: string }>;
    emailAddresses?: Array<{ value?: string }>;
    organizations?: Array<{ name?: string; title?: string }>;
  };
}

export async function searchContacts(
  vaultDir: string,
  query: string,
  pageSize = 10
): Promise<ContactSummary[]> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const url = new URL(PEOPLE_API);
  url.searchParams.set('query', query);
  url.searchParams.set('pageSize', String(pageSize));
  url.searchParams.set('readMask', 'names,emailAddresses,organizations');

  const res = await googleJsonFetch<{ results?: RawPersonResult[] }>(url.toString(), {
    service: 'contacts',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return (res.results ?? [])
    .map((r) => r.person)
    .filter((p): p is NonNullable<RawPersonResult['person']> => Boolean(p))
    .map((p) => ({
      resourceName: p.resourceName ?? '',
      name: p.names?.[0]?.displayName ?? p.emailAddresses?.[0]?.value ?? 'Unnamed',
      email: p.emailAddresses?.[0]?.value,
      organization: p.organizations?.[0]?.name,
      title: p.organizations?.[0]?.title,
    }));
}
