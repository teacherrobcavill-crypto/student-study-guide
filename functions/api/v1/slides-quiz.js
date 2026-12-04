import {
  getAuthenticatedStudent,
  getTeacherPasscode,
  isAuthenticatedTeacher,
  jsonResponse
} from './_lib/auth.js';
import { expandLessonKeyFilter, normalizeLessonKey } from './_lib/lesson-keys.js';
import { ensureSchema } from './_lib/schema.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pin = (url.searchParams.get('pin') || '').trim();
  const isTeacher = (await isAuthenticatedTeacher(request, env)) || (pin && pin === getTeacherPasscode(env));

  if (!isTeacher) {
    return jsonResponse({ error: 'Valid Teacher authentication required' }, 403);
  }

  const downloadId = (url.searchParams.get('downloadPreset') || '').trim();
  if (downloadId) {
    try {
      await ensureSchema(env.DB);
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
    } catch (err) {
      console.error(JSON.stringify({ event: 'slides_quiz_download_error', error: err?.message || String(err) }));
      return jsonResponse({ error: 'Failed to download attached file' }, 500);
    }
  }

  const filterKeys = expandLessonKeyFilter(url.searchParams.get('lesson') || '');
  const baseSelect = `SELECT id, lesson, student_name, student_id, score, total, answers_json, preset_name,
        CASE WHEN preset_data IS NOT NULL AND preset_data != '' THEN 1 ELSE 0 END AS has_preset,
        created_at
      FROM slides_quiz_responses`;

  try {
    await ensureSchema(env.DB);
    let stmt;
    if (filterKeys.length > 0) {
      const placeholders = filterKeys.map(() => '?').join(', ');
      const includeBlankSynthesis = filterKeys.includes('synthesis:lesson-1')
        ? " OR lesson IS NULL OR TRIM(lesson) = ''"
        : '';
      stmt = env.DB.prepare(
        `${baseSelect}
         WHERE (lesson IN (${placeholders})${includeBlankSynthesis})
         ORDER BY created_at DESC
         LIMIT 500`
      ).bind(...filterKeys);
    } else {
      stmt = env.DB.prepare(
        `${baseSelect}
         ORDER BY created_at DESC
         LIMIT 500`
      );
    }
    const { results } = await stmt.all();

    const responses = (results || []).map((row) => {
      let answers = {};
      try { answers = JSON.parse(row.answers_json); } catch (_) {}
      return {
        id: row.id,
        lesson: normalizeLessonKey(row.lesson),
        studentName: row.student_name,
        studentId: row.student_id || null,
        score: row.score,
        total: row.total,
        answers,
        presetName: row.preset_name || null,
        hasPreset: Boolean(row.has_preset),
        createdAt: row.created_at
      };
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
  const lesson = normalizeLessonKey(rawLesson);
  const score = Number.isFinite(Number(body?.score)) ? Number(body.score) : 0;
  const total = Number.isFinite(Number(body?.total)) ? Number(body.total) : 5;
  const answers = body?.answers && typeof body.answers === 'object' ? body.answers : {};
  const presetName = typeof body?.presetName === 'string' && body.presetName.trim()
    ? body.presetName.trim().slice(0, 120)
    : null;
  const presetData = typeof body?.presetData === 'string' && body.presetData.length > 0
    ? body.presetData.slice(0, 5000000)
    : null;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  try {
    await ensureSchema(env.DB);
    await env.DB.prepare(
      `INSERT INTO slides_quiz_responses (id, lesson, student_name, student_id, score, total, answers_json, preset_name, preset_data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, lesson, studentName, studentSession.studentId, score, total, JSON.stringify(answers), presetName, presetData, createdAt)
      .run();

    return jsonResponse({ ok: true, id, lesson, studentId: studentSession.studentId, createdAt }, 201);
  } catch (err) {
    console.error(JSON.stringify({ event: 'slides_quiz_post_error', error: err?.message || String(err) }));
    return jsonResponse({ error: 'Failed to save quiz response' }, 500);
  }
}
