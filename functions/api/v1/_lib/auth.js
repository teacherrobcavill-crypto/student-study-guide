const PBKDF2_ITERATIONS = 100000;
const STUDENT_COOKIE = 'ssg_student';
const TEACHER_COOKIE = 'ssg_teacher';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 days

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

export function normalizeStudentKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function normalizePin(raw) {
  const cleaned = String(raw ?? '').trim();
  if (!/^\d{1,4}$/.test(cleaned)) {
    return null;
  }
  return cleaned.padStart(4, '0');
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(b64) {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPin(pin, existingSaltHex = null) {
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(pin)),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );

  return {
    pinHash: bytesToHex(new Uint8Array(derived)),
    pinSalt: saltHex
  };
}

export async function verifyPin(pin, expectedHashHex, saltHex) {
  if (!expectedHashHex || !saltHex) return false;
  const { pinHash } = await hashPin(pin, saltHex);
  return timingSafeEqual(pinHash, expectedHashHex);
}

export function getSessionSecret(env) {
  return env?.SESSION_SECRET || 'dev-insecure-session-secret-change-in-cloudflare-pages';
}

export function getTeacherPasscode(env) {
  return String(env?.TEACHER_PASSCODE || '01823').trim();
}

async function hmacSign(message, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export async function createSessionToken(payload, secret) {
  const fullPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS
  };
  const encoded = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = await hmacSign(encoded, secret);
  return `${encoded}.${sig}`;
}

export async function verifySessionToken(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = await hmacSign(encoded, secret);
  if (!timingSafeEqual(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(encoded));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(request) {
  const header = request.headers.get('Cookie') || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

export function buildSetCookie(name, value, request, maxAge = SESSION_MAX_AGE_SECONDS) {
  const isHttps = new URL(request.url).protocol === 'https:';
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearCookie(name, request) {
  return buildSetCookie(name, '', request, 0);
}

export async function getAuthenticatedStudent(request, env) {
  const cookies = parseCookies(request);
  const token = cookies[STUDENT_COOKIE];
  if (!token) return null;
  const payload = await verifySessionToken(token, getSessionSecret(env));
  if (!payload || payload.role !== 'student' || !payload.studentId) return null;
  return payload;
}

export async function isAuthenticatedTeacher(request, env) {
  const cookies = parseCookies(request);
  const token = cookies[TEACHER_COOKIE];
  if (!token) return false;
  const payload = await verifySessionToken(token, getSessionSecret(env));
  return Boolean(payload && payload.role === 'teacher');
}

export async function requireTeacher(request, env, status = 401) {
  const ok = await isAuthenticatedTeacher(request, env);
  if (!ok) {
    return jsonResponse({ error: 'Teacher authentication required.' }, status);
  }
  return null;
}

export { STUDENT_COOKIE, TEACHER_COOKIE };
