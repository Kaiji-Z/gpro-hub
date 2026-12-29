import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const entry = path.resolve(desktopDir, '../../packages/server/src/bin.ts');
const outDir = path.resolve(desktopDir, 'src-tauri/resources');
const outfile = path.join(outDir, 'gpro-hub-server.cjs');

fs.mkdirSync(outDir, { recursive: true });

await esbuild.build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  sourcemap: false,
  minify: false,
  logLevel: 'info',
});

const stat = fs.statSync(outfile);
console.log(`Bundled sidecar server -> ${outfile} (${(stat.size / 1024).toFixed(1)} KB)`);
