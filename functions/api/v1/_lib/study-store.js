import {
  hashPin,
  jsonResponse,
  normalizeEmail,
  normalizeStudentKey
} from './auth.js';
import { expandLessonKeyFilter, normalizeLessonKey } from './curriculum-schema.js';
import { ensureSchema } from './schema.js';

const schemaPromises = new WeakMap();

async function ensureSchemaOnce(db) {
  if (!db) {
    throw new Error('D1 database binding (env.DB) is not configured');
  }
  let promise = schemaPromises.get(db);
  if (!promise) {
    promise = Promise.resolve()
      .then(() => ensureSchema(db))
      .catch((err) => {
        schemaPromises.delete(db);
        throw err;
      });
    schemaPromises.set(db, promise);
  }
  return promise;
}

function parseAnswersJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * Single authoritative attribution algorithm for historical Quiz Responses.
 * Priority:
 *  1. Direct student_id foreign key match
 *  2. Explicit teacher-approved Student Alias match
 *  3. Unique Student Key match (prevents cross-student leakage when two Students share a name)
 */
export function resolveStudentAttribution(row, { studentById, studentsByKey, aliasByKey }) {
  if (row.student_id && studentById.has(row.student_id)) {
    return studentById.get(row.student_id);
  }
  const key = normalizeStudentKey(row.student_name);
  const aliasedId = aliasByKey.get(key);
  if (aliasedId && studentById.has(aliasedId)) {
    return studentById.get(aliasedId);
  }
  const byKey = studentsByKey.get(key) || [];
  if (byKey.length === 1) {
    return byKey[0];
  }
  return null;
}

function buildAttributionIndex(studentRows, aliasRows) {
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
  return { studentById, studentsByKey, aliasByKey };
}

export function buildPresetDownloadResponse(attachment) {
  if (!attachment || !attachment.presetData) {
    return jsonResponse({ error: 'Attached file not found' }, 404);
  }
  const safeName = (attachment.presetName || 'attachment.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
  return new Response(attachment.presetData, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Cache-Control': 'no-store'
    }
  });
}

export function createStudyStore(db) {
  return {
    async getPresetAttachment(responseId) {
      await ensureSchemaOnce(db);
      const row = await db
        .prepare(`SELECT preset_name, preset_data FROM slides_quiz_responses WHERE id = ?`)
        .bind(responseId)
        .first();
      if (!row || !row.preset_data) return null;
      return { presetName: row.preset_name || null, presetData: row.preset_data };
    },

    async listSlidesQuizResponses({ lessonFilter = '' } = {}) {
      await ensureSchemaOnce(db);
      const filterKeys = expandLessonKeyFilter(lessonFilter);
      const baseSelect = `SELECT id, lesson, student_name, student_id, score, total, answers_json, preset_name,
        CASE WHEN preset_data IS NOT NULL AND preset_data != '' THEN 1 ELSE 0 END AS has_preset,
        created_at
      FROM slides_quiz_responses`;

      let stmt;
      if (filterKeys.length > 0) {
        const placeholders = filterKeys.map(() => '?').join(', ');
        const includeBlankSynthesis = filterKeys.includes('synthesis:lesson-1')
          ? " OR lesson IS NULL OR TRIM(lesson) = ''"
          : '';
        stmt = db
          .prepare(
            `${baseSelect}
             WHERE (lesson IN (${placeholders})${includeBlankSynthesis})
             ORDER BY created_at DESC
             LIMIT 500`
          )
          .bind(...filterKeys);
      } else {
        stmt = db.prepare(
          `${baseSelect}
           ORDER BY created_at DESC
           LIMIT 500`
        );
      }
      const { results } = await stmt.all();

      return (results || []).map((row) => ({
        id: row.id,
        lesson: normalizeLessonKey(row.lesson),
        studentName: row.student_name,
        studentId: row.student_id || null,
        score: row.score,
        total: row.total,
        answers: parseAnswersJson(row.answers_json),
        presetName: row.preset_name || null,
        hasPreset: Boolean(row.has_preset),
        createdAt: row.created_at
      }));
    },

    async recordQuizResponse({
      lesson,
      studentName,
      studentId,
      score,
      total,
      answers,
      presetName = null,
      presetData = null
    }) {
      await ensureSchemaOnce(db);
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const canonicalLesson = normalizeLessonKey(lesson);

      await db
        .prepare(
          `INSERT INTO slides_quiz_responses (id, lesson, student_name, student_id, score, total, answers_json, preset_name, preset_data, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          canonicalLesson,
          studentName,
          studentId,
          score,
          total,
          JSON.stringify(answers),
          presetName,
          presetData,
          createdAt
        )
        .run();

      return { id, lesson: canonicalLesson, studentId, createdAt };
    },

    async listStudentResponses(studentId, fallbackStudent = null) {
      await ensureSchemaOnce(db);
      const [{ results: studentRows }, { results: aliasRows }, { results: respRows }] = await Promise.all([
        db.prepare(`SELECT id, email, name, student_key FROM students`).all(),
        db.prepare(`SELECT id, alias_key, raw_name, student_id FROM student_aliases`).all(),
        db
          .prepare(
            `SELECT id, lesson, student_name, student_id, score, total, answers_json, created_at
             FROM slides_quiz_responses
             ORDER BY created_at DESC
             LIMIT 1000`
          )
          .all()
      ]);

      const effectiveStudents =
        Array.isArray(studentRows) && studentRows.length > 0
          ? studentRows
          : fallbackStudent
            ? [
                {
                  id: fallbackStudent.studentId,
                  email: fallbackStudent.email,
                  name: fallbackStudent.name,
                  student_key: fallbackStudent.studentKey
                }
              ]
            : [];

      const index = buildAttributionIndex(effectiveStudents, aliasRows);
      const mine = [];

      for (const row of respRows || []) {
        const matched = resolveStudentAttribution(row, index);
        if (!matched || matched.id !== studentId) continue;
        mine.push({
          id: row.id,
          lesson: normalizeLessonKey(row.lesson),
          score: row.score,
          total: row.total,
          answers: parseAnswersJson(row.answers_json),
          createdAt: row.created_at
        });
      }
      return mine;
    },

    async listTeacherResponsesWithUnmatched() {
      await ensureSchemaOnce(db);
      const [{ results: studentRows }, { results: aliasRows }, { results: respRows }] = await Promise.all([
        db.prepare(`SELECT id, email, name, student_key FROM students`).all(),
        db.prepare(`SELECT id, alias_key, raw_name, student_id FROM student_aliases`).all(),
        db
          .prepare(
            `SELECT id, lesson, student_name, student_id, score, total, answers_json, preset_name,
                    CASE WHEN preset_data IS NOT NULL AND preset_data != '' THEN 1 ELSE 0 END AS has_preset,
                    created_at
             FROM slides_quiz_responses
             ORDER BY created_at DESC
             LIMIT 1000`
          )
          .all()
      ]);

      const index = buildAttributionIndex(studentRows, aliasRows);
      const unmatchedMap = new Map();

      const responses = (respRows || []).map((row) => {
        const canonicalLesson = normalizeLessonKey(row.lesson);
        const matched = resolveStudentAttribution(row, index);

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
          answers: parseAnswersJson(row.answers_json),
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

      return { responses, unmatchedNames };
    },

    async findStudentsForLogin({ email = '', identifier = '' }) {
      await ensureSchemaOnce(db);
      const lookupEmail = email || (identifier.includes('@') ? identifier : '');
      if (lookupEmail) {
        const row = await db
          .prepare(`SELECT id, email, name, student_key, pin_hash, pin_salt FROM students WHERE email = ?`)
          .bind(normalizeEmail(lookupEmail))
          .first();
        return { lookupEmail, candidates: row ? [row] : [] };
      }
      const studentKey = normalizeStudentKey(identifier);
      const { results } = await db
        .prepare(`SELECT id, email, name, student_key, pin_hash, pin_salt FROM students WHERE student_key = ?`)
        .bind(studentKey)
        .all();
      return { lookupEmail: '', candidates: results || [] };
    },

    async listRosterWithAliases() {
      await ensureSchemaOnce(db);
      const [{ results: studentRows }, { results: aliasRows }] = await Promise.all([
        db
          .prepare(
            `SELECT id, email, name, student_key, created_at, updated_at
             FROM students
             ORDER BY name COLLATE NOCASE ASC`
          )
          .all(),
        db
          .prepare(
            `SELECT id, alias_key, raw_name, student_id, created_at
             FROM student_aliases
             ORDER BY raw_name COLLATE NOCASE ASC`
          )
          .all()
      ]);

      const aliasesByStudent = new Map();
      for (const a of aliasRows || []) {
        const list = aliasesByStudent.get(a.student_id) || [];
        list.push({ id: a.id, aliasKey: a.alias_key, rawName: a.raw_name, createdAt: a.created_at });
        aliasesByStudent.set(a.student_id, list);
      }

      return (studentRows || []).map((s) => ({
        id: s.id,
        email: s.email,
        name: s.name,
        studentKey: s.student_key,
        aliases: aliasesByStudent.get(s.id) || [],
        createdAt: s.created_at,
        updatedAt: s.updated_at
      }));
    },

    async importRosterRows(rows, { overwritePins = false } = {}) {
      await ensureSchemaOnce(db);
      const now = new Date().toISOString();
      let inserted = 0;
      let updated = 0;

      for (const r of rows) {
        const existing = await db.prepare(`SELECT id FROM students WHERE email = ?`).bind(r.email).first();

        if (existing) {
          if (overwritePins) {
            const { pinHash, pinSalt } = await hashPin(r.pin);
            await db
              .prepare(
                `UPDATE students SET name = ?, student_key = ?, pin_hash = ?, pin_salt = ?, updated_at = ? WHERE id = ?`
              )
              .bind(r.name, r.studentKey, pinHash, pinSalt, now, existing.id)
              .run();
          } else {
            await db
              .prepare(`UPDATE students SET name = ?, student_key = ?, updated_at = ? WHERE id = ?`)
              .bind(r.name, r.studentKey, now, existing.id)
              .run();
          }
          updated++;
        } else {
          const { pinHash, pinSalt } = await hashPin(r.pin);
          await db
            .prepare(
              `INSERT INTO students (id, email, name, student_key, pin_hash, pin_salt, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(crypto.randomUUID(), r.email, r.name, r.studentKey, pinHash, pinSalt, now, now)
            .run();
          inserted++;
        }
      }

      return { inserted, updated };
    },

    async resetStudentPin(studentId, newPin) {
      await ensureSchemaOnce(db);
      const existing = await db.prepare(`SELECT id, name FROM students WHERE id = ?`).bind(studentId).first();
      if (!existing) return null;

      const { pinHash, pinSalt } = await hashPin(newPin);
      await db
        .prepare(`UPDATE students SET pin_hash = ?, pin_salt = ?, updated_at = ? WHERE id = ?`)
        .bind(pinHash, pinSalt, new Date().toISOString(), studentId)
        .run();

      return { studentId, studentName: existing.name, pin: newPin };
    },

    async upsertStudentAlias({ rawName, studentId }) {
      await ensureSchemaOnce(db);
      const student = await db.prepare(`SELECT id, name FROM students WHERE id = ?`).bind(studentId).first();
      if (!student) return null;

      const aliasKey = normalizeStudentKey(rawName);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      await db
        .prepare(
          `INSERT INTO student_aliases (id, alias_key, raw_name, student_id, created_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(alias_key) DO UPDATE SET raw_name = excluded.raw_name, student_id = excluded.student_id`
        )
        .bind(id, aliasKey, rawName, studentId, now)
        .run();

      return { aliasKey, rawName, studentId, studentName: student.name };
    },

    async deleteStudentAlias(aliasId) {
      await ensureSchemaOnce(db);
      await db.prepare(`DELETE FROM student_aliases WHERE id = ?`).bind(aliasId).run();
    }
  };
}

/**
 * In-memory adapter satisfying the exact same Study Store interface for fast, SQL-free tests.
 */
export function createInMemoryStudyStore({ students = [], aliases = [], responses = [] } = {}) {
  const studentRows = students.map((s) => ({ ...s }));
  const aliasRows = aliases.map((a) => ({ ...a }));
  const responseRows = responses.map((r) => ({ ...r }));

  return {
    _state: { students: studentRows, aliases: aliasRows, responses: responseRows },

    async getPresetAttachment(responseId) {
      const row = responseRows.find((r) => r.id === responseId);
      if (!row || !row.preset_data) return null;
      return { presetName: row.preset_name || null, presetData: row.preset_data };
    },

    async listSlidesQuizResponses({ lessonFilter = '' } = {}) {
      const filterKeys = expandLessonKeyFilter(lessonFilter);
      const includeBlankSynthesis = filterKeys.includes('synthesis:lesson-1');
      const filtered =
        filterKeys.length > 0
          ? responseRows.filter(
              (r) =>
                filterKeys.includes(r.lesson) ||
                (includeBlankSynthesis && (!r.lesson || !String(r.lesson).trim()))
            )
          : responseRows;

      return [...filtered]
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, 500)
        .map((row) => ({
          id: row.id,
          lesson: normalizeLessonKey(row.lesson),
          studentName: row.student_name,
          studentId: row.student_id || null,
          score: row.score,
          total: row.total,
          answers: parseAnswersJson(row.answers_json),
          presetName: row.preset_name || null,
          hasPreset: Boolean(row.preset_data),
          createdAt: row.created_at
        }));
    },

    async recordQuizResponse({
      lesson,
      studentName,
      studentId,
      score,
      total,
      answers,
      presetName = null,
      presetData = null
    }) {
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const canonicalLesson = normalizeLessonKey(lesson);
      responseRows.push({
        id,
        lesson: canonicalLesson,
        student_name: studentName,
        student_id: studentId,
        score,
        total,
        answers_json: JSON.stringify(answers),
        preset_name: presetName,
        preset_data: presetData,
        created_at: createdAt
      });
      return { id, lesson: canonicalLesson, studentId, createdAt };
    },

    async listStudentResponses(studentId) {
      const index = buildAttributionIndex(studentRows, aliasRows);
      return [...responseRows]
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .filter((row) => {
          const matched = resolveStudentAttribution(row, index);
          return matched && matched.id === studentId;
        })
        .map((row) => ({
          id: row.id,
          lesson: normalizeLessonKey(row.lesson),
          score: row.score,
          total: row.total,
          answers: parseAnswersJson(row.answers_json),
          createdAt: row.created_at
        }));
    },

    async listTeacherResponsesWithUnmatched() {
      const index = buildAttributionIndex(studentRows, aliasRows);
      const unmatchedMap = new Map();
      const sorted = [...responseRows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

      const mapped = sorted.map((row) => {
        const canonicalLesson = normalizeLessonKey(row.lesson);
        const matched = resolveStudentAttribution(row, index);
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
          answers: parseAnswersJson(row.answers_json),
          presetName: row.preset_name || null,
          hasPreset: Boolean(row.preset_data),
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

      return { responses: mapped, unmatchedNames };
    },

    async findStudentsForLogin({ email = '', identifier = '' }) {
      const lookupEmail = email || (identifier.includes('@') ? identifier : '');
      if (lookupEmail) {
        const norm = normalizeEmail(lookupEmail);
        const match = studentRows.find((s) => s.email === norm);
        return { lookupEmail, candidates: match ? [match] : [] };
      }
      const key = normalizeStudentKey(identifier);
      return { lookupEmail: '', candidates: studentRows.filter((s) => s.student_key === key) };
    },

    async listRosterWithAliases() {
      const aliasesByStudent = new Map();
      for (const a of [...aliasRows].sort((a, b) => a.raw_name.localeCompare(b.raw_name))) {
        const list = aliasesByStudent.get(a.student_id) || [];
        list.push({ id: a.id, aliasKey: a.alias_key, rawName: a.raw_name, createdAt: a.created_at });
        aliasesByStudent.set(a.student_id, list);
      }
      return [...studentRows]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => ({
          id: s.id,
          email: s.email,
          name: s.name,
          studentKey: s.student_key,
          aliases: aliasesByStudent.get(s.id) || [],
          createdAt: s.created_at,
          updatedAt: s.updated_at
        }));
    },

    async importRosterRows(rows, { overwritePins = false } = {}) {
      const now = new Date().toISOString();
      let inserted = 0;
      let updated = 0;
      for (const r of rows) {
        const existing = studentRows.find((s) => s.email === r.email);
        if (existing) {
          existing.name = r.name;
          existing.student_key = r.studentKey;
          existing.updated_at = now;
          if (overwritePins) {
            const { pinHash, pinSalt } = await hashPin(r.pin);
            existing.pin_hash = pinHash;
            existing.pin_salt = pinSalt;
          }
          updated++;
        } else {
          const { pinHash, pinSalt } = await hashPin(r.pin);
          studentRows.push({
            id: crypto.randomUUID(),
            email: r.email,
            name: r.name,
            student_key: r.studentKey,
            pin_hash: pinHash,
            pin_salt: pinSalt,
            created_at: now,
            updated_at: now
          });
          inserted++;
        }
      }
      return { inserted, updated };
    },

    async resetStudentPin(studentId, newPin) {
      const existing = studentRows.find((s) => s.id === studentId);
      if (!existing) return null;
      const { pinHash, pinSalt } = await hashPin(newPin);
      existing.pin_hash = pinHash;
      existing.pin_salt = pinSalt;
      existing.updated_at = new Date().toISOString();
      return { studentId, studentName: existing.name, pin: newPin };
    },

    async upsertStudentAlias({ rawName, studentId }) {
      const student = studentRows.find((s) => s.id === studentId);
      if (!student) return null;
      const aliasKey = normalizeStudentKey(rawName);
      const existing = aliasRows.find((a) => a.alias_key === aliasKey);
      if (existing) {
        existing.raw_name = rawName;
        existing.student_id = studentId;
      } else {
        aliasRows.push({
          id: crypto.randomUUID(),
          alias_key: aliasKey,
          raw_name: rawName,
          student_id: studentId,
          created_at: new Date().toISOString()
        });
      }
      return { aliasKey, rawName, studentId, studentName: student.name };
    },

    async deleteStudentAlias(aliasId) {
      const idx = aliasRows.findIndex((a) => a.id === aliasId);
      if (idx !== -1) aliasRows.splice(idx, 1);
    }
  };
}

export function getStudyStore(env) {
  if (env?.STUDY_STORE) return env.STUDY_STORE;
  return createStudyStore(env?.DB);
}
