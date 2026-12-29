<div align="center">

# gpro-hub

**Local-First Google AI Pro Unified Desktop Workbench & Agent Toolkit**

One native macOS desktop app, observe-first web UI, structured CLI, and 36-tool stdio MCP server unifying every Google AI Pro perk — **zero external CLI hell, zero vendor servers, zero CASA audits.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)
[![Tauri 2](https://img.shields.io/badge/Tauri-2.x-24C8DB.svg)](https://v2.tauri.app/)
[![MCP Ready](https://img.shields.io/badge/MCP-36%20tools-10B981.svg)](https://modelcontextprotocol.io/)
[![Local-First](https://img.shields.io/badge/local--first-127.0.0.1-0A0C10.svg)](#local-first-security--zero-casa)

[English](./README.md) · [简体中文](./README.zh-CN.md)

</div>

---

## Observe-First Principle

`gpro-hub` is built for agents first: every capability an agent can use is exposed through the CLI, stdio MCP server (`36` tools), and `SKILL.md`. The web UI is for humans to observe status, quotas, data, links, and history — only steps that genuinely require a human (OAuth consent and re-auth, policy checkboxes, Chrome handoffs to web-only products, and API key creation) expose operable controls.

## Why `gpro-hub`?

| 15 Scattered Google Tabs | 1 Local Command Center (`gpro-hub`) |
| --- | --- |
| Gmail, Calendar, Meet, Drive (5 TB), Docs, Sheets, Slides, Tasks, Contacts scattered everywhere | Clean **Pro Radar** + **36 MCP tools** uniting inbox, schedule, meetings, files, and contacts |
| Running CLI commands manually to check Antigravity 5h / weekly quotas and dispatch remote tasks | Live **Antigravity CLI** quota gauges, model list, daemon status & confirmed `remote-run` |
| Forgetting Google Flow daily 50 credits & losing prompts in chat history | **Flow Check-in + Hotfolder** (`prompts/`, `references/`, `outputs/`) + one-click Chrome launch |
| Copy-pasting Gemini Deep Research exports into Gemini Notebook | **Docs → Gemini Notebook** bridge ready for Gemini Notebook Audio Overview |
| Fragile cookie scrapers & risky auto-sending email scripts | **100% ToS-safe official APIs**, draft-only Gmail safety rail, `--dry-run` on CLI writes |
| Installing `gcloud`, `python`, and `gws` just to start | **Pure TypeScript core** + instant **Demo Mode** in 5 seconds |

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients["Unified Surfaces"]
        Desktop["macOS Desktop App (Tauri 2 + Rust)"]
        Web["Observe-First Web UI (React 19 + Tailwind v4)"]
        CLI["CLI (gpro-hub)"]
        MCP["MCP Server (stdio, 36 tools)"]
    end

    subgraph Local["127.0.0.1 Local Runtime"]
        Server["@gpro-hub/server (Hono, ephemeral port)"]
        Core["@gpro-hub/core (Pure TS Services + Surface Registry)"]
        Vault["~/.gpro-hub/ (0700 dir, 0600 JSON secrets)"]
        Hotfolder["~/.gpro-hub/flow-hotfolder/"]
    end

    subgraph Official["Official APIs & Safe Bridges"]
        Google["Gmail (Draft-Only) · Calendar · Meet · Drive · Docs · Sheets · Slides · Tasks · People"]
        Notebook["Gemini Notebook API (v1)"]
        Agy["Local agy CLI (/usage, models, remote-control, --remote-agent)"]
        Chrome["Chrome Deep Links (Flow · Gemini Notebook · Deep Research · Remote Agents · US Labs)"]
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
    Core --> Agy
    Desktop -.-> Chrome
```

---

## Agent-First Surface Map (36 Tools)

Backed by a single typed registry (`packages/core/src/surfaceRegistry.ts`) shared across `AgentSurfaceView`, `SKILL.md`, CLI, and MCP:

| Capability | CLI Command | MCP Tool | Human Step |
| --- | --- | --- | --- |
| Pro Radar health & quota snapshot | `gpro-hub radar --json` | `gpro_radar` | — |
| Antigravity 5h & weekly quota pools | `gpro-hub usage --json` | `gpro_antigravity_usage` | — |
| List available Antigravity models | `gpro-hub antigravity models --json` | `gpro_antigravity_models` | — |
| Check Remote Control daemon status | `gpro-hub antigravity remote-status --json` | `gpro_antigravity_remote_status` | — |
| Dispatch Antigravity Remote Agent run | `gpro-hub antigravity remote-run --prompt-file <path> [--model <id>] [--timeout-s <n>]` | `gpro_antigravity_remote_run` | Run agy --remote-agent in a terminal or submit at https://antigravity.google.com/ until agy supports print mode |
| Search Gmail messages (read-only) | `gpro-hub gmail search [query] --json` | `gpro_gmail_search` | — |
| Read a Gmail message body | `gpro-hub gmail read <id> --json` | `gpro_gmail_read` | — |
| Create Gmail draft (never sends) | `gpro-hub gmail draft --to <a> --subject <s> --body <b> [--dry-run]` | `gpro_gmail_create_draft` | Human reviews & sends in Gmail |
| List upcoming Calendar events | `gpro-hub calendar list --days 7 --json` | `gpro_calendar_list` | — |
| Create Calendar event (optional --meet) | `gpro-hub calendar create --summary <t> --start <iso> --end <iso> [--meet] [--dry-run]` | `gpro_calendar_create` | — |
| Create standalone Google Meet space | `gpro-hub meet create [--title <t>] [--dry-run]` | `gpro_meet_create` | Re-auth for meetings.space.created scope |
| Inspect Drive 5 TB storage quota | `gpro-hub drive quota --json` | `gpro_drive_quota` | — |
| Search Google Drive files | `gpro-hub drive search <query> --json` | `gpro_drive_search` | — |
| Ensure 4 standard Drive folders | `gpro-hub drive init-folders [--dry-run]` | `gpro_drive_init_folders` | — |
| Read Google Doc as Markdown | `gpro-hub docs read <documentId> --json` | `gpro_docs_read` | — |
| Create Google Doc | `gpro-hub docs create --title <t> [--content <c>] [--dry-run]` | `gpro_docs_create` | — |
| Read Google Sheets cell range | `gpro-hub sheets read <spreadsheetId> --range <A1:C10> --json` | `gpro_sheets_read` | Re-auth for spreadsheets scope |
| Write values to Google Sheets | `gpro-hub sheets write <spreadsheetId> --range <A1:B2> --values-file <path\|csv> [--dry-run]` | `gpro_sheets_write` | Re-auth for spreadsheets scope |
| Create a Google Spreadsheet | `gpro-hub sheets create --title <t> [--dry-run]` | `gpro_sheets_create` | Re-auth for spreadsheets scope |
| Create Slides deck from Markdown outline | `gpro-hub slides create --title <t> --outline-file <path> [--dry-run]` | `gpro_slides_create` | Re-auth for presentations scope |
| Read text from Google Slides deck | `gpro-hub slides read <presentationId> --json` | `gpro_slides_read` | Re-auth for presentations scope |
| List Google Tasks | `gpro-hub tasks list --json` | `gpro_tasks_list` | — |
| Create Google Task | `gpro-hub tasks add <title> [--dry-run]` | `gpro_tasks_create` | — |
| Toggle task completion | `gpro-hub tasks toggle <id> --completed [--dry-run]` | `gpro_tasks_toggle` | — |
| Search Google Contacts (read-only) | `gpro-hub people search <query> --json` | `gpro_people_search` | Re-auth for contacts.readonly scope if missing |
| List upcoming contact birthdays | `gpro-hub people birthdays --days 30 --json` | `gpro_people_birthdays` | Re-auth for contacts.readonly scope if missing |
| List Gemini Notebooks (v1) | `gpro-hub notebook list --json` | `gpro_notebook_list` | — |
| Create Gemini Notebook | `gpro-hub notebook create --title <t> [--dry-run]` | `gpro_notebook_create` | — |
| Add web or YouTube source to Notebook | `gpro-hub notebook add-url <id> <url> [--dry-run]` | `gpro_notebook_add_url` | Open Chrome for Audio Overview |
| Add text or Markdown source to Notebook | `gpro-hub notebook add-text <id> --title <t> --content <c> [--dry-run]` | `gpro_notebook_add_text` | Open Chrome for Audio Overview |
| Inspect Flow daily 50-credit status | `gpro-hub flow status --json` | `gpro_flow_status` | — |
| Record local Flow daily check-in | `gpro-hub flow checkin [--note <n>] [--dry-run]` | `gpro_flow_checkin` | Claim/generate inside Flow Chrome UI |
| Generate Veo 3 prompt pack in hotfolder | `gpro-hub flow pack --title <t> --prompt <p> [--ratio 16:9] [--dry-run]` | `gpro_flow_create_pack` | Paste prompt pack into Flow Chrome UI |
| Compile executive Morning Brief | `gpro-hub scenario morning-brief --lang en\|zh --json` | `gpro_scenario_morning_brief` | — |
| Bridge Google Doc to Gemini Notebook | `gpro-hub scenario deep-research --doc <documentId> [--notebook <id>] [--dry-run]` | `gpro_scenario_deep_research_to_notebook` | Open Chrome for Audio Overview |
| Recommend Antigravity model tier from quotas | `gpro-hub scenario quota-plan --lang en\|zh --json` | `gpro_scenario_quota_plan` | — |

> Note: On `agy <= 1.6.5`, `antigravity remote-run` / `gpro_antigravity_remote_run` currently returns `status: "unsupported"` (official `--remote-agent` `--print` limitation) with a sanitized `promptFile`, `manualCommand` (`agy --remote-agent --model <id>`), and `https://antigravity.google.com/` handoff.

---

## US-Region & Web-Only Benefits (Chrome Handoffs)

Google AI Pro (US region) unlocks these web-only benefits surfaced as one-click Chrome deep links on Home:

- **Playground** (`https://playground.google`) — Google Labs experimental creation space
- **Dreambeans** (`https://labs.google`) — personalized daily AI story cards across Google apps
- **Gemini in Google Earth** (`https://earth.google.com/web/`) — spatial & geographic Q&A
- **Auto browse in Gemini in Chrome** (`https://www.google.com/chrome/ai-innovations/`) — multi-step browser automation (Chrome 144+)
- **Google AI Studio** (`https://aistudio.google.com`) — prompt workbench & human-managed API keys
- **Google Colab** (`https://colab.research.google.com`) — 200 monthly compute units (CCU)
- **Google Vids** (`https://vids.google.com`) — AI-assisted video storyboarding
- **Flow Music Plus** (`https://flowmusic.app`) — 10,000 monthly credits (~2,000 songs), commercial use rights
- **Google AI credits** (`https://one.google.com/ai/credits`) — shared monthly AI credit balance
- **Google Developer Program** (`https://developers.google.com/program`) — member perks and cloud/Gemini resources

---

## 5-Second Demo Mode Quickstart

```bash
pnpm install
pnpm start:demo
```

Or launch individual surfaces directly:

```bash
pnpm build
node packages/cli/dist/cli.js web --demo
pnpm build:desktop
open apps/desktop/src-tauri/target/release/bundle/macos/gpro-hub.app
node packages/cli/dist/cli.js radar --demo --json
node packages/cli/dist/cli.js scenario morning-brief --demo --lang en
```

---

## Agent Integration (Orca · Claude Code · Cursor · Antigravity)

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

Drop [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md) into Orca, Claude Code, Antigravity, or Cursor so agents know the exact CLI commands, MCP tool schemas, draft-only Gmail safety rules, confirmation gates, and `needs_reauth` handling.

---

## Local-First Security & Zero-CASA

- **Bring Your Own Desktop OAuth Client**: Download `client_secret.json` (`installed` Desktop app) from your own Google Cloud project — your tokens never pass through any vendor backend and require no CASA audit.
- **Strict File Permissions**: `~/.gpro-hub/` is enforced `0700`; `config.json`, `client_secret.json`, `tokens.json`, and `flow_state.json` are written atomically with `0600`.
- **Automatic System Proxy Detection**: Automatically reads macOS `scutil --proxy` and `GPRO_HUB_PROXY` / `HTTPS_PROXY` / `HTTP_PROXY` (always bypassing `127.0.0.1,localhost,::1`) with explicit 20s network timeouts.
- **Zero-Secret Agent Auto-Setup**: `gpro-hub setup import-downloads --json` blindly moves the newest `client_secret*.json` from `~/Downloads` into `~/.gpro-hub/` (`0600`), deletes the Downloads copy, and returns only masked metadata.
- **Loopback Only**: The local HTTP API binds exclusively to `127.0.0.1` (ephemeral port `0` inside the Tauri 2 desktop app). OAuth callback uses CSRF `state` + `S256` PKCE.
- **Draft-Only Gmail Rail**: There is intentionally **no** send-email method or endpoint. Drafts are saved to Gmail Drafts for human review.
- **No Unofficial Scraping**: Products without public APIs (Google Flow, Deep Research UI, Gemini Notebook Audio Overviews, US-region Labs apps) use clean local hotfolders, Drive Docs bridges, and system browser deep links.

---

## Monorepo Layout

- `packages/core` — `@gpro-hub/core`: Vault, OAuth PKCE loopback + `needs_reauth` detection, official Google API clients (incl. Sheets, Slides, People, Meet, Gemini Notebook `v1`), `agy` CLI integration, typed surface registry, Flow hotfolder, Demo Mode provider, and scenario orchestrators.
- `packages/server` — `@gpro-hub/server`: Hono HTTP API bound strictly to `127.0.0.1` with static UI serving and Tauri sidecar ready handshake.
- `packages/cli` — `@gpro-hub/cli`: `gpro-hub` CLI (`--demo`, `--json`, `--dry-run`) and official `@modelcontextprotocol/sdk` stdio MCP server (36 tools).
- `apps/web` — `@gpro-hub/web`: React 19 + Tailwind v4 observe-first bilingual dashboard with consolidated Needs You panel and Agent Surface view.
- `apps/desktop` — `@gpro-hub/desktop`: Native Tauri 2 (Rust) macOS `.app` bundling the standalone server sidecar via `esbuild`.
- `skills/gpro-hub/SKILL.md` — Universal Agent Skill guide.

## License

[MIT](./LICENSE)
