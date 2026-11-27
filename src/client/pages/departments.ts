import { crudPage } from '../lib/crud-page';
import { html } from '../lib/dom';
import { mountApp } from '../lib/layout';

const { user } = await mountApp('departments', ['admin', 'hr']);

interface Department { id: number; code: string; name: string; description: string | null; employee_count: number }

crudPage<Department>({
  endpoint: '/departments',
  noun: 'unit kerja',
  canWrite: user.role === 'admin',
  columns: 5,
  deleteName: (d) => d.name,
  row: (d, actions) => html`<tr>
    <td data-label="Kode"><span class="mono">${d.code}</span></td>
    <td data-label="Nama" class="cell-strong">${d.name}</td>
    <td data-label="Keterangan" class="text-muted small">${d.description ?? '—'}</td>
    <td data-label="Pegawai"><a href="/app/employees.html?department_id=${d.id}">${d.employee_count}</a></td>
    <td class="text-end actions text-nowrap">${actions}</td></tr>`,
  fields: () => html`
    <div class="mb-3"><label class="form-label" for="code">Kode *</label><input class="form-control mono text-uppercase" id="code" name="code" required maxlength="20" pattern="[A-Za-z0-9-]{2,20}" /><div class="form-text">2–20 karakter: huruf, angka, tanda hubung.</div></div>
    <div class="mb-3"><label class="form-label" for="name">Nama unit *</label><input class="form-control" id="name" name="name" required maxlength="150" /></div>
    <div><label class="form-label" for="description">Keterangan</label><textarea class="form-control" id="description" name="description" rows="3" maxlength="1000"></textarea></div>`,
}).load();
