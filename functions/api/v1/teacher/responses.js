import { isAuthenticatedTeacher, jsonResponse } from '../_lib/auth.js';
import { buildPresetDownloadResponse, getStudyStore } from '../_lib/study-store.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!(await isAuthenticatedTeacher(request, env))) {
    return jsonResponse({ error: 'Teacher authentication required' }, 403);
  }

  const url = new URL(request.url);
  const downloadId = (url.searchParams.get('downloadPreset') || '').trim();
  const store = getStudyStore(env);

  try {
    if (downloadId) {
      const attachment = await store.getPresetAttachment(downloadId);
      return buildPresetDownloadResponse(attachment);
    }

    const { responses, unmatchedNames } = await store.listTeacherResponsesWithUnmatched();
    return jsonResponse({ responses, unmatchedNames }, 200);
  } catch (err) {
    console.error(JSON.stringify({ event: 'teacher_responses_get_error', error: err?.message || String(err) }));
    return jsonResponse({ error: 'Failed to load teacher responses' }, 500);
  }
}
