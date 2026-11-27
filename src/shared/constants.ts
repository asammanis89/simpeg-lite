/** Domain vocabulary shared by the API (validation) and the browser (labels, filters). */

export const ROLES = ['admin', 'hr', 'employee'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  hr: 'Operator Kepegawaian',
  employee: 'Pegawai',
};

export const GENDERS = ['L', 'P'] as const;
export const GENDER_LABELS: Record<(typeof GENDERS)[number], string> = { L: 'Laki-laki', P: 'Perempuan' };

export const EMPLOYMENT_TYPES = ['PNS', 'PPPK', 'NON_ASN'] as const;
export const EMPLOYMENT_TYPE_LABELS: Record<(typeof EMPLOYMENT_TYPES)[number], string> = {
  PNS: 'PNS (simulasi)',
  PPPK: 'PPPK (simulasi)',
  NON_ASN: 'Non-ASN',
};

export const EMPLOYEE_STATUSES = ['aktif', 'cuti', 'pensiun', 'berhenti'] as const;
export const EMPLOYEE_STATUS_LABELS: Record<(typeof EMPLOYEE_STATUSES)[number], string> = {
  aktif: 'Aktif',
  cuti: 'Cuti',
  pensiun: 'Pensiun',
  berhenti: 'Berhenti',
};

/** Rank grades (golongan ruang) used only as simulation labels. */
export const RANK_GRADES = [
  'II/a', 'II/b', 'II/c', 'II/d',
  'III/a', 'III/b', 'III/c', 'III/d',
  'IV/a', 'IV/b', 'IV/c', 'IV/d', 'IV/e',
] as const;

export const POSITION_CATEGORIES = ['struktural', 'fungsional', 'pelaksana'] as const;
export const POSITION_CATEGORY_LABELS: Record<(typeof POSITION_CATEGORIES)[number], string> = {
  struktural: 'Struktural',
  fungsional: 'Fungsional',
  pelaksana: 'Pelaksana',
};

export const EDUCATION_LEVELS = ['SMA', 'D3', 'D4', 'S1', 'S2', 'S3'] as const;

export const DOCUMENT_TYPES = ['sk', 'ijazah', 'sertifikat', 'lainnya'] as const;
export const DOCUMENT_TYPE_LABELS: Record<(typeof DOCUMENT_TYPES)[number], string> = {
  sk: 'Surat Keputusan (SK)',
  ijazah: 'Ijazah',
  sertifikat: 'Sertifikat Pelatihan',
  lainnya: 'Lainnya',
};

/** Upload rules (server enforces; browser mirrors for early feedback). */
export const DOCUMENT_MAX_BYTES = 2 * 1024 * 1024;
export const DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

/** Fake employee number format. Deliberately NOT the 18-digit NIP structure. */
export const EMPLOYEE_NUMBER_PATTERN = /^DEMO-\d{10}$/;

/** Simulated retirement age (Batas Usia Pensiun) used for the "retiring soon" statistic. */
export const SIMULATED_RETIREMENT_AGE = 58;

export const PAGE_SIZE = 15;
