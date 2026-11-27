import { api } from '../lib/api';
import { $, emptyState, formatDateTime, html, loadingRows, options, pagination, setHtml } from '../lib/dom';
import { mountApp } from '../lib/layout';

await mountApp('activity', ['admin']);

const ACTION_LABELS: Record<string, string> = {
  login: 'Masuk', logout: 'Keluar', login_failed: 'Gagal masuk', created: 'Tambah', updated: 'Ubah', deleted: 'Hapus',
  uploaded: 'Unggah', downloaded: 'Unduh', exported: 'Ekspor', password_changed: 'Ganti sandi', demo_reset: 'Reset demo',
};
const ACTION_TONE: Record<string, string> = { deleted: 'berhenti', login_failed: 'berhenti', created: 'aktif', updated: 'cuti', demo_reset: 'berhenti' };

const filters = $<HTMLFormElement>('#filters')!;
const rows = $('#rows')!;
const empty = $('#empty')!;
const pager = $('#pager')!;
setHtml($('#f-action'), options(Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label })), undefined, 'Semua aksi'));
let page = 1;

function changes(properties: string | null) {
  if (!properties) return html``;
  try {
    const parsed = JSON.parse(properties);
    if (!parsed.changes || !Object.keys(parsed.changes).length) return html``;
    return html`<details class="small mt-1"><summary class="text-muted">Perubahan (${Object.keys(parsed.changes).length})</summary>
      <ul class="mb-0 ps-3">${Object.entries(parsed.changes).map(([field, v]: [string, any]) => html`<li><span class="mono">${field}</span>: ${String(v.from ?? '—')} → ${String(v.to ?? '—')}</li>`)}</ul></details>`;
  } catch {
    return html``;
  }
}

async function load() {
  setHtml(rows, loadingRows(5, 6));
  setHtml(empty, html``);
  pager.replaceChildren();
  try {
    const q = Object.fromEntries(new FormData(filters).entries()) as Record<string, string>;
    const result = await api('/activity-logs', { query: { ...q, page } });
    setHtml(
      rows,
      html`${result.data.map(
        (a: any) => html`<tr>
          <td data-label="Waktu" class="small text-nowrap">${formatDateTime(a.created_at)}</td>
          <td data-label="Pengguna">${a.user_name ?? html`<span class="text-muted">Sistem / tamu</span>`}</td>
          <td data-label="Aksi"><span class="badge badge-status badge-${ACTION_TONE[a.action] ?? 'pensiun'}">${ACTION_LABELS[a.action] ?? a.action}</span></td>
          <td data-label="Deskripsi">${a.description}${changes(a.properties)}</td>
          <td data-label="IP" class="mono small">${a.ip_address ?? '—'}</td></tr>`,
      )}`,
    );
    if (!result.data.length) setHtml(empty, emptyState('clock-history', 'Tidak ada aktivitas yang cocok.'));
    pager.append(pagination(result.meta, (p) => { page = p; load(); }));
  } catch (error) {
    setHtml(rows, html``);
    setHtml(empty, emptyState('exclamation-triangle', 'Gagal memuat log.', (error as Error).message));
  }
}

let debounce: number | undefined;
filters.addEventListener('input', () => {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(() => { page = 1; load(); }, 300);
});
filters.addEventListener('submit', (e) => e.preventDefault());
filters.addEventListener('reset', () => setTimeout(() => { page = 1; load(); }, 0));
load();
