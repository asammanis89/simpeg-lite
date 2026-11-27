import { Hono } from 'hono';
import {
  DOCUMENT_TYPE_LABELS,
  EDUCATION_LEVELS,
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  GENDER_LABELS,
  POSITION_CATEGORY_LABELS,
  RANK_GRADES,
  ROLE_LABELS,
} from '../../shared/constants';
import { departmentSchema, positionSchema } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { HttpError, isForeignKeyViolation, parseId, readJson, uniqueViolation, validate } from '../http';
import { diff, logActivity } from '../services/activity';

/** Master data: work units (unit kerja) and positions (jabatan). Read: admin + HR. Write: admin. */
export const masterRoutes = new Hono<AppEnv>();

/** Everything a form needs in one request: master lists + enum labels. */
masterRoutes.get('/options', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const [departments, positions] = await Promise.all([
    db.prepare('SELECT id, code, name FROM departments ORDER BY name').all(),
    db.prepare('SELECT id, name, category FROM positions ORDER BY name').all(),
  ]);
  return c.json({
    departments: departments.results,
    positions: positions.results,
    labels: {
      gender: GENDER_LABELS,
      employment_type: EMPLOYMENT_TYPE_LABELS,
      status: EMPLOYEE_STATUS_LABELS,
      position_category: POSITION_CATEGORY_LABELS,
      document_type: DOCUMENT_TYPE_LABELS,
      role: ROLE_LABELS,
    },
    rank_grades: RANK_GRADES,
    education_levels: EDUCATION_LEVELS,
  });
});

// ---------- Departments ----------

masterRoutes.get('/departments', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const { results } = await db
    .prepare(
      `SELECT d.id, d.code, d.name, d.description, d.updated_at,
              (SELECT COUNT(*) FROM employees e WHERE e.department_id = d.id AND e.deleted_at IS NULL) AS employee_count
         FROM departments d ORDER BY d.name`,
    )
    .all();
  return c.json({ data: results });
});

const DEPT_UNIQUE = { code: ['code', 'Kode unit sudah digunakan.'] as [string, string] };

masterRoutes.post('/departments', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const input = validate(departmentSchema, await readJson(c));
  const now = nowSql();
  try {
    const r = await db
      .prepare('INSERT INTO departments (code, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .bind(input.code, input.name, input.description, now, now)
      .run();
    await logActivity(c, { action: 'created', description: `Menambah unit kerja ${input.name}`, subjectType: 'department', subjectId: Number(r.meta.last_row_id) });
  } catch (error) {
    throw uniqueViolation(error, DEPT_UNIQUE) ?? error;
  }
  return c.json({ message: 'Unit kerja berhasil ditambahkan.' }, 201);
});

masterRoutes.put('/departments/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const before = await db.prepare('SELECT * FROM departments WHERE id = ?').bind(id).first<Record<string, unknown>>();
  if (!before) throw new HttpError(404, 'Unit kerja tidak ditemukan.');
  const input = validate(departmentSchema, await readJson(c));
  try {
    await db.prepare('UPDATE departments SET code = ?, name = ?, description = ?, updated_at = ? WHERE id = ?').bind(input.code, input.name, input.description, nowSql(), id).run();
  } catch (error) {
    throw uniqueViolation(error, DEPT_UNIQUE) ?? error;
  }
  await logActivity(c, { action: 'updated', description: `Mengubah unit kerja ${input.name}`, subjectType: 'department', subjectId: id, properties: { changes: diff(before, input) } });
  return c.json({ message: 'Unit kerja berhasil diperbarui.' });
});

masterRoutes.delete('/departments/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const dept = await db.prepare('SELECT name FROM departments WHERE id = ?').bind(id).first<{ name: string }>();
  if (!dept) throw new HttpError(404, 'Unit kerja tidak ditemukan.');
  try {
    await db.prepare('DELETE FROM departments WHERE id = ?').bind(id).run();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new HttpError(409, 'Unit kerja masih dipakai pegawai atau riwayat jabatan.');
    throw error;
  }
  await logActivity(c, { action: 'deleted', description: `Menghapus unit kerja ${dept.name}`, subjectType: 'department', subjectId: id });
  return c.json({ message: 'Unit kerja berhasil dihapus.' });
});

// ---------- Positions ----------

masterRoutes.get('/positions', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const { results } = await db
    .prepare(
      `SELECT p.id, p.name, p.category, p.updated_at,
              (SELECT COUNT(*) FROM employees e WHERE e.position_id = p.id AND e.deleted_at IS NULL) AS employee_count
         FROM positions p ORDER BY p.name`,
    )
    .all();
  return c.json({ data: results });
});

const POS_UNIQUE = { name: ['name', 'Nama jabatan sudah ada.'] as [string, string] };

masterRoutes.post('/positions', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const input = validate(positionSchema, await readJson(c));
  const now = nowSql();
  try {
    const r = await db.prepare('INSERT INTO positions (name, category, created_at, updated_at) VALUES (?, ?, ?, ?)').bind(input.name, input.category, now, now).run();
    await logActivity(c, { action: 'created', description: `Menambah jabatan ${input.name}`, subjectType: 'position', subjectId: Number(r.meta.last_row_id) });
  } catch (error) {
    throw uniqueViolation(error, POS_UNIQUE) ?? error;
  }
  return c.json({ message: 'Jabatan berhasil ditambahkan.' }, 201);
});

masterRoutes.put('/positions/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const before = await db.prepare('SELECT * FROM positions WHERE id = ?').bind(id).first<Record<string, unknown>>();
  if (!before) throw new HttpError(404, 'Jabatan tidak ditemukan.');
  const input = validate(positionSchema, await readJson(c));
  try {
    await db.prepare('UPDATE positions SET name = ?, category = ?, updated_at = ? WHERE id = ?').bind(input.name, input.category, nowSql(), id).run();
  } catch (error) {
    throw uniqueViolation(error, POS_UNIQUE) ?? error;
  }
  await logActivity(c, { action: 'updated', description: `Mengubah jabatan ${input.name}`, subjectType: 'position', subjectId: id, properties: { changes: diff(before, input) } });
  return c.json({ message: 'Jabatan berhasil diperbarui.' });
});

masterRoutes.delete('/positions/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const pos = await db.prepare('SELECT name FROM positions WHERE id = ?').bind(id).first<{ name: string }>();
  if (!pos) throw new HttpError(404, 'Jabatan tidak ditemukan.');
  try {
    await db.prepare('DELETE FROM positions WHERE id = ?').bind(id).run();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new HttpError(409, 'Jabatan masih dipakai pegawai atau riwayat jabatan.');
    throw error;
  }
  await logActivity(c, { action: 'deleted', description: `Menghapus jabatan ${pos.name}`, subjectType: 'position', subjectId: id });
  return c.json({ message: 'Jabatan berhasil dihapus.' });
});
