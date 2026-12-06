import {
  getAuthenticatedStudent,
  getTeacherPasscode,
  isAuthenticatedTeacher,
  jsonResponse
} from './_lib/auth.js';
import { buildPresetDownloadResponse, getStudyStore } from './_lib/study-store.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pin = (url.searchParams.get('pin') || '').trim();
  const isTeacher = (await isAuthenticatedTeacher(request, env)) || (pin && pin === getTeacherPasscode(env));

  if (!isTeacher) {
    return jsonResponse({ error: 'Valid Teacher authentication required' }, 403);
  }

  const store = getStudyStore(env);
  const downloadId = (url.searchParams.get('downloadPreset') || '').trim();
  if (downloadId) {
    try {
      const attachment = await store.getPresetAttachment(downloadId);
      return buildPresetDownloadResponse(attachment);
    } catch (err) {
      console.error(JSON.stringify({ event: 'slides_quiz_download_error', error: err?.message || String(err) }));
      return jsonResponse({ error: 'Failed to download attached file' }, 500);
    }
  }

  try {
    const responses = await store.listSlidesQuizResponses({
      lessonFilter: url.searchParams.get('lesson') || ''
    });
    return jsonResponse({ responses }, 200);
  } catch (err) {
    console.error(JSON.stringify({ event: 'slides_quiz_get_error', error: err?.message || String(err) }));
    return jsonResponse({ error: 'Failed to load quiz responses' }, 500);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const studentSession = await getAuthenticatedStudent(request, env);

  if (!studentSession) {
    return jsonResponse({ error: 'Please sign in with your Name and 4-digit PIN before submitting.' }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const studentName = (studentSession.name || String(body?.studentName || '')).trim().slice(0, 80);
  if (!studentName) {
    return jsonResponse({ error: 'Student name is required' }, 400);
  }

  const rawLesson = typeof body?.lesson === 'string' && body.lesson.trim()
    ? body.lesson
    : (typeof body?.lessonKey === 'string' ? body.lessonKey.trim() : '');
  if (!rawLesson) {
    return jsonResponse({ error: 'Lesson key is required' }, 400);
  }

  const score = Number.isFinite(Number(body?.score)) ? Number(body.score) : 0;
  const total = Number.isFinite(Number(body?.total)) ? Number(body.total) : 5;
  const answers = body?.answers && typeof body.answers === 'object' ? body.answers : {};
  const presetName = typeof body?.presetName === 'string' && body.presetName.trim()
    ? body.presetName.trim().slice(0, 120)
    : null;
  const presetData = typeof body?.presetData === 'string' && body.presetData.length > 0
    ? body.presetData.slice(0, 5000000)
    : null;

  try {
    const store = getStudyStore(env);
    const saved = await store.recordQuizResponse({
      lesson: rawLesson,
      studentName,
      studentId: studentSession.studentId,
      score,
      total,
      answers,
      presetName,
      presetData
    });
    return jsonResponse({ ok: true, ...saved }, 201);
  } catch (err) {
    console.error(JSON.stringify({ event: 'slides_quiz_post_error', error: err?.message || String(err) }));
    return jsonResponse({ error: 'Failed to save quiz response' }, 500);
  }
}
