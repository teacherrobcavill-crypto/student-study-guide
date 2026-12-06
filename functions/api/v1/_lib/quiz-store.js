import { jsonResponse, normalizeStudentKey } from './auth.js';
import { normalizeLessonKey } from './lesson-keys.js';
import { ensureSchema as runSchemaInit } from './schema.js';

const initializedDbs = new WeakSet();

export async function ensureSchemaMemoized(db) {
  if (!db) {
    throw new Error('D1 database binding (env.DB) is not configured');
  }
  if (initializedDbs.has(db)) return;
  await runSchemaInit(db);
  initializedDbs.add(db);
}

export async function streamPresetResponse(db, downloadId) {
  await ensureSchemaMemoized(db);
  const row = await db
    .prepare(`SELECT preset_name, preset_data FROM slides_quiz_responses WHERE id = ?`)
    .bind(downloadId)
    .first();

  if (!row || !row.preset_data) {
    return jsonResponse({ error: 'Attached file not found' }, 404);
  }

  const safeName = (row.preset_name || 'attachment.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
  return new Response(row.preset_data, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Cache-Control': 'no-store'
    }
  });
}

export async function loadStudentMatchedKeys(db, session) {
  const { results: aliasRows } = await db
    .prepare(`SELECT alias_key FROM student_aliases WHERE student_id = ?`)
    .bind(session.studentId)
    .all();

  const matchedKeys = new Set([session.studentKey]);
  for (const row of aliasRows || []) {
    if (row.alias_key) matchedKeys.add(row.alias_key);
  }
  return matchedKeys;
}

export function attributeAndFormatStudentResponses(rows, session, matchedKeys) {
  const mine = [];
  for (const row of rows || []) {
    const directMatch = row.student_id && row.student_id === session.studentId;
    const keyMatch = !row.student_id && matchedKeys.has(normalizeStudentKey(row.student_name));
    if (!directMatch && !keyMatch) continue;

    let answers = {};
    try {
      answers = JSON.parse(row.answers_json);
    } catch {
      answers = {};
    }
    mine.push({
      id: row.id,
      lesson: normalizeLessonKey(row.lesson),
      score: row.score,
      total: row.total,
      answers,
      createdAt: row.created_at
    });
  }
  return mine;
}
