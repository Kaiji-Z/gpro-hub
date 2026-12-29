# Design System: Sunlit macOS Paper & Ink

`gpro-hub` uses a sunlit, warm-paper Light Theme as its default surface — calm, approachable, and instantly recognizable to everyday Google and macOS users — paired with a deliberately composed Dark Theme toggled in one click.

## Palette & Surface Roles

### Neutrals

| Token | Light (Default) | Dark | Role |
| --- | --- | --- | --- |
| `--bg-canvas` | `#F9F9F8` | `#0D0F14` | Main window warm-paper canvas |
| `--bg-sidebar` | `#F3F3F1` | `#10131A` | Quiet macOS navigation rail |
| `--bg-surface` | `#FFFFFF` | `#141821` | Primary content sheet / panel |
| `--bg-inset` | `#F4F5F7` | `#1C212E` | Subtle recessed rows, inputs, and chips (no nested heavy border) |
| `--border-hairline` | `#E6E7EB` | `rgba(255, 255, 255, 0.09)` | Crisp 1px structural divider |
| `--border-strong` | `#D1D5DB` | `rgba(255, 255, 255, 0.16)` | Interactive hover / control border |
| `--ink-primary` | `#111318` | `#F3F4F6` | Headings, active labels, primary numbers |
| `--ink-secondary` | `#4B5563` | `#B4BCC9` | Descriptions, body prose, metadata (`>= 4.5:1`) |
| `--ink-muted` | `#606875` | `#8E98AA` | Quiet captions, timestamps, section headers (`>= 4.5:1`) |

### Service Accent Tokens (Semantic Recognition Only)

Used sparingly on icon badges, active dots, and progress tracks so users recognize each Google service in half a second without rainbow noise:

| Service Group | Light Ink | Light Tint | Dark Ink | Dark Tint |
| --- | --- | --- | --- | --- |
| Mail & Calendar (`Cobalt`) | `#1D4ED8` | `#EFF6FF` | `#60A5FA` | `rgba(59, 130, 246, 0.16)` |
| 5 TB Drive, Docs & Tasks (`Emerald`) | `#047857` | `#ECFDF5` | `#34D399` | `rgba(16, 185, 129, 0.16)` |
| Flow Video & Daily Credits (`Amber`) | `#B45309` | `#FFFBEB` | `#FBBF24` | `rgba(245, 158, 11, 0.16)` |
| Gemini Notebook & Research (`Coral`) | `#C2410C` | `#FFF7ED` | `#FB923C` | `rgba(249, 115, 22, 0.16)` |
| Antigravity Quotas & Remote Agents (`Indigo`) | `#4338CA` | `#EEF2FF` | `#A5B4FC` | `rgba(99, 102, 241, 0.18)` |

## Typography

- **UI Family**: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif`
- **Code Family**: `"SF Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, monospace` (strictly for MCP JSON, CLI commands, and Markdown code previews — never as a decorative label costume).
- **Scale & Hierarchy**:
  - Page Title (`h1`): `24px`, weight `600`, tracking `-0.02em`, `text-wrap: balance`.
  - Section Title (`h2`): `16px`, weight `600`, tracking `-0.01em`.
  - Card / Row Title: `14px`, weight `600`.
  - Body Copy: `14px`, weight `400`, line-height `1.55`, comfortable measure (`<= 70ch` on prose).
  - Secondary Copy: `13px`, weight `400`, line-height `1.45`.
  - Floor (Badges / Captions / Timestamps): `12px`, weight `500` (nothing renders below `12px`).
- **Numeric Discipline**: All quotas, countdowns, file sizes, and counts use `font-variant-numeric: tabular-nums`.

## Layout, Rhythm & Component Rules

1. **Zero Nested Bordered Cards**: A `.surface-panel` owns the outer 1px hairline border; child rows inside use whitespace, hairline `divide-y` rules, or borderless `.surface-inset` fills.
2. **One Primary Action per View**: Primary filled button uses Deep Ink (`#111318` in Light, `#F3F4F6` in Dark) or Cobalt where confirmation is helpful; secondary buttons remain quiet hairline controls.
3. **Icons**: Consistent vector icons from `lucide-react` at `strokeWidth={1.75}` — zero emoji glyphs as structural icons.
4. **Breathing Room**: `24px`–`32px` outer page padding, `24px` section spacing, `16px`–`20px` internal panel padding.
5. **Responsive Split-Pane First**: On `>= 1024px`, the `236px` 3-section macOS sidebar stays docked. Below `1024px` (including `760px–960px` Orca right-hand browser split panes), the sidebar collapses behind a clean header drawer button so content always has room and zero horizontal overflow.
6. **Honest Control Badges**: Every perk in the visual map clearly labels either `本页直控` / `Direct` (official API inside the app) or `Chrome 联动` / `Chrome Bridge` (local hotfolder + browser deep link).
7. **Motion**: Subtle `150ms–200ms` state transitions on interactive controls and drawer open/close. No decorative page-load stagger choreography. Fully disabled under `prefers-reduced-motion: reduce`.
