---
name: gpro-hub
description: Local-First Google AI Pro Command Center skill. Use when the user asks to check Antigravity 5h/weekly quotas & Remote Agents, Google Drive 5 TB quota, Gmail drafts, Calendar events, Tasks, Gemini Notebook sources, Google Flow daily 50 credits & prompt packs, or morning briefings via gpro-hub CLI or MCP.
---

# `gpro-hub` Universal Agent Skill

`gpro-hub` unifies Google AI Pro perks behind a pure TypeScript local-first runtime (`~/.gpro-hub/` `0700`/`0600`), exposing identical capabilities over **CLI** and **stdio MCP**.

## Safety Rules (Always Enforce)
1. **Gmail is draft-only**: There is NO send endpoint. Always create drafts (`gpro_gmail_create_draft` / `gpro-hub gmail draft`) and ask the human to review/send in Gmail.
2. **Preview writes with `--dry-run` / `dryRun: true`** when testing or when the user has not explicitly confirmed creating remote events, docs, tasks, or notebooks.
3. **Demo Mode fallback**: Append `--demo` when no live credentials exist (`gpro-hub setup check --json`). Never read or print raw contents of `~/.gpro-hub/client_secret.json`, `tokens.json`, or `jules.json`.
4. **No browser scraping**: For Flow, Deep Research UI, and NotebookLM Audio Overview, use the local hotfolder, Google Docs bridge, and Chrome deep links.

## Quick Diagnostics
```bash
gpro-hub setup check --json
gpro-hub setup import-downloads --json   # blindly imports ~/Downloads/client_secret*.json -> 0600 vault & deletes source
gpro-hub radar --json                    # add --demo if unconfigured
gpro-hub usage --json                    # reads local agy --print "/usage" --output-format json
```

## Zero-Secret Agent Auto-Setup Protocol
When helping a user connect their real Google account, follow these strict boundaries:
1. **Native Google sign-in**: If the browser session is signed out, pause for the human to sign in natively. Never ask for passwords.
2. **Batch API enablement**: Create a free `gpro-hub` project (skip billing/trial prompts) and enable the 6 core APIs (`gmail`, `calendar-json`, `drive`, `docs`, `tasks`, `people`) plus free `notebook.googleapis.com` via `enableflow`.
3. **Consent policy boundary**: Fill OAuth consent basics and stop before the User Data Policy checkbox so the human checks it personally. If Publish demands branding URLs, add the user's Gmail under `Audience -> Test users` instead.
4. **No secret peeking**: Create a `Desktop app` client (tick `AI-powered agent` if shown). **NEVER** screenshot, snapshot, or read the secret dialog or raw `client_secret*.json` / `tokens.json` files. Pause for the human to click `Download JSON -> OK`.
5. **Blind import & loopback authorize**: Run `gpro-hub setup import-downloads --json` (returns masked metadata only, removes the Downloads copy by default), open the loopback consent URL, and stop before the final `Allow` click.
6. **System proxy awareness**: `gpro-hub` auto-detects macOS system proxy (`scutil --proxy`) and `HTTPS_PROXY`/`GPRO_HUB_PROXY` with automatic `127.0.0.1,localhost,::1` bypass. Check `setup check --json` if OAuth times out.

## Core CLI Commands
- **Gmail (draft-only)**: `gpro-hub gmail search "is:unread" --json`, `gpro-hub gmail read <id> --json`, `gpro-hub gmail draft --to <a> --subject <s> --body <b> [--dry-run]`
- **Calendar**: `gpro-hub calendar list --days 7 --json`, `gpro-hub calendar create --summary <t> --start <iso> --end <iso> [--dry-run]`
- **Drive & Docs**: `gpro-hub drive quota --json`, `gpro-hub drive search <q> --json`, `gpro-hub drive init-folders [--dry-run]`, `gpro-hub docs read <id> --json`, `gpro-hub docs create --title <t> [--content <c>] [--dry-run]`
- **Tasks**: `gpro-hub tasks list --json`, `gpro-hub tasks add <title> [--dry-run]`, `gpro-hub tasks toggle <id> --completed [--dry-run]`
- **Gemini Notebook**: `gpro-hub notebook list --json`, `gpro-hub notebook create --title <t> [--dry-run]`, `gpro-hub notebook add-url <id> <url> [--dry-run]`, `gpro-hub notebook add-text <id> --title <t> --content <c> [--dry-run]`
- **Antigravity Quotas & Model Routing**: `gpro-hub usage --json`, `gpro-hub scenario quota-plan --lang en|zh --json` (note: standalone Jules retires Dec 31, 2026; use Antigravity Remote Agents at `https://antigravity.google/`)
- **Flow Daily 50 Credits**: `gpro-hub flow status --json`, `gpro-hub flow checkin [--note <n>]`, `gpro-hub flow pack --title <t> --prompt <p> [--ratio 16:9]`
- **Scenarios**: `gpro-hub scenario morning-brief --lang en|zh --json`

## MCP Tools (`gpro-hub mcp` — 24 tools)
`gpro_radar`, `gpro_antigravity_usage`, `gpro_gmail_search`, `gpro_gmail_read`, `gpro_gmail_create_draft`, `gpro_calendar_list`, `gpro_calendar_create`, `gpro_drive_quota`, `gpro_drive_search`, `gpro_drive_init_folders`, `gpro_docs_read`, `gpro_docs_create`, `gpro_tasks_list`, `gpro_tasks_create`, `gpro_tasks_toggle`, `gpro_notebook_list`, `gpro_notebook_create`, `gpro_notebook_add_url`, `gpro_notebook_add_text`, `gpro_flow_status`, `gpro_flow_checkin`, `gpro_flow_create_pack`, `gpro_scenario_morning_brief`, `gpro_scenario_deep_research_to_notebook`.

## Recommended Multi-Product Recipes
1. **Morning Triage**: Call `gpro_scenario_morning_brief` (`en` or `zh`), then draft replies for urgent emails with `gpro_gmail_create_draft`.
2. **Deep Research -> Podcast**: Call `gpro_drive_search` for the doc inside `01_DeepResearch`, run `gpro_scenario_deep_research_to_notebook`, and hand the returned `chromeNotebookUrl` to the user to click Audio Overview.
3. **Daily Flow 50 Credits**: Call `gpro_flow_status`; if unclaimed, run `gpro_flow_checkin` + `gpro_flow_create_pack` so the prompt pack lands in `~/.gpro-hub/flow-hotfolder/prompts/`.
4. **Quota-Aware Cloud Coding**: Run `gpro-hub scenario quota-plan --json` (or `gpro_antigravity_usage`) to pick `Gemini Neon / Orchestrator`, `Gemini Helium`, or the separate `Claude / GPT` pool before opening `https://antigravity.google/`.
