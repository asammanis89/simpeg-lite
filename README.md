# SIMPEG Lite

**Sistem informasi manajemen pegawai (lite)** — employee records, career/education/training history, documents,
search & filters, Excel/PDF export, live statistics, role-based access and an audit trail.

> ⚠️ **Independent portfolio demonstration.** Not an official government system, not affiliated with or endorsed by any
> institution, and not integrated with any official platform. All data is **synthetic** (fake `DEMO-##########` IDs,
> `.test` emails). Do not enter real personal data.

| | |
|---|---|
| Status | DEPLOYED (verified 2026-11-27, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)) |
| Live demo | https://simpeg-lite-demo.space.fast/ |
| Stack | TypeScript · Hono · zod · Vite · Bootstrap 5.3 · Chart.js · jsPDF · write-excel-file |
| Runtime | Spacefast Functions (worker) + static CDN; Node 22 locally |
| Database | Space DB via D1 API (MySQL); SQLite locally; tested on SQLite and MariaDB |
| Tests | 45 tests (42 API + 3 unit), passing on SQLite; API suite also on MariaDB 10.4 ([docs/TEST_REPORT.md](docs/TEST_REPORT.md)) |

## Features
- Sign-in with throttling, 8-hour server-side sessions, three roles (Administrator, Operator Kepegawaian, Pegawai)
- Employee CRUD with validation and soft delete
- Search, filters, sort, pagination (filters kept in the URL)
- Position history with a transactional "set as current" (closes the previous position, moves the employee)
- Education and training history
- Document upload (PDF/JPG/PNG ≤ 2 MB, verified by file signature) and authorised download
- Excel and PDF export of the filtered list, PDF profile sheet
- Dashboard statistics computed from live data
- Master data (units, positions), account management, activity log with changed-field diffs
- Responsive layout (phone drawer + stacked tables), accessible forms and charts

## Demo accounts
Password for all: `Demo12345`
| Role | Email |
|---|---|
| Administrator | `admin@simpeg-demo.test` |
| Operator Kepegawaian | `operator@simpeg-demo.test` |
| Pegawai | `pegawai@simpeg-demo.test` |

## Run locally
Requirements: Node ≥ 22.5 (uses the built-in `node:sqlite`).
```bash
npm install
npm run dev          # API on http://127.0.0.1:8787 (SQLite, auto-migrate + seed) and web on http://localhost:5173
```
Open http://localhost:5173 and use a demo account. Data lives in `.data/simpeg.sqlite` (delete it to reseed).

## Quality gates
```bash
npm run typecheck    # client, server and worker TypeScript configs
npm test             # API tests on in-memory SQLite
TEST_MYSQL_URL=mysql://user:pass@127.0.0.1:3307/simpeg_test npm test   # same tests on MySQL/MariaDB
npm run build        # dist/ (static) + dist/functions/api/[...rest].js (worker)
npm audit
```

## Documentation
| Document | |
|---|---|
| [Product spec](docs/PRODUCT_SPEC.md) | users, features, user stories, acceptance criteria |
| [Architecture](docs/ARCHITECTURE.md) | components, request flow, role matrix |
| [Database design](docs/DATABASE_DESIGN.md) | ER diagram, tables, indexes, integrity rules |
| [API](docs/API_DOCUMENTATION.md) | every endpoint |
| [Design system](docs/DESIGN_SYSTEM.md) | tokens, components, accessibility |
| [User guide (ID)](docs/USER_GUIDE.md) | how to use each screen |
| [Test report](docs/TEST_REPORT.md) | executed checks and results |
| [Security review](docs/SECURITY_REVIEW.md) | controls, findings, accepted risks |
| [Deployment](docs/DEPLOYMENT.md) | Spacefast steps and verification |
| [Attributions](OPEN_SOURCE_ATTRIBUTIONS.md) | third-party packages and licenses |

## Project structure
```
index.html, app/*.html     pages (Vite multi-page app)
src/client/                browser code (pages, layout, exporters, XSS-safe templating)
src/server/                Hono API, auth, migrations, seed, routes
src/shared/                constants and zod schemas used by both sides
src/worker.ts              Spacefast Functions entry
tests/                     Vitest API tests
public/_headers            security headers for static pages
```

## License
No license chosen yet — the author should add a `LICENSE` file before publishing the repository.
Third-party licenses: see [OPEN_SOURCE_ATTRIBUTIONS.md](OPEN_SOURCE_ATTRIBUTIONS.md).
