import {
  STUDENT_COOKIE,
  buildClearCookie,
  buildSetCookie,
  createSessionToken,
  getAuthenticatedStudent,
  getSessionSecret,
  jsonResponse,
  normalizePin,
  verifyPin
} from '../_lib/auth.js';
import { getStudyStore } from '../_lib/study-store.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const session = await getAuthenticatedStudent(request, env);
  if (!session) {
    return jsonResponse({ authenticated: false, student: null }, 200);
  }
  return jsonResponse({
    authenticated: true,
    student: {
      id: session.studentId,
      name: session.name,
      email: session.email,
      studentKey: session.studentKey
    }
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const identifierRaw = String(body?.identifier ?? body?.name ?? '').trim();
  const emailRaw = String(body?.email ?? '').trim();
  const pin = normalizePin(body?.pin);

  if (!identifierRaw && !emailRaw) {
    return jsonResponse({ error: 'Please enter your name or email.' }, 400);
  }
  if (!pin) {
    return jsonResponse({ error: 'Please enter a valid 4-digit PIN.' }, 400);
  }

  try {
    const store = getStudyStore(env);
    const { lookupEmail, candidates } = await store.findStudentsForLogin({
      email: emailRaw,
      identifier: identifierRaw
    });

    if (candidates.length === 0) {
      return jsonResponse({ error: 'Name or PIN not recognised.' }, 401);
    }

    if (candidates.length > 1 && !lookupEmail) {
      return jsonResponse({
        needsEmail: true,
        error: 'More than one student shares that name. Please enter your school email address to sign in.'
      }, 409);
    }

    const student = candidates[0];
    const ok = await verifyPin(pin, student.pin_hash, student.pin_salt);
    if (!ok) {
      return jsonResponse({ error: 'Name or PIN not recognised.' }, 401);
    }

    const token = await createSessionToken(
      {
        role: 'student',
        studentId: student.id,
        name: student.name,
        email: student.email,
        studentKey: student.student_key
      },
      getSessionSecret(env)
    );

    return jsonResponse(
      {
        ok: true,
        student: {
          id: student.id,
          name: student.name,
          email: student.email,
          studentKey: student.student_key
        }
      },
      200,
      { 'Set-Cookie': buildSetCookie(STUDENT_COOKIE, token, request) }
    );
  } catch {
    return jsonResponse({ error: 'Failed to sign in.' }, 500);
  }
}

export async function onRequestDelete(context) {
  const { request } = context;
  return jsonResponse(
    { ok: true },
    200,
    { 'Set-Cookie': buildClearCookie(STUDENT_COOKIE, request) }
  );
}
