# SIMPEG Lite — Security Review

Reviewed: 2026-11-27 · Scope: `src/server`, `src/worker.ts`, `src/client`, `public/_headers` · Method: code review against
`../../SECURITY_STANDARDS.md` + automated tests (`tests/`) + `npm audit` + browser checks.
This is a self-review of a portfolio project, not a third-party penetration test.

## Summary
| Area | Status | Evidence |
|---|---|---|
| Authentication | ✔ | PBKDF2-SHA256 100k + salt; generic failure message; dummy-hash timing equalisation; throttle 5/min (test: `throttles after 5 failed attempts`) |
| Session management | ✔ | 256-bit random token, only SHA-256 stored (test), `HttpOnly; Secure; SameSite=Lax`, 8 h expiry, logout deletes row, password change / deactivation ends sessions (tests) |
| Authorization | ✔ | `requireRole` on every route; record-level check for employees; matrix covered by tests in `employees.test.ts` / `records.test.ts` |
| CSRF | ✔ | SameSite=Lax + mandatory `X-Requested-With` on writes + Origin check (test: `rejects state-changing requests…`) |
| SQL injection | ✔ | All queries parameterised; only fixed identifiers interpolated (sort map, table names from constants); LIKE wildcards escaped (test) |
| XSS | ✔ | All DOM rendering through the escaping `html` tag; no `innerHTML` with raw user data; CSP `script-src 'self'` (no inline scripts / eval in build output — checked) |
| File upload | ✔ | Size ≤ 2 MB (header + actual), type by magic bytes (PDF/PNG/JPEG), sanitised filename, stored in DB not web root, served as `attachment` + `nosniff` + `no-store` (tests) |
| Sensitive data | ✔ | Synthetic data only; fake ID format; `.test` emails; passwords/file content redacted from audit log (test); API `Cache-Control: no-store` |
| Secrets | ✔ | No secrets in repo; `SETUP_TOKEN` via environment only, ≥ 24 chars, compared in constant time; setup routes 404 when unset |
| Error handling | ✔ | Unknown errors → generic 500, details only in server log |
| Security headers | ✔ | API: Hono `secureHeaders`; static pages: `public/_headers` (CSP, XFO DENY, nosniff, Referrer-Policy, Permissions-Policy, noindex) |
| Dependencies | ✔ | `npm audit`: 0 vulnerabilities (2026-11-27) |
| Public-demo abuse | ✔ (fixed during review) | Shared demo accounts cannot have password/role/status changed or be deleted in `DEMO_MODE` (test: `keeps the shared demo accounts usable…`) |

## Findings fixed during this review
1. **Demo account lock-out (Medium)** — any visitor signed in as the demo admin could change the shared passwords
   or deactivate the shared accounts. Fixed with `isProtectedDemoAccount()` guards in `auth.ts` and `users.ts`.
2. **Login page redirect loop (Low, availability)** — the 401 handler redirected the login page to itself; header grew until
   HTTP 431. Fixed with `redirectOn401: false` and a login-page check in `api.ts`.
3. **LIKE escape portability (Low, correctness)** — `ESCAPE '\'` breaks on MySQL; switched to `ESCAPE '!'` (tested on SQLite and MariaDB).

## Production observations
- Spacefast adds its own response CSP and injects an analytics script; our `_headers` CSP blocks that script's beacon
  (`connect-src`). No impact on the application.

## Accepted risks / limitations
| Risk | Why accepted / mitigation |
|---|---|
| Anyone can sign in to the public demo with the published credentials | Intended for a portfolio; data is synthetic; admin "reset demo data" restores the dataset |
| Visitors could upload files to the public demo | Limited to PDF/JPG/PNG ≤ 2 MB, never rendered inline; UI warns not to upload real documents; reset removes them |
| IP addresses are stored in the audit log | Needed for audit purposes; demo data only |
| Login throttling is per email+IP only (no global rate limit) | Spacefast edge rate limiting/DDoS protection applies in front of the worker |
| `X-Forwarded-Host` accepted in the Origin check | Browsers cannot set this header cross-site without a preflight that the API never approves |
| Excel export cells could start with `=` | write-excel-file writes values as typed string cells, not formulas |
| Documents stored base64 in the database | Spacefast Functions have no documented storage binding; 2 MB cap keeps the 1 GB space budget safe |

## Re-test commands
```bash
npm test                                   # SQLite
TEST_MYSQL_URL=mysql://root:pass@127.0.0.1:3307/simpeg_test npm test   # MySQL/MariaDB
npm audit
```
