---
name: gpro-hub
description: Local-First Google AI Pro Command Center skill. Use when the user asks to check Antigravity 5h/weekly quotas, models & Remote Agents, Google Drive 5 TB quota, Gmail messages/drafts/replies/forwards/labels/archive or explicitly confirmed sending, Calendar events/suggested times/updates/invites & Meet links, Docs reading/appending/replacing/comments, Sheets read/write/append/upsert, Slides, Tasks, People/Contacts, Gemini Notebook sources, Google Flow daily 50 credits & prompt packs, or morning briefings via gpro-hub CLI or MCP.
---

# `gpro-hub` Universal Agent Skill

`gpro-hub` is built for agents first: every capability an agent can use is exposed over **CLI** and **stdio MCP** (`~/.gpro-hub/` `0700`/`0600`). The web UI is observe-first for humans to inspect status, quotas, data, links, and history — keeping interactive controls only for human-required steps (OAuth consent, policy checkboxes, Chrome handoffs, API keys).

## Safety Rules (Always Enforce)
1. **Gmail is draft-first with explicit confirmed send**: Creating/reply-all/forward/updating/trashing drafts and archive/mark-read/label actions never send email. Default to drafts (`gpro_gmail_create_draft` / `gpro-hub gmail draft`) and ask the human to review/send in Gmail. The ONLY send path is `gpro-hub gmail send <draftId> --confirm-send` / `gpro_gmail_send` with `confirmSend: true`; it sends an existing draft only, supports `--dry-run`, and MUST only be called when the Owner explicitly instructs you to send that email. Calls without confirmation are rejected (CLI exits non-zero; MCP returns an error).
2. **Preview writes with `--dry-run` / `dryRun: true`** when testing or when the user has not explicitly confirmed creating remote events, docs, sheets, slides, tasks, Meet spaces, or notebooks.
3. **Antigravity Remote Agents confirmation & limitation**: `gpro_antigravity_remote_run` requires explicit `confirm: true` and reports which quota pool (`gemini` or `3p`) it will consume before running. On `agy <= 1.6.5`, `--remote-agent` does not support `--print` yet (official limitation), so this tool currently returns `status: "unsupported"` with a sanitized `promptFile`, `manualCommand` (`agy --remote-agent --model <id>`), and `https://antigravity.google.com/` — hand those to the human and never drive the interactive TUI via PTY.
4. **Demo Mode fallback & zero secrets**: Append `--demo` when no live credentials exist (`gpro-hub setup check --json`). Never read or print raw contents of `~/.gpro-hub/client_secret.json` or `tokens.json`.
5. **Re-auth handling (`needs_reauth`)**: When a live call returns HTTP 403 / `state: "needs_reauth"`, stop and hand the human the returned `authUrl` (or direct them to **Needs you** on Home) to grant the updated scopes (Sheets / Slides / Contacts / Meet, plus `gmail.modify` for Gmail archive/mark-read/label/trash-draft).
6. **No browser scraping**: For Flow, Deep Research UI, Gemini Notebook Audio Overview, and US-region web-only perks, use the local hotfolder, Google Docs bridge, and Chrome deep links.

## Quick Diagnostics
```bash
gpro-hub setup check --json
gpro-hub setup import-downloads --json   # blindly imports ~/Downloads/client_secret*.json -> 0600 vault & deletes source
gpro-hub radar --json                    # add --demo if unconfigured
gpro-hub usage --json                    # reads local agy --print "/usage" --output-format json
gpro-hub antigravity models --json       # lists agy models & quota pool mapping
gpro-hub antigravity remote-status --json
```

## Zero-Secret Agent Auto-Setup Protocol
When helping a user connect their real Google account, follow these strict boundaries:
1. **Native Google sign-in**: If the browser session is signed out, pause for the human to sign in natively. Never ask for passwords.
2. **Batch API enablement**: Create a free `gpro-hub` project (skip billing/trial prompts) and enable the 9 core APIs (`gmail`, `calendar-json`, `drive`, `docs`, `sheets`, `slides`, `tasks`, `people`, `meet`) plus `notebook.googleapis.com` via `enableflow`.
3. **Consent policy boundary**: Fill OAuth consent basics and stop before the User Data Policy checkbox so the human checks it personally. If Publish demands branding URLs, add the user's Gmail under `Audience -> Test users` instead.
4. **No secret peeking**: Create a `Desktop app` client (tick `AI-powered agent` if shown). **NEVER** screenshot, snapshot, or read the secret dialog or raw `client_secret*.json` / `tokens.json` files. Pause for the human to click `Download JSON -> OK`.
5. **Blind import & loopback authorize**: Run `gpro-hub setup import-downloads --json` (returns masked metadata only, removes the Downloads copy by default), open the loopback consent URL, and stop before the final `Allow` click.
6. **System proxy awareness**: `gpro-hub` auto-detects macOS system proxy (`scutil --proxy`) and `HTTPS_PROXY`/`GPRO_HUB_PROXY` with automatic `127.0.0.1,localhost,::1` bypass. Check `setup check --json` if OAuth times out.

## Agent-First Surface Map (`gpro-hub mcp` — 58 tools)

Generated from `AGENT_SURFACE_REGISTRY` in `packages/core/src/surfaceRegistry.ts`:

| Capability | CLI Command | MCP Tool | Human Step |
| --- | --- | --- | --- |
| Pro Radar health & quota snapshot | `gpro-hub radar --json` | `gpro_radar` | — |
| Antigravity 5h & weekly quota pools | `gpro-hub usage --json` | `gpro_antigravity_usage` | — |
| List available Antigravity models | `gpro-hub antigravity models --json` | `gpro_antigravity_models` | — |
| Check Remote Control daemon status | `gpro-hub antigravity remote-status --json` | `gpro_antigravity_remote_status` | — |
| Dispatch Antigravity Remote Agent run | `gpro-hub antigravity remote-run --prompt-file <path> [--model <id>] [--timeout-s <n>]` | `gpro_antigravity_remote_run` | Run agy --remote-agent in a terminal or submit at https://antigravity.google.com/ until agy supports print mode |
| Search Gmail messages (read-only) | `gpro-hub gmail search [query] --json` | `gpro_gmail_search` | — |
| Read a Gmail message body | `gpro-hub gmail read <id> --json` | `gpro_gmail_read` | — |
| Create Gmail draft, reply, or forward (draft-first) | `gpro-hub gmail draft (--to <a> --subject <s> | --reply-to <id> [--reply-all] | --forward <id> --to <a>) --body <b> [--dry-run]` | `gpro_gmail_create_draft` | Human reviews & sends in Gmail, or explicitly confirms gmail send |
| Update/replace an existing Gmail draft | `gpro-hub gmail update-draft <draftId> [--to <a>] [--subject <s>] --body <b> [--dry-run]` | `gpro_gmail_update_draft` | — |
| Move Gmail draft to Trash (recoverable) | `gpro-hub gmail trash-draft <draftId> [--dry-run]` | `gpro_gmail_trash_draft` | Re-auth for gmail.modify scope |
| Send an existing Gmail draft (explicit Owner confirmation only) | `gpro-hub gmail send <draftId> --confirm-send [--dry-run]` | `gpro_gmail_send` | Owner must explicitly instruct sending; pass --confirm-send / confirmSend: true |
| Archive Gmail messages (remove INBOX) | `gpro-hub gmail archive <ids...> [--dry-run]` | `gpro_gmail_archive` | Re-auth for gmail.modify scope |
| Mark Gmail messages as read | `gpro-hub gmail mark-read <ids...> [--dry-run]` | `gpro_gmail_mark_read` | Re-auth for gmail.modify scope |
| Add/remove Gmail labels on messages | `gpro-hub gmail label <ids...> [--add <label>] [--remove <label>] [--dry-run]` | `gpro_gmail_label` | Re-auth for gmail.modify scope |
| List upcoming Calendar events | `gpro-hub calendar list --days 7 --json` | `gpro_calendar_list` | — |
| Create Calendar event (optional --meet) | `gpro-hub calendar create --summary <t> --start <iso> --end <iso> [--meet] [--dry-run]` | `gpro_calendar_create` | — |
| Get Calendar event details | `gpro-hub calendar get <eventId> --json` | `gpro_calendar_get` | — |
| Suggest meeting times via freeBusy | `gpro-hub calendar suggest-time --with <emails...> --duration <minutes> --json` | `gpro_calendar_suggest_time` | — |
| Update Calendar event fields | `gpro-hub calendar update <eventId> [--summary <t>] [--start <iso>] [--end <iso>] [--description <d>] [--location <l>] [--attendees <emails>] [--dry-run]` | `gpro_calendar_update` | — |
| Delete Calendar event | `gpro-hub calendar delete <eventId> [--dry-run]` | `gpro_calendar_delete` | — |
| Respond to Calendar invitation (accept/decline/tentative) | `gpro-hub calendar respond <eventId> --response accepted|declined|tentative [--dry-run]` | `gpro_calendar_respond` | — |
| Create standalone Google Meet space | `gpro-hub meet create [--title <t>] [--dry-run]` | `gpro_meet_create` | Re-auth for meetings.space.created scope |
| Inspect Drive 5 TB storage quota | `gpro-hub drive quota --json` | `gpro_drive_quota` | — |
| Search Google Drive files | `gpro-hub drive search <query> --json` | `gpro_drive_search` | — |
| Ensure 4 standard Drive folders | `gpro-hub drive init-folders [--dry-run]` | `gpro_drive_init_folders` | — |
| List Drive files or folder contents | `gpro-hub drive list [folderId] --json` | `gpro_drive_list` | — |
| Read/export Drive file as text or download original | `gpro-hub drive read <fileId> [--download <outPath>] --json` | `gpro_drive_read` | — |
| Upload local file to Drive (optional --convert) | `gpro-hub drive upload <localPath> [--folder <id>] [--convert] [--dry-run]` | `gpro_drive_upload` | — |
| Create Drive folder | `gpro-hub drive mkdir <name> [--parent <folderId>] [--dry-run]` | `gpro_drive_mkdir` | — |
| Move Drive file to another folder | `gpro-hub drive move <fileId> <folderId> [--dry-run]` | `gpro_drive_move` | — |
| Share Drive file (reader/commenter/writer) | `gpro-hub drive share <fileId> --with <emails...> --role reader|commenter|writer [--dry-run]` | `gpro_drive_share` | — |
| Read Google Doc as Markdown with comments & pending suggestions | `gpro-hub docs read <documentId> --json` | `gpro_docs_read` | — |
| Create Google Doc | `gpro-hub docs create --title <t> [--content <c>] [--dry-run]` | `gpro_docs_create` | — |
| Append text/Markdown to Google Doc | `gpro-hub docs append <documentId> --content <text>|--content-file <path|-> [--dry-run]` | `gpro_docs_append` | — |
| Exact-text replace in Google Doc (optional --suggest comments) | `gpro-hub docs replace <documentId> --pairs-file <json|-> [--suggest] [--dry-run]` | `gpro_docs_replace` | — |
| Comment on an exact quote in Google Doc | `gpro-hub docs comment <documentId> --on <quote> --body <text> [--dry-run]` | `gpro_docs_comment` | — |
| Read Google Sheets cell range | `gpro-hub sheets read <spreadsheetId> --range <A1:C10> --json` | `gpro_sheets_read` | Re-auth for spreadsheets scope |
| Write values to Google Sheets | `gpro-hub sheets write <spreadsheetId> --range <A1:B2> --values-file <path|csv> [--dry-run]` | `gpro_sheets_write` | Re-auth for spreadsheets scope |
| Create a Google Spreadsheet | `gpro-hub sheets create --title <t> [--dry-run]` | `gpro_sheets_create` | Re-auth for spreadsheets scope |
| Append rows to Google Sheets | `gpro-hub sheets append <spreadsheetId> --range <A1> --values <json>|--values-file <path|-> [--dry-run]` | `gpro_sheets_append` | Re-auth for spreadsheets scope |
| Upsert Google Sheets rows by key column | `gpro-hub sheets upsert <spreadsheetId> --key <column> --values <json>|--values-file <path|-> [--dry-run]` | `gpro_sheets_upsert` | Re-auth for spreadsheets scope |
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
| Compile executive Morning Brief | `gpro-hub scenario morning-brief --lang en|zh --json` | `gpro_scenario_morning_brief` | — |
| Bridge Google Doc to Gemini Notebook | `gpro-hub scenario deep-research --doc <documentId> [--notebook <id>] [--dry-run]` | `gpro_scenario_deep_research_to_notebook` | Open Chrome for Audio Overview |
| Recommend Antigravity model tier from quotas | `gpro-hub scenario quota-plan --lang en|zh --json` | `gpro_scenario_quota_plan` | — |

## US-Region & Web-Only Benefits (Chrome Handoffs)
Included with US Google AI Pro accounts and exposed as Chrome deep links in the web UI:
- **Playground** (`https://playground.google`), **Dreambeans** (`https://labs.google`), **Gemini in Google Earth** (`https://earth.google.com/web/`), **Auto browse in Gemini in Chrome** (Chrome 144+)
- **Google AI Studio** (`https://aistudio.google.com` — API keys), **Google Colab** (`https://colab.research.google.com`, 200 CCU), **Google Vids** (`https://vids.google.com`), **Flow Music Plus** (`https://flowmusic.app`, 10,000 monthly credits, ~2,000 songs, commercial rights), **Google AI credits** (`https://one.google.com/ai/credits`), **Google Developer Program** (`https://developers.google.com/program`).

## Capability Notes & Limitations
- **Gmail scopes**: replies/forwards/drafts and sending an existing draft use `gmail.compose`; archive/mark-read/label and moving a draft to Trash need `gmail.modify` (re-auth once if missing). Trash is recoverable via the draft's underlying message; gpro-hub never permanently deletes drafts.
- **Docs `--suggest` / `suggest: true`**: The Google Docs API cannot create native suggestion edits. Suggestion mode leaves document text unchanged and posts anchored review comments describing each proposed replacement (requires `drive` scope).
- **Docs comments**: `docs comment` verifies the exact quote exists in the document and posts an anchored comment via the Drive comments API (anchor JSON keyed to Docs indices); missing quotes fail clearly.
- **Calendar `suggest-time`**: Simplified freeBusy search over primary + attendee calendars, scanning 30-minute steps within 09:00-18:00 UTC (default next 7 days).
- **Drive read**: Google Docs export as Markdown/text, Sheets as CSV, Slides as text, PDFs use best-effort content-stream text extraction (complex encodings may be incomplete); `--download` saves the original (or exported text for native Google files). Binary files require `--download`.

## Notes
- Standalone Jules retired on December 31, 2026; use Antigravity Remote Agents (`gpro-hub antigravity remote-run` or `https://antigravity.google/`).
- For Meet links on personal `@gmail.com` consumer accounts, prefer `gpro-hub calendar create --meet` / `gpro_calendar_create` (`withMeet: true`) if `meet.googleapis.com/v2/spaces` returns HTTP 403.

## Recommended Multi-Product Recipes
1. **Morning Triage**: Call `gpro_scenario_morning_brief` (`en` or `zh`), check `gpro_people_birthdays`, and create replies with `gpro_gmail_create_draft` (`replyTo`/`replyAll`); only after explicit Owner confirmation call `gpro_gmail_send` with `confirmSend: true`.
2. **Deep Research -> Podcast**: Call `gpro_drive_search` for the doc inside `01_DeepResearch`, run `gpro_scenario_deep_research_to_notebook`, and hand the returned `chromeNotebookUrl` to the user to click Audio Overview.
3. **Daily Flow 50 Credits**: Call `gpro_flow_status`; if unclaimed, run `gpro_flow_checkin` + `gpro_flow_create_pack` so the prompt pack lands in `~/.gpro-hub/flow-hotfolder/prompts/`.
4. **Quota-Aware Cloud Coding**: Run `gpro_scenario_quota_plan` (and `gpro_antigravity_models`), confirm the quota pool with the user, then call `gpro_antigravity_remote_run` with `confirm: true`.
