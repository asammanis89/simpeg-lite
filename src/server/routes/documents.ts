import { Hono } from 'hono';
import { DOCUMENT_MAX_BYTES } from '../../shared/constants';
import { documentMetaSchema } from '../../shared/schemas';
import { sha256Hex } from '../auth/password';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { atomic } from '../db/transaction';
import { HttpError, parseId, validate } from '../http';
import { logActivity } from '../services/activity';
import { assertCanView, findEmployee } from './employees';

/**
 * Employee documents. Spacefast Functions have no object-storage binding, so file bytes are stored
 * base64-encoded in `document_files` (max 2 MB each). The file type is checked from its first bytes
 * ("magic numbers"), not from the name or the browser-supplied Content-Type.
 */
export const documentRoutes = new Hono<AppEnv>();

const SIGNATURES: { mime: string; ext: string; bytes: number[] }[] = [
  { mime: 'application/pdf', ext: 'pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mime: 'image/png', ext: 'png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: 'image/jpeg', ext: 'jpg', bytes: [0xff, 0xd8, 0xff] },
];

export function detectFileType(bytes: Uint8Array) {
  return SIGNATURES.find((sig) => sig.bytes.every((b, i) => bytes[i] === b)) ?? null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Keeps a safe display name: letters, digits, dot, dash, underscore, space. */
function safeFilename(name: string, ext: string): string {
  const base = name.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}._ -]/gu, '_').trim().slice(0, 100) || 'dokumen';
  return `${base}.${ext}`;
}

documentRoutes.post('/employees/:employeeId/documents', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const employeeId = parseId(c.req.param('employeeId'));
  const employee = await findEmployee(c, employeeId);

  const contentLength = Number(c.req.header('content-length') ?? 0);
  if (contentLength > DOCUMENT_MAX_BYTES + 64 * 1024) throw new HttpError(413, 'Ukuran berkas maksimal 2 MB.', { file: ['Ukuran berkas maksimal 2 MB.'] });

  let body: Record<string, string | File | (string | File)[]>;
  try {
    body = await c.req.parseBody();
  } catch {
    throw new HttpError(400, 'Form unggah tidak valid.');
  }
  const meta = validate(documentMetaSchema, { doc_type: body.doc_type, title: body.title });
  const file = body.file;
  if (!(file instanceof File) || file.size === 0) throw new HttpError(422, 'Pilih berkas yang akan diunggah.', { file: ['Pilih berkas yang akan diunggah.'] });
  if (file.size > DOCUMENT_MAX_BYTES) throw new HttpError(413, 'Ukuran berkas maksimal 2 MB.', { file: ['Ukuran berkas maksimal 2 MB.'] });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectFileType(bytes);
  if (!type) throw new HttpError(415, 'Hanya PDF, JPG, atau PNG yang diizinkan.', { file: ['Hanya PDF, JPG, atau PNG yang diizinkan.'] });

  const now = nowSql();
  const user = c.get('user');
  const result = await db
    .prepare(
      `INSERT INTO documents (employee_id, doc_type, title, original_name, mime_type, size_bytes, sha256, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(employeeId, meta.doc_type, meta.title, safeFilename(file.name, type.ext), type.mime, bytes.length, await sha256Hex(bytes), user.id, now)
    .run();
  const documentId = Number(result.meta.last_row_id);
  try {
    await db.prepare('INSERT INTO document_files (document_id, content_base64) VALUES (?, ?)').bind(documentId, toBase64(bytes)).run();
  } catch (error) {
    // Keep metadata and content consistent: drop the metadata row if the content could not be stored.
    await db.prepare('DELETE FROM documents WHERE id = ?').bind(documentId).run();
    throw error;
  }
  await logActivity(c, {
    action: 'uploaded',
    description: `Mengunggah dokumen "${meta.title}" untuk ${employee.full_name}`,
    subjectType: 'employee',
    subjectId: employeeId,
    properties: { document_id: documentId, size_bytes: bytes.length, mime_type: type.mime },
  });
  return c.json({ message: 'Dokumen berhasil diunggah.', id: documentId }, 201);
});

documentRoutes.get('/documents/:id/download', async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const doc = await db
    .prepare(
      `SELECT d.id, d.employee_id, d.title, d.original_name, d.mime_type, f.content_base64
         FROM documents d JOIN document_files f ON f.document_id = d.id
         JOIN employees e ON e.id = d.employee_id AND e.deleted_at IS NULL
        WHERE d.id = ?`,
    )
    .bind(id)
    .first<{ id: number; employee_id: number; title: string; original_name: string; mime_type: string; content_base64: string }>();
  if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan.');
  assertCanView(c.get('user'), Number(doc.employee_id));
  await logActivity(c, { action: 'downloaded', description: `Mengunduh dokumen "${doc.title}"`, subjectType: 'document', subjectId: Number(doc.id) });
  const bytes = fromBase64(doc.content_base64);
  return new Response(bytes, {
    headers: {
      'Content-Type': doc.mime_type,
      'Content-Length': String(bytes.length),
      'Content-Disposition': `attachment; filename="${doc.original_name.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(doc.original_name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
});

documentRoutes.delete('/documents/:id', requireRole('admin', 'hr'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const doc = await db.prepare('SELECT id, employee_id, title FROM documents WHERE id = ?').bind(id).first<{ id: number; employee_id: number; title: string }>();
  if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan.');
  await atomic(db, [
    db.prepare('DELETE FROM document_files WHERE document_id = ?').bind(id),
    db.prepare('DELETE FROM documents WHERE id = ?').bind(id),
  ]);
  await logActivity(c, { action: 'deleted', description: `Menghapus dokumen "${doc.title}"`, subjectType: 'employee', subjectId: Number(doc.employee_id), properties: { document_id: id } });
  return c.json({ message: 'Dokumen berhasil dihapus.' });
});
