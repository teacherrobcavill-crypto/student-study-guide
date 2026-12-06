import {
  isAuthenticatedTeacher,
  jsonResponse,
  normalizeStudentKey
} from '../_lib/auth.js';
import { getStudyStore } from '../_lib/study-store.js';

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
    const store = getStudyStore(env);
    const saved = await store.upsertStudentAlias({ rawName, studentId });
    if (!saved) {
      return jsonResponse({ error: 'Target student not found.' }, 404);
    }
    return jsonResponse({ ok: true, ...saved }, 201);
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
    const store = getStudyStore(env);
    await store.deleteStudentAlias(aliasId);
    return jsonResponse({ ok: true }, 200);
  } catch {
    return jsonResponse({ error: 'Failed to delete alias' }, 500);
  }
}
