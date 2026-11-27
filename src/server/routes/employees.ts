import { Hono, type Context } from 'hono';
import { PAGE_SIZE } from '../../shared/constants';
import { employeeFilterSchema, employeeSchema, type EmployeeFilter } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv, SessionUser } from '../context';
import { nowSql } from '../db/migrations';
import { HttpError, likeTerm, parseId, readJson, uniqueViolation, validate } from '../http';
import { diff, logActivity } from '../services/activity';

export const employeeRoutes = new Hono<AppEnv>();

const EMPLOYEE_COLUMNS = `e.id, e.employee_number, e.full_name, e.gender, e.birth_place, e.birth_date, e.email, e.phone, e.address,
  e.employment_type, e.rank_grade, e.department_id, e.position_id, e.status, e.hire_date, e.created_at, e.updated_at,
  d.name AS department_name, d.code AS department_code, p.name AS position_name, p.category AS position_category`;

const FROM_EMPLOYEES = `FROM employees e
  JOIN departments d ON d.id = e.department_id
  JOIN positions p ON p.id = e.position_id`;

const SORTS: Record<EmployeeFilter['sort'], string> = {
  name: 'e.full_name ASC, e.id ASC',
  number: 'e.employee_number ASC',
  hire_date: 'e.hire_date DESC, e.id DESC',
  newest: 'e.created_at DESC, e.id DESC',
};

/** Builds the WHERE clause for list + export so both always apply identical filters. */
function buildFilter(filter: EmployeeFilter) {
  const where = ['e.deleted_at IS NULL'];
  const params: unknown[] = [];
  if (filter.q) {
    where.push("(e.full_name LIKE ? ESCAPE '!' OR e.employee_number LIKE ? ESCAPE '!')");
    params.push(likeTerm(filter.q), likeTerm(filter.q));
  }
  if (filter.department_id) {
    where.push('e.department_id = ?');
    params.push(filter.department_id);
  }
  if (filter.employment_type) {
    where.push('e.employment_type = ?');
    params.push(filter.employment_type);
  }
  if (filter.status) {
    where.push('e.status = ?');
    params.push(filter.status);
  }
  if (filter.gender) {
    where.push('e.gender = ?');
    params.push(filter.gender);
  }
  return { sql: `WHERE ${where.join(' AND ')}`, params };
}

/** Employees may only read their own record; admin and HR may read every record. */
export function assertCanView(user: SessionUser, employeeId: number) {
  if (user.role === 'employee' && user.employee_id !== employeeId) {
    throw new HttpError(403, 'Anda hanya dapat melihat data kepegawaian Anda sendiri.');
  }
}

export async function findEmployee(c: Context<AppEnv>, id: number) {
  const { db } = c.get('bindings');
  const employee = await db
    .prepare(`SELECT ${EMPLOYEE_COLUMNS} ${FROM_EMPLOYEES} WHERE e.id = ? AND e.deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>();
  if (!employee) throw new HttpError(404, 'Pegawai tidak ditemukan.');
  return employee;
}

async function assertReferencesExist(c: Context<AppEnv>, departmentId: number, positionId: number) {
  const { db } = c.get('bindings');
  const errors: Record<string, string[]> = {};
  if (!(await db.prepare('SELECT id FROM departments WHERE id = ?').bind(departmentId).first())) {
    errors.department_id = ['Unit kerja tidak ditemukan.'];
  }
  if (!(await db.prepare('SELECT id FROM positions WHERE id = ?').bind(positionId).first())) {
    errors.position_id = ['Jabatan tidak ditemukan.'];
  }
  if (Object.keys(errors).length) throw new HttpError(422, 'Data yang dikirim belum valid.', errors);
}

// Needles match SQLite ("employees.employee_number") and MySQL/MariaDB ("for key 'uq_employees_number'") messages.
const UNIQUE_MESSAGES: Record<string, [string, string]> = {
  employee_number: ['employee_number', 'ID pegawai sudah digunakan.'],
  uq_employees_number: ['employee_number', 'ID pegawai sudah digunakan.'],
  email: ['email', 'Email sudah digunakan pegawai lain.'],
};

employeeRoutes.get('/', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const filter = validate(employeeFilterSchema, c.req.query());
  const where = buildFilter(filter);
  const total = Number(
    (await db.prepare(`SELECT COUNT(*) AS n ${FROM_EMPLOYEES} ${where.sql}`).bind(...where.params).first<number>('n')) ?? 0,
  );
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filter.page, lastPage);
  const { results } = await db
    .prepare(`SELECT ${EMPLOYEE_COLUMNS} ${FROM_EMPLOYEES} ${where.sql} ORDER BY ${SORTS[filter.sort]} LIMIT ? OFFSET ?`)
    .bind(...where.params, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all();
  return c.json({ data: results, meta: { total, page, per_page: PAGE_SIZE, last_page: lastPage } });
});

/** Rows for Excel/PDF export. The browser builds the file; the API applies the same filters as the list. */
employeeRoutes.get('/export', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const filter = validate(employeeFilterSchema, c.req.query());
  const format = c.req.query('format') === 'pdf' ? 'pdf' : 'xlsx';
  const where = buildFilter(filter);
  const limit = 5000;
  const { results } = await db
    .prepare(`SELECT ${EMPLOYEE_COLUMNS} ${FROM_EMPLOYEES} ${where.sql} ORDER BY ${SORTS[filter.sort]} LIMIT ?`)
    .bind(...where.params, limit + 1)
    .all();
  const truncated = results.length > limit;
  await logActivity(c, {
    action: 'exported',
    description: `Ekspor ${Math.min(results.length, limit)} data pegawai (${format.toUpperCase()})`,
    subjectType: 'employee',
    properties: { format, filter },
  });
  return c.json({ data: results.slice(0, limit), truncated, generated_at: new Date().toISOString() });
});

employeeRoutes.post('/', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const input = validate(employeeSchema, await readJson(c));
  await assertReferencesExist(c, input.department_id, input.position_id);
  const now = nowSql();
  try {
    const result = await db
      .prepare(
        `INSERT INTO employees (employee_number, full_name, gender, birth_place, birth_date, email, phone, address,
           employment_type, rank_grade, department_id, position_id, status, hire_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        input.employee_number, input.full_name, input.gender, input.birth_place, input.birth_date, input.email,
        input.phone, input.address, input.employment_type, input.rank_grade, input.department_id, input.position_id,
        input.status, input.hire_date, now, now,
      )
      .run();
    const id = Number(result.meta.last_row_id);
    await logActivity(c, {
      action: 'created',
      description: `Menambah pegawai ${input.full_name} (${input.employee_number})`,
      subjectType: 'employee',
      subjectId: id,
    });
    return c.json({ message: 'Pegawai berhasil ditambahkan.', id }, 201);
  } catch (error) {
    throw uniqueViolation(error, UNIQUE_MESSAGES) ?? error;
  }
});

employeeRoutes.get('/:id', async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  assertCanView(c.get('user'), id);
  const employee = await findEmployee(c, id);
  const [positions, educations, trainings, documents] = await Promise.all([
    db
      .prepare(
        `SELECT ph.*, p.name AS position_name, d.name AS department_name
           FROM position_histories ph
           JOIN positions p ON p.id = ph.position_id
           JOIN departments d ON d.id = ph.department_id
          WHERE ph.employee_id = ? ORDER BY ph.start_date DESC, ph.id DESC`,
      )
      .bind(id)
      .all(),
    db.prepare('SELECT * FROM education_histories WHERE employee_id = ? ORDER BY graduation_year DESC, id DESC').bind(id).all(),
    db.prepare('SELECT * FROM trainings WHERE employee_id = ? ORDER BY start_date DESC, id DESC').bind(id).all(),
    db
      .prepare(
        `SELECT doc.id, doc.doc_type, doc.title, doc.original_name, doc.mime_type, doc.size_bytes, doc.created_at, u.name AS uploaded_by_name
           FROM documents doc LEFT JOIN users u ON u.id = doc.uploaded_by
          WHERE doc.employee_id = ? ORDER BY doc.created_at DESC, doc.id DESC`,
      )
      .bind(id)
      .all(),
  ]);
  return c.json({
    data: {
      ...employee,
      position_histories: positions.results,
      education_histories: educations.results,
      trainings: trainings.results,
      documents: documents.results,
    },
  });
});

employeeRoutes.put('/:id', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const before = await findEmployee(c, id);
  const input = validate(employeeSchema, await readJson(c));
  await assertReferencesExist(c, input.department_id, input.position_id);
  try {
    await db
      .prepare(
        `UPDATE employees SET employee_number = ?, full_name = ?, gender = ?, birth_place = ?, birth_date = ?, email = ?,
           phone = ?, address = ?, employment_type = ?, rank_grade = ?, department_id = ?, position_id = ?, status = ?,
           hire_date = ?, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`,
      )
      .bind(
        input.employee_number, input.full_name, input.gender, input.birth_place, input.birth_date, input.email,
        input.phone, input.address, input.employment_type, input.rank_grade, input.department_id, input.position_id,
        input.status, input.hire_date, nowSql(), id,
      )
      .run();
  } catch (error) {
    throw uniqueViolation(error, UNIQUE_MESSAGES) ?? error;
  }
  const changes = diff(before, input as unknown as Record<string, unknown>);
  await logActivity(c, {
    action: 'updated',
    description: `Mengubah data pegawai ${input.full_name} (${input.employee_number})`,
    subjectType: 'employee',
    subjectId: id,
    properties: { changes },
  });
  return c.json({ message: 'Data pegawai berhasil diperbarui.' });
});

/** Soft delete: the row stays for audit purposes but disappears from every list and statistic. */
employeeRoutes.delete('/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const employee = await findEmployee(c, id);
  const now = nowSql();
  await db.prepare('UPDATE employees SET deleted_at = ?, updated_at = ? WHERE id = ?').bind(now, now, id).run();
  // A deleted employee's login is disabled and signed out.
  await db.prepare('UPDATE users SET is_active = 0, updated_at = ? WHERE employee_id = ?').bind(now, id).run();
  await db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE employee_id = ?)').bind(id).run();
  await logActivity(c, {
    action: 'deleted',
    description: `Menghapus pegawai ${employee.full_name} (${employee.employee_number})`,
    subjectType: 'employee',
    subjectId: id,
  });
  return c.json({ message: 'Pegawai berhasil dihapus.' });
});
