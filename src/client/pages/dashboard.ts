import { ArcElement, BarController, BarElement, CategoryScale, Chart, DoughnutController, Legend, LinearScale, Tooltip } from 'chart.js';
import { EMPLOYEE_STATUS_LABELS, EMPLOYMENT_TYPE_LABELS, GENDER_LABELS } from '../../shared/constants';
import { api } from '../lib/api';
import { $, confirmDialog, emptyState, formatDate, formatDateTime, html, setHtml, showError, toast, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, DoughnutController, ArcElement, Tooltip, Legend);
Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
Chart.defaults.color = '#5b6474';
Chart.defaults.borderColor = '#e5e7eb';

// Ordered sky/ink ramp plus two distinct hues; colour is never the only carrier (legend + hidden data table).
const PALETTE = ['#0c4a6e', '#0284c7', '#7dd3fc', '#15803d', '#a16207', '#0b0f19', '#9ca3af', '#b91c1c'];

const { user } = await mountApp('dashboard');
const body = $('#dashboard-body')!;

type Bucket = { label: string; total: number };

function statCard(icon: string, tone: string, value: number | string, label: string) {
  void icon;
  void tone;
  return html`<div class="col-6 col-xl-3"><div class="card stat-card h-100"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div></div>`;
}

/** Accessible chart: canvas for sighted users + a visually hidden data table for screen readers. */
function chartCard(id: string, title: string, rows: Bucket[], col = 'col-lg-6') {
  return html`<div class="${col}"><div class="card h-100"><div class="card-header">${title}</div><div class="card-body">
    ${rows.some((r) => r.total > 0)
      ? html`<div class="chart-box"><canvas id="${id}" role="img" aria-label="${title}"></canvas></div>
        <table class="visually-hidden"><caption>${title}</caption><tbody>${rows.map((r) => html`<tr><th>${r.label}</th><td>${r.total}</td></tr>`)}</tbody></table>`
      : emptyState('bar-chart', 'Belum ada data')}
  </div></div></div>`;
}

function drawBar(id: string, rows: Bucket[], horizontal = false) {
  const canvas = document.getElementById(id) as HTMLCanvasElement | null;
  if (!canvas) return;
  new Chart(canvas, {
    type: 'bar',
    data: { labels: rows.map((r) => r.label), datasets: [{ label: 'Pegawai', data: rows.map((r) => r.total), backgroundColor: '#0c4a6e', borderRadius: 0, maxBarThickness: 36 }] },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { grid: { display: !horizontal }, ticks: { precision: 0 } }, y: { grid: { display: horizontal }, ticks: { precision: 0 } } },
    },
  });
}

function drawDoughnut(id: string, rows: Bucket[]) {
  const canvas = document.getElementById(id) as HTMLCanvasElement | null;
  if (!canvas) return;
  new Chart(canvas, {
    type: 'doughnut',
    data: { labels: rows.map((r) => r.label), datasets: [{ data: rows.map((r) => r.total), backgroundColor: PALETTE, borderWidth: 2, borderColor: '#fff' }] },
    options: { maintainAspectRatio: false, cutout: '70%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10 } } } },
  });
}

const label = (map: Record<string, string>) => (rows: Bucket[]) => rows.map((r) => ({ ...r, label: map[r.label] ?? r.label }));

async function renderStaff() {
  const d = await api('/dashboard');
  if (user.role === 'admin') {
    setHtml(
      $('#dashboard-actions'),
      html`<button class="btn btn-outline-secondary btn-sm" id="demo-reset"><i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Pulihkan data demo</button>`,
    );
    $('#demo-reset')!.addEventListener('click', async (e) => {
      const ok = await confirmDialog({
        title: 'Pulihkan data demo?',
        message: 'Semua perubahan, unggahan, dan log akan dihapus lalu data sintetis awal dibuat ulang. Semua pengguna akan keluar.',
        confirmText: 'Pulihkan',
      });
      if (!ok) return;
      await withLoading(e.currentTarget as HTMLButtonElement, async () => {
        try {
          await api('/setup/demo-reset', { method: 'POST' });
          location.href = '/?logout=1';
        } catch (error) {
          showError(error);
        }
      });
    });
  }

  setHtml(
    body,
    html`<div class="row g-3 mb-3">
        ${statCard('people', 'navy', d.totals.total, 'Total pegawai')}
        ${statCard('person-check', 'green', d.totals.active, 'Pegawai aktif')}
        ${statCard('diagram-3', 'saffron', d.totals.departments, 'Unit kerja')}
        ${statCard('hourglass-split', 'red', d.totals.retiring_12_months, 'Pensiun ≤ 12 bulan*')}
      </div>
      <div class="row g-3 mb-3">
        ${chartCard('chart-department', 'Pegawai per unit kerja', d.by_department, 'col-lg-7')}
        ${chartCard('chart-type', 'Jenis kepegawaian', label(EMPLOYMENT_TYPE_LABELS)(d.by_employment_type), 'col-lg-5')}
      </div>
      <div class="row g-3 mb-3">
        ${chartCard('chart-education', 'Pendidikan tertinggi', d.by_education, 'col-lg-4')}
        ${chartCard('chart-gender', 'Jenis kelamin', label(GENDER_LABELS)(d.by_gender), 'col-lg-4')}
        ${chartCard('chart-status', 'Status pegawai', label(EMPLOYEE_STATUS_LABELS)(d.by_status), 'col-lg-4')}
      </div>
      <div class="row g-3">
        <div class="${user.role === 'admin' ? 'col-lg-6' : 'col-12'}"><div class="card h-100">
          <div class="card-header">Perkiraan pensiun 12 bulan ke depan*</div>
          ${d.retiring.length
            ? html`<div class="table-responsive"><table class="table table-hover table-stack">
                <thead><tr><th>Pegawai</th><th>Unit</th><th>Perkiraan pensiun</th></tr></thead>
                <tbody>${d.retiring.map(
                  (r: any) => html`<tr><td data-label="Pegawai"><a href="/app/employee.html?id=${r.id}" class="cell-strong">${r.full_name}</a><div class="mono text-muted">${r.employee_number}</div></td>
                    <td data-label="Unit">${r.department_name}</td><td data-label="Pensiun">${formatDate(r.retirement_date)}</td></tr>`,
                )}</tbody></table></div>`
            : html`<div class="card-body">${emptyState('calendar-check', 'Tidak ada pegawai yang pensiun dalam 12 bulan.')}</div>`}
          <div class="card-footer small text-muted">*Simulasi: batas usia pensiun ${d.simulated_retirement_age} tahun untuk PNS/PPPK, bukan ketentuan resmi.</div>
        </div></div>
        ${user.role === 'admin'
          ? html`<div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between"><span>Aktivitas terbaru</span><a href="/app/activity.html" class="small">Lihat semua</a></div>
              <ul class="list-group list-group-flush">${d.recent_activity.map(
                (a: any) => html`<li class="list-group-item"><div class="small">${a.description}</div><div class="text-muted" style="font-size:.75rem">${a.user_name ?? 'Sistem'} · ${formatDateTime(a.created_at)}</div></li>`,
              )}</ul></div></div>`
          : ''}
      </div>`,
  );
  // Chart.js measures label widths once; wait for the web font so long unit names are not clipped.
  await document.fonts.ready;
  drawBar('chart-department', d.by_department, true);
  drawDoughnut('chart-type', label(EMPLOYMENT_TYPE_LABELS)(d.by_employment_type));
  drawBar('chart-education', d.by_education);
  drawDoughnut('chart-gender', label(GENDER_LABELS)(d.by_gender));
  drawDoughnut('chart-status', label(EMPLOYEE_STATUS_LABELS)(d.by_status));
}

async function renderEmployee() {
  const { employee: e } = await api('/dashboard');
  $('#dashboard-subtitle')!.textContent = 'Ringkasan data kepegawaian Anda.';
  if (!e) {
    setHtml(body, html`<div class="card">${emptyState('person-x', 'Akun Anda belum ditautkan ke data pegawai.', 'Hubungi administrator.')}</div>`);
    return;
  }
  setHtml(
    body,
    html`<div class="card mb-3"><div class="card-body profile-head">
        <div><div class="text-muted small">Selamat datang,</div><div class="h4 mb-1">${e.full_name}</div>
        <div class="mono text-muted">${e.employee_number}</div></div>
        <a class="btn btn-primary ms-auto" href="/app/employee.html?me=1"><i class="bi bi-person-vcard me-1" aria-hidden="true"></i>Lihat profil lengkap</a>
      </div></div>
      <div class="row g-3">
        ${statCard('briefcase', 'navy', e.position_name, e.department_name)}
        ${statCard('award', 'saffron', e.rank_grade ?? '—', 'Golongan (simulasi)')}
        ${statCard('mortarboard', 'green', `${e.training_count} / ${e.training_hours} jam`, 'Pelatihan / jam pelatihan')}
        ${statCard('folder2-open', 'red', e.document_count, 'Dokumen tersimpan')}
      </div>`,
  );
}

try {
  if (user.role === 'employee') await renderEmployee();
  else await renderStaff();
} catch (error) {
  setHtml(body, html`<div class="card">${emptyState('exclamation-triangle', 'Gagal memuat dasbor.', (error as Error).message)}</div>`);
  toast((error as Error).message, 'danger');
}
