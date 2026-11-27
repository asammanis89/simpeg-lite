import { Hono } from 'hono';
import { EDUCATION_LEVELS, SIMULATED_RETIREMENT_AGE } from '../../shared/constants';
import type { AppEnv } from '../context';

/** Statistics computed live from the database (no hard-coded numbers). */
export const dashboardRoutes = new Hono<AppEnv>();

function shiftYears(date: Date, years: number, months = 0): string {
  const d = new Date(Date.UTC(date.getUTCFullYear() + years, date.getUTCMonth() + months, date.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

dashboardRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');

  if (user.role === 'employee') {
    if (!user.employee_id) return c.json({ role: 'employee', employee: null });
    const employee = await db
      .prepare(
        `SELECT e.id, e.full_name, e.employee_number, e.status, e.rank_grade, e.hire_date, d.name AS department_name, p.name AS position_name,
                (SELECT COUNT(*) FROM trainings t WHERE t.employee_id = e.id) AS training_count,
                (SELECT COALESCE(SUM(t.hours), 0) FROM trainings t WHERE t.employee_id = e.id) AS training_hours,
                (SELECT COUNT(*) FROM documents doc WHERE doc.employee_id = e.id) AS document_count
           FROM employees e JOIN departments d ON d.id = e.department_id JOIN positions p ON p.id = e.position_id
          WHERE e.id = ? AND e.deleted_at IS NULL`,
      )
      .bind(user.employee_id)
      .first();
    return c.json({ role: 'employee', employee });
  }

  const today = new Date();
  // Retirement date = birth date + retirement age, so "retiring within 12 months" ⇔ birth date in this window.
  const bornFrom = shiftYears(today, -SIMULATED_RETIREMENT_AGE);
  const bornTo = shiftYears(today, -SIMULATED_RETIREMENT_AGE, 12);

  const active = 'e.deleted_at IS NULL';
  const [totals, byStatus, byType, byGender, byDepartment, educations, retiring, recent] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN e.status = 'aktif' THEN 1 ELSE 0 END) AS active FROM employees e WHERE ${active}`).first<{ total: number; active: number }>(),
    db.prepare(`SELECT e.status AS label, COUNT(*) AS total FROM employees e WHERE ${active} GROUP BY e.status`).all<{ label: string; total: number }>(),
    db.prepare(`SELECT e.employment_type AS label, COUNT(*) AS total FROM employees e WHERE ${active} GROUP BY e.employment_type`).all<{ label: string; total: number }>(),
    db.prepare(`SELECT e.gender AS label, COUNT(*) AS total FROM employees e WHERE ${active} GROUP BY e.gender`).all<{ label: string; total: number }>(),
    db
      .prepare(
        `SELECT d.code, d.name AS label, COUNT(e.id) AS total
           FROM departments d LEFT JOIN employees e ON e.department_id = d.id AND ${active}
          GROUP BY d.id, d.code, d.name ORDER BY total DESC, d.name`,
      )
      .all<{ code: string; label: string; total: number }>(),
    db.prepare(`SELECT eh.employee_id, eh.level FROM education_histories eh JOIN employees e ON e.id = eh.employee_id WHERE ${active}`).all<{ employee_id: number; level: string }>(),
    db
      .prepare(
        `SELECT e.id, e.full_name, e.employee_number, e.birth_date, d.name AS department_name
           FROM employees e JOIN departments d ON d.id = e.department_id
          WHERE ${active} AND e.status IN ('aktif', 'cuti') AND e.employment_type <> 'NON_ASN' AND e.birth_date > ? AND e.birth_date <= ?
          ORDER BY e.birth_date LIMIT 10`,
      )
      .bind(bornFrom, bornTo)
      .all<{ id: number; full_name: string; employee_number: string; birth_date: string; department_name: string }>(),
    user.role === 'admin'
      ? db.prepare('SELECT id, user_name, action, description, created_at FROM activity_logs ORDER BY id DESC LIMIT 8').all()
      : Promise.resolve({ results: [] }),
  ]);

  // Highest education level per employee (order defined in EDUCATION_LEVELS).
  const highest = new Map<number, number>();
  for (const row of educations.results) {
    const rank = EDUCATION_LEVELS.indexOf(row.level as (typeof EDUCATION_LEVELS)[number]);
    const id = Number(row.employee_id);
    if (rank > (highest.get(id) ?? -1)) highest.set(id, rank);
  }
  const byEducation = EDUCATION_LEVELS.map((level, index) => ({
    label: level,
    total: [...highest.values()].filter((v) => v === index).length,
  }));

  const num = (rows: { label: string; total: number }[]) => rows.map((r) => ({ label: r.label, total: Number(r.total) }));

  return c.json({
    role: user.role,
    totals: {
      total: Number(totals?.total ?? 0),
      active: Number(totals?.active ?? 0),
      departments: byDepartment.results.length,
      retiring_12_months: retiring.results.length,
    },
    by_status: num(byStatus.results),
    by_employment_type: num(byType.results),
    by_gender: num(byGender.results),
    by_department: byDepartment.results.map((r) => ({ code: r.code, label: r.label, total: Number(r.total) })),
    by_education: byEducation,
    retiring: retiring.results.map((r) => ({
      ...r,
      retirement_date: shiftYears(new Date(`${String(r.birth_date).slice(0, 10)}T00:00:00Z`), SIMULATED_RETIREMENT_AGE),
    })),
    simulated_retirement_age: SIMULATED_RETIREMENT_AGE,
    recent_activity: recent.results,
  });
});
