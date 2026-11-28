import { ArcElement, BarController, BarElement, CategoryScale, Chart, DoughnutController, Legend, LinearScale, Tooltip } from 'chart.js';
import { EMPLOYEE_STATUS_LABELS, EMPLOYMENT_TYPE_LABELS, GENDER_LABELS, ROLE_LABELS } from '../../shared/constants';
import { api } from '../lib/api';
import { $, confirmDialog, emptyState, formatDate, formatDateTime, html, raw, setHtml, showError, toast, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { applyOverrides, HERO_DEFAULTS } from '../lib/site-overrides';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, DoughnutController, ArcElement, Tooltip, Legend);
Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";

/** Chart colours follow the theme (CSS variables --chart-text / --chart-grid / --chart-surface). */
function syncChartTheme() {
  const css = getComputedStyle(document.body);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  Chart.defaults.color = v('--chart-text', '#5e6b88');
  Chart.defaults.borderColor = v('--chart-grid', '#e4e9f5');
  for (const chart of Object.values(Chart.instances)) {
    if ((chart.config as { type?: string }).type === 'doughnut') for (const ds of chart.data.datasets) (ds as { borderColor?: string }).borderColor = v('--chart-surface', '#ffffff');
    chart.update();
  }
}
syncChartTheme();
document.addEventListener('themechange', syncChartTheme);

const PALETTE = ['#6366f1', '#22d3ee', '#a855f7', '#f59e0b', '#22c55e', '#ec4899', '#f43f5e', '#94a3b8'];

const { user } = await mountApp('dashboard');
const body = $('#dashboard-body')!;

type Bucket = { label: string; total: number };

function statCard(icon: string, tone: string, value: number | string, label: string, note = '') {
  return html`<div class="col-6 col-xl-3"><div class="stat-card ${tone} h-100">
    <div class="stat-icon"><i class="bi bi-${icon}" aria-hidden="true"></i></div>
    <div class="min-w-0"><div class="stat-value">${value}</div><div class="stat-label">${label}</div>${note ? html`<div class="stat-note">${note}</div>` : ''}</div></div></div>`;
}

/** `editableText` is false for the employee view, whose subtitle shows the employee's own position and NIP. */
function banner(name: string, subtitle: string, editableText = true) {
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
  const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return html`<div class="row g-3 mb-3">
    <div class="col-lg-8"><div class="hero-banner" data-editable-bg="banner">
      <div class="eyebrow">Sistem Informasi Kepegawaian</div>
      <h2 data-editable="hero_title">${HERO_DEFAULTS.hero_title}</h2>
      <p ${editableText ? raw('data-editable="hero_text"') : ''}>${subtitle}</p>
      <div class="chips"><span>Data sintetis</span><span>Riwayat jabatan</span><span>Ekspor Excel &amp; PDF</span></div>
    </div></div>
    <div class="col-lg-4"><div class="greet-card">
      <div><div class="date"><i class="bi bi-calendar3 me-1" aria-hidden="true"></i>${today}</div>
      <div class="hello">${greet}, ${name.split(' ')[0]}</div><div class="small" style="color:#c7d2fe">${ROLE_LABELS[user.role]}</div></div>
      <a class="btn btn-light btn-sm align-self-start mt-3" href="${user.role === 'employee' ? '/app/employee.html?me=1' : '/app/employees.html'}">${user.role === 'employee' ? 'Buka profil saya' : 'Kelola data pegawai'} <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i></a>
    </div></div>
  </div>`;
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
    data: { labels: rows.map((r) => r.label), datasets: [{ label: 'Pegawai', data: rows.map((r) => r.total), backgroundColor: rows.map((_, i) => PALETTE[i % PALETTE.length]), borderRadius: 8, maxBarThickness: 36 }] },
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
    data: { labels: rows.map((r) => r.label), datasets: [{ data: rows.map((r) => r.total), backgroundColor: PALETTE, borderWidth: 3, borderColor: getComputedStyle(document.body).getPropertyValue('--chart-surface').trim() || '#0f1d40' }] },
    options: { maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, padding: 14 } } } },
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
    html`${banner(user.name, HERO_DEFAULTS.hero_text)}
      <div class="row g-3 mb-3">
        ${statCard('people-fill', 'navy', d.totals.total, 'Total pegawai', 'seluruh status')}
        ${statCard('person-check-fill', 'green', d.totals.active, 'Pegawai aktif', d.totals.total ? `${Math.round((d.totals.active / d.totals.total) * 100)}% dari total` : '')}
        ${statCard('diagram-3-fill', 'saffron', d.totals.departments, 'Unit kerja', 'organisasi fiktif')}
        ${statCard('hourglass-split', 'red', d.totals.retiring_12_months, 'Pensiun ≤ 12 bulan*', 'simulasi')}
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
  // Browser-local "Tampilan Situs" overrides; texts are swapped synchronously, before the headline motion runs.
  void applyOverrides(body);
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
    html`${banner(e.full_name, `${e.position_name} · ${e.department_name} · NIP demo ${e.employee_number}`, false)}
      <div class="row g-3">
        ${statCard('briefcase', 'navy', e.position_name, e.department_name)}
        ${statCard('award', 'saffron', e.rank_grade ?? '—', 'Golongan (simulasi)')}
        ${statCard('mortarboard', 'green', `${e.training_count} / ${e.training_hours} jam`, 'Pelatihan / jam pelatihan')}
        ${statCard('folder2-open', 'red', e.document_count, 'Dokumen tersimpan')}
      </div>`,
  );
  void applyOverrides(body);
}

try {
  if (user.role === 'employee') await renderEmployee();
  else await renderStaff();
} catch (error) {
  setHtml(body, html`<div class="card">${emptyState('exclamation-triangle', 'Gagal memuat dasbor.', (error as Error).message)}</div>`);
  toast((error as Error).message, 'danger');
}
