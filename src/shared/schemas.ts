import { z } from 'zod';
import {
  DOCUMENT_TYPES,
  EDUCATION_LEVELS,
  EMPLOYEE_NUMBER_PATTERN,
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPES,
  GENDERS,
  POSITION_CATEGORIES,
  RANK_GRADES,
  ROLES,
} from './constants';

/** Validation rules shared by the API (authoritative) and the browser (early feedback). */

const trimmed = (max: number) => z.string().trim().min(1, 'Wajib diisi.').max(max, `Maksimal ${max} karakter.`);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter.`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD.')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), 'Tanggal tidak valid.');

const optionalDate = z
  .union([isoDate, z.literal(''), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

const id = z.coerce.number().int().positive('Wajib dipilih.');

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(150),
  password: z.string().min(1, 'Wajib diisi.').max(200),
});

export const employeeSchema = z
  .object({
    employee_number: z.string().trim().toUpperCase().regex(EMPLOYEE_NUMBER_PATTERN, 'Format: DEMO- diikuti 10 digit.'),
    full_name: trimmed(150),
    gender: z.enum(GENDERS, { message: 'Pilih jenis kelamin.' }),
    birth_place: trimmed(100),
    birth_date: isoDate,
    email: z
      .union([z.string().trim().toLowerCase().email('Format email tidak valid.').max(150), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
    phone: z
      .union([z.string().trim().regex(/^[0-9+\-\s]{6,20}$/, 'Nomor telepon tidak valid.'), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
    address: optionalText(255),
    employment_type: z.enum(EMPLOYMENT_TYPES, { message: 'Pilih jenis kepegawaian.' }),
    rank_grade: z
      .union([z.enum(RANK_GRADES), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
    department_id: id,
    position_id: id,
    status: z.enum(EMPLOYEE_STATUSES, { message: 'Pilih status.' }),
    hire_date: isoDate,
  })
  .refine((v) => v.hire_date > v.birth_date, { path: ['hire_date'], message: 'TMT harus setelah tanggal lahir.' })
  .refine((v) => v.birth_date >= '1940-01-01', { path: ['birth_date'], message: 'Tanggal lahir tidak wajar.' })
  .refine((v) => v.employment_type === 'NON_ASN' || v.rank_grade !== null, {
    path: ['rank_grade'],
    message: 'Golongan wajib untuk PNS/PPPK.',
  });

export const positionHistorySchema = z
  .object({
    position_id: id,
    department_id: id,
    rank_grade: z
      .union([z.enum(RANK_GRADES), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
    start_date: isoDate,
    end_date: optionalDate,
    decree_number: trimmed(100),
    notes: optionalText(255),
    /** When true the employee's current unit/position is updated and the previous open record is closed. */
    set_as_current: z.coerce.boolean().default(false),
  })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, { path: ['end_date'], message: 'Tanggal selesai sebelum tanggal mulai.' })
  .refine((v) => !(v.set_as_current && v.end_date), { path: ['end_date'], message: 'Jabatan saat ini tidak boleh punya tanggal selesai.' });

export const educationSchema = z.object({
  level: z.enum(EDUCATION_LEVELS, { message: 'Pilih jenjang.' }),
  institution: trimmed(150),
  major: optionalText(150),
  graduation_year: z.coerce
    .number()
    .int()
    .min(1960, 'Tahun tidak wajar.')
    .max(new Date().getFullYear(), 'Tahun tidak boleh di masa depan.'),
});

export const trainingSchema = z
  .object({
    name: trimmed(200),
    organizer: trimmed(150),
    start_date: isoDate,
    end_date: isoDate,
    hours: z.coerce.number().int().min(1, 'Minimal 1 jam.').max(2000, 'Maksimal 2000 jam.'),
    certificate_number: optionalText(100),
  })
  .refine((v) => v.end_date >= v.start_date, { path: ['end_date'], message: 'Tanggal selesai sebelum tanggal mulai.' });

export const documentMetaSchema = z.object({
  doc_type: z.enum(DOCUMENT_TYPES, { message: 'Pilih jenis dokumen.' }),
  title: trimmed(150),
});

export const departmentSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, 'Huruf besar/angka/tanda hubung, 2–20 karakter.'),
  name: trimmed(150),
  description: optionalText(1000),
});

export const positionSchema = z.object({
  name: trimmed(150),
  category: z.enum(POSITION_CATEGORIES, { message: 'Pilih kategori.' }),
});

const passwordRule = z
  .string()
  .min(8, 'Minimal 8 karakter.')
  .max(100)
  .regex(/[A-Za-z]/, 'Harus mengandung huruf.')
  .regex(/[0-9]/, 'Harus mengandung angka.');

export const userCreateSchema = z.object({
  name: trimmed(150),
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(150),
  role: z.enum(ROLES, { message: 'Pilih peran.' }),
  employee_id: z
    .union([z.coerce.number().int().positive(), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v ? Number(v) : null)),
  is_active: z.coerce.boolean().default(true),
  password: passwordRule,
});

export const userUpdateSchema = userCreateSchema.extend({
  password: z
    .union([passwordRule, z.literal('')])
    .optional()
    .transform((v) => (v ? v : null)),
});

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Wajib diisi.'),
    password: passwordRule,
    password_confirmation: z.string(),
  })
  .refine((v) => v.password === v.password_confirmation, { path: ['password_confirmation'], message: 'Konfirmasi tidak sama.' });

export const employeeFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  department_id: z.coerce.number().int().positive().optional().catch(undefined),
  employment_type: z.enum(EMPLOYMENT_TYPES).optional().catch(undefined),
  status: z.enum(EMPLOYEE_STATUSES).optional().catch(undefined),
  gender: z.enum(GENDERS).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().default(1).catch(1),
  sort: z.enum(['name', 'number', 'hire_date', 'newest']).optional().default('name').catch('name'),
});

export type EmployeeInput = z.infer<typeof employeeSchema>;
export type EmployeeFilter = z.infer<typeof employeeFilterSchema>;
