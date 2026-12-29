import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ImportDownloadsResult } from '../types.js';
import { getVaultDir, maskSecret, saveClientSecret } from './index.js';

/**
 * Blindly imports the newest `client_secret*.json` from ~/Downloads into the
 * local vault with 0600 permissions, deletes the source file by default, and
 * returns ONLY masked metadata — never logging or exposing client_secret.
 */
export function importClientSecretFromDownloads(options: {
  downloadsDir?: string;
  keepSource?: boolean;
  vaultDir?: string;
} = {}): ImportDownloadsResult {
  const downloadsDir = path.resolve(options.downloadsDir ?? path.join(os.homedir(), 'Downloads'));
  const vaultDir = getVaultDir(options.vaultDir);

  if (!fs.existsSync(downloadsDir)) {
    throw new Error(`Downloads folder not found: ${downloadsDir}`);
  }

  const candidates = fs
    .readdirSync(downloadsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^client_secret.*\.json$/i.test(entry.name))
    .map((entry) => {
      const fullPath = path.join(downloadsDir, entry.name);
      const stat = fs.statSync(fullPath);
      return { name: entry.name, fullPath, mtimeMs: stat.mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  if (candidates.length === 0) {
    throw new Error(
      'No client_secret*.json file found in Downloads. Download the Desktop App JSON from Google Cloud Console first.'
    );
  }

  const newest = candidates[0];
  const rawContent = fs.readFileSync(newest.fullPath, 'utf8');
  const saved = saveClientSecret(vaultDir, rawContent);

  let removedSource = false;
  if (!options.keepSource) {
    try {
      fs.unlinkSync(newest.fullPath);
      removedSource = true;
    } catch {
      removedSource = false;
    }
  }

  return {
    ok: true,
    projectId: saved.project_id,
    clientIdMasked: maskSecret(saved.client_id),
    importedAt: saved.importedAt,
    removedSource,
    sourceFileName: newest.name,
  };
}
