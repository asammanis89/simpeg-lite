import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, SETUP_TOKEN } from './helpers';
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

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0x25, 0x45, 0x4f, 0x46]);

function uploadForm(bytes: Uint8Array<ArrayBuffer>, name: string, type: string, meta = { doc_type: 'sk', title: 'SK Pengangkatan' }) {
  const form = new FormData();
  form.set('doc_type', meta.doc_type);
  form.set('title', meta.title);
  form.set('file', new File([bytes], name, { type }));
  return form;
}

describe('position history', () => {
  it('setting a new current position closes the previous one and moves the employee (one transaction)', async () => {
    const before = (await (await t.request('/employees/1', { cookie: hr })).json()).data;
    const res = await t.request('/employees/1/positions', {
      method: 'POST',
      cookie: hr,
      json: { position_id: 2, department_id: 3, rank_grade: 'III/c', start_date: '2026-11-01', decree_number: '800/SK-UJI/1/DEMO', set_as_current: true },
    });
    expect(res.status).toBe(201);
    const after = (await (await t.request('/employees/1', { cookie: hr })).json()).data;
    expect(Number(after.position_id)).toBe(2);
    expect(Number(after.department_id)).toBe(3);
    expect(after.rank_grade).toBe('III/c');
    const open = after.position_histories.filter((h: { end_date: string | null }) => !h.end_date);
    expect(open).toHaveLength(1);
    expect(open[0].decree_number).toBe('800/SK-UJI/1/DEMO');
    const previous = after.position_histories.find((h: { decree_number: string; end_date: string | null }) => h.decree_number !== '800/SK-UJI/1/DEMO' && h.end_date === '2026-10-31');
    expect(previous).toBeTruthy();
    expect(before.position_histories.length + 1).toBe(after.position_histories.length);
  });

  it('rejects a current position that starts before the open one, and end < start', async () => {
    const early = await t.request('/employees/1/positions', {
      method: 'POST', cookie: hr,
      json: { position_id: 2, department_id: 3, start_date: '1990-01-01', decree_number: 'X', set_as_current: true },
    });
    expect(early.status).toBe(422);
    const inverted = await t.request('/employees/1/positions', {
      method: 'POST', cookie: hr,
      json: { position_id: 2, department_id: 3, start_date: '2020-01-01', end_date: '2019-01-01', decree_number: 'X' },
    });
    expect((await inverted.json()).errors.end_date).toBeDefined();
  });

  it('updates and deletes a history row, and refuses rows of another employee', async () => {
    const detail = (await (await t.request('/employees/1', { cookie: hr })).json()).data;
    const row = detail.position_histories[0];
    const payload = { position_id: row.position_id, department_id: row.department_id, start_date: '2001-02-03', end_date: null, decree_number: 'EDIT/1', notes: 'koreksi' };
    expect((await t.request(`/employees/1/positions/${row.id}`, { method: 'PUT', cookie: hr, json: payload })).status).toBe(200);
    expect((await t.request(`/employees/2/positions/${row.id}`, { method: 'PUT', cookie: hr, json: payload })).status).toBe(404);
    expect((await t.request(`/employees/1/positions/${row.id}`, { method: 'DELETE', cookie: employee })).status).toBe(403);
    expect((await t.request(`/employees/1/positions/${row.id}`, { method: 'DELETE', cookie: hr })).status).toBe(200);
  });
});

describe('education and training history', () => {
  it('creates, updates and deletes education records with validation', async () => {
    const bad = await t.request('/employees/1/educations', { method: 'POST', cookie: hr, json: { level: 'SD', institution: '', graduation_year: 3000 } });
    expect(bad.status).toBe(422);
    expect((await t.request('/employees/1/educations', { method: 'POST', cookie: hr, json: { level: 'S2', institution: 'Universitas Uji', major: 'Data', graduation_year: 2020 } })).status).toBe(201);
    const list = (await (await t.request('/employees/1', { cookie: hr })).json()).data.education_histories;
    const s2 = list.find((e: { level: string; institution: string }) => e.institution === 'Universitas Uji');
    expect((await t.request(`/employees/1/educations/${s2.id}`, { method: 'PUT', cookie: hr, json: { level: 'S3', institution: 'Universitas Uji', graduation_year: 2024 } })).status).toBe(200);
    expect((await t.request(`/employees/1/educations/${s2.id}`, { method: 'DELETE', cookie: hr })).status).toBe(200);
  });

  it('creates trainings and rejects an end date before the start date', async () => {
    expect((await t.request('/employees/1/trainings', { method: 'POST', cookie: hr, json: { name: 'Uji', organizer: 'Lembaga', start_date: '2026-01-10', end_date: '2026-01-01', hours: 10 } })).status).toBe(422);
    expect((await t.request('/employees/1/trainings', { method: 'POST', cookie: hr, json: { name: 'Uji', organizer: 'Lembaga', start_date: '2026-01-01', end_date: '2026-01-03', hours: 24 } })).status).toBe(201);
  });
});

describe('documents', () => {
  it('uploads a PDF, lets the owner employee download it, and blocks other employees', async () => {
    const me = await (await t.request('/auth/me', { cookie: employee })).json();
    const ownId = me.user.employee_id;
    const up = await t.request(`/employees/${ownId}/documents`, { method: 'POST', cookie: hr, body: uploadForm(PDF, 'sk.pdf', 'application/pdf') });
    expect(up.status).toBe(201);
    const { id } = await up.json();

    const dl = await t.request(`/documents/${id}/download`, { cookie: employee });
    expect(dl.status).toBe(200);
    expect(dl.headers.get('content-type')).toBe('application/pdf');
    expect(dl.headers.get('content-disposition')).toContain('attachment');
    expect(new Uint8Array(await dl.arrayBuffer())).toEqual(PDF);

    const otherUp = await t.request(`/employees/${ownId + 1}/documents`, { method: 'POST', cookie: hr, body: uploadForm(PDF, 'lain.pdf', 'application/pdf') });
    const other = await otherUp.json();
    expect((await t.request(`/documents/${other.id}/download`, { cookie: employee })).status).toBe(403);
  });

  it('rejects disguised files, oversize files and missing files', async () => {
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>') as Uint8Array<ArrayBuffer>;
    const disguised = await t.request('/employees/1/documents', { method: 'POST', cookie: hr, body: uploadForm(html, 'sk.pdf', 'application/pdf') });
    expect(disguised.status).toBe(415);

    const big = new Uint8Array(2 * 1024 * 1024 + 10);
    big.set(PDF);
    const oversize = await t.request('/employees/1/documents', { method: 'POST', cookie: hr, body: uploadForm(big, 'big.pdf', 'application/pdf') });
    expect(oversize.status).toBe(413);

    const form = new FormData();
    form.set('doc_type', 'sk');
    form.set('title', 'Tanpa berkas');
    expect((await t.request('/employees/1/documents', { method: 'POST', cookie: hr, body: form })).status).toBe(422);
  });

  it('sanitises the stored filename and lets only admin/HR delete', async () => {
    const up = await t.request('/employees/1/documents', { method: 'POST', cookie: hr, body: uploadForm(PDF, '../../etc/<x>.exe', 'application/pdf') });
    const { id } = await up.json();
    const row = await t.db.prepare('SELECT original_name FROM documents WHERE id = ?').bind(id).first<{ original_name: string }>();
    expect(row!.original_name).not.toContain('/');
    expect(row!.original_name).not.toContain('<');
    expect(row!.original_name.endsWith('.pdf')).toBe(true);
    expect((await t.request(`/documents/${id}`, { method: 'DELETE', cookie: employee })).status).toBe(403);
    expect((await t.request(`/documents/${id}`, { method: 'DELETE', cookie: hr })).status).toBe(200);
    const files = await t.db.prepare('SELECT COUNT(*) AS n FROM document_files WHERE document_id = ?').bind(id).first<number>('n');
    expect(Number(files)).toBe(0);
  });
});

describe('master data', () => {
  it('lets admin manage departments and refuses deleting a unit in use', async () => {
    expect((await t.request('/departments', { method: 'POST', cookie: hr, json: { code: 'NEW', name: 'Unit Baru' } })).status).toBe(403);
    expect((await t.request('/departments', { method: 'POST', cookie: admin, json: { code: 'new-1', name: 'Unit Baru' } })).status).toBe(201);
    expect((await t.request('/departments', { method: 'POST', cookie: admin, json: { code: 'NEW-1', name: 'Duplikat' } })).status).toBe(409);
    const used = (await (await t.request('/departments', { cookie: admin })).json()).data.find((d: { employee_count: number }) => Number(d.employee_count) > 0);
    expect((await t.request(`/departments/${used.id}`, { method: 'DELETE', cookie: admin })).status).toBe(409);
    const unused = (await (await t.request('/departments', { cookie: admin })).json()).data.find((d: { code: string }) => d.code === 'NEW-1');
    expect((await t.request(`/departments/${unused.id}`, { method: 'DELETE', cookie: admin })).status).toBe(200);
  });

  it('lets admin manage positions', async () => {
    expect((await t.request('/positions', { method: 'POST', cookie: admin, json: { name: 'Jabatan Uji', category: 'fungsional' } })).status).toBe(201);
    expect((await t.request('/positions', { method: 'POST', cookie: admin, json: { name: 'Jabatan Uji', category: 'fungsional' } })).status).toBe(409);
    expect((await t.request('/positions', { method: 'POST', cookie: admin, json: { name: 'X', category: 'raja' } })).status).toBe(422);
  });
});

describe('user management', () => {
  it('creates accounts, enforces employee linking and unique email', async () => {
    const noLink = await t.request('/users', { method: 'POST', cookie: admin, json: { name: 'A', email: 'a@simpeg-demo.test', role: 'employee', password: 'Rahasia123' } });
    expect(noLink.status).toBe(422);
    const linkable = (await (await t.request('/users/linkable-employees', { cookie: admin })).json()).data;
    const ok = await t.request('/users', { method: 'POST', cookie: admin, json: { name: 'A', email: 'a@simpeg-demo.test', role: 'employee', employee_id: linkable[0].id, password: 'Rahasia123' } });
    expect(ok.status).toBe(201);
    const dup = await t.request('/users', { method: 'POST', cookie: admin, json: { name: 'B', email: 'a@simpeg-demo.test', role: 'hr', password: 'Rahasia123' } });
    expect(dup.status).toBe(409);
  });

  it('prevents an admin from demoting, deactivating or deleting themself', async () => {
    const me = (await (await t.request('/auth/me', { cookie: admin })).json()).user;
    const demote = await t.request(`/users/${me.id}`, { method: 'PUT', cookie: admin, json: { name: me.name, email: me.email, role: 'hr', is_active: true } });
    expect(demote.status).toBe(422);
    expect((await t.request(`/users/${me.id}`, { method: 'DELETE', cookie: admin })).status).toBe(422);
  });

  it('deactivating a user ends their sessions immediately', async () => {
    const hrUser = (await (await t.request('/users?role=hr', { cookie: admin })).json()).data[0];
    const res = await t.request(`/users/${hrUser.id}`, { method: 'PUT', cookie: admin, json: { name: hrUser.name, email: hrUser.email, role: 'hr', is_active: false } });
    expect(res.status).toBe(200);
    expect((await t.request('/auth/me', { cookie: hr })).status).toBe(401);
  });

  it('never writes passwords into the activity log', async () => {
    const hrUser = (await (await t.request('/users?role=hr', { cookie: admin })).json()).data[0];
    await t.request(`/users/${hrUser.id}`, { method: 'PUT', cookie: admin, json: { name: hrUser.name, email: hrUser.email, role: 'hr', is_active: true, password: 'PasswordBaru99' } });
    const { results } = await t.db.prepare('SELECT properties FROM activity_logs').all<{ properties: string | null }>();
    expect(results.some((r) => r.properties?.includes('PasswordBaru99'))).toBe(false);
  });
});

describe('setup and demo reset', () => {
  it('hides setup endpoints without the token and resets demo data for admins', async () => {
    t = await createTestApp({ demoMode: true });
    [admin, hr] = await Promise.all([t.login('admin'), t.login('hr')]);
    expect((await t.request('/setup/migrate', { method: 'POST' })).status).toBe(401);
    expect((await t.request('/setup/migrate', { method: 'POST', headers: { authorization: `Bearer ${SETUP_TOKEN}` } })).status).toBe(200);
    expect((await t.request('/setup/seed', { method: 'POST', headers: { authorization: `Bearer ${SETUP_TOKEN}` } })).status).toBe(409);
    expect((await t.request('/setup/demo-reset', { method: 'POST', cookie: hr })).status).toBe(403);
    expect((await t.request('/setup/demo-reset', { method: 'POST', cookie: admin })).status).toBe(200);
    // Old sessions are wiped by the reset.
    expect((await t.request('/auth/me', { cookie: admin })).status).toBe(401);
  });
});

describe('demo mode protections', () => {
  it('refuses demo reset when demo mode is off', async () => {
    expect((await t.request('/setup/demo-reset', { method: 'POST', cookie: admin })).status).toBe(403);
  });

  it('keeps the shared demo accounts usable for every visitor', async () => {
    t = await createTestApp({ demoMode: true });
    const [demoAdmin, demoEmployee] = await Promise.all([t.login('admin'), t.login('employee')]);
    const pw = await t.request('/auth/password', { method: 'POST', cookie: demoEmployee, json: { current_password: 'Demo12345', password: 'BaruSekali123', password_confirmation: 'BaruSekali123' } });
    expect(pw.status).toBe(403);
    const hrUser = (await (await t.request('/users?role=hr', { cookie: demoAdmin })).json()).data[0];
    const deactivate = await t.request(`/users/${hrUser.id}`, { method: 'PUT', cookie: demoAdmin, json: { name: hrUser.name, email: hrUser.email, role: 'hr', is_active: false } });
    expect(deactivate.status).toBe(403);
    expect((await t.request(`/users/${hrUser.id}`, { method: 'DELETE', cookie: demoAdmin })).status).toBe(403);
    // Renaming the display name is still allowed.
    const rename = await t.request(`/users/${hrUser.id}`, { method: 'PUT', cookie: demoAdmin, json: { name: 'Operator Baru', email: hrUser.email, role: 'hr', is_active: true } });
    expect(rename.status).toBe(200);
  });
});
