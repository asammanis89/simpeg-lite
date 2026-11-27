# SIMPEG Lite — Database Design

Schema source of truth: `src/server/db/migrations.ts` (versioned, applied by `migrate()`; history in `schema_migrations`).
DDL is rendered for **MySQL** (InnoDB, utf8mb4) or **SQLite** (local/tests). Timestamps are stored in UTC as `YYYY-MM-DD HH:MM:SS`.

## ER diagram
```mermaid
erDiagram
  departments ||--o{ employees : "has"
  positions   ||--o{ employees : "holds"
  employees   ||--o{ position_histories : "career"
  departments ||--o{ position_histories : ""
  positions   ||--o{ position_histories : ""
  employees   ||--o{ education_histories : ""
  employees   ||--o{ trainings : ""
  employees   ||--o{ documents : ""
  documents   ||--|| document_files : "content"
  employees   |o--o| users : "linked account"
  users       ||--o{ sessions : ""
  users       |o--o{ activity_logs : "actor"
  users       |o--o{ documents : "uploaded_by"
```

## Tables
| Table | Purpose | Key columns / constraints |
|---|---|---|
| `departments` | Work units (unit kerja) | `code` UNIQUE |
| `positions` | Positions (jabatan) | `name` UNIQUE, `category` ∈ struktural/fungsional/pelaksana |
| `employees` | Employee master | `employee_number` UNIQUE (`DEMO-##########`), `email` UNIQUE (nullable), FK `department_id`, `position_id` (RESTRICT), soft delete `deleted_at` |
| `position_histories` | Career history | FK employee (CASCADE), position/department (RESTRICT); `end_date` NULL = current |
| `education_histories` | Education | FK employee (CASCADE), `level` ∈ SMA..S3 |
| `trainings` | Training records | FK employee (CASCADE), `hours` 1–2000 |
| `documents` | Document metadata | FK employee (CASCADE), uploader (SET NULL), `sha256`, `mime_type`, `size_bytes` |
| `document_files` | File bytes (base64) | PK/FK `document_id` (CASCADE) — separated so lists never load file content |
| `users` | Accounts | `email` UNIQUE, `employee_id` UNIQUE (one account per employee, SET NULL), `role`, `is_active` |
| `sessions` | Server-side sessions | PK = SHA-256 of cookie token, FK user (CASCADE), `expires_at` |
| `login_attempts` | Login throttling | index (`throttle_key`, `attempted_at`) |
| `activity_logs` | Audit trail | FK user (SET NULL) + denormalised `user_name`, `properties` JSON (changed fields), IP, UA |
| `schema_migrations` | Applied migration versions | PK `version` |

## Indexes
| Index | Serves |
|---|---|
| `idx_employees_name (full_name)` | name search / sort |
| `idx_employees_filters (deleted_at, department_id, status, employment_type)` | list filters |
| `idx_ph_employee (employee_id, start_date)` | profile timeline, open-position lookup |
| `idx_eh_employee`, `idx_tr_employee`, `idx_documents_employee` | profile tabs |
| `idx_sessions_user` | sign-out-everywhere on password change |
| `idx_login_attempts_key` | throttling window count |
| `idx_activity_created`, `idx_activity_subject`, `idx_activity_user` | audit log filters |

## Integrity rules enforced in code
- Rank (`rank_grade`) required for PNS/PPPK, empty for Non-ASN.
- `hire_date` > `birth_date`; history `end_date` ≥ `start_date`; a new current position must start after the open one.
- "Set as current" runs three statements in one `batch()` transaction.
- Unit/position deletion refused (409) while referenced (FK RESTRICT).
- Soft-deleted employees are excluded from every list, statistic, profile and document download.

## Synthetic data (`src/server/db/seed.ts`)
Deterministic generator (seed `20261127`): 8 units, 14 positions, 120 employees with random combinations of
common first names, ~200 position histories, ~210 education rows, ~190 trainings, 3 demo accounts.
IDs use the `DEMO-` prefix, emails the reserved `.test` TLD, decree numbers end in `/DEMO`.
