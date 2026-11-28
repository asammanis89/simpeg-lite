> **Update 2026-11-28 (supersedes the direction below).** The user rejected the minimal/editorial look and chose a style from Pinterest
> references, then asked for a colour pass from Pinterest palettes. Current implementation: `src/client/styles/app.css` (light + dark tokens),
> `src/client/lib/theme.ts` + `public/theme-init.js` (theme switch), `src/client/lib/motion.ts` + CSS (GSAP motion: headline word reveal,
> card reveal, row stagger, count-up, photo parallax, ripple, page view transitions, modal/toast/shake/pop; off under reduced motion),
> `src/client/lib/site-overrides.ts` (admin "Tampilan Situs", browser-only). See the master `DEVELOPMENT_STANDARDS.md` table for the palette.

# SIMPEG Lite — Design System "Swiss Register"

Redesigned 2026-11-27. Source of direction: `design-system/simpeg-lite/MASTER.md` (ui-ux-pro-max: Minimalism & Swiss Style,
density 8/10, Plus Jakarta Sans) and the vectorlab anti-slop rules. SIMPEG is an internal records tool, so it is the densest of the
portfolio apps: flush-left type, hairlines, square corners, tabular numbers. It keeps a sidebar, but a light one; SatuData Daerah
uses an editorial masthead and LaporWarga a dark task bar. Implementation: `src/client/styles/app.css`.

## Tokens
| Token | Value | Use | Contrast |
|---|---|---|---|
| ink | `#0b0f19` | text, 2px rules under page titles and table headers, demo banner, avatar | 19:1 on white |
| ink-2 / muted | `#374151` / `#5b6474` | secondary text, uppercase labels | 10.3:1 / 6.1:1 |
| line | `#e5e7eb` | hairlines, card borders | — |
| panel | `#f7f8fa` | sidebar, sign-in form side | — |
| primary | `#0c4a6e` | buttons, links, chart bars, PDF table header | white on primary 9.6:1 |
| signal | `#0284c7` | active nav bar, active tab, focus ring (non-text) | 4.1:1 against white (≥ 3:1 for UI) |
| status | aktif `#15803d`, cuti `#a16207`, pensiun `#9ca3af`, berhenti `#b91c1c` | square marker + label text | text is ink |

Type: Plus Jakarta Sans 400–800, base 14px; headings 800 with negative tracking; uppercase 11px labels with 0.1em tracking.
Radius 0 everywhere. No shadows.

## Components
- Sidebar: text-only links grouped by uppercase section labels; active item = white row + 3px signal bar.
- Page header: title over a 2px ink rule. Cards: hairline boxes with uppercase headers.
- Stat cards: uppercase label above a large 800-weight number.
- Tables: 0.45rem cell padding, 2px ink rule under the header row.
- Charts: deep-sky bars; doughnuts use an ordered sky/ink ramp with a legend and a hidden data table.
- Sign-in: typographic split (headline + three facts on a ruled grid | form on panel grey); no image, no gradient.

## Anti-slop check (2026-11-27)
No `radial-gradient`, `backdrop-filter`, pill radii or icon circles in `src` and HTML. Decorative icons removed from the sidebar and stat
cards; functional icons kept (password toggle, export buttons, row actions with labels).
