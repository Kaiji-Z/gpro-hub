#!/usr/bin/env node
/**
 * Download the official Node.js binary for a target platform/arch and place it under
 * `src-tauri/resources/node-runtime/` so `tauri build --config src-tauri/tauri.release.conf.json`
 * bundles it as a resource. The desktop shell prefers this runtime over any system Node,
 * which makes the installers work on machines without Node.js installed.
 *
 * Usage:
 *   node scripts/fetch-node-runtime.mjs [--os darwin|win32|linux] [--arch arm64|x64] [--major 22] [--dry-run]
 *
 * Defaults to the current platform/arch and the Node major line used by CI. `--dry-run` only
 * resolves and prints the matching dist file (no download).
 * Checksums are verified against nodejs.org's SHASUMS256.txt before anything is extracted.
 */
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const outDir = path.join(desktopDir, 'src-tauri', 'resources', 'node-runtime');

function parseArgs(argv) {
  const opts = { os: process.platform, arch: process.arch, major: '22', dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === '--os') (opts.os = next), i++;
    else if (arg === '--arch') (opts.arch = next), i++;
    else if (arg === '--major') (opts.major = next), i++;
    else if (arg === '--dry-run') opts.dryRun = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function normalize(input) {
  const osMap = { darwin: 'darwin', macos: 'darwin', win32: 'win32', windows: 'win32', linux: 'linux' };
  const archMap = { arm64: 'arm64', aarch64: 'arm64', x64: 'x64', x86_64: 'x64' };
  const os = osMap[input.os];
  const arch = archMap[input.arch];
  if (!os) throw new Error(`Unsupported os "${input.os}" (expected darwin | win32 | linux)`);
  if (!arch) throw new Error(`Unsupported arch "${input.arch}" (expected arm64 | x64)`);
  if (!/^\d+$/.test(input.major)) throw new Error(`--major must be a number, got "${input.major}"`);
  return { os, arch, major: input.major };
}

async function fetchText(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  return await res.text();
}

/** Resolve the newest release of the requested major line plus its expected SHA256. */
async function resolveRelease({ os, arch, major }) {
  const base = `https://nodejs.org/dist/latest-v${major}.x/`;
  const sums = await fetchText(`${base}SHASUMS256.txt`);
  // Node dist names: darwin-arm64, darwin-x64, linux-x64, linux-arm64, win-x64, win-arm64.
  const distOs = os === 'win32' ? 'win' : os;
  const ext = os === 'win32' ? 'zip' : 'tar.gz';
  const prefix = `node-v${major}.`;
  const suffix = `-${distOs}-${arch}.${ext}`;
  const line = sums
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/))
    .find(([, name]) => name?.startsWith(prefix) && name.endsWith(suffix));
  if (!line) {
    throw new Error(`No Node.js v${major} build for ${os}-${arch} in ${base}SHASUMS256.txt`);
  }
  const fileName = line[1];
  const version = fileName.slice('node-'.length, fileName.length - suffix.length);
  return { url: `${base}${fileName}`, fileName, sha256: line[0].toLowerCase(), version };
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  const tmp = `${dest}.download`;
  const out = fs.createWriteStream(tmp);
  const hasher = crypto.createHash('sha256');
  let bytes = 0;
  for await (const chunk of res.body) {
    hasher.update(chunk);
    bytes += chunk.length;
    out.write(chunk);
  }
  await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
  fs.renameSync(tmp, dest);
  return { bytes, sha256: hasher.digest('hex') };
}

function extractBinary({ archivePath, os, rootDir, targetName }) {
  const member = os === 'win32' ? `${rootDir}/${targetName}` : `${rootDir}/bin/${targetName}`;
  const strip = os === 'win32' ? '1' : '2';
  // Options must precede the member name: bsdtar (macOS) stops parsing options after the first positional argument.
  execFileSync('tar', ['-xf', archivePath, '-C', outDir, `--strip-components=${strip}`, member], {
    stdio: 'inherit',
  });
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

async function obtainArchive(release, archivePath) {
  if (fs.existsSync(archivePath) && sha256File(archivePath) === release.sha256) {
    console.log(`Reusing verified archive ${archivePath}`);
    return;
  }
  console.log(`Downloading ${release.url}`);
  fs.rmSync(archivePath, { force: true });
  const { bytes, sha256 } = await download(release.url, archivePath);
  if (sha256 !== release.sha256) {
    fs.rmSync(archivePath, { force: true });
    throw new Error(`SHA256 mismatch for ${release.fileName}: expected ${release.sha256}, got ${sha256}`);
  }
  console.log(`Verified SHA256 (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
}

async function main() {
  const target = normalize(parseArgs(process.argv.slice(2)));
  const targetName = target.os === 'win32' ? 'node.exe' : 'node';
  const stampPath = path.join(outDir, 'VERSION');
  const binaryPath = path.join(outDir, targetName);

  const release = await resolveRelease(target);
  if (target.dryRun) {
    console.log(`${release.fileName}  sha256=${release.sha256}\n${release.url}`);
    return;
  }
  const stamp = `${release.version} ${target.os}-${target.arch} ${release.sha256}`;
  if (fs.existsSync(binaryPath) && fs.existsSync(stampPath) && fs.readFileSync(stampPath, 'utf8').trim() === stamp) {
    console.log(`Node runtime ${release.version} (${target.os}-${target.arch}) already present at ${binaryPath}`);
    return;
  }

  fs.mkdirSync(outDir, { recursive: true });
  // Remove stale binaries from other targets so only one runtime ships per build.
  for (const name of fs.readdirSync(outDir)) {
    if (name === targetName || name === release.fileName) continue;
    fs.rmSync(path.join(outDir, name), { recursive: true, force: true });
  }

  const archivePath = path.join(outDir, release.fileName);
  await obtainArchive(release, archivePath);

  fs.rmSync(binaryPath, { force: true });
  // Archive root is e.g. `node-v22.24.0-darwin-arm64/` (version + platform suffix).
  const rootDir = release.fileName.replace(/\.(tar\.gz|zip)$/, '');
  extractBinary({ archivePath, os: target.os, rootDir, targetName });
  fs.rmSync(archivePath, { force: true });
  fs.writeFileSync(stampPath, stamp + '\n');

  if (target.os !== 'win32') fs.chmodSync(binaryPath, 0o755);
  const size = fs.statSync(binaryPath).size;
  console.log(`Node runtime ${release.version} (${target.os}-${target.arch}) -> ${binaryPath} (${(size / 1024 / 1024).toFixed(1)} MB)`);
}

main().catch((err) => {
  console.error(`fetch-node-runtime failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
