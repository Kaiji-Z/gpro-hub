import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  FlowState,
  JulesCredentials,
  NormalizedClientSecret,
  RawClientSecretPayload,
  StoredTokens,
  VaultConfig,
  VaultPermissionReport,
} from '../types.js';

export const VAULT_FILES = {
  config: 'config.json',
  clientSecret: 'client_secret.json',
  tokens: 'tokens.json',
  jules: 'jules.json',
  flowState: 'flow_state.json',
} as const;

export const DEFAULT_CONFIG: VaultConfig = {
  preferredMode: 'auto',
  scopePreset: 'all',
  language: 'en',
  updatedAt: new Date(0).toISOString(),
};

export const DEFAULT_FLOW_STATE: FlowState = {
  dailyCreditsQuota: 50,
  checkins: [],
  recentPacks: [],
};

export function getVaultDir(overrideDir?: string): string {
  return path.resolve(overrideDir || process.env.GPRO_HUB_HOME || path.join(os.homedir(), '.gpro-hub'));
}

export function ensureVaultDir(vaultDir: string): string {
  if (!fs.existsSync(vaultDir)) {
    fs.mkdirSync(vaultDir, { recursive: true, mode: 0o700 });
  }
  if (process.platform !== 'win32') {
    fs.chmodSync(vaultDir, 0o700);
  }
  return vaultDir;
}

export function writeSecureJson(vaultDir: string, filename: string, data: unknown): string {
  ensureVaultDir(vaultDir);
  const filePath = path.join(vaultDir, filename);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = JSON.stringify(data, null, 2) + '\n';
  fs.writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: 0o600 });
  if (process.platform !== 'win32') {
    fs.chmodSync(tmpPath, 0o600);
  }
  fs.renameSync(tmpPath, filePath);
  if (process.platform !== 'win32') {
    fs.chmodSync(filePath, 0o600);
  }
  return filePath;
}

export function readSecureJson<T>(vaultDir: string, filename: string): T | null {
  const filePath = path.join(vaultDir, filename);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function removeVaultFile(vaultDir: string, filename: string): boolean {
  const filePath = path.join(vaultDir, filename);
  if (!fs.existsSync(filePath)) return false;
  fs.unlinkSync(filePath);
  return true;
}

export function maskSecret(value?: string | null): string | undefined {
  if (!value) return undefined;
  if (value.length <= 8) return '****';
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

export function readConfig(vaultDir: string): VaultConfig {
  const stored = readSecureJson<Partial<VaultConfig>>(vaultDir, VAULT_FILES.config);
  return {
    ...DEFAULT_CONFIG,
    ...(stored ?? {}),
  };
}

export function writeConfig(vaultDir: string, config: VaultConfig): VaultConfig {
  const next: VaultConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  writeSecureJson(vaultDir, VAULT_FILES.config, next);
  return next;
}

export function updateConfig(vaultDir: string, patch: Partial<VaultConfig>): VaultConfig {
  const current = readConfig(vaultDir);
  return writeConfig(vaultDir, { ...current, ...patch });
}

export function parseAndValidateClientSecret(rawInput: string | unknown): NormalizedClientSecret {
  let obj: unknown = rawInput;
  if (typeof rawInput === 'string') {
    try {
      obj = JSON.parse(rawInput);
    } catch {
      throw new Error('Invalid JSON in client_secret.json.');
    }
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('client_secret.json must be a JSON object.');
  }

  const candidate = obj as RawClientSecretPayload & Partial<NormalizedClientSecret>;

  if (candidate.installed || candidate.web) {
    const type = candidate.installed ? 'installed' : 'web';
    const section = (candidate.installed ?? candidate.web)!;
    if (!section.client_id || typeof section.client_id !== 'string') {
      throw new Error(`client_secret.json (${type}) is missing client_id.`);
    }
    if (!section.client_secret || typeof section.client_secret !== 'string') {
      throw new Error(`client_secret.json (${type}) is missing client_secret.`);
    }
    return {
      type,
      client_id: section.client_id.trim(),
      project_id: (section.project_id ?? '').trim(),
      client_secret: section.client_secret.trim(),
      auth_uri: section.auth_uri ?? 'https://accounts.google.com/o/oauth2/auth',
      token_uri: section.token_uri ?? 'https://oauth2.googleapis.com/token',
      redirect_uris: section.redirect_uris ?? ['http://127.0.0.1'],
      importedAt: new Date().toISOString(),
    };
  }

  if (typeof candidate.client_id === 'string' && typeof candidate.client_secret === 'string') {
    return {
      type: candidate.type === 'web' ? 'web' : 'installed',
      client_id: candidate.client_id.trim(),
      project_id: (candidate.project_id ?? '').trim(),
      client_secret: candidate.client_secret.trim(),
      auth_uri: candidate.auth_uri ?? 'https://accounts.google.com/o/oauth2/auth',
      token_uri: candidate.token_uri ?? 'https://oauth2.googleapis.com/token',
      redirect_uris: candidate.redirect_uris ?? ['http://127.0.0.1'],
      importedAt: candidate.importedAt ?? new Date().toISOString(),
    };
  }

  throw new Error(
    'Unrecognized client_secret.json format. Download a Desktop App OAuth Client JSON containing an "installed" object from Google Cloud Console.'
  );
}

export function saveClientSecret(vaultDir: string, rawInput: string | unknown): NormalizedClientSecret {
  const normalized = parseAndValidateClientSecret(rawInput);
  writeSecureJson(vaultDir, VAULT_FILES.clientSecret, normalized);
  return normalized;
}

export function readClientSecret(vaultDir: string): NormalizedClientSecret | null {
  const stored = readSecureJson<unknown>(vaultDir, VAULT_FILES.clientSecret);
  if (!stored) return null;
  try {
    return parseAndValidateClientSecret(stored);
  } catch {
    return null;
  }
}

export function readTokens(vaultDir: string): StoredTokens | null {
  return readSecureJson<StoredTokens>(vaultDir, VAULT_FILES.tokens);
}

export function saveTokens(vaultDir: string, tokens: Partial<StoredTokens>): StoredTokens {
  const existing = readTokens(vaultDir);
  const merged: StoredTokens = {
    ...(existing ?? {}),
    ...tokens,
    refresh_token: tokens.refresh_token ?? existing?.refresh_token,
    updatedAt: new Date().toISOString(),
  };
  writeSecureJson(vaultDir, VAULT_FILES.tokens, merged);
  return merged;
}

export function clearTokens(vaultDir: string): boolean {
  return removeVaultFile(vaultDir, VAULT_FILES.tokens);
}

export function readJulesCredentials(vaultDir: string): JulesCredentials | null {
  const creds = readSecureJson<JulesCredentials>(vaultDir, VAULT_FILES.jules);
  if (!creds?.apiKey) return null;
  return creds;
}

export function saveJulesKey(vaultDir: string, apiKey: string): JulesCredentials {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error('Jules API key cannot be empty.');
  }
  const creds: JulesCredentials = {
    apiKey: trimmed,
    updatedAt: new Date().toISOString(),
  };
  writeSecureJson(vaultDir, VAULT_FILES.jules, creds);
  return creds;
}

export function clearJulesCredentials(vaultDir: string): boolean {
  return removeVaultFile(vaultDir, VAULT_FILES.jules);
}

export function readFlowState(vaultDir: string): FlowState {
  const stored = readSecureJson<Partial<FlowState>>(vaultDir, VAULT_FILES.flowState);
  return {
    dailyCreditsQuota: stored?.dailyCreditsQuota ?? DEFAULT_FLOW_STATE.dailyCreditsQuota,
    checkins: Array.isArray(stored?.checkins) ? stored.checkins : [],
    recentPacks: Array.isArray(stored?.recentPacks) ? stored.recentPacks : [],
  };
}

export function writeFlowState(vaultDir: string, state: FlowState): FlowState {
  writeSecureJson(vaultDir, VAULT_FILES.flowState, state);
  return state;
}

export function getFlowHotfolderPath(vaultDir: string): string {
  const config = readConfig(vaultDir);
  return config.flowHotfolderPath
    ? path.resolve(config.flowHotfolderPath)
    : path.join(vaultDir, 'flow-hotfolder');
}

export function ensureFlowHotfolder(vaultDir: string, customPath?: string): string {
  if (customPath) {
    updateConfig(vaultDir, { flowHotfolderPath: path.resolve(customPath) });
  }
  const root = customPath ? path.resolve(customPath) : getFlowHotfolderPath(vaultDir);
  const subdirs = ['prompts', 'references', 'outputs'];
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  }
  for (const sub of subdirs) {
    const dir = path.join(root, sub);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
  }
  return root;
}

function getFileModeOctal(targetPath: string): string | null {
  try {
    const stat = fs.statSync(targetPath);
    return (stat.mode & 0o777).toString(8).padStart(4, '0');
  } catch {
    return null;
  }
}

export function checkVaultPermissions(vaultDir: string): VaultPermissionReport {
  const exists = fs.existsSync(vaultDir);
  const dirMode = exists ? getFileModeOctal(vaultDir) : null;
  const dirSecure = process.platform === 'win32' ? true : !exists || dirMode === '0700';

  const files = Object.values(VAULT_FILES).map((name) => {
    const full = path.join(vaultDir, name);
    const fileExists = fs.existsSync(full);
    const mode = fileExists ? getFileModeOctal(full) : null;
    const secure = process.platform === 'win32' ? true : !fileExists || mode === '0600';
    return { name, exists: fileExists, mode, secure };
  });

  return {
    vaultDir,
    exists,
    dirMode,
    dirSecure,
    files,
  };
}
