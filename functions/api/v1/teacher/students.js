import { isAuthenticatedTeacher, jsonResponse } from '../_lib/auth.js';
import { getStudyStore } from '../_lib/study-store.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!(await isAuthenticatedTeacher(request, env))) {
    return jsonResponse({ error: 'Teacher authentication required' }, 403);
  }

  try {
    const store = getStudyStore(env);
    const students = await store.listRosterWithAliases();
    return jsonResponse({ students }, 200);
  } catch {
    return jsonResponse({ error: 'Failed to load students' }, 500);
  }
}
