import { startHttpServer } from './index.js';

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

const portRaw = getArg('--port');
const port = portRaw !== undefined ? Number(portRaw) : 4776;
const demo = process.argv.includes('--demo');
const sidecar = process.argv.includes('--sidecar');
const staticDir = getArg('--static-dir');
const vaultDir = getArg('--vault');

startHttpServer({
  port: Number.isFinite(port) ? port : 4776,
  demo,
  sidecar,
  staticDir,
  vaultDir,
}).catch((err) => {
  process.stderr.write(`gpro-hub-server error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
