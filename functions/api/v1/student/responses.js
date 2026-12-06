import { getAuthenticatedStudent, jsonResponse } from '../_lib/auth.js';
import { getStudyStore } from '../_lib/study-store.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const session = await getAuthenticatedStudent(request, env);
  if (!session) {
    return jsonResponse({ error: 'Sign in required' }, 401);
  }

  try {
    const store = getStudyStore(env);
    const responses = await store.listStudentResponses(session.studentId, session);
    return jsonResponse({
      student: {
        id: session.studentId,
        name: session.name,
        email: session.email
      },
      responses
    }, 200);
  } catch (err) {
    console.error(JSON.stringify({ event: 'student_responses_get_error', error: err?.message || String(err) }));
    return jsonResponse({ error: 'Failed to load student responses' }, 500);
  }
}
