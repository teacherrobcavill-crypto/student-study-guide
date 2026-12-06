import {
  isAuthenticatedTeacher,
  jsonResponse,
  normalizePin
} from '../../../_lib/auth.js';
import { getStudyStore } from '../../../_lib/study-store.js';

function generateRandomPin() {
  // Generate 1000–9999 so there is never a leading zero (matching teacher convention)
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(1000 + (buf[0] % 9000));
}

export async function onRequestPost(context) {
  const { request, env, params } = context;
  if (!(await isAuthenticatedTeacher(request, env))) {
    return jsonResponse({ error: 'Teacher authentication required' }, 403);
  }

  const studentId = String(params?.id || '').trim();
  if (!studentId) {
    return jsonResponse({ error: 'Student ID is required' }, 400);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  let newPin;
  if (body?.pin !== undefined && body?.pin !== null && String(body.pin).trim() !== '') {
    newPin = normalizePin(body.pin);
    if (!newPin) {
      return jsonResponse({ error: 'PIN must be a 4-digit number.' }, 400);
    }
  } else {
    newPin = generateRandomPin();
  }

  try {
    const store = getStudyStore(env);
    const updated = await store.resetStudentPin(studentId, newPin);
    if (!updated) {
      return jsonResponse({ error: 'Student not found' }, 404);
    }
    return jsonResponse({ ok: true, ...updated }, 200);
  } catch {
    return jsonResponse({ error: 'Failed to reset student PIN' }, 500);
  }
}
