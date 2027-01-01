<div align="center">

[English](./README.md) · [简体中文](./README.zh-CN.md)

# gpro-hub

**One local-first workbench and 58-tool MCP server for every Google AI Pro perk.**

Native desktop app for macOS, Windows, and Linux, observe-first web UI, structured CLI, and stdio MCP server — bring your own Desktop OAuth client, zero vendor servers, zero CASA audits.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node >= 20](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](./package.json)
[![Version 0.1.5](https://img.shields.io/badge/version-0.1.5-111318.svg)](./package.json)
[![CI](https://github.com/Kaiji-Z/gpro-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/Kaiji-Z/gpro-hub/actions/workflows/ci.yml)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-10B981.svg)](./CONTRIBUTING.md)

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/home-light.png" alt="gpro-hub Home workbench in light mode" />
      <br /><sub><b>Home (Light Mode)</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/home-dark.png" alt="gpro-hub Home workbench in dark mode" />
      <br /><sub><b>Home (Dark Mode)</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/home-light-zh.png" alt="gpro-hub Home workbench in Simplified Chinese" />
      <br /><sub><b>简体中文 (Bilingual UI)</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/antigravity-dark.png" alt="Antigravity dual-pool quotas and Remote Agents view" />
      <br /><sub><b>Antigravity Quotas &amp; Cloud Coding</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/agent-surface-dark.png" alt="Agent Surface registry showing all 58 capabilities" />
      <br /><sub><b>Agent Surface (58 Capabilities)</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/setup-wizard-light.png" alt="3-minute Google Cloud Desktop OAuth setup wizard" />
      <br /><sub><b>3-Minute Setup Wizard</b></sub>
    </td>
  </tr>
</table>

</div>

---

## Why `gpro-hub`?

- **Built for agents first** — All 58 capabilities are exposed through a structured CLI (`--json`, `--dry-run`), a stdio MCP server, and [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md), all generated from one typed registry (`AGENT_SURFACE_REGISTRY`).
- **Observe-first UI for humans** — A calm native desktop app and local web dashboard for watching quotas, inbox, schedule, files, and links. Interactive controls appear only for steps that genuinely require a human (OAuth consent, policy checkboxes, Chrome handoffs, and API key creation).
- **Zero-secret 3-minute setup with an AI agent** — Bring your own free Google Cloud Desktop OAuth client (no credit card, no vendor relay, no CASA audit). Let an AI agent fill the repetitive Console forms while you personally handle sign-in, policy consent, JSON download, and blind import (`0600`).

---

## Features

| Domain | What You Get |
| --- | --- |
| **Gmail (Draft-First)** | Search/read messages and attachments; create, reply, reply-all, forward, update, and trash drafts; archive, mark-read, and label messages (requires `gmail.modify`). Draft-first by default: the only send path is `gmail send <draftId> --confirm-send` / `gpro_gmail_send` (`confirmSend: true`), which sends an existing draft only and must only be called on explicit Owner instruction. |
| **Calendar & Meet** | List/get/suggest-time/create/update/delete events, respond to invitations (`accept`/`decline`/`tentative`), and add `--meet` links via Calendar `conferenceData`; standalone Google Meet REST v2 space creation. |
| **Drive (5 TB)** | Inspect full 5 TB storage breakdown, search/list files, read/export text (Docs/Sheets/Slides/PDF), upload (optional `--convert`), download originals, create folders, move files, share with roles, and initialize 4 standard folders (`00_Inbox`, `01_DeepResearch`, `02_Flow_Media`, `03_Archives`). |
| **Docs** | Read Google Docs as clean Markdown with comments and pending suggestions, create Docs in any Drive folder, append text/Markdown, exact-text replace (with `--suggest` posting review comments), and comment on an exact quote. |
| **Sheets** | Create spreadsheets, read cell ranges in A1 notation, write CSV or 2D JSON arrays, append rows, and upsert rows by key column with `--dry-run` preview. |
| **Slides** | Build presentations directly from Markdown outlines (`#` / `##` headings and bullets) and read deck text plus speaker notes. |
| **Tasks** | List, add, and toggle Google Tasks completion status from CLI, MCP, or workflows. |
| **Contacts (People)** | Read-only contact search and upcoming birthday lookahead (`--days 30`) so morning triage never misses a date. |
| **Gemini Notebook (v1)** | Official `notebook.googleapis.com/v1` client to list/create notebooks and ingest web, YouTube, or Markdown sources, then open Chrome for Audio Overview. |
| **Antigravity** | Read live 5h & weekly dual-pool quotas (`agy /usage`), list models with quota-pool mapping, check Remote Control daemon status, and handle Remote Agents runs safely. |
| **Flow Studio** | Track daily 50-credit check-ins and streaks, generate Veo 3 Markdown prompt packs inside `~/.gpro-hub/flow-hotfolder/`, and open Flow in Chrome. |
| **Workflows** | Bilingual Morning Brief, **Docs → Gemini Notebook** Deep Research bridge, and quota-aware Antigravity model tier planner. |

<details>
<summary><b>US-region &amp; web-only perks (10 one-click Chrome deep links)</b></summary>

Google AI Pro accounts include web-only benefits without public APIs. `gpro-hub` surfaces them cleanly as Chrome deep links on Home:

| Perk | Category | Description | Link |
| --- | --- | --- | --- |
| **Playground** | Creative | Google Labs experimental creation space (US) | [playground.google](https://playground.google) |
| **Dreambeans** | Creative | Personalized daily AI story cards across Google apps (US) | [labs.google](https://labs.google) |
| **Gemini in Google Earth** | Browser | Spatial and geographic Q&A on Google Earth maps (US) | [earth.google.com](https://earth.google.com/web/) |
| **Auto browse in Chrome** | Browser | Multi-step browser automation in Chrome 144+ (US) | [chrome/ai-innovations](https://www.google.com/chrome/ai-innovations/) |
| **Google AI Studio** | Developer | Prompt workbench and human-managed Gemini API keys | [aistudio.google.com](https://aistudio.google.com) |
| **Google Colab** | Developer | Cloud Jupyter GPU notebooks (200 monthly CCU) | [colab.research.google.com](https://colab.research.google.com) |
| **Google Vids** | Creative | AI-assisted video storyboard and presentation editor | [vids.google.com](https://vids.google.com) |
| **Flow Music (Plus)** | Creative | 10,000 monthly credits (~2,000 songs) with commercial rights | [flowmusic.app](https://flowmusic.app) |
| **Google AI credits** | Credits | Shared monthly AI credit balance and top-ups | [one.google.com/ai/credits](https://one.google.com/ai/credits) |
| **Google Developer Program** | Developer | Member perks, learning credits, and cloud/Gemini resources | [developers.google.com/program](https://developers.google.com/program) |

</details>

---

## Quick Start

> **Prerequisites:** Node.js `>= 20` and pnpm `>= 10` for the CLI, MCP server, and web UI. Desktop installers need nothing else — they bundle their own Node.js runtime. Rust and platform SDKs are only needed to build the desktop app from source.

### (a) Run the CLI & web UI in Demo Mode (5 seconds)

```bash
git clone https://github.com/Kaiji-Z/gpro-hub.git
cd gpro-hub
pnpm install
pnpm start:demo
```

Try the CLI directly with realistic sample data (no Google account required):

```bash
node packages/cli/dist/cli.js radar --demo --json
node packages/cli/dist/cli.js scenario morning-brief --demo --lang en
node packages/cli/dist/cli.js gmail draft --demo --to you@example.com --subject "Hello" --body "Draft preview" --dry-run
```

### (b) Connect your Google account in 3 minutes

No credit card or billing setup is needed. All credentials stay inside `~/.gpro-hub/`.

1. **Create a free Google Cloud project** at [console.cloud.google.com/projectcreate](https://console.cloud.google.com/projectcreate), name it `gpro-hub` (giving a project ID like `your-project-123456`), and skip any billing or free-trial prompts.
2. **Enable the APIs** in one click via the [enableflow link](https://console.cloud.google.com/apis/enableflow?apiid=gmail.googleapis.com,calendar-json.googleapis.com,drive.googleapis.com,docs.googleapis.com,sheets.googleapis.com,slides.googleapis.com,tasks.googleapis.com,people.googleapis.com,meet.googleapis.com) (9 core APIs) plus [`notebook.googleapis.com`](https://console.cloud.google.com/apis/enableflow?apiid=notebook.googleapis.com) for Gemini Notebook v1.
3. **Configure OAuth consent** at [Google Auth Overview](https://console.cloud.google.com/auth/overview): choose **External**, fill app name `gpro-hub` and your email, accept the User Data Policy checkbox personally, then under [Audience](https://console.cloud.google.com/auth/audience) either click **Publish app** (avoids 7-day token expiry) or add yourself under **Test users**.
4. **Create a Desktop app OAuth client** at [Create Client](https://console.cloud.google.com/auth/clients/create), click **Download JSON → OK** (keep the file in `~/Downloads`).
5. **Blind-import the secret** without letting any agent read its contents:

   ```bash
   node packages/cli/dist/cli.js setup import-downloads --json
   ```

   This moves the newest `client_secret*.json` from `~/Downloads` into `~/.gpro-hub/` (`0600`), removes the Downloads copy, and prints only masked metadata.
6. **Authorize in Chrome** from the in-app **3-Min Setup** view (loopback `127.0.0.1` callback with PKCE `S256` and CSRF `state`).

<details>
<summary><b>Zero-secret AI agent auto-setup prompt (copy &amp; paste)</b></summary>

```text
Please safely configure gpro-hub using the zero-secret agent protocol:
1. If the browser session is signed out, pause for me to sign in natively to Google; never ask for passwords.
2. Create a free Google Cloud project named gpro-hub (skip billing/trial prompts) and batch-enable the 9 core APIs (gmail, calendar-json, drive, docs, sheets, slides, tasks, people, meet) plus notebook.googleapis.com.
3. Complete the first 3 steps of OAuth consent setup and stop before the User Data Policy checkbox for me to check personally. If Publish asks for branding URLs, add my Gmail under Audience -> Test users instead.
4. Create a Desktop app OAuth client (tick "AI-powered agent" if shown). NEVER screenshot or read the secret dialog! Pause for me to click Download JSON -> OK.
5. Once downloaded, run `gpro-hub setup import-downloads --json` to blindly import into ~/.gpro-hub (0600) and remove the Downloads copy, then open the Chrome consent URL and stop before Allow.
```

</details>

### (c) Install the desktop app (macOS · Windows · Linux)

Every [GitHub Release](https://github.com/Kaiji-Z/gpro-hub/releases) attaches installers for all platforms, each bundling its own Node.js runtime and the local sidecar server — no Node.js or extra setup required:

| Platform | Installer | Notes |
| --- | --- | --- |
| macOS Apple Silicon | `gpro-hub_<ver>_aarch64.dmg` | Unsigned/ad-hoc signed: on first launch right-click the app → **Open** (or run `xattr -d com.apple.quarantine /Applications/gpro-hub.app`). |
| macOS Intel | `gpro-hub_<ver>_x64.dmg` | Same as above. |
| Windows x64 | `gpro-hub_<ver>_x64-setup.exe` | Per-user NSIS installer (no admin). SmartScreen may warn until the binary is code-signed. |
| Linux x64 | `gpro-hub_<ver>_amd64.AppImage` · `.deb` | AppImage needs webkit2gtk 4.1 (`libwebkit2gtk-4.1-0` on Debian/Ubuntu, `webkit2gtk4.1` on Fedora). |

`SHA256SUMS-<platform>.txt` files sit next to the installers. Builds are produced by [`.github/workflows/desktop-release.yml`](./.github/workflows/desktop-release.yml) on every `v*` tag.

To build the desktop app yourself (needs Rust plus Xcode Command Line Tools on macOS, or the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform):

```bash
pnpm build:release   # bundles the official Node.js runtime, outputs installers for this platform
open apps/desktop/src-tauri/target/release/bundle/macos/gpro-hub.app   # macOS
```

`pnpm build:desktop` builds faster without the bundled runtime and falls back to a system Node.js (`>= 20`).

### (d) Plug the MCP server into Claude Code, Cursor, OpenCode, or Antigravity

Add this server entry to your client MCP config (replace `~/path/to/gpro-hub` with your clone path, and remove `"--demo"` once your Google account is connected):

```json
{
  "mcpServers": {
    "gpro-hub": {
      "command": "node",
      "args": ["~/path/to/gpro-hub/packages/cli/dist/cli.js", "mcp", "--demo"]
    }
  }
}
```

Pair it with [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md) so agents follow the draft-first Gmail guardrail, explicit confirmed-send rule, `--dry-run` previews, confirmation gates, and `needs_reauth` handling.

---

## Agent Surface (58 Tools)

Generated directly from `AGENT_SURFACE_REGISTRY` in [`packages/core/src/surfaceRegistry.ts`](./packages/core/src/surfaceRegistry.ts) (run `pnpm gen:readme` after any registry edit).

> **Note:** On `agy <= 1.6.5`, `antigravity remote-run` / `gpro_antigravity_remote_run` returns `status: "unsupported"` (upstream `--remote-agent` lacks `--print` support) along with a sanitized `promptFile`, `manualCommand` (`agy --remote-agent --model <id>`), and `https://antigravity.google.com/` handoff.

<details>
<summary><b>View all 58 capabilities grouped by domain</b></summary>

<!-- surface:start -->
| Domain | Capability | CLI Command | MCP Tool | Human Step |
| --- | --- | --- | --- | --- |
| **Core / Radar** | Pro Radar health & quota snapshot | `gpro-hub radar --json` | `gpro_radar` | — |
| **Antigravity** | Antigravity 5h & weekly quota pools | `gpro-hub usage --json` | `gpro_antigravity_usage` | — |
|  | List available Antigravity models | `gpro-hub antigravity models --json` | `gpro_antigravity_models` | — |
|  | Check Remote Control daemon status | `gpro-hub antigravity remote-status --json` | `gpro_antigravity_remote_status` | — |
|  | Dispatch Antigravity Remote Agent run | `gpro-hub antigravity remote-run --prompt-file <path> [--model <id>] [--timeout-s <n>]` | `gpro_antigravity_remote_run` | Run agy --remote-agent in a terminal or submit at https://antigravity.google.com/ until agy supports print mode |
| **Gmail (Draft-First)** | Search Gmail messages (read-only) | `gpro-hub gmail search [query] --json` | `gpro_gmail_search` | — |
|  | Read a Gmail message body | `gpro-hub gmail read <id> --json` | `gpro_gmail_read` | — |
|  | Create Gmail draft, reply, or forward (draft-first) | `gpro-hub gmail draft (--to <a> --subject <s> \| --reply-to <id> [--reply-all] \| --forward <id> --to <a>) --body <b> [--dry-run]` | `gpro_gmail_create_draft` | Human reviews & sends in Gmail, or explicitly confirms gmail send |
|  | Update/replace an existing Gmail draft | `gpro-hub gmail update-draft <draftId> [--to <a>] [--subject <s>] --body <b> [--dry-run]` | `gpro_gmail_update_draft` | — |
|  | Move Gmail draft to Trash (recoverable) | `gpro-hub gmail trash-draft <draftId> [--dry-run]` | `gpro_gmail_trash_draft` | Re-auth for gmail.modify scope |
|  | Send an existing Gmail draft (explicit Owner confirmation only) | `gpro-hub gmail send <draftId> --confirm-send [--dry-run]` | `gpro_gmail_send` | Owner must explicitly instruct sending; pass --confirm-send / confirmSend: true |
|  | Archive Gmail messages (remove INBOX) | `gpro-hub gmail archive <ids...> [--dry-run]` | `gpro_gmail_archive` | Re-auth for gmail.modify scope |
|  | Mark Gmail messages as read | `gpro-hub gmail mark-read <ids...> [--dry-run]` | `gpro_gmail_mark_read` | Re-auth for gmail.modify scope |
|  | Add/remove Gmail labels on messages | `gpro-hub gmail label <ids...> [--add <label>] [--remove <label>] [--dry-run]` | `gpro_gmail_label` | Re-auth for gmail.modify scope |
| **Calendar** | List upcoming Calendar events | `gpro-hub calendar list --days 7 --json` | `gpro_calendar_list` | — |
|  | Create Calendar event (optional --meet) | `gpro-hub calendar create --summary <t> --start <iso> --end <iso> [--meet] [--dry-run]` | `gpro_calendar_create` | — |
|  | Get Calendar event details | `gpro-hub calendar get <eventId> --json` | `gpro_calendar_get` | — |
|  | Suggest meeting times via freeBusy | `gpro-hub calendar suggest-time --with <emails...> --duration <minutes> --json` | `gpro_calendar_suggest_time` | — |
|  | Update Calendar event fields | `gpro-hub calendar update <eventId> [--summary <t>] [--start <iso>] [--end <iso>] [--description <d>] [--location <l>] [--attendees <emails>] [--dry-run]` | `gpro_calendar_update` | — |
|  | Delete Calendar event | `gpro-hub calendar delete <eventId> [--dry-run]` | `gpro_calendar_delete` | — |
|  | Respond to Calendar invitation (accept/decline/tentative) | `gpro-hub calendar respond <eventId> --response accepted\|declined\|tentative [--dry-run]` | `gpro_calendar_respond` | — |
| **Meet** | Create standalone Google Meet space | `gpro-hub meet create [--title <t>] [--dry-run]` | `gpro_meet_create` | Re-auth for meetings.space.created scope |
| **Drive (5 TB)** | Inspect Drive 5 TB storage quota | `gpro-hub drive quota --json` | `gpro_drive_quota` | — |
|  | Search Google Drive files | `gpro-hub drive search <query> --json` | `gpro_drive_search` | — |
|  | Ensure 4 standard Drive folders | `gpro-hub drive init-folders [--dry-run]` | `gpro_drive_init_folders` | — |
|  | List Drive files or folder contents | `gpro-hub drive list [folderId] --json` | `gpro_drive_list` | — |
|  | Read/export Drive file as text or download original | `gpro-hub drive read <fileId> [--download <outPath>] --json` | `gpro_drive_read` | — |
|  | Upload local file to Drive (optional --convert) | `gpro-hub drive upload <localPath> [--folder <id>] [--convert] [--dry-run]` | `gpro_drive_upload` | — |
|  | Create Drive folder | `gpro-hub drive mkdir <name> [--parent <folderId>] [--dry-run]` | `gpro_drive_mkdir` | — |
|  | Move Drive file to another folder | `gpro-hub drive move <fileId> <folderId> [--dry-run]` | `gpro_drive_move` | — |
|  | Share Drive file (reader/commenter/writer) | `gpro-hub drive share <fileId> --with <emails...> --role reader\|commenter\|writer [--dry-run]` | `gpro_drive_share` | — |
| **Docs** | Read Google Doc as Markdown with comments & pending suggestions | `gpro-hub docs read <documentId> --json` | `gpro_docs_read` | — |
|  | Create Google Doc | `gpro-hub docs create --title <t> [--content <c>] [--dry-run]` | `gpro_docs_create` | — |
|  | Append text/Markdown to Google Doc | `gpro-hub docs append <documentId> --content <text>\|--content-file <path\|-> [--dry-run]` | `gpro_docs_append` | — |
|  | Exact-text replace in Google Doc (optional --suggest comments) | `gpro-hub docs replace <documentId> --pairs-file <json\|-> [--suggest] [--dry-run]` | `gpro_docs_replace` | — |
|  | Comment on an exact quote in Google Doc | `gpro-hub docs comment <documentId> --on <quote> --body <text> [--dry-run]` | `gpro_docs_comment` | — |
| **Sheets** | Read Google Sheets cell range | `gpro-hub sheets read <spreadsheetId> --range <A1:C10> --json` | `gpro_sheets_read` | Re-auth for spreadsheets scope |
|  | Write values to Google Sheets | `gpro-hub sheets write <spreadsheetId> --range <A1:B2> --values-file <path\|csv> [--dry-run]` | `gpro_sheets_write` | Re-auth for spreadsheets scope |
|  | Create a Google Spreadsheet | `gpro-hub sheets create --title <t> [--dry-run]` | `gpro_sheets_create` | Re-auth for spreadsheets scope |
|  | Append rows to Google Sheets | `gpro-hub sheets append <spreadsheetId> --range <A1> --values <json>\|--values-file <path\|-> [--dry-run]` | `gpro_sheets_append` | Re-auth for spreadsheets scope |
|  | Upsert Google Sheets rows by key column | `gpro-hub sheets upsert <spreadsheetId> --key <column> --values <json>\|--values-file <path\|-> [--dry-run]` | `gpro_sheets_upsert` | Re-auth for spreadsheets scope |
| **Slides** | Create Slides deck from Markdown outline | `gpro-hub slides create --title <t> --outline-file <path> [--dry-run]` | `gpro_slides_create` | Re-auth for presentations scope |
|  | Read text from Google Slides deck | `gpro-hub slides read <presentationId> --json` | `gpro_slides_read` | Re-auth for presentations scope |
| **Tasks** | List Google Tasks | `gpro-hub tasks list --json` | `gpro_tasks_list` | — |
|  | Create Google Task | `gpro-hub tasks add <title> [--dry-run]` | `gpro_tasks_create` | — |
|  | Toggle task completion | `gpro-hub tasks toggle <id> --completed [--dry-run]` | `gpro_tasks_toggle` | — |
| **Contacts** | Search Google Contacts (read-only) | `gpro-hub people search <query> --json` | `gpro_people_search` | Re-auth for contacts.readonly scope if missing |
|  | List upcoming contact birthdays | `gpro-hub people birthdays --days 30 --json` | `gpro_people_birthdays` | Re-auth for contacts.readonly scope if missing |
| **Gemini Notebook** | List Gemini Notebooks (v1) | `gpro-hub notebook list --json` | `gpro_notebook_list` | — |
|  | Create Gemini Notebook | `gpro-hub notebook create --title <t> [--dry-run]` | `gpro_notebook_create` | — |
|  | Add web or YouTube source to Notebook | `gpro-hub notebook add-url <id> <url> [--dry-run]` | `gpro_notebook_add_url` | Open Chrome for Audio Overview |
|  | Add text or Markdown source to Notebook | `gpro-hub notebook add-text <id> --title <t> --content <c> [--dry-run]` | `gpro_notebook_add_text` | Open Chrome for Audio Overview |
| **Flow Studio** | Inspect Flow daily 50-credit status | `gpro-hub flow status --json` | `gpro_flow_status` | — |
|  | Record local Flow daily check-in | `gpro-hub flow checkin [--note <n>] [--dry-run]` | `gpro_flow_checkin` | Claim/generate inside Flow Chrome UI |
|  | Generate Veo 3 prompt pack in hotfolder | `gpro-hub flow pack --title <t> --prompt <p> [--ratio 16:9] [--dry-run]` | `gpro_flow_create_pack` | Paste prompt pack into Flow Chrome UI |
| **Workflows** | Compile executive Morning Brief | `gpro-hub scenario morning-brief --lang en\|zh --json` | `gpro_scenario_morning_brief` | — |
|  | Bridge Google Doc to Gemini Notebook | `gpro-hub scenario deep-research --doc <documentId> [--notebook <id>] [--dry-run]` | `gpro_scenario_deep_research_to_notebook` | Open Chrome for Audio Overview |
|  | Recommend Antigravity model tier from quotas | `gpro-hub scenario quota-plan --lang en\|zh --json` | `gpro_scenario_quota_plan` | — |
<!-- surface:end -->

</details>

---

## Security & Privacy

- **Local vault permissions** — `~/.gpro-hub/` is enforced `0700`; `config.json`, `client_secret.json`, `tokens.json`, and `flow_state.json` are written atomically with `0600`. Status endpoints and logs never echo raw secrets.
- **Zero-CASA, loopback-only OAuth** — Uses your own Desktop OAuth client (`installed`); tokens never touch a vendor server. Local HTTP APIs bind strictly to `127.0.0.1` and OAuth callbacks enforce CSRF `state` + `S256` PKCE.
- **Gmail is draft-first with an explicit confirmed-send path** — Creating/updating drafts, replies, forwards, trashing drafts, and archive/mark-read/label actions never send email. The only send path is `gpro-hub gmail send <draftId> --confirm-send` / `gpro_gmail_send` (`confirmSend: true`), which sends an existing draft only, supports `--dry-run`, and rejects unconfirmed calls (CLI exits non-zero; MCP returns an error). Agents may only send on explicit Owner instruction.
- **Previewable writes & confirmation gates** — Mutating CLI commands and MCP tools support `--dry-run` / `dryRun: true`; `gpro_antigravity_remote_run` requires explicit `confirm: true` and reports the quota pool before execution (enforced in [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md)).
- **No browser scraping & no telemetry** — Products without public APIs (Flow, Deep Research UI, Notebook Audio Overview, US Labs apps) use local hotfolders, Docs bridges, and browser deep links. Zero analytics or phone-home requests.
- **Proxy auto-detect with loopback bypass** — Automatically honors macOS `scutil --proxy`, the Windows Internet Settings registry, and `GPRO_HUB_PROXY` / `HTTPS_PROXY` / `HTTP_PROXY`, forces bypass for `127.0.0.1,localhost,::1`, and enforces 20s network timeouts.

| What an AI Agent May Do | What Must Stay Human |
| --- | --- |
| Read quotas, inbox, calendar, Drive, Docs, Sheets, Slides, Tasks, Contacts, Notebooks | Sign in natively to Google (never share passwords) |
| Create/reply/forward/update/archive/label Gmail drafts (draft-first, `--dry-run` supported), calendar events, Docs, Sheets, Slides, Tasks, Flow prompt packs | Review drafts; explicitly instruct and confirm any Gmail send (`--confirm-send` / `confirmSend: true`) |
| Run `gpro-hub setup import-downloads --json` for blind secret import | Check the OAuth User Data Policy box, click **Download JSON → OK**, and click **Allow** |
| Bridge Google Docs into Gemini Notebook & prepare `promptFile` / `manualCommand` | Generate Notebook Audio Overviews, claim/generate in Flow Chrome UI, create Gemini API keys in AI Studio |

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients["Unified Surfaces"]
        Desktop["Desktop App (Tauri 2 · macOS / Windows / Linux)"]
        Web["Observe-First Web UI (React 19 + Tailwind v4)"]
        CLI["CLI (gpro-hub)"]
        MCP["MCP Server (stdio, 58 tools)"]
    end

    subgraph Local["127.0.0.1 Local Runtime"]
        Server["@gpro-hub/server (Hono, 127.0.0.1)"]
        Core["@gpro-hub/core (Pure TS Services + Surface Registry)"]
        Vault["~/.gpro-hub/ (0700 dir, 0600 JSON secrets)"]
        Hotfolder["~/.gpro-hub/flow-hotfolder/"]
    end

    subgraph Official["Official APIs & Safe Bridges"]
        Google["Gmail (Draft-First) · Calendar · Meet · Drive · Docs · Sheets · Slides · Tasks · People"]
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

### Monorepo Layout

- [`packages/core`](./packages/core) — `@gpro-hub/core`: Vault (`0700`/`0600`), OAuth PKCE + `needs_reauth` detection, proxy helper, official Google API & Gemini Notebook `v1` clients, `agy` integration, `AGENT_SURFACE_REGISTRY`, Flow hotfolder, Demo Mode provider, and workflow orchestrators.
- [`packages/server`](./packages/server) — `@gpro-hub/server`: Hono HTTP API bound strictly to `127.0.0.1`, static UI serving, and Tauri sidecar handshake.
- [`packages/cli`](./packages/cli) — `@gpro-hub/cli`: `gpro-hub` CLI (`--demo`, `--json`, `--dry-run`) and stdio MCP server (58 tools).
- [`apps/web`](./apps/web) — `@gpro-hub/web`: React 19 + Tailwind v4 observe-first bilingual dashboard.
- [`apps/desktop`](./apps/desktop) — `@gpro-hub/desktop`: Tauri 2 (Rust) desktop shell for macOS, Windows, and Linux, bundling the standalone server sidecar via `esbuild` plus an official Node.js runtime so installers run without a system Node.
- [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md) — Universal agent skill and safety protocol.
- [`PRODUCT.md`](./PRODUCT.md) · [`DESIGN.md`](./DESIGN.md) · [`docs/ui-control-inventory.md`](./docs/ui-control-inventory.md) — Product positioning, design system, and UI control audit.

---

## Roadmap

- [x] **Workspace parity** — 58-tool registry adding Gmail reply/reply-all/forward/update/trash/archive/label and explicitly confirmed send, Calendar get/suggest-time/update/delete/respond, Drive list/read/upload/mkdir/move/share, Docs append/replace/comment with comments & pending suggestions, and Sheets append/upsert.
- [x] **v0.1.5** — Cross-platform desktop installers for macOS, Windows, and Linux with a bundled Node.js runtime, Windows proxy detection, and safe `.cmd` CLI spawning.
- [x] **v0.1.4** — 36-tool unified CLI/MCP/`SKILL.md` registry, observe-first bilingual UI, Sheets/Slides/Contacts/Meet APIs, Gemini Notebook v1, Antigravity quotas & model list, zero-secret blind import, demo screenshots, and CI.
- [ ] Native headless `agy --remote-agent --print` dispatch once upstream `agy` adds print-mode support.
- [x] Cross-platform desktop installers for macOS (Apple Silicon + Intel), Windows, and Linux, built by GitHub Actions and attached to every release.
- [ ] Signed & notarized macOS `.dmg` releases and Homebrew tap.
- [ ] Multi-account vault profiles (`--profile`).

---

## FAQ

<details>
<summary><b>Why do Google OAuth tokens expire after 7 days in Testing mode?</b></summary>

Google automatically expires refresh tokens after 7 days when an External OAuth consent screen stays in **Testing** status. Click **Publish app → Confirm** under [Audience](https://console.cloud.google.com/auth/audience) so your personal Desktop OAuth refresh token renews continuously (no verification review is triggered for personal single-user use if you stay within your own account). If Google requires branding URLs for publishing, keep your Gmail in **Test users** and re-authorize when prompted.

</details>

<details>
<summary><b>Why is no Gemini API key required?</b></summary>

`gpro-hub` connects directly to official Google Workspace and Gemini Notebook `v1` APIs with your own Desktop OAuth token, and reads Antigravity quotas/models via your local `agy` CLI. You only need a Gemini API key from Google AI Studio if you separately want to call the Gemini Developer API from your own scripts.

</details>

<details>
<summary><b>How do Google Flow daily 50 credits work without scraping?</b></summary>

Google Flow has no public API for claiming credits or submitting video renders. `gpro-hub` avoids fragile cookie scraping by tracking your daily check-in streak locally, generating ready-to-paste Veo 3 Markdown prompt packs inside `~/.gpro-hub/flow-hotfolder/prompts/`, and launching Flow in Chrome with one click.

</details>

<details>
<summary><b>Why does <code>antigravity remote-run</code> return <code>status: "unsupported"</code> right now?</b></summary>

Through `agy <= 1.6.5`, the official `agy` CLI does not support combining `--remote-agent` with `--print`. Rather than driving an interactive TUI over a brittle PTY, `gpro-hub` returns a clean `status: "unsupported"` payload containing a sanitized `promptFile`, a ready-to-run `manualCommand` (`agy --remote-agent --model <id>`), and the `https://antigravity.google.com/` web link for human handoff.

</details>

---

## Contributing

Contributions are welcome — see [`CONTRIBUTING.md`](./CONTRIBUTING.md) for dev setup, required checks (`pnpm build`, `pnpm typecheck`, `pnpm test`, `pnpm gen:readme`), commit conventions, and security reporting.

---

## License & Disclaimer

Licensed under the [MIT License](./LICENSE).

> **Disclaimer:** Google, Google AI Pro, Gemini, NotebookLM, Google Flow, Antigravity, Gmail, Google Calendar, Google Meet, Google Drive, Google Docs, Google Sheets, Google Slides, Google Tasks, and Google Contacts are trademarks of Google LLC. `gpro-hub` is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Google LLC.
