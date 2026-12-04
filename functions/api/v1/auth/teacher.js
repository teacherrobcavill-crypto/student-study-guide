import {
  TEACHER_COOKIE,
  buildClearCookie,
  buildSetCookie,
  createSessionToken,
  getSessionSecret,
  getTeacherPasscode,
  isAuthenticatedTeacher,
  jsonResponse
} from '../_lib/auth.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const authenticated = await isAuthenticatedTeacher(request, env);
  return jsonResponse({ authenticated }, 200);
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const passcode = String(body?.passcode ?? '').trim();
  const expected = getTeacherPasscode(env);

  if (!passcode || passcode !== expected) {
    return jsonResponse({ error: 'Invalid teacher passcode.' }, 403);
  }

  const token = await createSessionToken({ role: 'teacher' }, getSessionSecret(env));
  return jsonResponse(
    { ok: true, authenticated: true },
    200,
    { 'Set-Cookie': buildSetCookie(TEACHER_COOKIE, token, request) }
  );
}

export async function onRequestDelete(context) {
  const { request } = context;
  return jsonResponse(
    { ok: true, authenticated: false },
    200,
    { 'Set-Cookie': buildClearCookie(TEACHER_COOKIE, request) }
  );
}
