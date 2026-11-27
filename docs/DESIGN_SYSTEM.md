# SIMPEG Lite — Design System "Navy & Saffron"

Implementation: `src/client/styles/app.css` (Bootstrap 5.3 themed through CSS variables).

## Identity
Calm, administrative, trustworthy. Deep navy for structure, saffron as the single accent (active nav marker,
brand mark, focus ring, "current" markers). No government emblems or official colours are imitated.

## Tokens
| Token | Value | Use |
|---|---|---|
| `--sp-navy-900` | `#0d2240` | sidebar, hero |
| `--sp-navy-700` | `#1b4277` | primary buttons, links, chart bars |
| `--sp-navy-100` | `#e6eef8` | avatar, role badge background |
| `--sp-saffron-500` | `#e0a526` | accent, focus outline |
| `--sp-saffron-100` | `#fdf3dc` | demo banner, warning badge |
| `--sp-ink` | `#1c2534` | body text |
| `--sp-muted` | `#5b6678` | secondary text (5.8:1 on white, 5.3:1 on background) |
| `--sp-bg` / `--sp-surface` | `#f3f5f9` / `#ffffff` | page / cards |
| `--sp-line` | `#e3e8ef` | borders |
| Status | aktif `#e3f4ea/#17643d` (6.3:1), cuti `#fdf3dc/#7a4c00` (6.7:1), pensiun `#e8ecf3/#3a4659` (8.1:1), berhenti `#fde8e6/#9a1d13` (7.0:1) | badges |

Contrast ratios were computed with the WCAG 2.x relative-luminance formula (script run 2026-11-27): primary on white 10.0:1,
body text on background 14.1:1, sidebar text 12.5:1, sidebar section labels 5.5:1, demo banner 9.2:1.

## Typography
Plus Jakarta Sans (OFL, self-hosted via `@fontsource`, no third-party font request). Body 15 px; headings 700;
table headers 12 px uppercase; IDs and decree numbers in monospace.

## Components
App shell (sidebar → off-canvas drawer < 992 px), top bar, page header, stat card, chart card (canvas + hidden data table),
data table (stacked cards < 576 px), filter bar (6 → 3 → 1 columns), status badges, tabs, timeline (current = saffron dot),
modal form, toast, confirm dialog, skeleton rows, empty state, error state.

## States
- Loading: skeleton rows, spinner in buttons (buttons disabled during requests).
- Empty: icon + message + hint.
- Error: field-level `invalid-feedback` + toast; page-level error card.
- Success: toast (also carried across redirects).

## Accessibility checklist
Skip link · labelled inputs · `aria-invalid` + `aria-describedby` on errors · `aria-current` in nav and pagination ·
icon buttons with `aria-label` · focus outline 3 px saffron · `prefers-reduced-motion` honoured · charts mirrored as tables.
