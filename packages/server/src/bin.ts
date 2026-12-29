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

if (sidecar && !process.stdin.isTTY) {
  // The desktop shell keeps our stdin pipe open for its whole lifetime; EOF therefore means the
  // shell exited or was killed (SIGTERM/SIGKILL skip its normal shutdown hook). Quit instead of
  // lingering as an orphan holding the vault and an ephemeral port.
  process.stdin.on('end', () => process.exit(0));
  process.stdin.on('error', () => process.exit(0));
  process.stdin.resume();
}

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
