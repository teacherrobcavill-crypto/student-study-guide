import {
  isAuthenticatedTeacher,
  jsonResponse,
  normalizeStudentKey
} from '../_lib/auth.js';
import { ensureSchema } from '../_lib/schema.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!(await isAuthenticatedTeacher(request, env))) {
    return jsonResponse({ error: 'Teacher authentication required' }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const rawName = String(body?.rawName || '').trim();
  const studentId = String(body?.studentId || '').trim();
  const aliasKey = normalizeStudentKey(rawName);

  if (!aliasKey || !studentId) {
    return jsonResponse({ error: 'Both rawName and studentId are required.' }, 400);
  }

  try {
    await ensureSchema(env.DB);
    const student = await env.DB.prepare(`SELECT id, name FROM students WHERE id = ?`).bind(studentId).first();
    if (!student) {
      return jsonResponse({ error: 'Target student not found.' }, 404);
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO student_aliases (id, alias_key, raw_name, student_id, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(alias_key) DO UPDATE SET raw_name = excluded.raw_name, student_id = excluded.student_id`
    ).bind(id, aliasKey, rawName, studentId, now).run();

    return jsonResponse({ ok: true, aliasKey, rawName, studentId, studentName: student.name }, 201);
  } catch {
    return jsonResponse({ error: 'Failed to save alias mapping' }, 500);
  }
}

export async function onRequestDelete(context) {
  const { request, env } = context;
  if (!(await isAuthenticatedTeacher(request, env))) {
    return jsonResponse({ error: 'Teacher authentication required' }, 403);
  }

  const url = new URL(request.url);
  const aliasId = (url.searchParams.get('id') || '').trim();
  if (!aliasId) {
    return jsonResponse({ error: 'Alias id is required' }, 400);
  }

  try {
    await ensureSchema(env.DB);
    await env.DB.prepare(`DELETE FROM student_aliases WHERE id = ?`).bind(aliasId).run();
    return jsonResponse({ ok: true }, 200);
  } catch {
    return jsonResponse({ error: 'Failed to delete alias' }, 500);
  }
}
