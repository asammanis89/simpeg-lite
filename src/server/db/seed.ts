import { EDUCATION_LEVELS, RANK_GRADES } from '../../shared/constants';
import { hashPassword } from '../auth/password';
import { nowSql } from './migrations';
import type { Db } from './types';

/**
 * Synthetic demo data. Every name is a random combination of common Indonesian first names,
 * every ID is `DEMO-##########`, every email uses the reserved `.test` TLD. No real person is represented.
 * The generator is seeded, so every reset produces the same dataset.
 */
export const DEMO_PASSWORD = 'Demo12345';
export const DEMO_ACCOUNTS = [
  { name: 'Admin Demo', email: 'admin@simpeg-demo.test', role: 'admin' },
  { name: 'Operator Kepegawaian Demo', email: 'operator@simpeg-demo.test', role: 'hr' },
  { name: 'Pegawai Demo', email: 'pegawai@simpeg-demo.test', role: 'employee' },
] as const;

/**
 * On the public demo the three shared accounts must keep working for every visitor, so in DEMO_MODE
 * nobody may change their password, role or status, or delete them.
 */
export function isProtectedDemoAccount(demoMode: boolean, email: string | null | undefined): boolean {
  return demoMode && DEMO_ACCOUNTS.some((a) => a.email === email);
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_M = ['Agus', 'Budi', 'Dedi', 'Eko', 'Fajar', 'Hendra', 'Indra', 'Joko', 'Rizky', 'Yudi', 'Andi', 'Bayu', 'Dimas', 'Galih', 'Hadi', 'Teguh', 'Wahyu', 'Arif', 'Rudi', 'Slamet'];
const FIRST_F = ['Ani', 'Dewi', 'Fitri', 'Indah', 'Lestari', 'Maya', 'Nur', 'Putri', 'Rina', 'Sari', 'Wulan', 'Yuni', 'Ayu', 'Citra', 'Dian', 'Endah', 'Lina', 'Ratna', 'Siti', 'Tari'];
const LAST = ['Pratama', 'Saputra', 'Wijaya', 'Hidayat', 'Kurniawan', 'Setiawan', 'Rahmawati', 'Susanti', 'Permata', 'Nugroho', 'Santoso', 'Lestari', 'Wibowo', 'Puspita', 'Ramadhan', 'Handayani', 'Maharani', 'Firmansyah', 'Utami', 'Siregar'];
const CITIES = ['Bandung', 'Semarang', 'Yogyakarta', 'Surabaya', 'Malang', 'Medan', 'Padang', 'Palembang', 'Makassar', 'Denpasar', 'Pontianak', 'Banjarmasin', 'Manado', 'Kupang', 'Mataram'];
const UNIVERSITIES = ['Universitas Negeri Contoh', 'Institut Teknologi Fiktif', 'Politeknik Demo', 'Universitas Nusantara Sintetis', 'Sekolah Tinggi Administrasi Demo'];
const MAJORS = ['Administrasi Publik', 'Ilmu Pemerintahan', 'Manajemen', 'Akuntansi', 'Hukum', 'Teknik Informatika', 'Sistem Informasi', 'Statistika', 'Ekonomi Pembangunan', 'Psikologi'];
const TRAININGS = [
  ['Pelatihan Dasar Administrasi Perkantoran', 'Lembaga Pelatihan Demo'],
  ['Pengelolaan Arsip Dinamis', 'Pusat Diklat Contoh'],
  ['Literasi Data untuk Aparatur', 'Akademi Data Fiktif'],
  ['Keamanan Informasi Dasar', 'Lembaga Pelatihan Demo'],
  ['Penyusunan Laporan Kinerja', 'Pusat Diklat Contoh'],
  ['Pelayanan Publik Prima', 'Akademi Layanan Sintetis'],
  ['Microsoft Excel Tingkat Lanjut', 'Lembaga Pelatihan Demo'],
  ['Kepemimpinan Pengawas', 'Pusat Diklat Contoh'],
] as const;

export const SEED_DEPARTMENTS = [
  ['SEKR', 'Sekretariat', 'Urusan umum, keuangan, dan perencanaan internal.'],
  ['BKP', 'Bidang Kepegawaian', 'Administrasi data dan pengembangan pegawai.'],
  ['BPD', 'Bidang Pengembangan Data', 'Pengelolaan data dan statistik sektoral.'],
  ['BLP', 'Bidang Layanan Publik', 'Penyelenggaraan layanan kepada masyarakat.'],
  ['BTI', 'Bidang Teknologi Informasi', 'Infrastruktur dan aplikasi.'],
  ['BKU', 'Bagian Keuangan', 'Penatausahaan keuangan (simulasi).'],
  ['BHU', 'Bagian Hukum', 'Penyusunan produk hukum internal (simulasi).'],
  ['UPT', 'Unit Pelaksana Teknis', 'Pelaksanaan teknis operasional.'],
] as const;

export const SEED_POSITIONS = [
  ['Kepala Bidang', 'struktural'],
  ['Kepala Sub Bagian', 'struktural'],
  ['Sekretaris', 'struktural'],
  ['Analis Kepegawaian', 'fungsional'],
  ['Pranata Komputer', 'fungsional'],
  ['Statistisi', 'fungsional'],
  ['Arsiparis', 'fungsional'],
  ['Analis Kebijakan', 'fungsional'],
  ['Perencana', 'fungsional'],
  ['Pengolah Data', 'pelaksana'],
  ['Pengadministrasi Umum', 'pelaksana'],
  ['Pengelola Keuangan', 'pelaksana'],
  ['Petugas Layanan', 'pelaksana'],
  ['Pengemudi', 'pelaksana'],
] as const;

/** Spacefast's database broker accepts at most 256 bound parameters per statement. */
const MAX_BOUND_PARAMS = 256;

/** Inserts many rows with one multi-row INSERT per chunk — far fewer round trips through the DB broker. */
async function bulkInsert(db: Db, table: string, columns: string[], rows: unknown[][], requestedChunk = 40) {
  const chunkSize = Math.max(1, Math.min(requestedChunk, Math.floor(MAX_BOUND_PARAMS / columns.length)));
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => `(${columns.map(() => '?').join(', ')})`).join(', ');
    await db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES ${placeholders}`).bind(...chunk.flat()).run();
  }
}

/** Child tables first, so foreign keys never block the wipe. */
const WIPE_ORDER = ['activity_logs', 'sessions', 'login_attempts', 'document_files', 'documents', 'trainings', 'education_histories', 'position_histories', 'users', 'employees', 'positions', 'departments'];

export async function wipe(db: Db) {
  for (const table of WIPE_ORDER) await db.prepare(`DELETE FROM ${table}`).run();
}

export async function seed(db: Db, options: { employees?: number } = {}) {
  const count = options.employees ?? 120;
  const rand = mulberry32(20261127);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(Math.min(d, 28))}`;
  const now = nowSql();

  await bulkInsert(db, 'departments', ['code', 'name', 'description', 'created_at', 'updated_at'], SEED_DEPARTMENTS.map(([code, name, desc]) => [code, name, desc, now, now]));
  await bulkInsert(db, 'positions', ['name', 'category', 'created_at', 'updated_at'], SEED_POSITIONS.map(([name, category]) => [name, category, now, now]));

  const deptIds = (await db.prepare('SELECT id FROM departments ORDER BY id').all<{ id: number }>()).results.map((r) => Number(r.id));
  const posIds = (await db.prepare('SELECT id FROM positions ORDER BY id').all<{ id: number }>()).results.map((r) => Number(r.id));

  const usedNames = new Set<string>();
  const employees: unknown[][] = [];
  const meta: { number: string; birthYear: number; hireYear: number; rank: string | null; dept: number; pos: number }[] = [];
  const thisYear = new Date().getUTCFullYear();

  for (let i = 0; i < count; i++) {
    const gender = rand() < 0.52 ? 'L' : 'P';
    let name = `${pick(gender === 'L' ? FIRST_M : FIRST_F)} ${pick(LAST)}`;
    while (usedNames.has(name)) name = `${pick(gender === 'L' ? FIRST_M : FIRST_F)} ${pick(LAST)} ${pick(LAST)}`;
    usedNames.add(name);

    // A few employees close to the simulated retirement age make the "retiring soon" widget meaningful.
    const birthYear = i % 17 === 0 ? thisYear - 58 + (i % 2) : int(thisYear - 57, thisYear - 23);
    const hireYear = Math.min(thisYear, int(birthYear + 21, Math.max(birthYear + 22, thisYear)));
    const typeRoll = rand();
    const type = typeRoll < 0.62 ? 'PNS' : typeRoll < 0.85 ? 'PPPK' : 'NON_ASN';
    const rank = type === 'NON_ASN' ? null : RANK_GRADES[Math.min(RANK_GRADES.length - 1, Math.floor((thisYear - hireYear) / 4) + int(0, 4))]!;
    const statusRoll = rand();
    const status = statusRoll < 0.9 ? 'aktif' : statusRoll < 0.95 ? 'cuti' : statusRoll < 0.98 ? 'pensiun' : 'berhenti';
    const number = `DEMO-${1000000000 + i * 7919}`;
    const dept = pick(deptIds);
    const pos = pick(posIds);
    const slug = name.toLowerCase().replace(/[^a-z]+/g, '.');
    meta.push({ number, birthYear, hireYear, rank, dept, pos });
    employees.push([
      number, name, gender, pick(CITIES), date(birthYear, int(1, 12), int(1, 28)),
      `${slug}@pegawai-demo.test`, `0812${int(10000000, 99999999)}`, `Jl. Contoh No. ${int(1, 200)}, ${pick(CITIES)}`,
      type, rank, dept, pos, status, date(hireYear, int(1, 12), 1), now, now,
    ]);
  }
  await bulkInsert(
    db,
    'employees',
    ['employee_number', 'full_name', 'gender', 'birth_place', 'birth_date', 'email', 'phone', 'address', 'employment_type', 'rank_grade', 'department_id', 'position_id', 'status', 'hire_date', 'created_at', 'updated_at'],
    employees,
    25,
  );

  const idByNumber = new Map(
    (await db.prepare('SELECT id, employee_number FROM employees').all<{ id: number; employee_number: string }>()).results.map((r) => [r.employee_number, Number(r.id)]),
  );

  const positionHistory: unknown[][] = [];
  const education: unknown[][] = [];
  const trainings: unknown[][] = [];
  meta.forEach((m, index) => {
    const employeeId = idByNumber.get(m.number)!;
    // Earlier position (closed) followed by the current one (open) for longer-serving employees.
    if (m.hireYear < thisYear - 3) {
      const switchYear = int(m.hireYear + 2, thisYear - 1);
      positionHistory.push([employeeId, pick(posIds), pick(deptIds), m.rank, date(m.hireYear, 1, 2), date(switchYear - 1, 12, 28), `800/SK-${m.hireYear}/${100 + index}/DEMO`, 'Pengangkatan awal (simulasi)', now, now]);
      positionHistory.push([employeeId, m.pos, m.dept, m.rank, date(switchYear, 1, 2), null, `800/SK-${switchYear}/${300 + index}/DEMO`, 'Mutasi/promosi (simulasi)', now, now]);
    } else {
      positionHistory.push([employeeId, m.pos, m.dept, m.rank, date(m.hireYear, 1, 2), null, `800/SK-${m.hireYear}/${100 + index}/DEMO`, 'Pengangkatan awal (simulasi)', now, now]);
    }
    education.push([employeeId, 'SMA', `SMA Negeri ${int(1, 9)} ${pick(CITIES)}`, null, m.birthYear + 18, now, now]);
    const topLevel = EDUCATION_LEVELS[int(1, EDUCATION_LEVELS.length - 1)]!;
    if (rand() < 0.85) {
      education.push([employeeId, topLevel, pick(UNIVERSITIES), pick(MAJORS), Math.min(thisYear, m.birthYear + 22 + EDUCATION_LEVELS.indexOf(topLevel)), now, now]);
    }
    const trainingCount = int(0, 3);
    for (let t = 0; t < trainingCount; t++) {
      const [trainingName, organizer] = pick(TRAININGS);
      const year = int(Math.min(m.hireYear, thisYear), thisYear);
      const month = int(1, 11);
      trainings.push([employeeId, trainingName, organizer, date(year, month, 5), date(year, month, 9), int(8, 40), `CERT-DEMO-${year}-${1000 + index * 3 + t}`, now, now]);
    }
  });
  await bulkInsert(db, 'position_histories', ['employee_id', 'position_id', 'department_id', 'rank_grade', 'start_date', 'end_date', 'decree_number', 'notes', 'created_at', 'updated_at'], positionHistory);
  await bulkInsert(db, 'education_histories', ['employee_id', 'level', 'institution', 'major', 'graduation_year', 'created_at', 'updated_at'], education);
  await bulkInsert(db, 'trainings', ['employee_id', 'name', 'organizer', 'start_date', 'end_date', 'hours', 'certificate_number', 'created_at', 'updated_at'], trainings);

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const firstEmployeeId = idByNumber.get(meta[0]!.number)!;
  await bulkInsert(
    db,
    'users',
    ['name', 'email', 'password_hash', 'role', 'employee_id', 'is_active', 'created_at', 'updated_at'],
    DEMO_ACCOUNTS.map((a) => [a.name, a.email, passwordHash, a.role, a.role === 'employee' ? firstEmployeeId : null, 1, now, now]),
  );

  return { employees: count, positionHistories: positionHistory.length, educations: education.length, trainings: trainings.length, users: DEMO_ACCOUNTS.length };
}
