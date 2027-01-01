# AGENTS.md

pnpm workspace (`packages/*`, `apps/*`). Node >= 20, pnpm >= 10. ESM; packages use TS `NodeNext` (relative imports need `.js` extensions), `apps/web` uses `Bundler` resolution. No linter or formatter is configured — do not look for `pnpm lint`.

## Commands

- `pnpm install` then **`pnpm build` before `pnpm test`**. `dist/` is gitignored; `packages/cli/tests` spawn `dist/cli.js` and `packages/server/tests` import `@gpro-hub/core`, which resolves through package `exports` to `dist/`. Core tests import `../src` directly.
- `pnpm build` — ordered core → server → cli → web. Order matters: cli/server typecheck against dependencies' `dist/*.d.ts`.
- `pnpm typecheck` — per-package `tsc --noEmit` over `src/` only. Tests are never typechecked.
- `pnpm test` — `vitest run`, ~12s, no network or credentials (demo mode + tmp `--vault` dirs). Only `packages/*/tests/**/*.test.ts` are collected (`vitest.config.ts`); tests anywhere else, including `apps/`, silently never run.
- Single file: `pnpm vitest run packages/core/tests/vault.test.ts`. By name: `pnpm vitest run -t 'pattern'`.
- After editing `packages/core/src`, run `pnpm --filter @gpro-hub/core build` before trusting server/cli tests, the CLI, MCP, or the sidecar — they consume core's `dist/`, never `src/`, so you would otherwise test stale code.
- `pnpm gen:readme` — after any edit to `AGENT_SURFACE_REGISTRY`. Rebuilds core, then rewrites only the `<!-- surface:start/end -->` block in `README.md` and `README.zh-CN.md`. Must produce no diff on a second run. Does **not** touch `skills/gpro-hub/SKILL.md`.
- CI (`.github/workflows/ci.yml`): Node 22, `pnpm install --frozen-lockfile` → `build` → `typecheck` → `test`. Same checks expected before a PR. PRs touching desktop paths also run a Linux-only compile smoke in `desktop-release.yml`; Rust is otherwise never compiled in CI.

### Dev loop

- UI: run `pnpm dev:server` (executes `dist/bin.js --demo --port 4776`; needs server built) and `pnpm dev:web` (Vite on 5173, proxies `/api` → `127.0.0.1:4776`). `dev:web` alone only yields API errors. `dev:server` is always demo mode; for a live vault use `node packages/cli/dist/cli.js web --no-open` (add `--demo` for demo, `--vault <dir>` to isolate).
- `cli.js web` serves `apps/web/dist` if it exists (looked up relative to `dist/cli.js`), otherwise API-only with a note.
- Desktop (needs Rust + the Tauri platform prerequisites): `pnpm dev:desktop` builds core, esbuild-bundles `packages/server/src/bin.ts` → `apps/desktop/src-tauri/resources/gpro-hub-server.cjs` (gitignored) and runs `tauri dev`, which expects the Vite dev server on 5173 (`pnpm dev:web`). `pnpm build:desktop` = `build:prep` (core → server → web → sidecar) + `tauri build`; it uses a system Node (`>= 20`) and is not what ships to users.
- `pnpm --filter @gpro-hub/desktop build:release` reproduces CI: `build:prep` → `scripts/fetch-node-runtime.mjs` (downloads the official Node 22 binary for `--os/--arch`, verifies SHA256, extracts into `resources/node-runtime/`, gitignored) → `tauri build --config src-tauri/tauri.release.conf.json`. The overlay is needed because Tauri **errors** on a resource glob that matches nothing, so the base config cannot list `resources/node-runtime/*`.

## Architecture

- `packages/core` — `createHubClient({ mode, vaultDir })` returns the `HubClient` façade that every surface calls. `mode` is `'demo' | 'live' | 'auto'`. Vault lives in `~/.gpro-hub/` (override with `--vault`). `src/index.ts` is an explicit export allow-list — a new core API must be added there or server/cli cannot import it.
- `packages/server` — Hono `createServerApp({ hub, staticDir })` via `startHttpServer`; binds `127.0.0.1` only, default port 4776. With `--sidecar` it prints one `{"event":"ready",...}` JSON line to stdout and exits on stdin EOF (the desktop shell holds the pipe, so a killed GUI never orphans the server).
- `packages/cli` — the `gpro-hub` bin. `src/cli.ts` holds commander commands; `src/mcp.ts` holds the stdio MCP tools (`server.tool(...)`). Both are hand-written and call `HubClient` directly.
- `AGENT_SURFACE_REGISTRY` (`packages/core/src/surfaceRegistry.ts`) is a typed **listing** driving docs, the UI, and tests — it is not a dispatcher. CLI commands and MCP tools are wired separately.
- `apps/web` — React 19 + Tailwind v4, no dependency on `@gpro-hub/core`; talks only to `/api/*`.
- `apps/desktop` — Tauri 2 shell for macOS/Windows/Linux. Rust (`src-tauri/src/lib.rs`) resolves the Node runtime as `GPRO_HUB_NODE_BIN` → bundled `resources/node-runtime/node[.exe]` → any system Node with major `>= 20` (shows a native error dialog instead of dying silently), spawns the sidecar with `--sidecar`, and waits for the ready event. URLs/folders open through `tauri-plugin-opener`; dialogs through `tauri-plugin-dialog`. Only macOS uses the overlay titlebar — `hasOverlayTitlebar()` in `apps/web/src/lib/bridge.ts` gates the drag region and traffic-light gutter.

## Adding or removing a capability

Touch all of: core service + `HubClient` + `src/index.ts` export → `cli.ts` command → `mcp.ts` tool → `surfaceRegistry.ts` entry → `pnpm gen:readme` → manually add the tool name to `skills/gpro-hub/SKILL.md` (a test asserts every `mcpTool` appears there).

The tool count `58` is hardcoded and must be bumped by hand in: `packages/cli/tests/cli-and-mcp.test.ts`, `packages/server/tests/api.test.ts` (`totalCapabilities`), `packages/core/tests/surface-registry.test.ts` (registry length and the `60`-line table), README prose outside the generated block in **both** `README.md` and `README.zh-CN.md` (title, heading, mermaid diagram, layout list), root `package.json` `description`, `SKILL.md` heading, and the `toolCount` default in `apps/web/src/App.tsx`.

## Cross-platform rules

- Spawn external CLIs with `execFileCompat` / `crossSpawn` from `packages/core/src/net/exec.ts`, never `child_process.execFile`/`spawn` and never `shell: true`. Windows installs npm-style CLIs as `.cmd` shims that need `cmd.exe`, and user text (prompts, paths) must not reach a shell. Use `terminateProcess` to kill (tree-kill on Windows).
- Every child process in core sets `windowsHide: true`; in Rust use `hidden_command()` so no console flashes (the app is `windows_subsystem = "windows"`).
- Gate platform code with `process.platform` / `cfg!(target_os = …)`; use `os.homedir()`/`app.path().home_dir()`, `path.delimiter`/`env::join_paths` — never hard-code `HOME`, `:`, or `/usr/local/bin`-only paths. Vault `chmod` calls are already skipped on `win32`.
- System proxy detection is platform-pluggable in `net/proxy.ts` (`scutilRunner`/`regRunner` injection); add new OS sources there and to the `ProxySource` union in `types.ts` **and** `apps/web/src/lib/api.ts`.

## Releases

- Push a `v*` tag → `.github/workflows/desktop-release.yml` builds macOS arm64 + x64 (`.dmg`), Windows x64 (NSIS `.exe`, per-user), Linux x64 (`.AppImage` + `.deb`) on native runners, each bundling the Node 22 runtime. Installers + `SHA256SUMS-<label>.txt` go to a draft release that a final job publishes only after every platform succeeds. `workflow_dispatch` produces the same artifacts without a release.
- GitHub's macOS runner pool is often at capacity and a job can fail with "The job was not acquired by Runner of type hosted even after multiple attempts" without running a single step. That is not a build failure: wait for the run to finish and run `gh run rerun <run-id> --failed` — already-uploaded assets stay on the draft and the release publishes once the rerun succeeds. Never publish the draft by hand while a platform is missing.
- Version must be bumped in lockstep: root `package.json`, `apps/desktop/package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (and `Cargo.lock` via `cargo check`), `apps/web/src/lib/bridge.ts` web fallback, `packages/cli/src/cli.ts` `.version()`, and the README badges/roadmap in both languages.
- macOS signing/notarization only happens when the `APPLE_*` secrets exist; otherwise builds are ad-hoc signed (`-`) so Apple Silicon binaries still launch. Windows installers are unsigned.

## Invariants (enforced by tests and review)

- Gmail is draft-first: creating/updating drafts, replies, forwards, trashing drafts, and archive/mark-read/label actions never send email. The only send path is `gmail send <draftId> --confirm-send` / `gpro_gmail_send` with `confirmSend: true`; it may only send an existing draft, must support `--dry-run`, and must reject calls without explicit confirmation (CLI exits non-zero, MCP returns an error). Agents may only send on explicit Owner instruction; tests must assert the unconfirmed rejection.
- Mutating CLI commands and MCP tools support `--dry-run` / `dryRun: true`. `gpro_antigravity_remote_run` requires `confirm: true` and reports the quota pool first; its description must contain `unsupported` and `agy <= 1.6.5` (tests assert this, tied to the upstream `agy` version).
- HTTP listeners bind `127.0.0.1` only; OAuth is loopback with PKCE S256 + `state`.
- No scraping, no telemetry: products without public APIs use hotfolders (`~/.gpro-hub/flow-hotfolder/`) or Chrome deep links.
- Never commit secrets, tokens, real emails, Google Cloud project IDs, or absolute home paths such as `/Users/<name>`. Tests must use a tmp `--vault`.
- Web UI is observe-first: interactive controls only for steps that require a human (OAuth consent, policy checkboxes, Chrome handoffs, API key creation). See `docs/ui-control-inventory.md`.

## Conventions

- Conventional Commits with a scope: `feat(core): …`, `fix(oauth): …`, `docs: …`, `chore: …`.
- `PRODUCT.md` and `DESIGN.md` hold positioning and the design system; keep UI changes aligned with `DESIGN.md`.
