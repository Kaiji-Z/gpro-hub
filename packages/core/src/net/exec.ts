import { spawnSync, type ChildProcess } from 'node:child_process';
import crossSpawn from 'cross-spawn';

export { crossSpawn };

export interface ExecFileCompatOptions {
  timeout?: number;
  maxBuffer?: number;
  encoding?: BufferEncoding;
  env?: NodeJS.ProcessEnv;
  windowsHide?: boolean;
}

export type ExecFileCompatError = Omit<NodeJS.ErrnoException, 'code'> & {
  /** Exit status for non-zero exits, `null` when terminated by a signal. */
  status?: number | null;
  /** `ErrnoException` types this as string, but Node sets the numeric exit code here. */
  code: string | number | undefined;
};

export type ExecFileCompatCallback = (
  error: ExecFileCompatError | null,
  stdout: string,
  stderr: string
) => void;

/**
 * Terminate a child process and (on Windows) its whole process tree.
 *
 * Windows `.cmd`/`.bat` shims run through an intermediate `cmd.exe`, so a plain
 * `kill()` only takes out the wrapper and leaves the real CLI running.
 */
export function terminateProcess(child: ChildProcess): void {
  if (process.platform === 'win32' && typeof child.pid === 'number') {
    try {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
        timeout: 5000,
      });
      return;
    } catch {
      // Fall through to a regular kill if taskkill is unavailable.
    }
  }
  try {
    child.kill('SIGTERM');
  } catch {
    // Ignore kill failures on already-exited processes.
  }
}

/**
 * Cross-platform drop-in for `child_process.execFile` built on `cross-spawn`.
 *
 * Why not `execFile` directly: on Windows, npm-style CLIs are `.cmd` shims that
 * Node refuses to spawn without `shell: true`, and `shell: true` would let
 * cmd.exe interpret metacharacters inside user-supplied arguments (prompts,
 * file paths). cross-spawn launches the shim safely with proper quoting.
 *
 * Preserves the subset of `execFile` behaviour callers rely on: `timeout`,
 * `maxBuffer`, string encoding, and an `error.code` of `ENOENT`/`ETIMEDOUT`/
 * `ERR_CHILD_PROCESS_STDIO_MAXBUFFER` for the respective failure modes.
 */
export function execFileCompat(
  file: string,
  args: readonly string[],
  options: ExecFileCompatOptions,
  callback: ExecFileCompatCallback
): ChildProcess {
  const { timeout = 0, maxBuffer = 1024 * 1024, encoding = 'utf8', env, windowsHide = true } = options;

  let stdout = '';
  let stderr = '';
  let settled = false;
  let abortedBy: 'timeout' | 'maxbuffer' | null = null;

  const child = crossSpawn(file, args, {
    env,
    windowsHide,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const timer =
    timeout > 0
      ? setTimeout(() => {
          abortedBy = 'timeout';
          terminateProcess(child);
        }, timeout)
      : null;
  timer?.unref?.();

  const collect = (target: 'stdout' | 'stderr') => (chunk: Buffer) => {
    if (settled) return;
    if (target === 'stdout') stdout += chunk.toString(encoding);
    else stderr += chunk.toString(encoding);
    if (stdout.length + stderr.length > maxBuffer) {
      abortedBy = 'maxbuffer';
      terminateProcess(child);
    }
  };
  child.stdout?.on('data', collect('stdout'));
  child.stderr?.on('data', collect('stderr'));

  const finish = (error: ExecFileCompatError | null) => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    callback(error, stdout, stderr);
  };

  child.once('error', (error) => finish(error as ExecFileCompatError));

  child.once('close', (code, signal) => {
    if (abortedBy === 'timeout') {
      finish(
        Object.assign(new Error(`${file} timed out after ${timeout}ms`), {
          code: 'ETIMEDOUT',
          killed: true,
          signal: signal ?? null,
        })
      );
      return;
    }
    if (abortedBy === 'maxbuffer') {
      finish(
        Object.assign(new Error(`${file} stdout maxBuffer length exceeded`), {
          code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER',
        })
      );
      return;
    }
    if (code !== 0) {
      const message = stderr.trim() || `Command failed: ${file} ${args.join(' ')}`;
      finish(
        Object.assign(new Error(message), {
          code: code ?? undefined,
          status: code ?? null,
          signal: signal ?? null,
        })
      );
      return;
    }
    finish(null);
  });

  return child;
}
