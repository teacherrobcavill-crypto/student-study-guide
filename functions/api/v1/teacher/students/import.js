import {
  isAuthenticatedTeacher,
  jsonResponse,
  normalizeEmail,
  normalizePin,
  normalizeStudentKey
} from '../../_lib/auth.js';
import { getStudyStore } from '../../_lib/study-store.js';

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseRosterCsv(csvText) {
  const lines = String(csvText || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rows: [], errors: [{ row: 0, message: 'CSV is empty.' }] };
  }

  let startIdx = 0;
  let emailIdx = 0;
  let nameIdx = 1;
  let pinIdx = 2;

  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  if (firstCells.includes('email') && firstCells.includes('name')) {
    emailIdx = firstCells.indexOf('email');
    nameIdx = firstCells.indexOf('name');
    pinIdx = firstCells.findIndex((c) => c === 'pin' || c === 'passcode' || c === 'code');
    if (pinIdx === -1) pinIdx = 2;
    startIdx = 1;
  }

  const rows = [];
  const errors = [];

  for (let i = startIdx; i < lines.length; i++) {
    const rowNum = i + 1;
    const cols = parseCsvLine(lines[i]);
    const email = normalizeEmail(cols[emailIdx] || '');
    const name = String(cols[nameIdx] || '').trim();
    const rawPin = cols[pinIdx] ?? '';
    const pin = normalizePin(rawPin);

    if (!email || !email.includes('@')) {
      errors.push({ row: rowNum, message: `Invalid or missing email: "${cols[emailIdx] || ''}"` });
      continue;
    }
    if (!name) {
      errors.push({ row: rowNum, message: `Missing student name for ${email}` });
      continue;
    }
    if (!pin) {
      errors.push({ row: rowNum, message: `Invalid PIN "${rawPin}" for ${email} (must be 1–4 digits)` });
      continue;
    }

    rows.push({
      email,
      name,
      studentKey: normalizeStudentKey(name),
      pin
    });
  }

  return { rows, errors };
}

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

  const csvText = typeof body?.csv === 'string' ? body.csv : '';
  const overwritePins = Boolean(body?.overwritePins);
  const { rows, errors } = parseRosterCsv(csvText);

  if (rows.length === 0) {
    return jsonResponse({ ok: false, inserted: 0, updated: 0, errors }, 400);
  }

  try {
    const store = getStudyStore(env);
    const { inserted, updated } = await store.importRosterRows(rows, { overwritePins });
    return jsonResponse({ ok: true, inserted, updated, errors }, 200);
  } catch {
    return jsonResponse({ error: 'Failed to import roster CSV' }, 500);
  }
}
