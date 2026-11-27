import { EMPLOYEE_STATUS_LABELS, EMPLOYMENT_TYPE_LABELS, GENDER_LABELS, RANK_GRADES } from '../../shared/constants';
import { api } from '../lib/api';
import { $, fillForm, formData, options, setHtml, showFormErrors, withLoading } from '../lib/dom';
import { flashNext, mountApp } from '../lib/layout';

await mountApp('employees', ['admin', 'hr']);
const form = $<HTMLFormElement>('#employee-form')!;
const id = Number(new URLSearchParams(location.search).get('id')) || null;

const opts = await api('/options');
const entries = (map: Record<string, string>) => Object.entries(map).map(([value, label]) => ({ value, label }));
setHtml($('#gender'), options(entries(GENDER_LABELS), undefined, 'Pilih'));
setHtml($('#employment_type'), options(entries(EMPLOYMENT_TYPE_LABELS), undefined, 'Pilih'));
setHtml($('#status'), options(entries(EMPLOYEE_STATUS_LABELS), 'aktif'));
setHtml($('#rank_grade'), options(RANK_GRADES.map((r) => ({ value: r, label: r })), undefined, '— (Non-ASN)'));
setHtml($('#department_id'), options(opts.departments.map((d: any) => ({ value: d.id, label: `${d.name} (${d.code})` })), undefined, 'Pilih unit kerja'));
setHtml($('#position_id'), options(opts.positions.map((p: any) => ({ value: p.id, label: p.name })), undefined, 'Pilih jabatan'));
$<HTMLInputElement>('#birth_date')!.max = new Date().toISOString().slice(0, 10);

if (id) {
  const { data } = await api(`/employees/${id}`);
  fillForm(form, data);
  document.title = `Ubah ${data.full_name} · SIMPEG Lite`;
  $('#form-title')!.textContent = `Ubah Data: ${data.full_name}`;
  $('#crumb')!.textContent = 'Ubah';
  $<HTMLAnchorElement>('#cancel')!.href = `/app/employee.html?id=${id}`;
}

// Rank grade only applies to PNS/PPPK.
const type = $<HTMLSelectElement>('#employment_type')!;
const rank = $<HTMLSelectElement>('#rank_grade')!;
const syncRank = () => {
  rank.disabled = type.value === 'NON_ASN';
  if (rank.disabled) rank.value = '';
};
type.addEventListener('change', syncRank);
syncRank();

let dirty = false;
form.addEventListener('input', () => (dirty = true));
window.addEventListener('beforeunload', (e) => {
  if (dirty) e.preventDefault();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await withLoading($<HTMLButtonElement>('#save'), async () => {
    try {
      const body = { ...formData(form), rank_grade: rank.disabled ? null : rank.value };
      const res = await api(id ? `/employees/${id}` : '/employees', { method: id ? 'PUT' : 'POST', body });
      dirty = false;
      flashNext(res.message);
      location.href = `/app/employee.html?id=${id ?? res.id}`;
    } catch (error) {
      showFormErrors(form, error);
    }
  });
});
