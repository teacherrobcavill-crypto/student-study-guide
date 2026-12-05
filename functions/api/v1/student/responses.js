import {
  getAuthenticatedStudent,
  jsonResponse,
  normalizeStudentKey
} from '../_lib/auth.js';
import { normalizeLessonKey } from '../_lib/lesson-keys.js';
import { ensureSchema } from '../_lib/schema.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const session = await getAuthenticatedStudent(request, env);
  if (!session) {
    return jsonResponse({ error: 'Sign in required' }, 401);
  }

  try {
    await ensureSchema(env.DB);

    const { results: aliasRows } = await env.DB.prepare(
      `SELECT alias_key FROM student_aliases WHERE student_id = ?`
    ).bind(session.studentId).all();

    const matchedKeys = new Set([session.studentKey]);
    for (const row of aliasRows || []) {
      if (row.alias_key) matchedKeys.add(row.alias_key);
    }

    const { results: allRows } = await env.DB.prepare(
      `SELECT id, lesson, student_name, student_id, score, total, answers_json, created_at
       FROM slides_quiz_responses
       ORDER BY created_at DESC
       LIMIT 1000`
    ).all();

    const mine = [];
    for (const row of allRows || []) {
      const directMatch = row.student_id && row.student_id === session.studentId;
      const keyMatch = !row.student_id && matchedKeys.has(normalizeStudentKey(row.student_name));
      if (!directMatch && !keyMatch) continue;

      let answers = {};
      try { answers = JSON.parse(row.answers_json); } catch (_) {}
      mine.push({
        id: row.id,
        lesson: normalizeLessonKey(row.lesson),
        score: row.score,
        total: row.total,
        answers,
        createdAt: row.created_at
      });
    }

    return jsonResponse({
      student: {
        id: session.studentId,
        name: session.name,
        email: session.email
      },
      responses: mine
    }, 200);
  } catch (err) {
    console.error(JSON.stringify({ event: 'student_responses_get_error', error: err?.message || String(err) }));
    return jsonResponse({ error: 'Failed to load student responses' }, 500);
  }
}
