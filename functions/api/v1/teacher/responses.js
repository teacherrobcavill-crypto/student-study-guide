import {
  isAuthenticatedTeacher,
  jsonResponse,
  normalizeStudentKey
} from '../_lib/auth.js';
import { normalizeLessonKey } from '../_lib/lesson-keys.js';
import { ensureSchema } from '../_lib/schema.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!(await isAuthenticatedTeacher(request, env))) {
    return jsonResponse({ error: 'Teacher authentication required' }, 403);
  }

  const url = new URL(request.url);
  const downloadId = (url.searchParams.get('downloadPreset') || '').trim();

  try {
    await ensureSchema(env.DB);

    if (downloadId) {
      const row = await env.DB.prepare(
        `SELECT preset_name, preset_data FROM slides_quiz_responses WHERE id = ?`
      ).bind(downloadId).first();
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

    const [{ results: studentRows }, { results: aliasRows }, { results: respRows }] = await Promise.all([
      env.DB.prepare(`SELECT id, email, name, student_key FROM students`).all(),
      env.DB.prepare(`SELECT id, alias_key, raw_name, student_id FROM student_aliases`).all(),
      env.DB.prepare(
        `SELECT id, lesson, student_name, student_id, score, total, answers_json, preset_name,
                CASE WHEN preset_data IS NOT NULL AND preset_data != '' THEN 1 ELSE 0 END AS has_preset,
                created_at
         FROM slides_quiz_responses
         ORDER BY created_at DESC
         LIMIT 1000`
      ).all()
    ]);

    const studentById = new Map();
    const studentsByKey = new Map();
    for (const s of studentRows || []) {
      studentById.set(s.id, s);
      const list = studentsByKey.get(s.student_key) || [];
      list.push(s);
      studentsByKey.set(s.student_key, list);
    }

    const aliasByKey = new Map();
    for (const a of aliasRows || []) {
      aliasByKey.set(a.alias_key, a.student_id);
    }

    const unmatchedMap = new Map();
    const responses = (respRows || []).map((row) => {
      const canonicalLesson = normalizeLessonKey(row.lesson);
      let matched = null;
      if (row.student_id && studentById.has(row.student_id)) {
        matched = studentById.get(row.student_id);
      } else {
        const key = normalizeStudentKey(row.student_name);
        if (aliasByKey.has(key) && studentById.has(aliasByKey.get(key))) {
          matched = studentById.get(aliasByKey.get(key));
        } else {
          const byKey = studentsByKey.get(key) || [];
          if (byKey.length === 1) {
            matched = byKey[0];
          }
        }
      }

      if (!matched) {
        const key = normalizeStudentKey(row.student_name);
        const existing = unmatchedMap.get(key) || {
          aliasKey: key,
          rawName: row.student_name,
          count: 0,
          lessons: new Set()
        };
        existing.count += 1;
        existing.lessons.add(canonicalLesson);
        unmatchedMap.set(key, existing);
      }

      let answers = {};
      try { answers = JSON.parse(row.answers_json); } catch (_) {}

      return {
        id: row.id,
        lesson: canonicalLesson,
        studentName: row.student_name,
        matchedStudentId: matched ? matched.id : null,
        matchedStudentName: matched ? matched.name : null,
        matchedStudentEmail: matched ? matched.email : null,
        score: row.score,
        total: row.total,
        percentage: row.total > 0 ? Math.round((row.score / row.total) * 100) : 0,
        answers,
        presetName: row.preset_name || null,
        hasPreset: Boolean(row.has_preset),
        createdAt: row.created_at
      };
    });

    const unmatchedNames = Array.from(unmatchedMap.values())
      .map((u) => ({
        aliasKey: u.aliasKey,
        rawName: u.rawName,
        count: u.count,
        lessons: Array.from(u.lessons)
      }))
      .sort((a, b) => b.count - a.count);

    return jsonResponse({ responses, unmatchedNames }, 200);
  } catch (err) {
    console.error(JSON.stringify({ event: 'teacher_responses_get_error', error: err?.message || String(err) }));
    return jsonResponse({ error: 'Failed to load teacher responses' }, 500);
  }
}
