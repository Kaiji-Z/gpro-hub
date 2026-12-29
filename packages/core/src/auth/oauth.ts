import crypto from 'node:crypto';
import http from 'node:http';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import type { ScopePreset, StoredTokens } from '../types.js';
import { readClientSecret, readTokens, saveTokens, updateConfig } from '../vault/index.js';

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
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/documents',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/contacts.readonly',
  ],
  notebook: [
    'openid',
    'email',
    'profile',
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
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/documents',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/contacts.readonly',
    'https://www.googleapis.com/auth/cloud-platform',
  ],
};

export const GOOGLE_CLOUD_LINKS = {
  gcpCreateProject: 'https://console.cloud.google.com/projectcreate',
  gcpEnableApis: 'https://console.cloud.google.com/apis/library',
  gcpOAuthConsent: 'https://console.cloud.google.com/apis/credentials/consent',
  gcpCredentials: 'https://console.cloud.google.com/apis/credentials',
  julesSettings: 'https://jules.google.com/settings#api',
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
      id: 'notebook',
      label: 'Gemini Notebook API (Preview)',
      url: 'https://console.cloud.google.com/apis/library/notebook.googleapis.com',
    },
  ],
};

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
  const stored = readTokens(vaultDir);
  if (!stored || (!stored.access_token && !stored.refresh_token)) {
    throw new Error('Not signed in to Google OAuth yet. Complete authorization in the Setup Wizard.');
  }

  const { client, projectId } = createOAuth2Client(vaultDir);
  const now = Date.now();
  const isExpiring = !stored.expiry_date || stored.expiry_date - now < 60_000;

  if (stored.access_token && !isExpiring) {
    return { accessToken: stored.access_token, projectId };
  }

  const response = await client.getAccessToken();
  const token = response?.token;
  if (!token) {
    throw new Error('Failed to refresh Google OAuth access token. Re-authorize in the Setup Wizard.');
  }
  return { accessToken: token, projectId };
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function renderCallbackHtml(ok: boolean, message: string): string {
  const accent = ok ? '#10b981' : '#ef4444';
  const heading = ok ? 'gpro-hub connected' : 'Authorization failed';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${heading}</title>
<style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0A0C10; color: #F1F5F9; display: grid; place-items: center; min-height: 100vh; }
  .card { max-width: 440px; padding: 32px; background: #12151C; border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; text-align: center; }
  .dot { width: 12px; height: 12px; border-radius: 999px; background: ${accent}; display: inline-block; margin-bottom: 14px; }
  h1 { font-size: 20px; margin: 0 0 10px; font-weight: 600; }
  p { color: #94A3B8; font-size: 14px; line-height: 1.5; margin: 0; }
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

export async function startLoopbackOAuthFlow(options: {
  vaultDir: string;
  preset?: ScopePreset;
  timeoutMs?: number;
}): Promise<LoopbackOAuthHandle> {
  const { vaultDir, preset = 'all', timeoutMs = 180_000 } = options;
  const scopes = SCOPE_PRESETS[preset] ?? SCOPE_PRESETS.all;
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
      const tokenRes = await client.getToken({
        code,
        codeVerifier,
        redirect_uri: redirectUri,
      });

      const tokens = tokenRes.tokens;
      let email: string | undefined;
      let name: string | undefined;
      let picture: string | undefined;

      if (tokens.access_token) {
        try {
          const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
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
        expiry_date: tokens.expiry_date ?? undefined,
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
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderCallbackHtml(false, 'Token exchange failed. Check client_secret.json and try again.'));
      cleanup();
      rejectTokens(new Error(message));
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
