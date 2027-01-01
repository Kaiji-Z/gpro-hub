# Product

<!-- impeccable:product-schema 1 -->

## Platform

macOS Desktop (`Tauri 2`), Local Web Workbench (`127.0.0.1`), CLI, and stdio MCP Server.

## Users

Google AI Pro subscribers and AI power users (primarily Chinese and English readers) who pay for Gmail, Calendar, 5 TB Drive, Docs, Tasks, Gemini Notebook, Deep Research, Google Flow, and Antigravity (quotas + Remote Agents) — and feel overwhelmed juggling 15 scattered browser tabs or CLI tools. They want an immediately welcoming, intuitive workspace where common tasks take one clear click.

## Product Purpose

`gpro-hub` turns a fragmented bundle of Google AI Pro perks into one calm, sunlit local-first macOS workbench. On first launch in Demo Mode, users understand what every perk does, see what is controlled directly here versus bridged to Chrome, and act on mail, research, daily video credits, or cloud coding within five seconds.

## Positioning

Unlike browser-cookie scrapers or cloud-hosted SaaS aggregators, `gpro-hub` runs exclusively on `127.0.0.1`, stores credentials locally under `~/.gpro-hub/` (`0700`/`0600`), uses only official Google APIs with a draft-first Gmail safety rail (sending an existing draft requires explicit confirmation), and provides honest local hotfolders and Chrome deep links for products without public APIs.

## Surface Mode

**Observe-first** — `gpro-hub` is for agents first: every agent-capable action lives in CLI + MCP + `SKILL.md`. The web UI is for humans to observe status, quotas, data, links, and history calmly across both desktop (`1280×820`) and split-pane preview widths (`760px–960px`), exposing interactive controls only for genuinely human-required steps (OAuth consent, policy checkboxes, Chrome handoffs to web-only products, API key creation).

## Brand Commitments

Calm, clear, trustworthy. `gpro-hub` feels like a well-crafted native macOS stationery app (Apple Notes / Craft / Linear light craft), never like a noisy developer DevOps terminal.

Three-word personality: **calm, legible, direct**.

We explicitly avoid:
- Cramped dark-only developer consoles and neon/purple AI-slop gradients.
- Technical jargon on primary user screens (no "sidecar", "loopback", "payload", API version tags, or octal file modes on Home or product pages).
- Nested bordered cards inside cards, decorative hero-metric walls, ALL-CAPS eyebrow labels above every heading, or emojis used as structural icons.
- Hidden sub-tabs burying major Google products inside a single generic "Workspace" screen.
- Silent auto-sending emails — Gmail stays draft-first with explicit visual reassurance; sending an existing draft requires explicit confirmation.

## Accessibility & Inclusion

Baseline: WCAG 2.1 AA across both Light (default) and Dark themes:
- Body and secondary text contrast verified `>= 4.5:1`; interactive controls and icons `>= 3:1`.
- Minimum font size `12px` across all visible copy; ordinary body copy `14px`.
- Visible keyboard focus indicators (`:focus-visible`), accessible labels on icon-only controls, `aria-hidden="true"` on decorative icons beside visible text.
- Respects `prefers-reduced-motion` for all transitions.
- Full bilingual parity between **简体中文** (default) and **English**.
