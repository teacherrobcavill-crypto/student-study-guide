import { isAuthenticatedTeacher, jsonResponse } from '../_lib/auth.js';
import { ensureSchema } from '../_lib/schema.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!(await isAuthenticatedTeacher(request, env))) {
    return jsonResponse({ error: 'Teacher authentication required' }, 403);
  }

  try {
    await ensureSchema(env.DB);
    const [{ results: studentRows }, { results: aliasRows }] = await Promise.all([
      env.DB.prepare(
        `SELECT id, email, name, student_key, created_at, updated_at
         FROM students
         ORDER BY name COLLATE NOCASE ASC`
      ).all(),
      env.DB.prepare(
        `SELECT id, alias_key, raw_name, student_id, created_at
         FROM student_aliases
         ORDER BY raw_name COLLATE NOCASE ASC`
      ).all()
    ]);

    const aliasesByStudent = new Map();
    for (const a of aliasRows || []) {
      const list = aliasesByStudent.get(a.student_id) || [];
      list.push({ id: a.id, aliasKey: a.alias_key, rawName: a.raw_name, createdAt: a.created_at });
      aliasesByStudent.set(a.student_id, list);
    }

    const students = (studentRows || []).map((s) => ({
      id: s.id,
      email: s.email,
      name: s.name,
      studentKey: s.student_key,
      aliases: aliasesByStudent.get(s.id) || [],
      createdAt: s.created_at,
      updatedAt: s.updated_at
    }));

    return jsonResponse({ students }, 200);
  } catch {
    return jsonResponse({ error: 'Failed to load students' }, 500);
  }
}
