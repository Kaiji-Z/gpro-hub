import { describe, expect, it } from 'vitest';
import { execFileCompat } from '../src/net/exec.js';

function run(file: string, args: string[], timeout?: number) {
  return new Promise<{ error: NodeJS.ErrnoException | null; stdout: string; stderr: string }>((resolve) => {
    execFileCompat(file, args, { timeout, encoding: 'utf8' }, (error, stdout, stderr) => {
      resolve({ error, stdout, stderr });
    });
  });
}

describe('execFileCompat (cross-spawn based execFile)', () => {
  it('captures stdout and passes arguments verbatim, including cmd metacharacters', async () => {
    const args = ['a&b', 'c|d', 'e f', '"quoted"', '%PATH%', 'line\nbreak'];
    // With `node -e`, process.argv is [execPath, ...userArgs] (no script entry).
    const script = 'process.stdout.write(JSON.stringify(process.argv.slice(1)))';
    const { error, stdout } = await run(process.execPath, ['-e', script, '--', ...args], 10_000);
    expect(error).toBeNull();
    expect(JSON.parse(stdout)).toEqual(args);
  });

  it('exposes nonzero exit codes via error.status', async () => {
    const { error, stderr } = await run(process.execPath, ['-e', 'process.stderr.write("boom"); process.exit(3)'], 10_000);
    expect(error?.status).toBe(3);
    expect(stderr).toContain('boom');
  });

  it('reports ENOENT for missing binaries', async () => {
    const { error } = await run('gpro-hub-definitely-missing-binary', ['--version'], 10_000);
    expect(error?.code).toBe('ENOENT');
  });

  it('enforces timeouts with ETIMEDOUT', async () => {
    const { error } = await run(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], 300);
    expect(error?.code).toBe('ETIMEDOUT');
  });

  it('enforces maxBuffer with ERR_CHILD_PROCESS_STDIO_MAXBUFFER', async () => {
    const result = await new Promise<{ error: NodeJS.ErrnoException | null }>((resolve) => {
      execFileCompat(process.execPath, ['-e', 'process.stdout.write("x".repeat(64 * 1024))'], { maxBuffer: 1024 }, (error) => {
        resolve({ error });
      });
    });
    expect(result.error?.code).toBe('ERR_CHILD_PROCESS_STDIO_MAXBUFFER');
  });
});
