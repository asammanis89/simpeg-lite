# SIMPEG Lite — Deployment (Spacefast)

> Status on 2026-11-27: **DEPLOYED and verified** — https://simpeg-lite-demo.space.fast/ (Space `simpeg-lite-demo`,
> team `ardha-team`, public access, `noindex`). Live version at verification time: v6.

## Target
| Item | Value |
|---|---|
| Host | Spacefast (user's team, free "Personal" plan) |
| Static pages | `dist/` (Vite build) served from Spacefast's CDN |
| API | `dist/functions/api/[...rest].js` → Spacefast Functions file router claims `/api/*` |
| Database | Space database through `env.DB` (D1 API; docs describe it as MySQL) |
| HTTPS | Provided by Spacefast (session cookie is `Secure`) |
| Security headers | `public/_headers` → copied to `dist/_headers` |

## Environment variables (set with `sf env`, never committed)
| Name | Value | Purpose |
|---|---|---|
| `DB_DIALECT` | `mysql` (default) or `sqlite` | Selects the DDL rendering for migrations |
| `SETUP_TOKEN` | random ≥ 32 chars | Enables `POST /api/setup/migrate` and `/api/setup/seed` |
| `DEMO_MODE` | `true` | Enables "Pulihkan data demo" and protects the shared demo accounts |

## Steps
```bash
cd projects/01-simpeg-lite
npm ci
npm run typecheck && npm test        # must be green
npm run build                         # dist/ + dist/functions/api/[...rest].js

npx spacefast login                   # device flow, approve in the browser
npx spacefast publish ./dist --prebuilt          # first publish creates the Space and prints its URL

# Secrets via stdin (not shell history). Setting a variable queues a new version automatically.
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))" > .setup-token   # keep out of git
npx spacefast env set SETUP_TOKEN --secret --value-from-stdin < .setup-token
npx spacefast env set DEMO_MODE true
npx spacefast env set DB_DIALECT mysql

# Create tables + synthetic data (once)
curl -X POST "https://<space-url>/api/setup/seed" -H "Authorization: Bearer $(cat .setup-token)" -H "X-Requested-With: fetch"
```

If `/api/setup/seed` fails with a SQL syntax error mentioning `AUTO_INCREMENT`/`ENGINE`, the engine behind `env.DB` is
SQLite-flavoured: set `DB_DIALECT=sqlite` and run the seed call again. The application SQL itself is portable
(tested on SQLite and MariaDB).

## Deployment log (2026-11-27)
| Version | Change | Result |
|---|---|---|
| v1 | First publish (`--access public --noindex`) | static + worker live; `/api/health` OK |
| v2–v4 | `sf env set` SETUP_TOKEN (secret, via stdin), DEMO_MODE, DB_DIALECT=mysql | runtime sync |
| — | `POST /api/setup/seed` | **500**: broker limit *"400 bound parameters; the limit is 256"* — but MySQL DDL migrations succeeded |
| v5 | Bulk insert chunk capped at 256 parameters (SQLite adapter now enforces the same limit in tests) | seed OK: 120 employees, 199 position rows, 214 education, 189 trainings, 3 users |
| v6 | Broker returns DATE/DATETIME as ISO (`…T00:00:00.000000Z`); results normalised in `src/server/db/normalize.ts` | dates return as `YYYY-MM-DD` / `YYYY-MM-DD HH:MM:SS` |
| — | Admin "demo reset" after verification | dataset restored to the clean synthetic state |

Facts learned about the platform (verified, not from docs): `env.DB` is MySQL-flavoured (our MySQL DDL ran), `batch()` works
as a transaction, max **256 bound parameters per statement**, DATE values come back as ISO strings, clean URLs
(`/app/dashboard.html` → `/app/dashboard`), Spacefast injects its own analytics script whose request our CSP blocks (no effect on the app).

## Post-deploy verification checklist
| Check | How | Result 2026-11-27 |
|---|---|---|
| Health | `GET /api/health` → `{"status":"ok"}` | ✔ |
| Login page | `/` loads, demo banner visible | ✔ HTTP 200, browser check |
| Login + session cookie | sign in as each demo account | ✔ admin, operator, pegawai; cookie `Secure` + `HttpOnly` |
| Critical routes | dashboard, employees, profile, export, upload/download a PDF | ✔ dashboard (browser), create, duplicate → 409, set-current transaction, upload, byte-identical download, export rows, soft delete, audit log |
| Authorization | employee account gets 403 on `/api/employees` | ✔ 403; write without CSRF header → 403 |
| Headers | `curl -I /` shows `Content-Security-Policy`; `curl -I /api/health` shows `Cache-Control: no-store` | ✔ |
| Logs | `npx spacefast logs runtime` | ✔ only the seed error fixed in v5 |

## Rollback
Spacefast keeps versions: `npx spacefast versions` and roll back to the previous version from the CLI or dashboard.

## Alternatives (not used)
The same API runs on any Node host (`src/server/dev-server.ts` pattern + MySQL via `mysql-adapter.ts`), so the project is not locked to Spacefast.
