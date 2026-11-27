import { ROLE_LABELS } from '../../shared/constants';
import { api } from '../lib/api';
import { $, clearFormErrors, formData, html, setHtml, showFormErrors, toast, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';

const { user } = await mountApp('account');

setHtml(
  $('#account-info'),
  html`<div><dt>Nama</dt><dd>${user.name}</dd></div>
    <div><dt>Email</dt><dd>${user.email}</dd></div>
    <div><dt>Peran</dt><dd>${ROLE_LABELS[user.role]}</dd></div>
    <div><dt>Data pegawai</dt><dd>${user.employee_id ? html`<a href="/app/employee.html?me=1">Lihat profil</a>` : '—'}</dd></div>`,
);

const form = $<HTMLFormElement>('#password-form')!;
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormErrors(form);
  await withLoading($<HTMLButtonElement>('#password-submit'), async () => {
    try {
      const res = await api('/auth/password', { method: 'POST', body: formData(form) });
      form.reset();
      toast(res.message);
    } catch (error) {
      showFormErrors(form, error);
    }
  });
});
