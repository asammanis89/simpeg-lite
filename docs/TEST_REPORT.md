# SIMPEG Lite — Test Report

Date: 2026-11-27 · Machine: Windows 10, Node 22.19.0 · All results below were produced by actual runs in this session.

## 1. Automated checks
| Check | Command | Result |
|---|---|---|
| Type check (client, server, worker) | `npm run typecheck` | ✔ 0 errors |
| API tests on SQLite (node:sqlite, in-memory) | `npm test` | ✔ **42 / 42 passed** (3 files, 20.3 s); after deployment fixes **45 / 45** (adds `normalize.test.ts`) |
| API tests on MariaDB 10.4.32 (MySQL family, local isolated instance on port 3307) | `TEST_MYSQL_URL=… npm test` | ✔ **42 / 42 passed** (56.6 s) |
| Production build | `npm run build` | ✔ static pages + `dist/functions/api/[...rest].js` (528.9 KiB) |
| CSP compatibility of build output | grep for inline `<script>` / `eval` / `new Function` in `dist/` | ✔ none found |
| Dependency audit | `npm audit` | ✔ 0 vulnerabilities |

Linting: no separate linter is configured; strict TypeScript (`strict`, `noUncheckedIndexedAccess`) is the static check.

### Test cases (42)
**Authentication (11):** login sets HttpOnly/SameSite cookie · only token hash stored · generic message for wrong password and unknown email ·
payload validation · throttle after 5 failures (429) · deactivated account refused · `/auth/me` + logout invalidates session ·
401 without session · CSRF header / foreign Origin rejected (403) · password change requires current password and strength ·
login + failed login logged.

**Employees (14):** pagination (15/page) · search by name/ID with literal `%` · filters by unit and type · invalid filters ignored ·
full CRUD with soft delete (HR cannot delete, admin can) · validation of format/required/business rules · unknown unit → 422,
duplicate ID/email → 409 with field error · audit log stores only changed fields · employee role blocked from list/export/writes/users/log/master ·
employee reads only own record · users & audit log admin-only · export applies filters and is logged · dashboard totals match data ·
HR sees no audit entries, employee sees own summary only.

**Records (17):** "set as current" closes previous position, moves employee, rank updated · invalid dates rejected ·
history update/delete scoped to employee, employee role 403 · education CRUD + validation · training date validation ·
PDF upload → owner can download byte-identical file, other employee 403 · HTML disguised as PDF → 415, > 2 MB → 413, missing file → 422 ·
filename sanitised, employee cannot delete, file bytes removed with metadata · unit CRUD, duplicate code 409, in-use delete 409 ·
position CRUD + validation · account creation rules · admin cannot demote/delete self · deactivation ends sessions ·
passwords never in audit log · setup token required, seed refuses non-empty DB, demo reset signs everyone out ·
demo reset refused outside demo mode · shared demo accounts protected in demo mode.

## 2. Manual browser checks (built-in browser, Vite dev server + local API)
| # | Scenario | Viewport | Result |
|---|---|---|---|
| M1 | Login page renders, demo account buttons fill the form | desktop | ✔ |
| M2 | Admin login → dashboard with live statistics (120 employees, 8 units, charts, retirement table, recent activity) | desktop | ✔ |
| M3 | Employee list with `?employment_type=PPPK` from URL | desktop | ✔ |
| M4 | Excel export → XLSX blob 5,994 bytes (`application/vnd.openxmlformats…sheet`); PDF export → 55,736 bytes (`application/pdf`) | desktop | ✔ |
| M5 | Add position history "set as current" via modal → previous closed on day before, timeline updated, toast shown | desktop | ✔ |
| M6 | Document upload: empty submit shows field errors; PDF upload listed; download returns `%PDF-`, `attachment`, `nosniff` | desktop | ✔ |
| M7 | Employee list, filters and sidebar drawer | 375×812 mobile | ✔ |
| M8 | Stacked table cards on phone | 375×812 | ✔ (after CSS fix) |
| M9 | Employee role: limited menu, read-only own profile, `/app/users.html` redirects to dashboard | desktop | ✔ |

### Bugs found by manual testing and fixed
1. Login page 401 → redirect loop → HTTP 431 (fixed in `api.ts`).
2. Modals removed by the app shell render → `Modal` crash on profile page (fixed in `layout.ts`).
3. Dev proxy failed the Origin check (fixed with `xfwd` in `vite.config.ts`; production unaffected).
4. Chart labels clipped before the web font loaded (fixed: wait for `document.fonts.ready`).
5. Stacked table cells misaligned on phones (CSS fix).

## 3. Live deployment checks (https://simpeg-lite-demo.space.fast/, 2026-11-27)
See `DEPLOYMENT.md` → verification checklist: health, login for all three roles (Secure + HttpOnly cookie), dashboard in the
browser with live data, create / duplicate (409) / transactional position change / upload / byte-identical download /
export / soft delete / audit log via API, employee 403, CSRF 403, CSP and `no-store` headers. Two production-only issues were
found and fixed (256-parameter limit, ISO date format).

## 4. Not yet verified
- Tablet viewport (768 px) was not checked: the attempt was abandoned because the shared browser tab held the user's own sign-in page.
- Screen-reader testing with an actual screen reader was not performed.

## Redesign 2 + theme + motion + Tampilan Situs (2026-11-28)
`npm run typecheck` ✔ · `npm test` (SQLite) ✔ **57 / 57** (new: theme/count-up parsing 7, image sniffing/validation/text cleaning 5) ·
`npm run build` ✔ · `npm audit --omit=dev` ✔ 0 vulnerabilities. MariaDB suite not re-run (no server code changed in this round).
Browser (local, 1366 px and 375 px): light ↔ dark switch persists; headline/card/row/count-up motion completes to full opacity;
Tampilan Situs: PNG/JPEG/WebP made in the browser accepted and shown on the public page, SVG rejected with inline error + toast,
title saved and shown, reset clears it; no horizontal scroll at 375 px. Found and fixed: override text limit (160 → 240) shorter than a
default text; LaporWarga staff bar wrapped at 1366 px (menu now collapses below 1440 px); images dropped outside the dropzone opened in the tab.
Live v10 (https://simpeg-lite-demo.space.fast/): home, `/app/site`, `/theme-init.js` 200, `/api/health` ok. Console shows only the known
Spacefast analytics request blocked by our CSP and the expected 401 from `/auth/me` when signed out.
Not verified: screen reader, Safari/Firefox (View Transitions are Chromium-only and simply skipped elsewhere).
