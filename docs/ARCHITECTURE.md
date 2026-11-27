# SIMPEG Lite — Architecture

## 1. Overview
```mermaid
flowchart LR
  subgraph Browser
    P[Static pages<br/>Vite + TypeScript + Bootstrap] -->|fetch /api/*<br/>cookie + X-Requested-With| A
    P --> X[Excel / PDF generation<br/>write-excel-file, jsPDF]
  end
  subgraph Spacefast Space
    S[(Static files<br/>CDN)] --- P
    A[Functions worker<br/>functions/api/[...rest].js<br/>Hono app] --> D[(Space database<br/>via env.DB - D1 API)]
  end
```
- **Static frontend**: multi-page app (`index.html` + `app/*.html`) built by Vite into `dist/`. Each page has its own small TS module.
- **API**: one Hono application (`src/server/app.ts`), bundled by esbuild into `dist/functions/api/[...rest].js`.
  Spacefast's `functions/` file router then claims `/api` and everything below it; all other paths stay static.
- **Database**: reached only through the D1-style interface `Db` (`prepare().bind().all()/first()/run()`, `batch()`).

## 2. Why this shape
| Decision | Reason |
|---|---|
| TypeScript on Spacefast (not Laravel) | User's free hosting is Spacefast, which runs static + JS workers, not PHP |
| Hono instead of Spacefast file-per-route handlers | Web-standard, runs unchanged on Spacefast, Node and in tests → no platform lock-in |
| D1-compatible `Db` interface + adapters | Production uses `env.DB`; local dev/tests use `node:sqlite` with the same API |
| Dialect-aware migrations (`mysql` / `sqlite`) | Spacefast docs describe the Space DB as MySQL; tests run on SQLite. DDL is rendered per dialect, queries use the common subset |
| Excel/PDF built in the browser | Keeps the worker bundle small (~530 KiB) and avoids worker CPU limits |
| Results normalised by `withNormalizedDates` in the worker | The Spacefast broker returns DATE/DATETIME as ISO strings; the app uses `YYYY-MM-DD` |
| Bulk inserts ≤ 256 bound parameters | Spacefast broker limit (enforced in the SQLite adapter too) |
| Files stored in the DB (base64, ≤ 2 MB) | Spacefast Storage has no documented worker binding; uploads need to be authorised by our own session |
| MPA instead of SPA framework | Matches the user's HTML/Bootstrap skills, simple deploy, no client router |

## 3. Code layout
```
src/
  shared/              constants + zod schemas used by API and browser
  server/
    app.ts             Hono app: middleware, routing, error handler
    context.ts         per-request bindings (db, dialect, flags) and session user type
    http.ts            HttpError, validate(), LIKE escaping, constraint-error mapping
    auth/              password hashing (PBKDF2/WebCrypto), sessions, RBAC, CSRF, throttling
    db/                Db interface, SQLite adapter, migrations, seed, atomic()
    routes/            auth, dashboard, employees, histories, documents, master, users, activity, setup
    services/activity  audit log writer (redaction + diff)
    dev-server.ts      local Node server (SQLite)
  worker.ts            Spacefast Functions entry (exports GET/POST/PUT/PATCH/DELETE)
  client/
    lib/               api() wrapper, XSS-safe html`` templating, layout shell, exporters, crud-page helper
    pages/             one module per page
    styles/app.css     design tokens + Bootstrap theming
app/*.html, index.html page markup
tests/                 Vitest API tests against in-memory SQLite
scripts/               build-worker.mjs (esbuild), dev.mjs
```

## 4. Request lifecycle (API)
1. Worker entry builds bindings from `env` (`DB`, `DB_DIALECT`, `SETUP_TOKEN`, `DEMO_MODE`).
2. `secureHeaders` → `Cache-Control: no-store` → `csrfGuard` (custom header + Origin check on writes).
3. `requireAuth` resolves the session cookie (SHA-256 of token → `sessions` row joined to an active user).
4. `requireRole(...)` per route; record-level rule for employees (`assertCanView`).
5. Handler validates input with the shared zod schema, runs parameterised SQL, writes the audit log.
6. `onError` maps `HttpError` to JSON; unknown errors → generic 500 (details only in the server log).

## 5. Authentication & authorization
- Passwords: PBKDF2-SHA256, 100,000 iterations, 16-byte salt (Workers' maximum for PBKDF2).
- Sessions: 32-byte random token in an `HttpOnly; Secure; SameSite=Lax` cookie, 8-hour lifetime; DB stores only its hash.
- Throttling: 5 failed logins per email+IP per minute (`login_attempts` table).
- Role matrix:

| Capability | admin | hr | employee |
|---|:-:|:-:|:-:|
| Dashboard (aggregate) | ✔ | ✔ | own summary |
| List / search / export employees | ✔ | ✔ | ✖ |
| View employee | ✔ | ✔ | own only |
| Create / update employee, histories, documents | ✔ | ✔ | ✖ |
| Delete employee | ✔ | ✖ | ✖ |
| Master data write | ✔ | ✖ (read) | ✖ |
| Accounts, audit log, demo reset | ✔ | ✖ | ✖ |

## 6. Data flow — "set as current position"
```mermaid
sequenceDiagram
  participant UI as Browser
  participant API as Worker (Hono)
  participant DB as Database
  UI->>API: POST /api/employees/:id/positions {set_as_current: true}
  API->>DB: validate employee, unit, position; read open history
  API->>DB: batch [close open rows, insert new row, update employee]
  DB-->>API: committed together
  API->>DB: insert activity log
  API-->>UI: 201 + message
```

## 7. Environments
| | Local dev | Tests | Spacefast |
|---|---|---|---|
| API runtime | Node 22 (`@hono/node-server`) | Vitest (in-process `app.request`) | Functions worker |
| DB | SQLite file `.data/simpeg.sqlite` | SQLite `:memory:` | Space DB via `env.DB` |
| Cookies | not `Secure` (http) | not `Secure` | `Secure` |
| Static | Vite dev server (proxy `/api`) | — | CDN |
