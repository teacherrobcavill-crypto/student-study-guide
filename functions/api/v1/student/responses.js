import {
  getAuthenticatedStudent,
  jsonResponse,
  normalizeStudentKey
} from '../_lib/auth.js';
import {
  attributeAndFormatStudentResponses,
  ensureSchemaMemoized as ensureSchema,
  loadStudentMatchedKeys
} from '../_lib/quiz-store.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const session = await getAuthenticatedStudent(request, env);
  if (!session) {
    return jsonResponse({ error: 'Sign in required' }, 401);
  }

  try {
    await ensureSchema(env.DB);
    const matchedKeys = await loadStudentMatchedKeys(env.DB, session);

    const { results: allRows } = await env.DB.prepare(
      `SELECT id, lesson, student_name, student_id, score, total, answers_json, created_at
       FROM slides_quiz_responses
       ORDER BY created_at DESC
       LIMIT 1000`
    ).all();

    const mine = attributeAndFormatStudentResponses(allRows, session, matchedKeys);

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
