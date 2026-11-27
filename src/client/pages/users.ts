import { Modal } from 'bootstrap';
import { ROLE_LABELS } from '../../shared/constants';
import { api } from '../lib/api';
import { $, clearFormErrors, confirmDialog, emptyState, fillForm, formatDateTime, formData, html, loadingRows, options, pagination, raw, setHtml, showError, showFormErrors, toast, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';

const { user: me } = await mountApp('users', ['admin']);
const rows = $('#rows')!;
const empty = $('#empty')!;
const pager = $('#pager')!;
const filters = $<HTMLFormElement>('#filters')!;
const form = $<HTMLFormElement>('#user-form')!;
const modalEl = $('#user-modal')!;
const modal = new Modal(modalEl);
const roleSelect = $<HTMLSelectElement>('#u-role')!;
const employeeSelect = $<HTMLSelectElement>('#u-employee')!;
let page = 1;
let items: any[] = [];
let editing: any = null;

async function load() {
  setHtml(rows, loadingRows(6, 4));
  setHtml(empty, html``);
  pager.replaceChildren();
  try {
    const q = Object.fromEntries(new FormData(filters).entries()) as Record<string, string>;
    const result = await api('/users', { query: { ...q, page } });
    items = result.data;
    setHtml(
      rows,
      html`${items.map(
        (u) => html`<tr>
          <td data-label="Nama"><span class="cell-strong">${u.name}</span><div class="small text-muted">${u.email}</div></td>
          <td data-label="Peran"><span class="badge badge-role">${ROLE_LABELS[u.role as keyof typeof ROLE_LABELS]}</span></td>
          <td data-label="Pegawai">${u.employee_id ? html`<a href="/app/employee.html?id=${u.employee_id}">${u.employee_name}</a>` : '—'}</td>
          <td data-label="Status">${Number(u.is_active) ? html`<span class="badge badge-status badge-aktif">Aktif</span>` : html`<span class="badge badge-status badge-berhenti">Nonaktif</span>`}</td>
          <td data-label="Login terakhir" class="small">${formatDateTime(u.last_login_at)}</td>
          <td class="text-end actions text-nowrap">
            <button class="btn btn-sm btn-light" data-edit="${u.id}" aria-label="Ubah ${u.name}"><i class="bi bi-pencil"></i></button>
            ${u.id === me.id ? raw('') : html`<button class="btn btn-sm btn-light text-danger" data-delete="${u.id}" aria-label="Hapus ${u.name}"><i class="bi bi-trash"></i></button>`}
          </td></tr>`,
      )}`,
    );
    if (!items.length) setHtml(empty, emptyState('people', 'Tidak ada akun yang cocok.'));
    pager.append(pagination(result.meta, (p) => { page = p; load(); }));
  } catch (error) {
    setHtml(rows, html``);
    setHtml(empty, emptyState('exclamation-triangle', 'Gagal memuat akun.', (error as Error).message));
  }
}

async function syncEmployeeField() {
  const show = roleSelect.value === 'employee';
  $('#employee-field')!.hidden = !show;
  employeeSelect.disabled = !show;
}

async function open(user: any | null) {
  editing = user;
  $('#user-title')!.textContent = user ? `Ubah akun: ${user.name}` : 'Tambah akun';
  clearFormErrors(form);
  form.reset();
  const linkable = (await api('/users/linkable-employees')).data as any[];
  const choices = linkable.map((e) => ({ value: e.id, label: `${e.full_name} (${e.employee_number})` }));
  if (user?.employee_id) choices.unshift({ value: user.employee_id, label: `${user.employee_name} (${user.employee_number})` });
  setHtml(employeeSelect, options(choices, user?.employee_id, 'Pilih pegawai'));
  if (user) fillForm(form, user);
  else roleSelect.value = 'hr';
  $('#pw-required')!.hidden = Boolean(user);
  $('#pw-help')!.textContent = user ? 'Kosongkan jika tidak ingin mengganti kata sandi. Minimal 8 karakter, huruf dan angka.' : 'Minimal 8 karakter, mengandung huruf dan angka.';
  // Admins cannot demote or deactivate themselves (also enforced by the API).
  const self = user?.id === me.id;
  roleSelect.disabled = self;
  $<HTMLInputElement>('#u-active')!.disabled = self;
  await syncEmployeeField();
  modal.show();
}

roleSelect.addEventListener('change', syncEmployeeField);
$('#add')!.addEventListener('click', () => open(null));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await withLoading($<HTMLButtonElement>('#user-submit'), async () => {
    try {
      const body = formData(form);
      if (editing?.id === me.id) Object.assign(body, { role: 'admin', is_active: true });
      const res = await api(editing ? `/users/${editing.id}` : '/users', { method: editing ? 'PUT' : 'POST', body });
      toast(res.message);
      modal.hide();
      await load();
    } catch (error) {
      showFormErrors(form, error);
    }
  });
});

rows.addEventListener('click', async (event) => {
  const target = event.target as HTMLElement;
  const edit = target.closest<HTMLElement>('[data-edit]');
  if (edit) return open(items.find((u) => String(u.id) === edit.dataset.edit));
  const del = target.closest<HTMLButtonElement>('[data-delete]');
  if (!del) return;
  const u = items.find((x) => String(x.id) === del.dataset.delete);
  if (!(await confirmDialog({ title: 'Hapus akun?', message: `Akun ${u.email} akan dihapus. Data pegawai tidak ikut terhapus.` }))) return;
  await withLoading(del, async () => {
    try {
      toast((await api(`/users/${u.id}`, { method: 'DELETE' })).message);
      await load();
    } catch (error) {
      showError(error);
    }
  });
});

let debounce: number | undefined;
filters.addEventListener('input', () => {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(() => { page = 1; load(); }, 300);
});
filters.addEventListener('submit', (e) => e.preventDefault());

load();
