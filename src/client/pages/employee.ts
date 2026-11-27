import { Modal, Tab } from 'bootstrap';
import {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPE_LABELS,
  EDUCATION_LEVELS,
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  GENDER_LABELS,
  RANK_GRADES,
} from '../../shared/constants';
import { api, ApiError } from '../lib/api';
import {
  $,
  clearFormErrors,
  confirmDialog,
  emptyState,
  fillForm,
  formatBytes,
  formatDate,
  formatDateTime,
  formData,
  html,
  initials,
  options,
  raw,
  setHtml,
  showError,
  showFormErrors,
  toast,
  withLoading,
  yearsSince,
} from '../lib/dom';
import { mountApp } from '../lib/layout';

const { user } = await mountApp(new URLSearchParams(location.search).has('me') ? 'profile' : 'employees');
const params = new URLSearchParams(location.search);
const employeeId = params.has('me') ? user.employee_id : Number(params.get('id'));
const canEdit = user.role === 'admin' || user.role === 'hr';
const profile = $('#profile')!;

if (!employeeId) {
  setHtml(profile, html`<div class="card">${emptyState('person-x', 'Akun Anda belum ditautkan ke data pegawai.', 'Hubungi administrator.')}</div>`);
  throw new Error('no employee');
}

let masters: any = null;
let employee: any = null;
let activeTab = 'tab-profile';

const modalEl = $('#record-modal')!;
const modal = new Modal(modalEl);
const recordForm = $<HTMLFormElement>('#record-form')!;
let submitHandler: (() => Promise<void>) | null = null;

const label = <T extends Record<string, string>>(map: T, key: string) => map[key as keyof T] ?? key;

async function load() {
  try {
    const [detail, opts] = await Promise.all([api(`/employees/${employeeId}`), canEdit && !masters ? api('/options') : Promise.resolve(masters)]);
    employee = detail.data;
    masters = opts;
    render();
  } catch (error) {
    setHtml(profile, html`<div class="card">${emptyState('exclamation-triangle', (error as Error).message)}</div>`);
  }
}

function field(name: string, labelText: string, control: ReturnType<typeof html>, col = 'col-md-6') {
  return html`<div class="${col}"><label class="form-label" for="r-${name}">${labelText}</label>${control}</div>`;
}

function render() {
  const e = employee;
  document.title = `${e.full_name} · SIMPEG Lite`;
  setHtml(
    $('#crumbs'),
    canEdit
      ? html`<ol class="breadcrumb small"><li class="breadcrumb-item"><a href="/app/employees.html">Data Pegawai</a></li><li class="breadcrumb-item active" aria-current="page">${e.full_name}</li></ol>`
      : html``,
  );
  const openHistory = e.position_histories.find((h: any) => !h.end_date);
  setHtml(
    profile,
    html`<div class="card mb-3"><div class="card-body profile-head">
      <span class="avatar avatar-lg" aria-hidden="true">${initials(e.full_name)}</span>
      <div class="me-auto">
        <h1 class="h3 mb-1">${e.full_name}</h1>
        <div class="mono text-muted mb-2">${e.employee_number}</div>
        <span class="badge badge-status badge-${e.status}">${label(EMPLOYEE_STATUS_LABELS, e.status)}</span>
        <span class="badge badge-role ms-1">${label(EMPLOYMENT_TYPE_LABELS, e.employment_type)}</span>
      </div>
      <div class="d-flex flex-wrap gap-2 no-print">
        <button class="btn btn-outline-primary" id="profile-pdf"><i class="bi bi-file-earmark-pdf me-1" aria-hidden="true"></i>Unduh PDF</button>
        ${canEdit ? html`<a class="btn btn-primary" href="/app/employee-form.html?id=${e.id}"><i class="bi bi-pencil me-1" aria-hidden="true"></i>Ubah data</a>` : ''}
      </div>
    </div></div>

    <ul class="nav nav-tabs mb-3" role="tablist">
      ${[
        ['tab-profile', 'Profil'],
        ['tab-positions', `Riwayat Jabatan (${e.position_histories.length})`],
        ['tab-educations', `Pendidikan (${e.education_histories.length})`],
        ['tab-trainings', `Pelatihan (${e.trainings.length})`],
        ['tab-documents', `Dokumen (${e.documents.length})`],
      ].map(
        ([id, text]) => html`<li class="nav-item" role="presentation"><button class="nav-link ${id === activeTab ? 'active' : ''}" id="${id}-btn" data-bs-toggle="tab" data-bs-target="#${id}" type="button" role="tab" aria-controls="${id}" aria-selected="${id === activeTab}">${text}</button></li>`,
      )}
    </ul>

    <div class="tab-content">
      <div class="tab-pane fade ${activeTab === 'tab-profile' ? 'show active' : ''}" id="tab-profile" role="tabpanel" aria-labelledby="tab-profile-btn">
        <div class="card"><div class="card-body"><dl class="dl-grid">
          ${[
            ['Unit kerja', e.department_name],
            ['Jabatan', e.position_name],
            ['Golongan (simulasi)', e.rank_grade ?? '—'],
            ['TMT', `${formatDate(e.hire_date)} (${yearsSince(e.hire_date)} tahun masa kerja)`],
            ['Tempat, tanggal lahir', `${e.birth_place}, ${formatDate(e.birth_date)}`],
            ['Usia', `${yearsSince(e.birth_date)} tahun`],
            ['Jenis kelamin', label(GENDER_LABELS, e.gender)],
            ['Email', e.email ?? '—'],
            ['Telepon', e.phone ?? '—'],
            ['Alamat', e.address ?? '—'],
            ['Terakhir diperbarui', formatDateTime(e.updated_at)],
            ['SK jabatan aktif', openHistory?.decree_number ?? '—'],
          ].map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}
        </dl></div></div>
      </div>

      ${section('tab-positions', 'Riwayat Jabatan', 'position', e.position_histories.length
        ? html`<ul class="timeline">${e.position_histories.map(
            (h: any) => html`<li class="${h.end_date ? '' : 'current'}">
              <div class="d-flex flex-wrap justify-content-between gap-2">
                <div><div class="fw-semibold">${h.position_name}</div><div class="small text-muted">${h.department_name}${h.rank_grade ? ` · ${h.rank_grade}` : ''}</div>
                  <div class="small">${formatDate(h.start_date)} – ${h.end_date ? formatDate(h.end_date) : html`<span class="badge text-bg-warning">Saat ini</span>`}</div>
                  <div class="small text-muted">SK: <span class="mono">${h.decree_number}</span>${h.notes ? ` · ${h.notes}` : ''}</div></div>
                ${actions('position', h.id)}
              </div></li>`,
          )}</ul>`
        : emptyState('briefcase', 'Belum ada riwayat jabatan.'))}

      ${section('tab-educations', 'Riwayat Pendidikan', 'education', e.education_histories.length
        ? table(['Jenjang', 'Institusi', 'Jurusan', 'Lulus'], e.education_histories.map((h: any) => [h.level, h.institution, h.major ?? '—', h.graduation_year, actions('education', h.id)]))
        : emptyState('mortarboard', 'Belum ada riwayat pendidikan.'))}

      ${section('tab-trainings', 'Riwayat Pelatihan', 'training', e.trainings.length
        ? table(['Pelatihan', 'Penyelenggara', 'Tanggal', 'Jam', 'Sertifikat'], e.trainings.map((h: any) => [h.name, h.organizer, `${formatDate(h.start_date)} – ${formatDate(h.end_date)}`, h.hours, h.certificate_number ?? '—', actions('training', h.id)]))
        : emptyState('award', 'Belum ada pelatihan.'))}

      ${section('tab-documents', 'Dokumen', 'document', e.documents.length
        ? table(['Judul', 'Jenis', 'Berkas', 'Diunggah', ''], e.documents.map((d: any) => [
            d.title,
            label(DOCUMENT_TYPE_LABELS, d.doc_type),
            html`<span class="small">${d.original_name}</span><div class="small text-muted">${formatBytes(Number(d.size_bytes))}</div>`,
            html`<span class="small">${formatDateTime(d.created_at)}</span><div class="small text-muted">${d.uploaded_by_name ?? '—'}</div>`,
            html`<a class="btn btn-sm btn-light" href="/api/documents/${d.id}/download" aria-label="Unduh ${d.title}"><i class="bi bi-download"></i></a>`,
            canEdit ? html`<button class="btn btn-sm btn-light text-danger" data-delete="document" data-id="${d.id}" aria-label="Hapus ${d.title}"><i class="bi bi-trash"></i></button>` : '',
          ]))
        : emptyState('folder2-open', 'Belum ada dokumen.', canEdit ? 'PDF, JPG, atau PNG, maksimal 2 MB.' : ''))}
    </div>`,
  );

  profile.querySelectorAll('[data-bs-toggle="tab"]').forEach((el) => {
    el.addEventListener('shown.bs.tab', () => (activeTab = (el as HTMLElement).dataset.bsTarget!.slice(1)));
    Tab.getOrCreateInstance(el);
  });
}

function section(id: string, title: string, kind: string, body: ReturnType<typeof html>) {
  const addLabel = kind === 'document' ? 'Unggah dokumen' : 'Tambah';
  return html`<div class="tab-pane fade ${activeTab === id ? 'show active' : ''}" id="${id}" role="tabpanel" aria-labelledby="${id}-btn">
    <div class="card"><div class="card-header d-flex align-items-center justify-content-between"><span>${title}</span>
      ${canEdit ? html`<button class="btn btn-sm btn-primary" data-add="${kind}"><i class="bi bi-${kind === 'document' ? 'upload' : 'plus-lg'} me-1" aria-hidden="true"></i>${addLabel}</button>` : ''}</div>
      <div class="card-body">${body}</div></div></div>`;
}

function table(head: string[], rows: unknown[][]) {
  return html`<div class="table-responsive"><table class="table table-stack"><thead><tr>${head.map((h) => html`<th>${h}</th>`)}${canEdit ? html`<th></th>` : ''}</tr></thead>
    <tbody>${rows.map((r) => html`<tr>${r.map((cell, i) => (i === r.length - 1 && canEdit ? html`<td class="text-end actions text-nowrap">${cell}</td>` : i < head.length ? html`<td data-label="${head[i] ?? ''}">${cell}</td>` : ''))}</tr>`)}</tbody></table></div>`;
}

function actions(kind: string, id: number) {
  if (!canEdit) return raw('');
  return html`<span class="text-nowrap"><button class="btn btn-sm btn-light" data-edit="${kind}" data-id="${id}" aria-label="Ubah"><i class="bi bi-pencil"></i></button>
    <button class="btn btn-sm btn-light text-danger" data-delete="${kind}" data-id="${id}" aria-label="Hapus"><i class="bi bi-trash"></i></button></span>`;
}

// ---------- Add / edit / delete ----------

const ENDPOINT: Record<string, string> = { position: 'positions', education: 'educations', training: 'trainings' };

function openForm(kind: string, row: any | null) {
  const titles: Record<string, string> = { position: 'riwayat jabatan', education: 'riwayat pendidikan', training: 'pelatihan', document: 'dokumen' };
  $('#record-modal-title')!.textContent = `${row ? 'Ubah' : kind === 'document' ? 'Unggah' : 'Tambah'} ${titles[kind]}`;
  const deptOpts = masters.departments.map((d: any) => ({ value: d.id, label: d.name }));
  const posOpts = masters.positions.map((p: any) => ({ value: p.id, label: p.name }));
  const rankOpts = RANK_GRADES.map((r) => ({ value: r, label: r }));
  const fields: Record<string, ReturnType<typeof html>> = {
    position: html`<div class="row g-3">
      ${field('position_id', 'Jabatan *', html`<select class="form-select" id="r-position_id" name="position_id" required>${options(posOpts, employee.position_id, 'Pilih jabatan')}</select>`)}
      ${field('department_id', 'Unit kerja *', html`<select class="form-select" id="r-department_id" name="department_id" required>${options(deptOpts, employee.department_id, 'Pilih unit')}</select>`)}
      ${field('rank_grade', 'Golongan', html`<select class="form-select" id="r-rank_grade" name="rank_grade">${options(rankOpts, employee.rank_grade, '—')}</select>`, 'col-md-4')}
      ${field('start_date', 'Mulai *', html`<input type="date" class="form-control" id="r-start_date" name="start_date" required>`, 'col-md-4')}
      ${field('end_date', 'Selesai', html`<input type="date" class="form-control" id="r-end_date" name="end_date">`, 'col-md-4')}
      ${field('decree_number', 'Nomor SK *', html`<input class="form-control" id="r-decree_number" name="decree_number" maxlength="100" required placeholder="mis. 800/SK-2026/12/DEMO">`)}
      ${field('notes', 'Catatan', html`<input class="form-control" id="r-notes" name="notes" maxlength="255">`)}
      ${row ? '' : html`<div class="col-12"><div class="form-check"><input class="form-check-input" type="checkbox" id="r-set_as_current" name="set_as_current" checked>
        <label class="form-check-label" for="r-set_as_current">Jadikan jabatan saat ini (menutup jabatan aktif sebelumnya dan memperbarui unit/jabatan pegawai)</label></div></div>`}
    </div>`,
    education: html`<div class="row g-3">
      ${field('level', 'Jenjang *', html`<select class="form-select" id="r-level" name="level" required>${options(EDUCATION_LEVELS.map((l) => ({ value: l, label: l })), undefined, 'Pilih jenjang')}</select>`, 'col-md-4')}
      ${field('institution', 'Institusi *', html`<input class="form-control" id="r-institution" name="institution" maxlength="150" required>`, 'col-md-8')}
      ${field('major', 'Jurusan', html`<input class="form-control" id="r-major" name="major" maxlength="150">`, 'col-md-8')}
      ${field('graduation_year', 'Tahun lulus *', html`<input type="number" class="form-control" id="r-graduation_year" name="graduation_year" min="1960" max="${new Date().getFullYear()}" required>`, 'col-md-4')}
    </div>`,
    training: html`<div class="row g-3">
      ${field('name', 'Nama pelatihan *', html`<input class="form-control" id="r-name" name="name" maxlength="200" required>`, 'col-12')}
      ${field('organizer', 'Penyelenggara *', html`<input class="form-control" id="r-organizer" name="organizer" maxlength="150" required>`)}
      ${field('certificate_number', 'No. sertifikat', html`<input class="form-control" id="r-certificate_number" name="certificate_number" maxlength="100">`)}
      ${field('start_date', 'Mulai *', html`<input type="date" class="form-control" id="r-start_date" name="start_date" required>`, 'col-md-4')}
      ${field('end_date', 'Selesai *', html`<input type="date" class="form-control" id="r-end_date" name="end_date" required>`, 'col-md-4')}
      ${field('hours', 'Jumlah jam *', html`<input type="number" class="form-control" id="r-hours" name="hours" min="1" max="2000" required>`, 'col-md-4')}
    </div>`,
    document: html`<div class="row g-3">
      ${field('doc_type', 'Jenis dokumen *', html`<select class="form-select" id="r-doc_type" name="doc_type" required>${options(Object.entries(DOCUMENT_TYPE_LABELS).map(([value, l]) => ({ value, label: l })), undefined, 'Pilih jenis')}</select>`)}
      ${field('title', 'Judul *', html`<input class="form-control" id="r-title" name="title" maxlength="150" required>`)}
      ${field('file', 'Berkas * (PDF/JPG/PNG, maks. 2 MB)', html`<input type="file" class="form-control" id="r-file" name="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required>`, 'col-12')}
      <div class="col-12"><div class="alert alert-warning small mb-0"><i class="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>Demo publik: jangan unggah dokumen asli atau data pribadi sungguhan.</div></div>
    </div>`,
  };
  setHtml($('#record-fields'), fields[kind]!);
  clearFormErrors(recordForm);
  if (row) fillForm(recordForm, row);

  submitHandler = async () => {
    if (kind === 'document') {
      const fileInput = $<HTMLInputElement>('#r-file')!;
      const file = fileInput.files?.[0];
      if (file && file.size > DOCUMENT_MAX_BYTES) {
        showFormErrors(recordForm, new ApiError(413, 'Ukuran berkas maksimal 2 MB.', { file: ['Ukuran berkas maksimal 2 MB.'] }));
        return;
      }
      const body = new FormData(recordForm);
      const res = await api(`/employees/${employeeId}/documents`, { method: 'POST', body });
      toast(res.message);
    } else {
      const path = `/employees/${employeeId}/${ENDPOINT[kind]}${row ? `/${row.id}` : ''}`;
      const res = await api(path, { method: row ? 'PUT' : 'POST', body: formData(recordForm) });
      toast(res.message);
    }
    modal.hide();
    await load();
  };
  modal.show();
  modalEl.addEventListener('shown.bs.modal', () => recordForm.querySelector<HTMLElement>('input, select')?.focus(), { once: true });
}

recordForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!submitHandler) return;
  await withLoading($<HTMLButtonElement>('#record-submit'), async () => {
    try {
      await submitHandler!();
    } catch (error) {
      showFormErrors(recordForm, error);
    }
  });
});

profile.addEventListener('click', async (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('#profile-pdf')) {
    const button = target.closest<HTMLButtonElement>('#profile-pdf')!;
    await withLoading(button, async () => {
      try {
        const { exportEmployeeProfilePdf } = await import('../lib/exporters');
        await exportEmployeeProfilePdf(employee);
      } catch (error) {
        showError(error);
      }
    });
    return;
  }
  const add = target.closest<HTMLElement>('[data-add]');
  if (add) return openForm(add.dataset.add!, null);

  const edit = target.closest<HTMLElement>('[data-edit]');
  if (edit) {
    const kind = edit.dataset.edit!;
    const list = { position: employee.position_histories, education: employee.education_histories, training: employee.trainings }[kind] as any[];
    return openForm(kind, list.find((r) => String(r.id) === edit.dataset.id));
  }

  const del = target.closest<HTMLButtonElement>('[data-delete]');
  if (del) {
    const kind = del.dataset.delete!;
    if (!(await confirmDialog({ title: 'Hapus data?', message: 'Data yang dihapus tidak dapat dikembalikan. Penghapusan tercatat di log aktivitas.' }))) return;
    await withLoading(del, async () => {
      try {
        const path = kind === 'document' ? `/documents/${del.dataset.id}` : `/employees/${employeeId}/${ENDPOINT[kind]}/${del.dataset.id}`;
        toast((await api(path, { method: 'DELETE' })).message);
        await load();
      } catch (error) {
        showError(error);
      }
    });
  }
});

await load();
