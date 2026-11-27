# SIMPEG Lite — API Documentation

Base path: `/api`. JSON in and out (document upload uses `multipart/form-data`).

**Conventions**
- Auth: session cookie `simpeg_session` (set by `POST /auth/login`).
- Every `POST/PUT/PATCH/DELETE` must send `X-Requested-With: fetch` (CSRF guard); a foreign `Origin` is rejected.
- Errors: `{ "message": "...", "errors": { "field": ["..."] } }` with status 400/401/403/404/409/413/415/422/429/500.
- Lists: `{ data: [...], meta: { total, page, per_page, last_page } }`.
- Roles: `A` = admin, `H` = hr, `E` = employee.

## Auth
| Method | Path | Roles | Body / query | Notes |
|---|---|---|---|---|
| GET | `/health` | public | — | `{status, app, demo}` |
| POST | `/auth/login` | public | `{email, password}` | 200 `{message, role}`; 422 generic failure; 429 throttled |
| POST | `/auth/logout` | any | — | deletes session |
| GET | `/auth/me` | any | — | `{user: {id, name, email, role, employee_id}}` |
| POST | `/auth/password` | any | `{current_password, password, password_confirmation}` | ends other sessions |

## Dashboard
| GET | `/dashboard` | A H E | — | A/H: totals, `by_department`, `by_employment_type`, `by_gender`, `by_status`, `by_education`, `retiring`, `recent_activity` (A only). E: own summary |
|---|---|---|---|---|

## Employees
| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/employees?q=&department_id=&employment_type=&status=&gender=&sort=&page=` | A H | `sort` ∈ name, number, hire_date, newest; 15 per page |
| GET | `/employees/export?…same filters…&format=xlsx\|pdf` | A H | max 5,000 rows, `{data, truncated, generated_at}`; logged |
| POST | `/employees` | A H | body = employee fields (below) → 201 `{id}` |
| GET | `/employees/:id` | A H, E (own) | includes `position_histories`, `education_histories`, `trainings`, `documents` |
| PUT | `/employees/:id` | A H | full update; audit stores changed fields |
| DELETE | `/employees/:id` | A | soft delete; linked account deactivated |

Employee fields: `employee_number` (`DEMO-` + 10 digits), `full_name`, `gender` (L/P), `birth_place`, `birth_date`
(YYYY-MM-DD), `email?`, `phone?`, `address?`, `employment_type` (PNS/PPPK/NON_ASN), `rank_grade` (II/a…IV/e, required
unless NON_ASN), `department_id`, `position_id`, `status` (aktif/cuti/pensiun/berhenti), `hire_date`.

## Histories (A H)
| Method | Path | Body |
|---|---|---|
| POST / PUT / DELETE | `/employees/:id/positions[/:historyId]` | `position_id, department_id, rank_grade?, start_date, end_date?, decree_number, notes?, set_as_current?` |
| POST / PUT / DELETE | `/employees/:id/educations[/:historyId]` | `level, institution, major?, graduation_year` |
| POST / PUT / DELETE | `/employees/:id/trainings[/:historyId]` | `name, organizer, start_date, end_date, hours, certificate_number?` |

## Documents
| Method | Path | Roles | Notes |
|---|---|---|---|
| POST | `/employees/:id/documents` | A H | multipart: `doc_type` (sk/ijazah/sertifikat/lainnya), `title`, `file` (PDF/JPG/PNG ≤ 2 MB, checked by signature) |
| GET | `/documents/:id/download` | A H, E (own) | `Content-Disposition: attachment`, `nosniff`, `no-store` |
| DELETE | `/documents/:id` | A H | |

## Master data
| Method | Path | Roles |
|---|---|---|
| GET | `/options` | A H — units, positions, enum labels for forms |
| GET | `/departments`, `/positions` | A H |
| POST / PUT / DELETE | `/departments[/:id]` `{code, name, description?}` | A (409 if in use) |
| POST / PUT / DELETE | `/positions[/:id]` `{name, category}` | A (409 if in use) |

## Accounts (A)
| Method | Path | Notes |
|---|---|---|
| GET | `/users?q=&role=&page=` | |
| GET | `/users/linkable-employees` | employees without an account |
| GET | `/users/:id` | |
| POST | `/users` | `{name, email, role, employee_id?, is_active, password}` — employee role requires `employee_id` |
| PUT | `/users/:id` | `password` optional; cannot demote/deactivate self; ends the user's sessions on role/status/password change |
| DELETE | `/users/:id` | cannot delete self |

## Audit log (A)
| GET | `/activity-logs?q=&action=&from=&to=&page=` | 30 per page, newest first |
|---|---|---|

## Setup / operations
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/setup/migrate` | `Authorization: Bearer <SETUP_TOKEN>` | 404 when `SETUP_TOKEN` is unset or < 24 chars |
| POST | `/setup/seed[?force=1]` | same | migrates, then loads synthetic data (409 if data exists without `force=1`) |
| POST | `/setup/demo-reset` | session, A, `DEMO_MODE=true` | wipes and reseeds; everyone is signed out |

## Example
```bash
curl -c jar -X POST https://<space-url>/api/auth/login \
  -H 'Content-Type: application/json' -H 'X-Requested-With: fetch' \
  -d '{"email":"operator@simpeg-demo.test","password":"Demo12345"}'
curl -b jar 'https://<space-url>/api/employees?status=aktif&page=2'
```
