import type { Db, Dialect } from './types';

/**
 * Versioned schema migrations.
 *
 * Spacefast only migrates schemas for its "Zero" runtime, so a Functions worker owns its tables.
 * Each migration is written once and rendered for MySQL (production on Spacefast) or SQLite
 * (local development + tests) through the small column-type helper below.
 */
interface ColumnTypes {
  pk: string;
  fk: string;
  str: (length: number) => string;
  text: string;
  longText: string;
  date: string;
  dateTime: string;
  int: string;
  bool: string;
  tableSuffix: string;
}

function columnTypes(dialect: Dialect): ColumnTypes {
  if (dialect === 'mysql') {
    return {
      pk: 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY',
      fk: 'INT UNSIGNED',
      str: (length) => `VARCHAR(${length})`,
      text: 'TEXT',
      longText: 'LONGTEXT',
      date: 'DATE',
      dateTime: 'DATETIME',
      int: 'INT',
      bool: 'TINYINT(1)',
      tableSuffix: ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
    };
  }
  return {
    pk: 'INTEGER PRIMARY KEY AUTOINCREMENT',
    fk: 'INTEGER',
    str: () => 'TEXT',
    text: 'TEXT',
    longText: 'TEXT',
    date: 'TEXT',
    dateTime: 'TEXT',
    int: 'INTEGER',
    bool: 'INTEGER',
    tableSuffix: '',
  };
}

export interface Migration {
  version: string;
  statements: (t: ColumnTypes) => string[];
}

export const migrations: Migration[] = [
  {
    version: '2026_11_27_000001_create_master_tables',
    statements: (t) => [
      `CREATE TABLE departments (
        id ${t.pk},
        code ${t.str(20)} NOT NULL,
        name ${t.str(150)} NOT NULL,
        description ${t.text},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_departments_code UNIQUE (code)
      )${t.tableSuffix}`,
      `CREATE TABLE positions (
        id ${t.pk},
        name ${t.str(150)} NOT NULL,
        category ${t.str(20)} NOT NULL,
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_positions_name UNIQUE (name)
      )${t.tableSuffix}`,
    ],
  },
  {
    version: '2026_11_27_000002_create_employees',
    statements: (t) => [
      `CREATE TABLE employees (
        id ${t.pk},
        employee_number ${t.str(20)} NOT NULL,
        full_name ${t.str(150)} NOT NULL,
        gender ${t.str(1)} NOT NULL,
        birth_place ${t.str(100)} NOT NULL,
        birth_date ${t.date} NOT NULL,
        email ${t.str(150)},
        phone ${t.str(20)},
        address ${t.str(255)},
        employment_type ${t.str(10)} NOT NULL,
        rank_grade ${t.str(10)},
        department_id ${t.fk} NOT NULL,
        position_id ${t.fk} NOT NULL,
        status ${t.str(10)} NOT NULL,
        hire_date ${t.date} NOT NULL,
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        deleted_at ${t.dateTime},
        CONSTRAINT uq_employees_number UNIQUE (employee_number),
        CONSTRAINT uq_employees_email UNIQUE (email),
        CONSTRAINT fk_employees_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
        CONSTRAINT fk_employees_position FOREIGN KEY (position_id) REFERENCES positions(id) ON DELETE RESTRICT
      )${t.tableSuffix}`,
      `CREATE INDEX idx_employees_name ON employees (full_name)`,
      `CREATE INDEX idx_employees_filters ON employees (deleted_at, department_id, status, employment_type)`,
    ],
  },
  {
    version: '2026_11_27_000003_create_employee_histories',
    statements: (t) => [
      `CREATE TABLE position_histories (
        id ${t.pk},
        employee_id ${t.fk} NOT NULL,
        position_id ${t.fk} NOT NULL,
        department_id ${t.fk} NOT NULL,
        rank_grade ${t.str(10)},
        start_date ${t.date} NOT NULL,
        end_date ${t.date},
        decree_number ${t.str(100)} NOT NULL,
        notes ${t.str(255)},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_ph_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
        CONSTRAINT fk_ph_position FOREIGN KEY (position_id) REFERENCES positions(id) ON DELETE RESTRICT,
        CONSTRAINT fk_ph_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT
      )${t.tableSuffix}`,
      `CREATE INDEX idx_ph_employee ON position_histories (employee_id, start_date)`,
      `CREATE TABLE education_histories (
        id ${t.pk},
        employee_id ${t.fk} NOT NULL,
        level ${t.str(10)} NOT NULL,
        institution ${t.str(150)} NOT NULL,
        major ${t.str(150)},
        graduation_year ${t.int} NOT NULL,
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_eh_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
      )${t.tableSuffix}`,
      `CREATE INDEX idx_eh_employee ON education_histories (employee_id)`,
      `CREATE TABLE trainings (
        id ${t.pk},
        employee_id ${t.fk} NOT NULL,
        name ${t.str(200)} NOT NULL,
        organizer ${t.str(150)} NOT NULL,
        start_date ${t.date} NOT NULL,
        end_date ${t.date} NOT NULL,
        hours ${t.int} NOT NULL,
        certificate_number ${t.str(100)},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_tr_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
      )${t.tableSuffix}`,
      `CREATE INDEX idx_tr_employee ON trainings (employee_id)`,
    ],
  },
  {
    version: '2026_11_27_000004_create_users_and_sessions',
    statements: (t) => [
      `CREATE TABLE users (
        id ${t.pk},
        name ${t.str(150)} NOT NULL,
        email ${t.str(150)} NOT NULL,
        password_hash ${t.str(255)} NOT NULL,
        role ${t.str(20)} NOT NULL,
        employee_id ${t.fk},
        is_active ${t.bool} NOT NULL DEFAULT 1,
        last_login_at ${t.dateTime},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_users_email UNIQUE (email),
        CONSTRAINT uq_users_employee UNIQUE (employee_id),
        CONSTRAINT fk_users_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE TABLE sessions (
        id ${t.str(64)} NOT NULL PRIMARY KEY,
        user_id ${t.fk} NOT NULL,
        expires_at ${t.dateTime} NOT NULL,
        ip_address ${t.str(45)},
        user_agent ${t.str(255)},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )${t.tableSuffix}`,
      `CREATE INDEX idx_sessions_user ON sessions (user_id)`,
      `CREATE TABLE login_attempts (
        id ${t.pk},
        throttle_key ${t.str(191)} NOT NULL,
        attempted_at ${t.dateTime} NOT NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_login_attempts_key ON login_attempts (throttle_key, attempted_at)`,
    ],
  },
  {
    version: '2026_11_27_000005_create_documents',
    statements: (t) => [
      `CREATE TABLE documents (
        id ${t.pk},
        employee_id ${t.fk} NOT NULL,
        doc_type ${t.str(30)} NOT NULL,
        title ${t.str(150)} NOT NULL,
        original_name ${t.str(255)} NOT NULL,
        mime_type ${t.str(100)} NOT NULL,
        size_bytes ${t.int} NOT NULL,
        sha256 ${t.str(64)} NOT NULL,
        uploaded_by ${t.fk},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_documents_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
        CONSTRAINT fk_documents_uploader FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_documents_employee ON documents (employee_id)`,
      // File bytes live in their own table so that listing documents never loads file content.
      `CREATE TABLE document_files (
        document_id ${t.fk} NOT NULL PRIMARY KEY,
        content_base64 ${t.longText} NOT NULL,
        CONSTRAINT fk_document_files_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
      )${t.tableSuffix}`,
    ],
  },
  {
    version: '2026_11_27_000006_create_activity_logs',
    statements: (t) => [
      `CREATE TABLE activity_logs (
        id ${t.pk},
        user_id ${t.fk},
        user_name ${t.str(150)},
        action ${t.str(30)} NOT NULL,
        subject_type ${t.str(50)},
        subject_id ${t.fk},
        description ${t.str(255)} NOT NULL,
        properties ${t.text},
        ip_address ${t.str(45)},
        user_agent ${t.str(255)},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_activity_created ON activity_logs (created_at)`,
      `CREATE INDEX idx_activity_subject ON activity_logs (subject_type, subject_id)`,
      `CREATE INDEX idx_activity_user ON activity_logs (user_id)`,
    ],
  },
];

const MIGRATIONS_TABLE = 'schema_migrations';

/** Applies every migration that has not run yet. Returns the versions applied in this call. */
export async function migrate(db: Db, dialect: Dialect): Promise<string[]> {
  const t = columnTypes(dialect);
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (version ${t.str(191)} NOT NULL PRIMARY KEY, applied_at ${t.dateTime} NOT NULL)${t.tableSuffix}`,
    )
    .run();
  const { results } = await db.prepare(`SELECT version FROM ${MIGRATIONS_TABLE}`).all<{ version: string }>();
  const applied = new Set(results.map((row) => row.version));
  const done: string[] = [];
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    for (const sql of migration.statements(t)) {
      await db.prepare(sql).run();
    }
    await db
      .prepare(`INSERT INTO ${MIGRATIONS_TABLE} (version, applied_at) VALUES (?, ?)`)
      .bind(migration.version, nowSql())
      .run();
    done.push(migration.version);
  }
  return done;
}

/** Current UTC time as `YYYY-MM-DD HH:MM:SS`, accepted by both MySQL DATETIME and SQLite TEXT. */
export function nowSql(date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}
