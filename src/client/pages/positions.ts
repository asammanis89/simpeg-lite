import { POSITION_CATEGORY_LABELS } from '../../shared/constants';
import { crudPage } from '../lib/crud-page';
import { html, options } from '../lib/dom';
import { mountApp } from '../lib/layout';

const { user } = await mountApp('positions', ['admin', 'hr']);

interface Position { id: number; name: string; category: keyof typeof POSITION_CATEGORY_LABELS; employee_count: number }

crudPage<Position>({
  endpoint: '/positions',
  noun: 'jabatan',
  canWrite: user.role === 'admin',
  columns: 4,
  deleteName: (p) => p.name,
  row: (p, actions) => html`<tr>
    <td data-label="Jabatan" class="cell-strong">${p.name}</td>
    <td data-label="Kategori"><span class="badge badge-role">${POSITION_CATEGORY_LABELS[p.category] ?? p.category}</span></td>
    <td data-label="Pegawai">${p.employee_count}</td>
    <td class="text-end actions text-nowrap">${actions}</td></tr>`,
  fields: () => html`
    <div class="mb-3"><label class="form-label" for="name">Nama jabatan *</label><input class="form-control" id="name" name="name" required maxlength="150" /></div>
    <div><label class="form-label" for="category">Kategori *</label><select class="form-select" id="category" name="category" required>
      ${options(Object.entries(POSITION_CATEGORY_LABELS).map(([value, label]) => ({ value, label })), undefined, 'Pilih kategori')}</select></div>`,
}).load();
