# Contributing to gpro-hub

Thanks for helping improve `gpro-hub`! Contributions of bug fixes, docs improvements, and new Google AI Pro capabilities are welcome.

## Development Setup

Prerequisites: **Node.js >= 20** and **pnpm >= 10**. Rust (plus the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform) is only needed to build the desktop app from source; the prebuilt desktop installers bundle their own Node.js runtime.

```bash
git clone https://github.com/Kaiji-Z/gpro-hub.git
cd gpro-hub
pnpm install
pnpm start:demo
```

To run an isolated demo web server without touching any existing local instance or `~/.gpro-hub`:

```bash
pnpm build
node packages/cli/dist/cli.js web --demo --port 4779 --vault /tmp/gpro-hub-smoke-4779 --no-open
```

Remove `/tmp/gpro-hub-smoke-4779` when finished.

## Checks to Run Before Opening a PR

```bash
pnpm build
pnpm typecheck
pnpm test
```

If you edit `AGENT_SURFACE_REGISTRY` in `packages/core/src/surfaceRegistry.ts`, regenerate the README tables and keep `skills/gpro-hub/SKILL.md` in sync:

```bash
pnpm gen:readme
```

Running `pnpm gen:readme` twice must produce no diff.

## Architecture & Safety Rules

- **Single capability registry**: Every agent-usable capability belongs in `packages/core/src/surfaceRegistry.ts`, backed by CLI, MCP, and `SKILL.md`.
- **Observe-first UI**: Only expose interactive controls in the web UI for steps that genuinely require a human (OAuth consent/re-auth, policy checkboxes, Chrome handoffs, API key creation).
- **Gmail stays draft-first**: Drafts, replies, forwards, updates, and archive/label changes never send. The only send path is `gmail send <draftId> --confirm-send` / `gpro_gmail_send` with `confirmSend: true` for an existing draft; it must reject unconfirmed calls, support `--dry-run`, and only run on explicit Owner instruction.
- **Previewable writes**: CLI and MCP mutating commands should support `--dry-run` / `dryRun: true`.
- **No scraping, no telemetry, loopback only**: Use official APIs, local hotfolders, and browser deep links; bind local HTTP listeners strictly to `127.0.0.1`.
- **No secrets or personal data**: Never commit OAuth credentials, tokens, real emails, Google Cloud project IDs, or absolute home paths (such as your local user directory).

## Commit Style

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(scope): ...` — new capability or user-facing feature
- `fix(scope): ...` — bug fix
- `docs: ...` — documentation, README, or screenshots
- `chore: ...` — tooling, CI, or dependency updates

## Desktop Releases

Pushing a `v*` tag runs `.github/workflows/desktop-release.yml`: it builds the Tauri app on macOS, Windows, and Linux runners, bundles the official Node.js runtime into each installer (`apps/desktop/scripts/fetch-node-runtime.mjs`, SHA256 verified), uploads the installers plus `SHA256SUMS-<platform>.txt` to a draft GitHub Release, and publishes it once every platform succeeds.

```bash
git tag v0.1.5 && git push origin v0.1.5
```

Before tagging, keep the version in sync in `package.json`, `apps/desktop/package.json`, `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml`, `apps/web/src/lib/bridge.ts`, and `packages/cli/src/cli.ts`. To reproduce a release build locally, run `pnpm --filter @gpro-hub/desktop build:release`. macOS signing and notarization are optional and activate when the `APPLE_*` secrets described in the workflow are set; otherwise installers are ad-hoc signed.

The release is published only after every platform's build succeeds. If a job fails with "The job was not acquired by Runner of type hosted" (GitHub runner capacity), rerun it with `gh run rerun <run-id> --failed`; the installers that already uploaded stay attached to the draft.

## Security Reporting

Please do **not** open a public issue for security vulnerabilities. Report them privately via [GitHub Security Advisories](https://github.com/Kaiji-Z/gpro-hub/security/advisories/new) with reproduction steps and impact details.
