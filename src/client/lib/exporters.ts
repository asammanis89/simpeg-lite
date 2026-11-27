/**
 * Excel and PDF generation happens in the browser (loaded on demand), keeping the worker bundle small
 * and avoiding CPU-heavy work on the free Functions tier. The API only supplies the filtered rows.
 */
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile from 'write-excel-file/browser';
import { EMPLOYEE_STATUS_LABELS, EMPLOYMENT_TYPE_LABELS, GENDER_LABELS } from '../../shared/constants';

type Row = Record<string, any>;

const statusLabel = (v: string) => EMPLOYEE_STATUS_LABELS[v as keyof typeof EMPLOYEE_STATUS_LABELS] ?? v;
const typeLabel = (v: string) => EMPLOYMENT_TYPE_LABELS[v as keyof typeof EMPLOYMENT_TYPE_LABELS] ?? v;
const genderLabel = (v: string) => GENDER_LABELS[v as keyof typeof GENDER_LABELS] ?? v;
const stamp = (iso: string) => iso.slice(0, 19).replace(/[-:T]/g, '').slice(0, 12);

const DISCLAIMER = 'DEMO PORTOFOLIO — data sintetis, bukan data resmi instansi mana pun.';

export async function exportEmployeesExcel(rows: Row[], generatedAt: string) {
  const header = ['No', 'ID Pegawai', 'Nama Lengkap', 'Jenis Kelamin', 'Tempat Lahir', 'Tanggal Lahir', 'Jenis Kepegawaian', 'Golongan', 'Unit Kerja', 'Jabatan', 'Status', 'TMT', 'Email', 'Telepon'];
  const data = [
    [{ value: `Daftar Pegawai — SIMPEG Lite (${DISCLAIMER})`, fontWeight: 'bold' as const, span: header.length }],
    [{ value: `Dibuat: ${new Date(generatedAt).toLocaleString('id-ID')}`, span: header.length }],
    header.map((value) => ({ value, fontWeight: 'bold' as const, backgroundColor: '#E6EEF8' })),
    ...rows.map((r, i) =>
      [
        i + 1,
        r.employee_number,
        r.full_name,
        genderLabel(r.gender),
        r.birth_place,
        String(r.birth_date).slice(0, 10),
        typeLabel(r.employment_type),
        r.rank_grade ?? '',
        r.department_name,
        r.position_name,
        statusLabel(r.status),
        String(r.hire_date).slice(0, 10),
        r.email ?? '',
        r.phone ?? '',
      ].map((value) => ({ value })),
    ),
  ];
  await writeXlsxFile(data as any, {
    sheet: 'Pegawai',
    stickyRowsCount: 3,
    columns: [6, 18, 28, 14, 14, 14, 18, 10, 28, 26, 10, 12, 30, 16].map((width) => ({ width })),
  }).toFile(`pegawai-${stamp(generatedAt)}.xlsx`);
}

export async function exportEmployeesPdf(rows: Row[], generatedAt: string, filterText: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Daftar Pegawai — SIMPEG Lite', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${filterText} · ${rows.length} pegawai · dibuat ${new Date(generatedAt).toLocaleString('id-ID')}`, 14, 21);
  doc.setTextColor(150, 90, 0);
  doc.text(DISCLAIMER, 14, 26);
  doc.setTextColor(0, 0, 0);
  autoTable(doc, {
    startY: 30,
    head: [['No', 'ID Pegawai', 'Nama', 'L/P', 'Jenis', 'Gol.', 'Unit Kerja', 'Jabatan', 'Status', 'TMT']],
    body: rows.map((r, i) => [
      i + 1, r.employee_number, r.full_name, r.gender, r.employment_type === 'NON_ASN' ? 'Non-ASN' : r.employment_type,
      r.rank_grade ?? '—', r.department_name, r.position_name, statusLabel(r.status), String(r.hire_date).slice(0, 10),
    ]),
    styles: { fontSize: 8, cellPadding: 1.6 },
    headStyles: { fillColor: [12, 74, 110], textColor: 255 },
    alternateRowStyles: { fillColor: [246, 248, 252] },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Halaman ${page}`, doc.internal.pageSize.getWidth() - 30, doc.internal.pageSize.getHeight() - 8);
      doc.setTextColor(0);
    },
  });
  doc.save(`pegawai-${stamp(generatedAt)}.pdf`);
}

/** One-employee profile sheet (riwayat ringkas) as PDF. */
export async function exportEmployeeProfilePdf(e: Row) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Profil Pegawai', 14, 16);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(150, 90, 0);
  doc.text(DISCLAIMER, 14, 22);
  doc.setTextColor(0);
  autoTable(doc, {
    startY: 27,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 45 } },
    body: [
      ['Nama lengkap', e.full_name],
      ['ID pegawai', e.employee_number],
      ['Tempat, tanggal lahir', `${e.birth_place}, ${String(e.birth_date).slice(0, 10)}`],
      ['Jenis kelamin', genderLabel(e.gender)],
      ['Jenis kepegawaian', typeLabel(e.employment_type)],
      ['Golongan', e.rank_grade ?? '—'],
      ['Unit kerja', e.department_name],
      ['Jabatan', e.position_name],
      ['Status', statusLabel(e.status)],
      ['TMT', String(e.hire_date).slice(0, 10)],
    ],
  });
  const section = (title: string, head: string[], body: (string | number)[][]) => {
    const y = (doc as any).lastAutoTable.finalY + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(title, 14, y);
    autoTable(doc, {
      startY: y + 2,
      head: [head],
      body: body.length ? body : [[{ content: 'Belum ada data', colSpan: head.length } as any]],
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [12, 74, 110] },
    });
  };
  section('Riwayat Jabatan', ['Mulai', 'Selesai', 'Jabatan', 'Unit', 'No. SK'], e.position_histories.map((h: Row) => [String(h.start_date).slice(0, 10), h.end_date ? String(h.end_date).slice(0, 10) : 'Sekarang', h.position_name, h.department_name, h.decree_number]));
  section('Riwayat Pendidikan', ['Jenjang', 'Institusi', 'Jurusan', 'Lulus'], e.education_histories.map((h: Row) => [h.level, h.institution, h.major ?? '—', h.graduation_year]));
  section('Pelatihan', ['Nama', 'Penyelenggara', 'Tanggal', 'Jam'], e.trainings.map((h: Row) => [h.name, h.organizer, `${String(h.start_date).slice(0, 10)} s.d. ${String(h.end_date).slice(0, 10)}`, h.hours]));
  doc.save(`profil-${e.employee_number}.pdf`);
}
