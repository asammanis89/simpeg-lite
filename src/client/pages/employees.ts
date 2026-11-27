import { EMPLOYEE_STATUS_LABELS, EMPLOYMENT_TYPE_LABELS } from '../../shared/constants';
import { api } from '../lib/api';
import { $, confirmDialog, emptyState, html, loadingRows, options, pagination, raw, setHtml, showError, toast, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';

const { user } = await mountApp('employees', ['admin', 'hr']);
const form = $<HTMLFormElement>('#filters')!;
const rows = $('#rows')!;
const pager = $('#pager')!;
const empty = $('#empty')!;

const opts = await api('/options');
setHtml($('#f-department'), options(opts.departments.map((d: any) => ({ value: d.id, label: d.name })), undefined, 'Semua unit'));
setHtml($('#f-type'), options(Object.entries(EMPLOYMENT_TYPE_LABELS).map(([value, label]) => ({ value, label })), undefined, 'Semua jenis'));
setHtml($('#f-status'), options(Object.entries(EMPLOYEE_STATUS_LABELS).map(([value, label]) => ({ value, label })), undefined, 'Semua status'));

/** Filters live in the URL, so a filtered list can be bookmarked or shared. */
function currentFilters(): Record<string, string> {
  const params = new URLSearchParams(location.search);
  return Object.fromEntries([...params.entries()].filter(([, v]) => v));
}

function applyFiltersToForm() {
  const f = currentFilters();
  for (const el of Array.from(form.elements) as HTMLInputElement[]) if (el.name) el.value = f[el.name] ?? (el.name === 'sort' ? 'name' : '');
}

function pushFilters(next: Record<string, string>) {
  const params = new URLSearchParams(Object.entries(next).filter(([, v]) => v));
  history.replaceState(null, '', `${location.pathname}${params.toString() ? `?${params}` : ''}`);
  load();
}

let requestId = 0;
async function load() {
  const id = ++requestId;
  setHtml(rows, loadingRows(6));
  setHtml(empty, html``);
  pager.replaceChildren();
  try {
    const result = await api('/employees', { query: currentFilters() });
    if (id !== requestId) return; // a newer search started
    if (!result.data.length) {
      setHtml(rows, html``);
      setHtml(empty, emptyState('people', 'Tidak ada pegawai yang cocok.', 'Ubah kata kunci atau filter.'));
      return;
    }
    setHtml(
      rows,
      html`${result.data.map(
        (e: any) => html`<tr>
          <td data-label="Pegawai"><a class="cell-strong" href="/app/employee.html?id=${e.id}">${e.full_name}</a><div class="mono text-muted">${e.employee_number}</div></td>
          <td data-label="Unit">${e.department_name}</td>
          <td data-label="Jabatan">${e.position_name}</td>
          <td data-label="Jenis">${EMPLOYMENT_TYPE_LABELS[e.employment_type as keyof typeof EMPLOYMENT_TYPE_LABELS] ?? e.employment_type}${e.rank_grade ? html`<div class="small text-muted">${e.rank_grade}</div>` : ''}</td>
          <td data-label="Status"><span class="badge badge-status badge-${e.status}">${EMPLOYEE_STATUS_LABELS[e.status as keyof typeof EMPLOYEE_STATUS_LABELS] ?? e.status}</span></td>
          <td class="text-end actions text-nowrap">
            <a class="btn btn-sm btn-light" href="/app/employee.html?id=${e.id}" aria-label="Lihat ${e.full_name}"><i class="bi bi-eye"></i></a>
            <a class="btn btn-sm btn-light" href="/app/employee-form.html?id=${e.id}" aria-label="Ubah ${e.full_name}"><i class="bi bi-pencil"></i></a>
            ${user.role === 'admin' ? html`<button class="btn btn-sm btn-light text-danger" data-delete="${e.id}" data-name="${e.full_name}" aria-label="Hapus ${e.full_name}"><i class="bi bi-trash"></i></button>` : raw('')}
          </td></tr>`,
      )}`,
    );
    pager.append(pagination(result.meta, (page) => pushFilters({ ...currentFilters(), page: String(page) })));
  } catch (error) {
    setHtml(rows, html``);
    setHtml(empty, emptyState('exclamation-triangle', 'Gagal memuat data.', (error as Error).message));
  }
}

let debounce: number | undefined;
form.addEventListener('input', (event) => {
  const target = event.target as HTMLInputElement;
  window.clearTimeout(debounce);
  const apply = () => {
    const data = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    pushFilters({ ...data, page: '' });
  };
  if (target.name === 'q') debounce = window.setTimeout(apply, 350);
  else apply();
});
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', () => setTimeout(() => pushFilters({}), 0));

rows.addEventListener('click', async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-delete]');
  if (!button) return;
  const ok = await confirmDialog({
    title: 'Hapus pegawai?',
    message: `Data ${button.dataset.name} akan disembunyikan dari daftar (soft delete) dan akun terkait dinonaktifkan.`,
  });
  if (!ok) return;
  await withLoading(button, async () => {
    try {
      const res = await api(`/employees/${button.dataset.delete}`, { method: 'DELETE' });
      toast(res.message);
      load();
    } catch (error) {
      showError(error);
    }
  });
});

async function exportAs(format: 'xlsx' | 'pdf', button: HTMLButtonElement) {
  await withLoading(button, async () => {
    try {
      const result = await api('/employees/export', { query: { ...currentFilters(), page: undefined, format } });
      if (!result.data.length) {
        toast('Tidak ada data untuk diekspor.', 'warning');
        return;
      }
      const { exportEmployeesExcel, exportEmployeesPdf } = await import('../lib/exporters');
      if (format === 'xlsx') await exportEmployeesExcel(result.data, result.generated_at);
      else await exportEmployeesPdf(result.data, result.generated_at, describeFilters());
      toast(`${result.data.length} data diekspor${result.truncated ? ' (dibatasi 5.000 baris)' : ''}.`);
    } catch (error) {
      showError(error);
    }
  });
}

function describeFilters(): string {
  const f = currentFilters();
  const parts: string[] = [];
  if (f.q) parts.push(`kata kunci "${f.q}"`);
  if (f.department_id) parts.push(`unit ${opts.departments.find((d: any) => String(d.id) === f.department_id)?.name ?? f.department_id}`);
  if (f.employment_type) parts.push(EMPLOYMENT_TYPE_LABELS[f.employment_type as keyof typeof EMPLOYMENT_TYPE_LABELS] ?? f.employment_type);
  if (f.status) parts.push(`status ${f.status}`);
  return parts.length ? `Filter: ${parts.join(', ')}` : 'Filter: semua pegawai';
}

$('#export-xlsx')!.addEventListener('click', (e) => exportAs('xlsx', e.currentTarget as HTMLButtonElement));
$('#export-pdf')!.addEventListener('click', (e) => exportAs('pdf', e.currentTarget as HTMLButtonElement));

applyFiltersToForm();
load();
