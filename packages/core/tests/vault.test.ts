import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkVaultPermissions,
  maskSecret,
  parseAndValidateClientSecret,
  readClientSecret,
  readJulesCredentials,
  readTokens,
  saveClientSecret,
  saveJulesKey,
  saveTokens,
} from '../src/vault/index.js';
import { importClientSecretFromDownloads } from '../src/vault/importDownloads.js';

const tmpDirs: string[] = [];

function makeTmpVault(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpro-hub-vault-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('vault permissions & secret handling', () => {
  it('enforces 0700 directory and 0600 file permissions on POSIX', () => {
    const vault = path.join(makeTmpVault(), '.gpro-hub');
    saveClientSecret(vault, {
      installed: {
        client_id: '1234567890-abc.apps.googleusercontent.com',
        project_id: 'my-gpro-project',
        client_secret: 'GOCSPX-super-secret-value',
        redirect_uris: ['http://127.0.0.1'],
      },
    });
    saveTokens(vault, {
      access_token: 'ya29.fake-access',
      refresh_token: '1//fake-refresh',
      email: 'tester@example.com',
    });
    saveJulesKey(vault, 'jules-key-9876543210');

    const report = checkVaultPermissions(vault);
    expect(report.exists).toBe(true);
    expect(report.dirSecure).toBe(true);
    if (process.platform !== 'win32') {
      expect(report.dirMode).toBe('0700');
      for (const file of report.files.filter((f) => f.exists)) {
        expect(file.mode).toBe('0600');
        expect(file.secure).toBe(true);
      }
    }

    expect(readClientSecret(vault)?.project_id).toBe('my-gpro-project');
    expect(readTokens(vault)?.email).toBe('tester@example.com');
    expect(readJulesCredentials(vault)?.apiKey).toBe('jules-key-9876543210');
  });

  it('preserves existing refresh_token when updating access_token', () => {
    const vault = makeTmpVault();
    saveTokens(vault, { access_token: 'a1', refresh_token: 'r1' });
    saveTokens(vault, { access_token: 'a2' });
    const tokens = readTokens(vault);
    expect(tokens?.access_token).toBe('a2');
    expect(tokens?.refresh_token).toBe('r1');
  });

  it('rejects malformed client_secret payloads', () => {
    expect(() => parseAndValidateClientSecret('not-json')).toThrow(/Invalid JSON/);
    expect(() => parseAndValidateClientSecret({})).toThrow(/Unrecognized/);
    expect(() => parseAndValidateClientSecret({ installed: { client_id: 'only-id' } })).toThrow(/client_secret/);
  });

  it('masks secrets safely', () => {
    expect(maskSecret('GOCSPX-super-secret-value')).toBe('GOCS...alue');
    expect(maskSecret('short')).toBe('****');
    expect(maskSecret(undefined)).toBeUndefined();
  });

  it('blindly imports newest client_secret*.json from Downloads, enforces 0600, deletes source, and masks output', () => {
    const vault = path.join(makeTmpVault(), '.gpro-hub');
    const downloads = makeTmpVault();
    const olderSecret = 'GOCSPX-OLDER-SECRET-000';
    const newerSecret = 'GOCSPX-NEWER-SECRET-999';

    const olderPath = path.join(downloads, 'client_secret_old.apps.googleusercontent.com.json');
    const newerPath = path.join(downloads, 'client_secret_new.apps.googleusercontent.com.json');
    fs.writeFileSync(
      olderPath,
      JSON.stringify({
        installed: {
          client_id: '111-old.apps.googleusercontent.com',
          project_id: 'old-proj',
          client_secret: olderSecret,
        },
      })
    );
    fs.utimesSync(olderPath, new Date(1_700_000_000_000), new Date(1_700_000_000_000));

    fs.writeFileSync(
      newerPath,
      JSON.stringify({
        installed: {
          client_id: '222-new.apps.googleusercontent.com',
          project_id: 'new-proj-42',
          client_secret: newerSecret,
        },
      })
    );
    fs.utimesSync(newerPath, new Date(1_800_000_000_000), new Date(1_800_000_000_000));

    // keepSource: true preserves Downloads copy
    const kept = importClientSecretFromDownloads({ downloadsDir: downloads, vaultDir: vault, keepSource: true });
    expect(kept.ok).toBe(true);
    expect(kept.projectId).toBe('new-proj-42');
    expect(kept.removedSource).toBe(false);
    expect(fs.existsSync(newerPath)).toBe(true);
    expect(JSON.stringify(kept)).not.toContain(newerSecret);

    // Default removes source file
    const moved = importClientSecretFromDownloads({ downloadsDir: downloads, vaultDir: vault });
    expect(moved.ok).toBe(true);
    expect(moved.sourceFileName).toBe('client_secret_new.apps.googleusercontent.com.json');
    expect(moved.removedSource).toBe(true);
    expect(fs.existsSync(newerPath)).toBe(false);
    expect(JSON.stringify(moved)).not.toContain(newerSecret);
    expect(readClientSecret(vault)?.project_id).toBe('new-proj-42');
    if (process.platform !== 'win32') {
      const mode = (fs.statSync(path.join(vault, 'client_secret.json')).mode & 0o777).toString(8).padStart(4, '0');
      expect(mode).toBe('0600');
    }
  });
});
