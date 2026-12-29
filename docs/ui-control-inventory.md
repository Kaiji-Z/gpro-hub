# UI Control Inventory — gpro-hub V0.1.3 → V0.1.4 Observe-First Pass

> Product principle: `gpro-hub` is for agents first. Every capability an agent can use is exposed through CLI + MCP + `SKILL.md`. The web UI is for humans to **observe** (status, quotas, data, links, history), not to operate. Only steps that genuinely require the human get operable controls: OAuth consent, policy checkboxes, Chrome handoffs to web-only products, creating API keys, and revealing local folders.

## Classification Rules

- **HUMAN-REQUIRED**: Cannot or should not be automated by an agent — OAuth authorization / re-auth / disconnect, policy checkboxes & Cloud Console walkthrough links, `client_secret.json` blind import / upload / paste, Chrome handoffs to web-only products, API key creation links, revealing local folders in Finder.
- **AGENT-DOABLE**: Mutates data or triggers an orchestration workflow that has an exact `gpro-hub` CLI command + MCP tool equivalent. Moved out of primary forms into an **"交给 Agent / Ask the agent"** block displaying the CLI command, MCP tool name, and copy buttons.
- **OBSERVATION / NAV**: Read-only browsing, search, filter, selection, navigation, mode toggle, theme/language switch, refresh, copy-to-clipboard, and collapsible detail disclosures.

---

## Summary Counts (Pre-Pass Baseline: 9 Views + Global Chrome)

| View / Component | HUMAN-REQUIRED | AGENT-DOABLE | OBSERVATION / NAV | Total |
| --- | ---: | ---: | ---: | ---: |
| Global Shell (`HeaderBar` + `Sidebar` + demo banner) | 0 | 0 | 17 | 17 |
| `HomeView` | 2 | 2 | 7 | 11 |
| `WorkflowsView` | 4 | 4 | 4 | 12 |
| `MailCalendarView` | 0 | 2 | 3 | 5 |
| `DriveDocsView` | 0 | 2 | 6 | 8 |
| `NotebookView` | 2 | 4 | 4 | 10 |
| `FlowStudioView` | 2 | 2 | 1 | 5 |
| `AntigravityView` | 1 | 0 | 0 | 1 |
| `SetupWizardView` | 14 | 0 | 3 | 17 |
| `AgentsView` | 0 | 0 | 3 | 3 |
| **Total** | **25** | **16** | **48** | **89** |

---

## Detailed Control Inventory by View

### Global Shell (`HeaderBar.tsx`, `Sidebar.tsx`, `App.tsx`)

| Control | Class | Notes / V0.1.4 Action |
| --- | --- | --- |
| Menu drawer button (mobile/split-pane) | OBSERVATION / NAV | Keep |
| Demo / Connected mode toggle | OBSERVATION / NAV | Keep |
| Refresh button | OBSERVATION / NAV | Keep |
| Language toggle (`EN` / `中`) | OBSERVATION / NAV | Keep |
| Theme toggle (light / dark) | OBSERVATION / NAV | Keep |
| Sidebar nav buttons (9 views + V0.1.4 Agent Surface) | OBSERVATION / NAV | Keep; add Agent Surface |
| Sidebar close button (mobile drawer) | OBSERVATION / NAV | Keep |
| Demo notice "Connect Account" shortcut | OBSERVATION / NAV | Keep (navigates to Setup Wizard) |

### `HomeView`

| Control | Class | Equivalent CLI / MCP | V0.1.4 Action |
| --- | --- | --- | --- |
| Quick action cards (4) | OBSERVATION / NAV | — | Keep as calm navigation cards |
| Perk map rows: Gmail, Calendar, Drive, Gemini Notebook, Antigravity | OBSERVATION / NAV | — | Keep (navigates to observe view) |
| Perk map row: Deep Research | HUMAN-REQUIRED | Chrome handoff | Keep; add Chrome US/web benefits section (10 cards) |
| Perk map row: Antigravity Remote Agents | HUMAN-REQUIRED | Chrome handoff | Keep (Chrome link) |
| Schedule "View all" button | OBSERVATION / NAV | — | Keep |
| Quick Task add input + "Add" button | AGENT-DOABLE | `gpro-hub tasks add` / `gpro_tasks_create` | Remove form -> **Ask the agent** card |
| Task completion toggle checkboxes | AGENT-DOABLE | `gpro-hub tasks toggle` / `gpro_tasks_toggle` | Make read-only list -> **Ask the agent** card |
| *(New)* Needs You panel (re-auth, setup, AI Studio API key, Chrome handoffs) | HUMAN-REQUIRED | — | Add consolidated **"需要你亲手做的事 / Needs you"** panel |

### `WorkflowsView`

| Control | Class | Equivalent CLI / MCP | V0.1.4 Action |
| --- | --- | --- | --- |
| Research doc & target notebook selectors (preview context) | OBSERVATION / NAV | — | Keep for read-only command preview |
| "Run pipeline" (Deep Research -> Notebook) button | AGENT-DOABLE | `gpro-hub scenario deep-research` / `gpro_scenario_deep_research_to_notebook` | Remove execute button -> **Ask the agent** card |
| "Open in Chrome for Audio" (Gemini Notebook) | HUMAN-REQUIRED | Chrome handoff | Keep |
| "Generate briefing" button | AGENT-DOABLE | `gpro-hub scenario morning-brief` / `gpro_scenario_morning_brief` | Auto-load read-only preview + **Ask the agent** card |
| Copy Morning Brief Markdown button | OBSERVATION / NAV | — | Keep |
| Flow title / ratio / prompt inputs + "Save & check in" button | AGENT-DOABLE | `gpro-hub flow pack` + `flow checkin` / `gpro_flow_create_pack` + `gpro_flow_checkin` | Remove form -> **Ask the agent** card |
| "Open Flow in Chrome" button | HUMAN-REQUIRED | Chrome handoff | Keep |
| "Open Hotfolder" button | HUMAN-REQUIRED | Local Finder handoff | Keep |
| "Generate quota plan" button | AGENT-DOABLE | `gpro-hub scenario quota-plan` / `gpro_scenario_quota_plan` | Auto-load read-only preview + **Ask the agent** card |
| "Open Remote Agents" button | HUMAN-REQUIRED | Chrome handoff | Keep |

### `MailCalendarView`

| Control | Class | Equivalent CLI / MCP | V0.1.4 Action |
| --- | --- | --- | --- |
| Mail search input + search button | OBSERVATION / NAV | `gpro-hub gmail search` (read-only) | Keep |
| Message list item buttons | OBSERVATION / NAV | `gpro-hub gmail read` (read-only) | Keep |
| Draft reply textarea + "Save to Gmail Drafts" button | AGENT-DOABLE | `gpro-hub gmail draft` / `gpro_gmail_create_draft` | Remove form -> **Ask the agent** card pre-filled with selected email |
| "New event" toggle + Calendar event creation form | AGENT-DOABLE | `gpro-hub calendar create --meet` / `gpro_calendar_create`, `gpro-hub meet create` / `gpro_meet_create` | Remove form -> **Ask the agent** card |

### `DriveDocsView`

| Control | Class | Equivalent CLI / MCP | V0.1.4 Action |
| --- | --- | --- | --- |
| "Set up standard folders" button | AGENT-DOABLE | `gpro-hub drive init-folders` / `gpro_drive_init_folders` | Remove button -> **Ask the agent** card |
| Folder filter chips (All + 4 folders) | OBSERVATION / NAV | — | Keep |
| Document "Read" buttons | OBSERVATION / NAV | `gpro-hub docs read` (read-only) | Keep |
| "Send to Notebook" button | AGENT-DOABLE | `gpro-hub scenario deep-research` / `gpro_scenario_deep_research_to_notebook` | Remove button -> **Ask the agent** card (also lists Docs, Sheets, Slides commands) |

### `NotebookView`

| Control | Class | Equivalent CLI / MCP | V0.1.4 Action |
| --- | --- | --- | --- |
| "Open in Chrome for Audio" button | HUMAN-REQUIRED | Chrome handoff | Keep |
| Error fallback "Gemini Notebook" Chrome button | HUMAN-REQUIRED | Chrome handoff | Keep (label updated from stale name) |
| URL / Text intake mode tabs | OBSERVATION / NAV | — | Remove (form replaced) |
| Notebook selector dropdown | OBSERVATION / NAV | — | Keep for previewing target notebook ID in Agent card |
| URL input / Text title+body inputs + "Save to Notebook" button | AGENT-DOABLE | `gpro-hub notebook add-url` / `add-text` / `gpro_notebook_add_url` / `gpro_notebook_add_text` | Remove form -> **Ask the agent** card |
| New notebook input + Create button | AGENT-DOABLE | `gpro-hub notebook create` / `gpro_notebook_create` | Remove form -> **Ask the agent** card |
| Notebook list buttons | OBSERVATION / NAV | — | Keep |

### `FlowStudioView`

| Control | Class | Equivalent CLI / MCP | V0.1.4 Action |
| --- | --- | --- | --- |
| "Mark today claimed (50 cr)" button | AGENT-DOABLE | `gpro-hub flow checkin` / `gpro_flow_checkin` | Remove button -> **Ask the agent** card |
| "Open Flow in Chrome" button | HUMAN-REQUIRED | Chrome handoff | Keep |
| "Open Hotfolder" button | HUMAN-REQUIRED | Local Finder handoff | Keep |
| Prompt pack form (title, ratio, prompt, style) + "Save prompt pack" | AGENT-DOABLE | `gpro-hub flow pack` / `gpro_flow_create_pack` | Remove form -> **Ask the agent** card |
| Recent pack "Copy" buttons | OBSERVATION / NAV | — | Keep |

### `AntigravityView`

| Control | Class | Equivalent CLI / MCP | V0.1.4 Action |
| --- | --- | --- | --- |
| "Open Antigravity Remote Agents" button | HUMAN-REQUIRED | Chrome handoff | Keep |
| *(New)* Read-only models list & remote-control status | OBSERVATION / NAV | `gpro-hub antigravity models` / `remote-status` | Add read-only observation cards |
| *(New)* Ask the agent block (`remote-run` with `confirm:true` notice) | OBSERVATION / NAV | `gpro-hub antigravity remote-run` / `gpro_antigravity_remote_run` | Add copyable command card |

### `SetupWizardView`

| Control | Class | Notes / V0.1.4 Action |
| --- | --- | --- |
| Copy safe agent setup prompt | OBSERVATION / NAV | Keep |
| Expand agent guide disclosure | OBSERVATION / NAV | Keep |
| Open Create Project (GCP) | HUMAN-REQUIRED | Keep |
| Project ID helper input | OBSERVATION / NAV | Keep (scopes console links) |
| Enable Core APIs (now includes Sheets, Slides, Meet) | HUMAN-REQUIRED | Keep & update URL |
| Optional: Notebook API enable link | HUMAN-REQUIRED | Keep (remove stale Preview label) |
| Open OAuth Consent overview | HUMAN-REQUIRED | Keep (policy checkbox step) |
| Open Audience / Test users | HUMAN-REQUIRED | Keep |
| Open Create Client | HUMAN-REQUIRED | Keep |
| Blind import from Downloads button | HUMAN-REQUIRED | Keep (moves secret safely) |
| Drop/browse JSON file upload | HUMAN-REQUIRED | Keep |
| Paste JSON disclosure + textarea + import button | HUMAN-REQUIRED | Keep |
| Scope preset selector + "Authorize in Chrome" button | HUMAN-REQUIRED | Keep (includes Sheets/Slides/Contacts/Meet) |
| Disconnect & remove local sign-in button | HUMAN-REQUIRED | Keep |
| Open Antigravity Remote Agents link | HUMAN-REQUIRED | Keep |
| Vault & proxy details disclosure | OBSERVATION / NAV | Keep |
| *(New)* Embedded Needs You re-auth banner | HUMAN-REQUIRED | Show when `setup.oauth.needsReauth` is true |

### `AgentsView`

| Control | Class | Notes / V0.1.4 Action |
| --- | --- | --- |
| Copy Skill path | OBSERVATION / NAV | Keep |
| Copy MCP JSON config | OBSERVATION / NAV | Keep; update count to 36 tools |
| Copy CLI quickstart | OBSERVATION / NAV | Keep |
| *(New)* Open Agent Surface view link | OBSERVATION / NAV | Navigate to `AgentSurfaceView` |

### `AgentSurfaceView` *(New in V0.1.4)*

pure observation view generated from `AGENT_SURFACE_REGISTRY` via `GET /api/surface`:
- Domain filter chips (OBSERVATION / NAV)
- Per-row CLI command & MCP tool copy buttons (OBSERVATION / NAV)
- Zero mutation controls.
