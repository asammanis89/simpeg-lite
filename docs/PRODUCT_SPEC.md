# SIMPEG Lite — Product Specification

> Independent portfolio demonstration. Not an official government system. All data is synthetic.

## 1. Problem
Unit-level HR administrators keep employee master data, career history, education, training and
supporting documents in scattered spreadsheets and folders. Questions such as "how many staff per unit?",
"who retires next year?" or "who changed this record?" take manual work, and changes leave no trail.

## 2. Users and roles
| Role | Code | Can do |
|---|---|---|
| Administrator | `admin` | Everything: employees, histories, documents, master data (units, positions), accounts, audit log, demo reset |
| HR operator (Operator Kepegawaian) | `hr` | Employees, histories, documents, exports, statistics; read master data |
| Employee (Pegawai) | `employee` | Read **own** profile, histories and documents; download own documents; change own password |

## 3. Feature list (implemented)
| # | Feature | Notes |
|---|---|---|
| F1 | Sign in / sign out, session cookie, login throttling | No public registration |
| F2 | Employee records (create, read, update, soft delete) | Fake ID `DEMO-##########` |
| F3 | Search (name, ID) and filters (unit, employment type, status, gender) + sort + pagination | Filters kept in the URL |
| F4 | Position history with "set as current" transaction | Closes previous open record, moves employee |
| F5 | Education history CRUD | |
| F6 | Training history CRUD | |
| F7 | Document upload (PDF/JPG/PNG ≤ 2 MB), download, delete | Type checked by file signature |
| F8 | Excel export and PDF export of the filtered list | Generated in the browser from API rows |
| F9 | Employee profile PDF | |
| F10 | Dashboard statistics from live data | Per unit, type, gender, status, education, simulated retirement |
| F11 | Master data: units (unit kerja), positions (jabatan) | Delete blocked while in use |
| F12 | Account management | Role, active flag, link to employee, password reset |
| F13 | Activity (audit) log with filters | Changed fields only, passwords redacted |
| F14 | Change own password | Ends other sessions |
| F15 | Demo reset (admin, demo mode only) | Restores the synthetic dataset |

## 4. User stories and acceptance criteria
**US1 — Sign in.** As a user I sign in with email and password.
- AC: valid credentials → dashboard; wrong credentials → one generic message (no account enumeration);
  6th attempt within a minute → HTTP 429; deactivated account cannot sign in.

**US2 — Find employees.** As an HR operator I search and filter employees.
- AC: search matches name or ID; `%`/`_` are literal; filters combine; 15 rows per page; invalid filter values are ignored.

**US3 — Register an employee.** As an HR operator I add an employee.
- AC: required fields validated; ID must match `DEMO-` + 10 digits; duplicate ID or email → field error;
  rank required for PNS/PPPK; hire date after birth date; unknown unit/position rejected; creation logged.

**US4 — Record a promotion/transfer.** As an HR operator I add a position history entry marked "current".
- AC: previous open entry gets end date = new start − 1 day; employee's current unit/position/rank update;
  all three writes are one transaction; start date before the open entry is rejected.

**US5 — Keep documents.** As an HR operator I upload an employee document.
- AC: only PDF/JPG/PNG by file signature; > 2 MB rejected; filename sanitised; the owning employee can download it, other employees get 403.

**US6 — Report.** As an HR operator I export the current filtered list to Excel or PDF.
- AC: exported rows equal the filtered list (max 5,000); file carries the demo disclaimer; export is logged.

**US7 — Oversee.** As an administrator I see who changed what.
- AC: create/update/delete, login, failed login, upload, download, export are logged with user, time, IP; updates store only changed fields; passwords never stored.

**US8 — See my data.** As an employee I see my own profile and documents only.
- AC: list/export/other profiles → 403; menu shows only own pages.

## 5. Functional requirements
FR1 Every write endpoint validates input server-side (zod) and returns 422 with per-field messages.
FR2 Every route except login, health and token-protected setup requires a session.
FR3 Role checks run on the server for every route.
FR4 Deleting an employee is a soft delete; the linked account is deactivated and signed out.
FR5 Statistics are computed from the database on each request.

## 6. Non-functional requirements
| Area | Requirement |
|---|---|
| Security | See `SECURITY_REVIEW.md`; OWASP basics (injection, XSS, CSRF, auth, uploads) |
| Privacy | Synthetic data only; demo banner on every page; `noindex` |
| Performance | List endpoints paginated; heavy file generation in the browser |
| Accessibility | Labels on all inputs, keyboard navigation, visible focus, skip link, charts with data tables for screen readers |
| Responsive | 375 px, 768 px, ≥ 1280 px checked |
| Portability | Same API code runs on Spacefast Functions (D1 API) and on Node (SQLite) |

## 7. Main workflow
```mermaid
flowchart LR
  A[Admin sets up units & positions] --> B[HR registers employee]
  B --> C[HR records position / education / training]
  C --> D[HR uploads documents]
  D --> E[HR searches, filters, exports Excel/PDF]
  B & C & D & E --> F[(Activity log)]
  G[Employee signs in] --> H[Views own profile & downloads own documents]
```

## 8. Out of scope (honest limits)
- No integration with any official system (e.g. SIASN/BKN) and no real NIP/NIK.
- No Excel **import** in this project (export only).
- No e-signature, leave management or payroll.
