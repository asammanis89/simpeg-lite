import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, validEmployee } from './helpers';
import { closeTestDatabase } from './helpers';

afterAll(closeTestDatabase);

let t: Awaited<ReturnType<typeof createTestApp>>;
let admin: string;
let hr: string;
let employee: string;

beforeEach(async () => {
  t = await createTestApp();
  [admin, hr, employee] = await Promise.all([t.login('admin'), t.login('hr'), t.login('employee')]);
});

describe('employee list, search and filters', () => {
  it('paginates active employees for HR', async () => {
    const res = await t.request('/employees', { cookie: hr });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.meta.total).toBe(25);
    expect(body.data).toHaveLength(15);
    const page2 = await (await t.request('/employees?page=2', { cookie: hr })).json();
    expect(page2.data).toHaveLength(10);
  });

  it('searches by name or employee number, treating % and _ literally', async () => {
    const first = (await (await t.request('/employees', { cookie: hr })).json()).data[0];
    const byName = await (await t.request(`/employees?q=${encodeURIComponent(first.full_name)}`, { cookie: hr })).json();
    expect(byName.data.some((e: { id: number }) => e.id === first.id)).toBe(true);
    const byNumber = await (await t.request(`/employees?q=${first.employee_number}`, { cookie: hr })).json();
    expect(byNumber.meta.total).toBe(1);
    const wildcard = await (await t.request('/employees?q=%25', { cookie: hr })).json();
    expect(wildcard.meta.total).toBe(0);
  });

  it('filters by department and employment type', async () => {
    const all = (await (await t.request('/employees?department_id=1', { cookie: hr })).json()).data;
    expect(all.every((e: { department_id: number }) => Number(e.department_id) === 1)).toBe(true);
    const nonAsn = (await (await t.request('/employees?employment_type=NON_ASN', { cookie: hr })).json()).data;
    expect(nonAsn.every((e: { employment_type: string }) => e.employment_type === 'NON_ASN')).toBe(true);
  });

  it('ignores invalid filter values instead of failing', async () => {
    const res = await t.request('/employees?status=hacked&page=-4&sort=DROP', { cookie: hr });
    expect(res.status).toBe(200);
  });
});

describe('employee CRUD', () => {
  it('creates, reads, updates and soft-deletes an employee', async () => {
    const created = await t.request('/employees', { method: 'POST', cookie: hr, json: validEmployee() });
    expect(created.status).toBe(201);
    const { id } = await created.json();

    const show = await (await t.request(`/employees/${id}`, { cookie: hr })).json();
    expect(show.data.full_name).toBe('Pegawai Uji Coba');
    expect(show.data.department_name).toBeTruthy();

    const updated = await t.request(`/employees/${id}`, { method: 'PUT', cookie: hr, json: validEmployee({ full_name: 'Nama Baru', status: 'cuti' }) });
    expect(updated.status).toBe(200);
    expect((await (await t.request(`/employees/${id}`, { cookie: hr })).json()).data.status).toBe('cuti');

    // HR may not delete; admin may.
    expect((await t.request(`/employees/${id}`, { method: 'DELETE', cookie: hr })).status).toBe(403);
    expect((await t.request(`/employees/${id}`, { method: 'DELETE', cookie: admin })).status).toBe(200);
    expect((await t.request(`/employees/${id}`, { cookie: admin })).status).toBe(404);
    const row = await t.db.prepare('SELECT deleted_at FROM employees WHERE id = ?').bind(id).first<{ deleted_at: string }>();
    expect(row!.deleted_at).toBeTruthy(); // soft delete keeps the row for audit
  });

  it('validates required fields, formats and business rules', async () => {
    const res = await t.request('/employees', {
      method: 'POST',
      cookie: hr,
      json: validEmployee({ employee_number: '199001012015031001', full_name: '', birth_date: '2030-02-30', email: 'x', rank_grade: null }),
    });
    expect(res.status).toBe(422);
    const { errors } = await res.json();
    expect(Object.keys(errors)).toEqual(expect.arrayContaining(['employee_number', 'full_name', 'birth_date', 'email']));

    const noRank = await t.request('/employees', { method: 'POST', cookie: hr, json: validEmployee({ rank_grade: null }) });
    expect((await noRank.json()).errors.rank_grade).toBeDefined();

    const hiredBeforeBirth = await t.request('/employees', { method: 'POST', cookie: hr, json: validEmployee({ hire_date: '1980-01-01' }) });
    expect((await hiredBeforeBirth.json()).errors.hire_date).toBeDefined();
  });

  it('rejects unknown departments/positions and duplicate numbers or emails', async () => {
    const badRef = await t.request('/employees', { method: 'POST', cookie: hr, json: validEmployee({ department_id: 999 }) });
    expect(badRef.status).toBe(422);

    await t.request('/employees', { method: 'POST', cookie: hr, json: validEmployee() });
    const dupNumber = await t.request('/employees', { method: 'POST', cookie: hr, json: validEmployee({ email: 'lain@pegawai-demo.test' }) });
    expect(dupNumber.status).toBe(409);
    expect((await dupNumber.json()).errors.employee_number).toBeDefined();
    const dupEmail = await t.request('/employees', { method: 'POST', cookie: hr, json: validEmployee({ employee_number: 'DEMO-9000000002' }) });
    expect(dupEmail.status).toBe(409);
    expect((await dupEmail.json()).errors.email).toBeDefined();
  });

  it('records create/update/delete in the activity log with changed fields only', async () => {
    const { id } = await (await t.request('/employees', { method: 'POST', cookie: hr, json: validEmployee() })).json();
    await t.request(`/employees/${id}`, { method: 'PUT', cookie: hr, json: validEmployee({ phone: '081111111111' }) });
    const log = await t.db
      .prepare("SELECT properties FROM activity_logs WHERE action = 'updated' AND subject_id = ? ORDER BY id DESC")
      .bind(id)
      .first<{ properties: string }>();
    const changes = JSON.parse(log!.properties).changes;
    expect(Object.keys(changes)).toEqual(['phone']);
  });
});

describe('role-based access', () => {
  it('blocks the employee role from lists, writes and exports', async () => {
    expect((await t.request('/employees', { cookie: employee })).status).toBe(403);
    expect((await t.request('/employees/export', { cookie: employee })).status).toBe(403);
    expect((await t.request('/employees', { method: 'POST', cookie: employee, json: validEmployee() })).status).toBe(403);
    expect((await t.request('/users', { cookie: employee })).status).toBe(403);
    expect((await t.request('/activity-logs', { cookie: employee })).status).toBe(403);
    expect((await t.request('/departments', { method: 'POST', cookie: employee, json: { code: 'X1', name: 'X' } })).status).toBe(403);
  });

  it('lets an employee read only their own record', async () => {
    const me = await (await t.request('/auth/me', { cookie: employee })).json();
    const own = await t.request(`/employees/${me.user.employee_id}`, { cookie: employee });
    expect(own.status).toBe(200);
    const otherId = Number(me.user.employee_id) + 1;
    expect((await t.request(`/employees/${otherId}`, { cookie: employee })).status).toBe(403);
  });

  it('keeps user management and the audit log admin-only', async () => {
    expect((await t.request('/users', { cookie: hr })).status).toBe(403);
    expect((await t.request('/activity-logs', { cookie: hr })).status).toBe(403);
    expect((await t.request('/users', { cookie: admin })).status).toBe(200);
    expect((await t.request('/activity-logs', { cookie: admin })).status).toBe(200);
  });
});

describe('export', () => {
  it('returns all filtered rows and logs the export', async () => {
    const res = await t.request('/employees/export?format=xlsx&employment_type=PNS', { cookie: hr });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.data.every((e: { employment_type: string }) => e.employment_type === 'PNS')).toBe(true);
    const log = await t.db.prepare("SELECT description FROM activity_logs WHERE action = 'exported'").first<{ description: string }>();
    expect(log!.description).toContain('XLSX');
  });
});

describe('dashboard', () => {
  it('computes statistics from the database', async () => {
    const body = await (await t.request('/dashboard', { cookie: admin })).json();
    expect(body.totals.total).toBe(25);
    const deptSum = body.by_department.reduce((s: number, d: { total: number }) => s + d.total, 0);
    expect(deptSum).toBe(25);
    expect(body.recent_activity.length).toBeGreaterThan(0);
  });

  it('shows HR no audit entries and the employee only their own summary', async () => {
    expect((await (await t.request('/dashboard', { cookie: hr })).json()).recent_activity).toEqual([]);
    const own = await (await t.request('/dashboard', { cookie: employee })).json();
    expect(own.role).toBe('employee');
    expect(own.employee.full_name).toBeTruthy();
    expect(own.totals).toBeUndefined();
  });
});
