import { getValidAccessToken } from '../auth/oauth.js';
import type { CreateMeetSpaceInput, MeetSpaceResult } from '../types.js';
import { googleJsonFetch } from './http.js';

export const MEET_API_V2 = 'https://meet.googleapis.com/v2/spaces';
export const MEET_SCOPES = ['https://www.googleapis.com/auth/meetings.space.created'];

const CONSUMER_FALLBACK_HINT =
  'Google Meet REST API v2 (spaces.create) may reject personal @gmail.com consumer accounts lacking Workspace entitlement. Use "gpro-hub calendar create --meet" (or gpro_calendar_create with withMeet: true) to provision a Meet link via Calendar conferenceData.';

interface RawMeetSpace {
  name?: string;
  meetingCode?: string;
  meetingUri?: string;
}

export async function createMeetSpace(
  vaultDir: string,
  input: CreateMeetSpaceInput = {}
): Promise<MeetSpaceResult> {
  if (input.dryRun) {
    return {
      spaceName: 'spaces/dryrun-space',
      meetingCode: 'dry-run-meet',
      meetingUri: 'https://meet.google.com/dry-run-meet',
      title: input.title,
      endpoint: 'meet_v2',
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawMeetSpace>(MEET_API_V2, {
    service: 'meet',
    method: 'POST',
    vaultDir,
    requiredScopes: MEET_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    hintOnStatus: {
      403: CONSUMER_FALLBACK_HINT,
      404: CONSUMER_FALLBACK_HINT,
    },
    body: JSON.stringify({}),
  });

  const meetingUri =
    raw.meetingUri ??
    (raw.meetingCode ? `https://meet.google.com/${raw.meetingCode}` : '');

  return {
    spaceName: raw.name ?? 'spaces/unknown',
    meetingCode: raw.meetingCode ?? '',
    meetingUri,
    title: input.title,
    endpoint: 'meet_v2',
  };
}
