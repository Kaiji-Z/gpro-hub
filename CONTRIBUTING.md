# Contributing to gpro-hub

Thanks for helping improve `gpro-hub`! Contributions of bug fixes, docs improvements, and new Google AI Pro capabilities are welcome.

## Development Setup

Prerequisites: **Node.js >= 20** and **pnpm >= 10** (Rust + Xcode Command Line Tools are only needed if you build the macOS Tauri 2 desktop app).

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
- **Gmail stays draft-only**: Do not add send-email endpoints or methods.
- **Previewable writes**: CLI and MCP mutating commands should support `--dry-run` / `dryRun: true`.
- **No scraping, no telemetry, loopback only**: Use official APIs, local hotfolders, and browser deep links; bind local HTTP listeners strictly to `127.0.0.1`.
- **No secrets or personal data**: Never commit OAuth credentials, tokens, real emails, Google Cloud project IDs, or absolute home paths (such as your local user directory).

## Commit Style

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(scope): ...` — new capability or user-facing feature
- `fix(scope): ...` — bug fix
- `docs: ...` — documentation, README, or screenshots
- `chore: ...` — tooling, CI, or dependency updates

## Security Reporting

Please do **not** open a public issue for security vulnerabilities. Report them privately via [GitHub Security Advisories](https://github.com/Kaiji-Z/gpro-hub/security/advisories/new) with reproduction steps and impact details.
