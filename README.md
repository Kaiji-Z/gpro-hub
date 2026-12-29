<div align="center">

# gpro-hub

**Local-First Google AI Pro Unified Desktop Workbench & Agent Toolkit**

One native macOS desktop app, web UI, structured CLI, and stdio MCP server unifying every Google AI Pro perk — **zero external CLI hell, zero vendor servers, zero CASA audits.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)
[![Tauri 2](https://img.shields.io/badge/Tauri-2.x-24C8DB.svg)](https://v2.tauri.app/)
[![MCP Ready](https://img.shields.io/badge/MCP-stdio%20server-10B981.svg)](https://modelcontextprotocol.io/)
[![Local-First](https://img.shields.io/badge/local--first-127.0.0.1-0A0C10.svg)](#local-first-security--zero-casa)

[English](./README.md) · [简体中文](./README.zh-CN.md)

</div>

---

## Why `gpro-hub`?

| 15 Scattered Google Tabs | 1 Local Command Center (`gpro-hub`) |
| --- | --- |
| Gmail, Calendar, Drive (5 TB), Docs, Tasks, Contacts spread across pinned tabs | Clean Bento **Pro Radar** uniting inbox, schedule, tasks, and 5 TB storage breakdown |
| Running CLI commands manually to check Antigravity 5h / weekly quotas | Live **Antigravity CLI (`/usage`)** countdown gauges next to daily operations |
| Forgetting Google Flow daily 50 credits & losing prompts in chat history | **Flow Check-in + Hotfolder** (`prompts/`, `references/`, `outputs/`) + one-click Chrome launch |
| Copy-pasting Gemini Deep Research exports into NotebookLM | **Docs → Gemini Notebook** bridge ready for NotebookLM Audio Overview |
| Switching tabs to monitor Jules async coding sessions & PRs | Live **Jules v1alpha** session cards & task delegation with optional Google Tasks follow-up |
| Fragile cookie scrapers & risky auto-sending email scripts | **100% ToS-safe official APIs**, draft-only Gmail safety rail, `--dry-run` on CLI writes |
| Installing `gcloud`, `python`, `gws`, and `@google/jules` just to start | **Pure TypeScript core** + instant **Demo Mode** in 5 seconds |

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients["Unified Surfaces"]
        Desktop["macOS Desktop App (Tauri 2 + Rust)"]
        Web["Web UI (React 19 + Tailwind v4)"]
        CLI["CLI (gpro-hub)"]
        MCP["MCP Server (stdio)"]
    end

    subgraph Local["127.0.0.1 Local Runtime"]
        Server["@gpro-hub/server (Hono, ephemeral port)"]
        Core["@gpro-hub/core (Pure TS Services + Demo Store)"]
        Vault["~/.gpro-hub/ (0700 dir, 0600 JSON secrets)"]
        Hotfolder["~/.gpro-hub/flow-hotfolder/"]
    end

    subgraph Official["Official APIs & Safe Bridges"]
        Google["Gmail (Draft-Only) · Calendar · Drive · Docs · Tasks · Contacts"]
        Notebook["Gemini Notebook API (v1alpha)"]
        Jules["Jules Coding API (v1alpha)"]
        Agy["Local agy CLI (/usage, read-only)"]
        Chrome["Chrome Deep Links (Flow · NotebookLM · Deep Research)"]
    end

    Desktop --> Server
    Web --> Server
    CLI --> Core
    MCP --> Core
    Server --> Core
    Core --> Vault
    Core --> Hotfolder
    Core --> Google
    Core --> Notebook
    Core --> Jules
    Core --> Agy
    Desktop -.-> Chrome
```

---

## 5-Second Demo Mode Quickstart

No Google Cloud project required. Clone, build, and explore the complete workbench immediately:

```bash
pnpm install
pnpm start:demo
```

Or launch individual surfaces directly:

```bash
# Build everything
pnpm build

# Web UI in Demo Mode (http://127.0.0.1:4776)
node packages/cli/dist/cli.js web --demo

# Build the native macOS Tauri 2 .app bundle
pnpm build:desktop
open apps/desktop/src-tauri/target/release/bundle/macos/gpro-hub.app

# Structured JSON CLI
node packages/cli/dist/cli.js radar --demo --json
node packages/cli/dist/cli.js usage --demo
node packages/cli/dist/cli.js scenario morning-brief --demo --lang en
```

---

## Agent Integration (Orca · Claude Code · Cursor · Antigravity)

### 1. MCP Server (stdio)

Add `gpro-hub` to your agent's MCP config (remove `--demo` once Live Mode is configured in `~/.gpro-hub/`):

```json
{
  "mcpServers": {
    "gpro-hub": {
      "command": "node",
      "args": ["/path/to/gpro-hub/packages/cli/dist/cli.js", "mcp", "--demo"]
    }
  }
}
```

Or install globally/link (`pnpm --filter @gpro-hub/cli link --global`) and use `"command": "gpro-hub"`.

### 2. Universal Agent Skill

Drop [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md) into Orca, Claude Code, Antigravity, or Cursor so agents know the exact CLI commands, MCP tool schemas, draft-only Gmail safety rules, and multi-product recipes.

---

## Local-First Security & Zero-CASA

- **Bring Your Own Desktop OAuth Client**: Download a `client_secret.json` (`installed` Desktop app) from your own Google Cloud project — your tokens never pass through any vendor backend and require no CASA audit.
- **Strict File Permissions**: `~/.gpro-hub/` is enforced `0700`; `config.json`, `client_secret.json`, `tokens.json`, `jules.json`, and `flow_state.json` are written atomically with `0600`.
- **Automatic System Proxy Detection**: Automatically reads macOS `scutil --proxy` and `GPRO_HUB_PROXY` / `HTTPS_PROXY` / `HTTP_PROXY` (always bypassing `127.0.0.1,localhost,::1` so loopback OAuth never loops through the proxy) with explicit 20s network timeouts.
- **Zero-Secret Agent Auto-Setup**: Run `gpro-hub setup import-downloads --json` (or click the button in the Setup Wizard) to blindly move the newest `client_secret*.json` from `~/Downloads` into `~/.gpro-hub/` (`0600`), delete the Downloads copy, and return only masked metadata so AI agents never see raw secrets.
- **Loopback Only**: The local HTTP API binds exclusively to `127.0.0.1` (ephemeral port `0` inside the Tauri 2 desktop app). OAuth callback uses CSRF `state` + `S256` PKCE.
- **Draft-Only Gmail Rail**: There is intentionally **no** send-email method or endpoint. Drafts are saved to Gmail Drafts for human review.
- **No Unofficial Scraping**: Products without public APIs (Google Flow, Deep Research UI, NotebookLM Audio Overviews) use clean local hotfolders, Drive Docs bridges, and system browser deep links.

---

## Monorepo Layout

- `packages/core` — `@gpro-hub/core`: Vault, OAuth PKCE loopback, official Google API clients, Jules, Gemini Notebook, `agy /usage` probe, Flow hotfolder, Demo Mode provider, Pro Radar & scenario orchestrators.
- `packages/server` — `@gpro-hub/server`: Hono HTTP API bound strictly to `127.0.0.1` with static UI serving and Tauri sidecar ready handshake.
- `packages/cli` — `@gpro-hub/cli`: `gpro-hub` CLI (`--demo`, `--json`, `--dry-run`) and official `@modelcontextprotocol/sdk` stdio MCP server.
- `apps/web` — `@gpro-hub/web`: React 19 + Tailwind v4 dark/light bilingual Bento dashboard.
- `apps/desktop` — `@gpro-hub/desktop`: Native Tauri 2 (Rust) macOS `.app` bundling the standalone server sidecar via `esbuild`.
- `skills/gpro-hub/SKILL.md` — Universal Agent Skill guide.

## License

[MIT](./LICENSE)
