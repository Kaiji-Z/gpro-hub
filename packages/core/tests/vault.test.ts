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
});
