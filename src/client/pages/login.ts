import '../styles/app.css';
import { api, ApiError } from '../lib/api';
import { $, $$, withLoading } from '../lib/dom';
import { startMotion } from '../lib/motion';
import { startOverflowMenus } from '../lib/overflow';
import { applyOverrides } from '../lib/site-overrides';
import { initTheme } from '../lib/theme';

initTheme();
// Saved banner texts are applied synchronously (before the word-by-word headline motion); the photo follows from IndexedDB.
void applyOverrides();
startMotion();
startOverflowMenus();

const form = $<HTMLFormElement>('#login-form')!;
const alertBox = $('#login-alert')!;
const email = $<HTMLInputElement>('#email')!;
const password = $<HTMLInputElement>('#password')!;

function showAlert(message: string, variant: 'danger' | 'success' | 'info') {
  alertBox.className = `alert alert-${variant}`;
  alertBox.textContent = message;
}

const params = new URLSearchParams(location.search);
if (params.has('logout')) showAlert('Anda telah keluar.', 'success');
else if (params.has('next')) showAlert('Silakan masuk untuk melanjutkan.', 'info');

// Only allow same-site relative redirects after login (no open redirect).
function safeNext(): string {
  const next = params.get('next') ?? '';
  return next.startsWith('/app/') && !next.startsWith('//') ? next : '/app/dashboard.html';
}

// Already signed in? Skip the form.
api('/auth/me', { redirectOn401: false })
  .then(() => location.replace(safeNext()))
  .catch(() => undefined);

$('#toggle-password')!.addEventListener('click', (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  button.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  button.querySelector('i')!.className = `bi bi-${show ? 'eye-slash' : 'eye'}`;
});

for (const button of $$<HTMLButtonElement>('.demo-account')) {
  button.addEventListener('click', () => {
    email.value = button.dataset.email!;
    password.value = 'Demo12345';
    password.focus();
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!email.value || !password.value) {
    showAlert('Email dan kata sandi wajib diisi.', 'danger');
    return;
  }
  await withLoading($<HTMLButtonElement>('#login-submit'), async () => {
    try {
      await api('/auth/login', { method: 'POST', body: { email: email.value, password: password.value } });
      location.href = safeNext();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Gagal masuk.';
      showAlert(message, 'danger');
      password.select();
    }
  });
});
