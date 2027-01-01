import crypto from 'node:crypto';
import http from 'node:http';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { initProxySupport, proxyFetch } from '../net/proxy.js';
import type { ScopePreset, StoredTokens } from '../types.js';
import { readClientSecret, readConfig, readTokens, saveTokens, updateConfig } from '../vault/index.js';

export const NEW_V014_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/meetings.space.created',
] as const;

export const SCOPE_PRESETS: Record<ScopePreset, string[]> = {
  core: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/drive.readonly',
  ],
  workspace: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/documents',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/presentations',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/contacts.readonly',
    'https://www.googleapis.com/auth/meetings.space.created',
  ],
  notebook: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/notebook',
    'https://www.googleapis.com/auth/cloud-platform',
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/documents.readonly',
  ],
  all: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/documents',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/presentations',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/contacts.readonly',
    'https://www.googleapis.com/auth/meetings.space.created',
    'https://www.googleapis.com/auth/notebook',
    'https://www.googleapis.com/auth/cloud-platform',
  ],
};

const SCOPE_ALIASES: Record<string, string> = {
  email: 'https://www.googleapis.com/auth/userinfo.email',
  profile: 'https://www.googleapis.com/auth/userinfo.profile',
};

export function normalizeScope(scope: string): string {
  const trimmed = scope.trim();
  return SCOPE_ALIASES[trimmed] ?? trimmed;
}

export function parseScopeList(scopeStr?: string | null): string[] {
  if (!scopeStr) return [];
  return Array.from(new Set(scopeStr.split(/\s+/).map((s) => s.trim()).filter(Boolean)));
}

export function findMissingScopes(grantedScopes: string[], requiredScopes: string[]): string[] {
  const granted = new Set(grantedScopes.map(normalizeScope));
  return requiredScopes.filter((s) => !granted.has(normalizeScope(s)));
}

export function buildReauthUrl(vaultDir: string, preset?: ScopePreset): string {
  const secret = readClientSecret(vaultDir);
  if (!secret) return '';
  const targetPreset = preset ?? readConfig(vaultDir).scopePreset ?? 'workspace';
  const scopes = SCOPE_PRESETS[targetPreset] ?? SCOPE_PRESETS.workspace;
  const client = new OAuth2Client({
    clientId: secret.client_id,
    clientSecret: secret.client_secret,
    redirectUri: secret.redirect_uris[0] ?? 'http://127.0.0.1',
  });
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: true,
    scope: scopes,
  });
}

export function getOAuthReauthState(vaultDir: string): {
  needsReauth: boolean;
  missingScopes: string[];
  grantedScopes: string[];
  preset: ScopePreset;
  reauthUrl?: string;
} {
  const config = readConfig(vaultDir);
  const preset: ScopePreset = config.scopePreset ?? 'workspace';
  const tokens = readTokens(vaultDir);
  const grantedScopes = parseScopeList(tokens?.scope);
  if (!tokens?.access_token && !tokens?.refresh_token) {
    return { needsReauth: false, missingScopes: [], grantedScopes, preset };
  }
  const targetScopes = SCOPE_PRESETS[preset] ?? SCOPE_PRESETS.workspace;
  const missingScopes = findMissingScopes(grantedScopes, targetScopes);
  if (missingScopes.length === 0) {
    return { needsReauth: false, missingScopes: [], grantedScopes, preset };
  }
  const url = buildReauthUrl(vaultDir, preset);
  return {
    needsReauth: true,
    missingScopes,
    grantedScopes,
    preset,
    ...(url ? { reauthUrl: url } : {}),
  };
}

export const GOOGLE_CLOUD_LINKS = {
  gcpCreateProject: 'https://console.cloud.google.com/projectcreate',
  gcpEnableApis: 'https://console.cloud.google.com/apis/library',
  gcpOAuthConsent: 'https://console.cloud.google.com/apis/credentials/consent',
  gcpCredentials: 'https://console.cloud.google.com/apis/credentials',
  antigravityRemote: 'https://antigravity.google/',
  googleFlow: 'https://labs.google/fx/tools/flow',
  notebookLm: 'https://notebooklm.google.com/',
  geminiDeepResearch: 'https://gemini.google.com/app',
  apiEnablement: [
    {
      id: 'gmail',
      label: 'Gmail API',
      url: 'https://console.cloud.google.com/apis/library/gmail.googleapis.com',
    },
    {
      id: 'calendar',
      label: 'Google Calendar API',
      url: 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com',
    },
    {
      id: 'drive',
      label: 'Google Drive API',
      url: 'https://console.cloud.google.com/apis/library/drive.googleapis.com',
    },
    {
      id: 'docs',
      label: 'Google Docs API',
      url: 'https://console.cloud.google.com/apis/library/docs.googleapis.com',
    },
    {
      id: 'sheets',
      label: 'Google Sheets API',
      url: 'https://console.cloud.google.com/apis/library/sheets.googleapis.com',
    },
    {
      id: 'slides',
      label: 'Google Slides API',
      url: 'https://console.cloud.google.com/apis/library/slides.googleapis.com',
    },
    {
      id: 'tasks',
      label: 'Google Tasks API',
      url: 'https://console.cloud.google.com/apis/library/tasks.googleapis.com',
    },
    {
      id: 'people',
      label: 'People API (Contacts)',
      url: 'https://console.cloud.google.com/apis/library/people.googleapis.com',
    },
    {
      id: 'meet',
      label: 'Google Meet REST API',
      url: 'https://console.cloud.google.com/apis/library/meet.googleapis.com',
    },
    {
      id: 'notebook',
      label: 'Gemini Notebook API',
      url: 'https://console.cloud.google.com/apis/library/notebook.googleapis.com',
    },
  ],
};

interface TokenEndpointResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  id_token?: string;
  error?: string;
  error_description?: string;
}

async function exchangeCodeViaFetch(params: {
  tokenUri: string;
  code: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<TokenEndpointResponse> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    code_verifier: params.codeVerifier,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
  });

  const res = await proxyFetch(params.tokenUri, {
    method: 'POST',
    timeoutMs: 20_000,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const text = await res.text();
  let json: TokenEndpointResponse = {};
  try {
    json = JSON.parse(text) as TokenEndpointResponse;
  } catch {
    // Non-JSON response falls through to error message below.
  }
  if (!res.ok || json.error) {
    throw new Error(json.error_description || json.error || `Token exchange failed (HTTP ${res.status}).`);
  }
  return json;
}

async function refreshTokenViaFetch(params: {
  tokenUri: string;
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<TokenEndpointResponse> {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken,
    client_id: params.clientId,
    client_secret: params.clientSecret,
  });

  const res = await proxyFetch(params.tokenUri, {
    method: 'POST',
    timeoutMs: 20_000,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const text = await res.text();
  let json: TokenEndpointResponse = {};
  try {
    json = JSON.parse(text) as TokenEndpointResponse;
  } catch {
    // Ignore parse failure.
  }
  if (!res.ok || json.error || !json.access_token) {
    throw new Error(json.error_description || json.error || `Token refresh failed (HTTP ${res.status}).`);
  }
  return json;
}

export function createOAuth2Client(vaultDir: string, redirectUri?: string): {
  client: OAuth2Client;
  projectId: string;
} {
  const secret = readClientSecret(vaultDir);
  if (!secret) {
    throw new Error('OAuth client_secret.json is not configured. Import it in the Setup Wizard first.');
  }

  const client = new OAuth2Client({
    clientId: secret.client_id,
    clientSecret: secret.client_secret,
    redirectUri: redirectUri ?? secret.redirect_uris[0] ?? 'http://127.0.0.1',
  });

  const stored = readTokens(vaultDir);
  if (stored) {
    client.setCredentials({
      access_token: stored.access_token,
      refresh_token: stored.refresh_token,
      expiry_date: stored.expiry_date,
      scope: stored.scope,
      token_type: stored.token_type,
      id_token: stored.id_token,
    });
  }

  client.on('tokens', (next) => {
    saveTokens(vaultDir, {
      access_token: next.access_token ?? undefined,
      refresh_token: next.refresh_token ?? undefined,
      expiry_date: next.expiry_date ?? undefined,
      scope: next.scope ?? undefined,
      token_type: next.token_type ?? undefined,
      id_token: next.id_token ?? undefined,
    });
  });

  return { client, projectId: secret.project_id };
}

export async function getValidAccessToken(vaultDir: string): Promise<{
  accessToken: string;
  projectId: string;
}> {
  initProxySupport(readConfig(vaultDir).proxyUrl);
  const stored = readTokens(vaultDir);
  if (!stored || (!stored.access_token && !stored.refresh_token)) {
    throw new Error('Not signed in to Google OAuth yet. Complete authorization in the Setup Wizard.');
  }

  const secret = readClientSecret(vaultDir);
  if (!secret) {
    throw new Error('OAuth client_secret.json is not configured. Import it in the Setup Wizard first.');
  }

  const now = Date.now();
  const isExpiring = !stored.expiry_date || stored.expiry_date - now < 60_000;

  if (stored.access_token && !isExpiring) {
    return { accessToken: stored.access_token, projectId: secret.project_id };
  }

  if (!stored.refresh_token) {
    throw new Error('Access token expired and no refresh token is stored. Re-authorize in the Setup Wizard.');
  }

  const refreshed = await refreshTokenViaFetch({
    tokenUri: secret.token_uri || 'https://oauth2.googleapis.com/token',
    refreshToken: stored.refresh_token,
    clientId: secret.client_id,
    clientSecret: secret.client_secret,
  });

  saveTokens(vaultDir, {
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token,
    expiry_date: refreshed.expires_in ? Date.now() + refreshed.expires_in * 1000 : undefined,
    scope: refreshed.scope,
    token_type: refreshed.token_type,
    id_token: refreshed.id_token,
  });

  return { accessToken: refreshed.access_token!, projectId: secret.project_id };
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function renderCallbackHtml(ok: boolean, message: string): string {
  const accent = ok ? '#059669' : '#dc2626';
  const heading = ok ? 'gpro-hub connected' : 'Authorization failed';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${heading}</title>
<style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #F9F9F8; color: #111318; display: grid; place-items: center; min-height: 100vh; padding: 20px; }
  .card { max-width: 460px; padding: 32px; background: #FFFFFF; border: 1px solid #E6E7EB; border-radius: 14px; text-align: center; box-shadow: 0 2px 8px rgba(17,19,24,0.06); }
  .dot { width: 12px; height: 12px; border-radius: 999px; background: ${accent}; display: inline-block; margin-bottom: 14px; }
  h1 { font-size: 20px; margin: 0 0 10px; font-weight: 600; }
  p { color: #4B5563; font-size: 14px; line-height: 1.55; margin: 0; }
</style>
</head>
<body>
  <div class="card">
    <span class="dot"></span>
    <h1>${heading}</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;
}

export interface LoopbackOAuthHandle {
  authUrl: string;
  redirectUri: string;
  state: string;
  scopes: string[];
  waitForTokens: Promise<StoredTokens>;
  cancel: () => void;
}

export const DEFAULT_OAUTH_LOOPBACK_TIMEOUT_MS = 15 * 60 * 1000;

export async function startLoopbackOAuthFlow(options: {
  vaultDir: string;
  preset?: ScopePreset;
  timeoutMs?: number;
}): Promise<LoopbackOAuthHandle> {
  const { vaultDir, preset = 'workspace', timeoutMs = DEFAULT_OAUTH_LOOPBACK_TIMEOUT_MS } = options;
  initProxySupport(readConfig(vaultDir).proxyUrl);
  const scopes = SCOPE_PRESETS[preset] ?? SCOPE_PRESETS.workspace;
  const secret = readClientSecret(vaultDir);
  if (!secret) {
    throw new Error('Import client_secret.json before starting OAuth authorization.');
  }

  const state = base64Url(crypto.randomBytes(24));
  const codeVerifier = base64Url(crypto.randomBytes(32));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());

  let closed = false;
  let timer: NodeJS.Timeout | undefined;
  let resolveTokens!: (tokens: StoredTokens) => void;
  let rejectTokens!: (err: Error) => void;

  const waitForTokens = new Promise<StoredTokens>((resolve, reject) => {
    resolveTokens = resolve;
    rejectTokens = reject;
  });

  const server = http.createServer();

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (timer) clearTimeout(timer);
    server.close();
  };

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    cleanup();
    throw new Error('Unable to bind loopback OAuth callback server.');
  }

  const redirectUri = `http://127.0.0.1:${addr.port}/oauth/callback`;
  const client = new OAuth2Client({
    clientId: secret.client_id,
    clientSecret: secret.client_secret,
    redirectUri,
  });

  const authUrl = client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: scopes,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256,
  });

  server.on('request', async (req, res) => {
    const reqUrl = new URL(req.url ?? '/', redirectUri);
    if (reqUrl.pathname !== '/oauth/callback') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }

    const errParam = reqUrl.searchParams.get('error');
    const gotState = reqUrl.searchParams.get('state');
    const code = reqUrl.searchParams.get('code');

    if (errParam) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderCallbackHtml(false, `Google returned: ${errParam}. You may close this tab.`));
      cleanup();
      rejectTokens(new Error(`OAuth authorization denied: ${errParam}`));
      return;
    }

    if (!gotState || gotState !== state || !code) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderCallbackHtml(false, 'State mismatch or missing authorization code. Please retry from gpro-hub.'));
      cleanup();
      rejectTokens(new Error('OAuth callback failed CSRF state verification or lacked authorization code.'));
      return;
    }

    try {
      const tokens = await exchangeCodeViaFetch({
        tokenUri: secret.token_uri || 'https://oauth2.googleapis.com/token',
        code,
        codeVerifier,
        clientId: secret.client_id,
        clientSecret: secret.client_secret,
        redirectUri,
      });

      let email: string | undefined;
      let name: string | undefined;
      let picture: string | undefined;

      if (tokens.access_token) {
        try {
          const userInfoRes = await proxyFetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            timeoutMs: 10_000,
            headers: { Authorization: `Bearer ${tokens.access_token}` },
          });
          if (userInfoRes.ok) {
            const info = (await userInfoRes.json()) as { email?: string; name?: string; picture?: string };
            email = info.email;
            name = info.name;
            picture = info.picture;
          }
        } catch {
          // Userinfo lookup is best-effort.
        }
      }

      const saved = saveTokens(vaultDir, {
        access_token: tokens.access_token ?? undefined,
        refresh_token: tokens.refresh_token ?? undefined,
        expiry_date: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined,
        scope: tokens.scope ?? scopes.join(' '),
        token_type: tokens.token_type ?? undefined,
        id_token: tokens.id_token ?? undefined,
        email,
        name,
        picture,
      });
      updateConfig(vaultDir, { scopePreset: preset });

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderCallbackHtml(
          true,
          `Tokens saved securely to ~/.gpro-hub/tokens.json (0600)${email ? ` for ${email}` : ''}. You can close this browser tab and return to gpro-hub.`
        )
      );
      cleanup();
      resolveTokens(saved);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Token exchange failed';
      const isNetworkIssue = /timeout|abort|fetch failed|econn|network|enotfound/i.test(message);
      const userHint = isNetworkIssue
        ? 'Unable to reach Google OAuth server — check your system proxy (macOS Network settings / Windows Internet Options) or set GPRO_HUB_PROXY (for example http://127.0.0.1:7890) and try again.'
        : 'Token exchange failed. Check client_secret.json and try again.';
      res.writeHead(isNetworkIssue ? 504 : 500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderCallbackHtml(false, userHint));
      cleanup();
      rejectTokens(new Error(userHint));
    }
  });

  timer = setTimeout(() => {
    cleanup();
    rejectTokens(new Error('OAuth loopback authorization timed out.'));
  }, timeoutMs);
  timer.unref?.();

  return {
    authUrl,
    redirectUri,
    state,
    scopes,
    waitForTokens,
    cancel: () => {
      cleanup();
      rejectTokens(new Error('OAuth flow cancelled.'));
    },
  };
}
