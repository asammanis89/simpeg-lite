import { Hono, type Context } from 'hono';
import { educationSchema, positionHistorySchema, trainingSchema } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { atomic } from '../db/transaction';
import { HttpError, parseId, readJson, validate } from '../http';
import { logActivity } from '../services/activity';
import { findEmployee } from './employees';

/** Nested records of an employee: position history, education history and trainings (admin + HR only). */
export const historyRoutes = new Hono<AppEnv>();
// Scoped to the nested paths: this router is mounted on /employees next to employeeRoutes,
// so a '*' middleware here would also block employees from reading their own profile.
for (const path of ['/:employeeId/positions', '/:employeeId/positions/*', '/:employeeId/educations', '/:employeeId/educations/*', '/:employeeId/trainings', '/:employeeId/trainings/*']) {
  historyRoutes.use(path, requireRole('admin', 'hr'));
}

function dayBefore(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function findChild(c: Context<AppEnv>, table: string, employeeId: number, id: number) {
  const { db } = c.get('bindings');
  const row = await db.prepare(`SELECT * FROM ${table} WHERE id = ? AND employee_id = ?`).bind(id, employeeId).first<Record<string, unknown>>();
  if (!row) throw new HttpError(404, 'Data riwayat tidak ditemukan.');
  return row;
}

async function assertMasterRefs(c: Context<AppEnv>, departmentId: number, positionId: number) {
  const { db } = c.get('bindings');
  const errors: Record<string, string[]> = {};
  if (!(await db.prepare('SELECT id FROM departments WHERE id = ?').bind(departmentId).first())) errors.department_id = ['Unit kerja tidak ditemukan.'];
  if (!(await db.prepare('SELECT id FROM positions WHERE id = ?').bind(positionId).first())) errors.position_id = ['Jabatan tidak ditemukan.'];
  if (Object.keys(errors).length) throw new HttpError(422, 'Data yang dikirim belum valid.', errors);
}

// ---------- Position history (riwayat jabatan) ----------

historyRoutes.post('/:employeeId/positions', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const employee = await findEmployee(c, employeeId);
  const input = validate(positionHistorySchema, await readJson(c));
  await assertMasterRefs(c, input.department_id, input.position_id);
  const now = nowSql();

  const insert = db
    .prepare(
      `INSERT INTO position_histories (employee_id, position_id, department_id, rank_grade, start_date, end_date, decree_number, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(employeeId, input.position_id, input.department_id, input.rank_grade, input.start_date, input.end_date, input.decree_number, input.notes, now, now);

  if (input.set_as_current) {
    const latestOpen = await db
      .prepare('SELECT MAX(start_date) AS d FROM position_histories WHERE employee_id = ? AND end_date IS NULL')
      .bind(employeeId)
      .first<string | null>('d');
    if (latestOpen && String(latestOpen).slice(0, 10) >= input.start_date) {
      throw new HttpError(422, 'Tanggal mulai harus setelah jabatan aktif sebelumnya.', {
        start_date: ['Tanggal mulai harus setelah jabatan aktif sebelumnya.'],
      });
    }
    // One transaction: close the open record(s), insert the new one, move the employee.
    await atomic(db, [
      db
        .prepare('UPDATE position_histories SET end_date = ?, updated_at = ? WHERE employee_id = ? AND end_date IS NULL')
        .bind(dayBefore(input.start_date), now, employeeId),
      insert,
      db
        .prepare('UPDATE employees SET department_id = ?, position_id = ?, rank_grade = COALESCE(?, rank_grade), updated_at = ? WHERE id = ?')
        .bind(input.department_id, input.position_id, input.rank_grade, now, employeeId),
    ]);
  } else {
    await insert.run();
  }

  await logActivity(c, {
    action: 'created',
    description: `Menambah riwayat jabatan ${employee.full_name} (SK ${input.decree_number})${input.set_as_current ? ' sebagai jabatan saat ini' : ''}`,
    subjectType: 'employee',
    subjectId: employeeId,
  });
  return c.json({ message: 'Riwayat jabatan berhasil ditambahkan.' }, 201);
});

historyRoutes.put('/:employeeId/positions/:id', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const id = parseId(c.req.param('id'));
  const employee = await findEmployee(c, employeeId);
  await findChild(c, 'position_histories', employeeId, id);
  const input = validate(positionHistorySchema, await readJson(c));
  await assertMasterRefs(c, input.department_id, input.position_id);
  await db
    .prepare(
      `UPDATE position_histories SET position_id = ?, department_id = ?, rank_grade = ?, start_date = ?, end_date = ?, decree_number = ?, notes = ?, updated_at = ?
       WHERE id = ? AND employee_id = ?`,
    )
    .bind(input.position_id, input.department_id, input.rank_grade, input.start_date, input.end_date, input.decree_number, input.notes, nowSql(), id, employeeId)
    .run();
  await logActivity(c, { action: 'updated', description: `Mengubah riwayat jabatan ${employee.full_name}`, subjectType: 'employee', subjectId: employeeId, properties: { position_history_id: id } });
  return c.json({ message: 'Riwayat jabatan berhasil diperbarui.' });
});

historyRoutes.delete('/:employeeId/positions/:id', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const id = parseId(c.req.param('id'));
  const employee = await findEmployee(c, employeeId);
  await findChild(c, 'position_histories', employeeId, id);
  await db.prepare('DELETE FROM position_histories WHERE id = ? AND employee_id = ?').bind(id, employeeId).run();
  await logActivity(c, { action: 'deleted', description: `Menghapus riwayat jabatan ${employee.full_name}`, subjectType: 'employee', subjectId: employeeId, properties: { position_history_id: id } });
  return c.json({ message: 'Riwayat jabatan berhasil dihapus.' });
});

// ---------- Education history (riwayat pendidikan) ----------

historyRoutes.post('/:employeeId/educations', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const employee = await findEmployee(c, employeeId);
  const input = validate(educationSchema, await readJson(c));
  const now = nowSql();
  await db
    .prepare('INSERT INTO education_histories (employee_id, level, institution, major, graduation_year, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(employeeId, input.level, input.institution, input.major, input.graduation_year, now, now)
    .run();
  await logActivity(c, { action: 'created', description: `Menambah riwayat pendidikan ${employee.full_name} (${input.level})`, subjectType: 'employee', subjectId: employeeId });
  return c.json({ message: 'Riwayat pendidikan berhasil ditambahkan.' }, 201);
});

historyRoutes.put('/:employeeId/educations/:id', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const id = parseId(c.req.param('id'));
  const employee = await findEmployee(c, employeeId);
  await findChild(c, 'education_histories', employeeId, id);
  const input = validate(educationSchema, await readJson(c));
  await db
    .prepare('UPDATE education_histories SET level = ?, institution = ?, major = ?, graduation_year = ?, updated_at = ? WHERE id = ? AND employee_id = ?')
    .bind(input.level, input.institution, input.major, input.graduation_year, nowSql(), id, employeeId)
    .run();
  await logActivity(c, { action: 'updated', description: `Mengubah riwayat pendidikan ${employee.full_name}`, subjectType: 'employee', subjectId: employeeId });
  return c.json({ message: 'Riwayat pendidikan berhasil diperbarui.' });
});

historyRoutes.delete('/:employeeId/educations/:id', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const id = parseId(c.req.param('id'));
  const employee = await findEmployee(c, employeeId);
  await findChild(c, 'education_histories', employeeId, id);
  await db.prepare('DELETE FROM education_histories WHERE id = ? AND employee_id = ?').bind(id, employeeId).run();
  await logActivity(c, { action: 'deleted', description: `Menghapus riwayat pendidikan ${employee.full_name}`, subjectType: 'employee', subjectId: employeeId });
  return c.json({ message: 'Riwayat pendidikan berhasil dihapus.' });
});

// ---------- Trainings (riwayat pelatihan) ----------

historyRoutes.post('/:employeeId/trainings', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const employee = await findEmployee(c, employeeId);
  const input = validate(trainingSchema, await readJson(c));
  const now = nowSql();
  await db
    .prepare('INSERT INTO trainings (employee_id, name, organizer, start_date, end_date, hours, certificate_number, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(employeeId, input.name, input.organizer, input.start_date, input.end_date, input.hours, input.certificate_number, now, now)
    .run();
  await logActivity(c, { action: 'created', description: `Menambah pelatihan ${employee.full_name}: ${input.name}`, subjectType: 'employee', subjectId: employeeId });
  return c.json({ message: 'Pelatihan berhasil ditambahkan.' }, 201);
});

historyRoutes.put('/:employeeId/trainings/:id', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const id = parseId(c.req.param('id'));
  const employee = await findEmployee(c, employeeId);
  await findChild(c, 'trainings', employeeId, id);
  const input = validate(trainingSchema, await readJson(c));
  await db
    .prepare('UPDATE trainings SET name = ?, organizer = ?, start_date = ?, end_date = ?, hours = ?, certificate_number = ?, updated_at = ? WHERE id = ? AND employee_id = ?')
    .bind(input.name, input.organizer, input.start_date, input.end_date, input.hours, input.certificate_number, nowSql(), id, employeeId)
    .run();
  await logActivity(c, { action: 'updated', description: `Mengubah pelatihan ${employee.full_name}: ${input.name}`, subjectType: 'employee', subjectId: employeeId });
  return c.json({ message: 'Pelatihan berhasil diperbarui.' });
});

historyRoutes.delete('/:employeeId/trainings/:id', async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const id = parseId(c.req.param('id'));
  const employee = await findEmployee(c, employeeId);
  await findChild(c, 'trainings', employeeId, id);
  await db.prepare('DELETE FROM trainings WHERE id = ? AND employee_id = ?').bind(id, employeeId).run();
  await logActivity(c, { action: 'deleted', description: `Menghapus pelatihan ${employee.full_name}`, subjectType: 'employee', subjectId: employeeId });
  return c.json({ message: 'Pelatihan berhasil dihapus.' });
});
