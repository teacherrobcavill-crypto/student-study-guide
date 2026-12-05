import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { onRequestGet as slidesQuizGet, onRequestPost as slidesQuizPost } from '../functions/api/v1/slides-quiz.js';
import { onRequestGet as studentResponsesGet } from '../functions/api/v1/student/responses.js';
import { onRequestGet as teacherResponsesGet } from '../functions/api/v1/teacher/responses.js';
import {
  normalizeLessonKey,
  expandLessonKeyFilter,
  LEGACY_TO_CANONICAL_LESSON_KEY
} from '../functions/api/v1/_lib/lesson-keys.js';
import { createSessionToken, getSessionSecret, STUDENT_COOKIE } from '../functions/api/v1/_lib/auth.js';

function createMockDb(seedRows = []) {
  const inserted = [];
  const queryLog = [];
  const db = {
    inserted,
    queryLog,
    prepare(sql) {
      let boundArgs = [];
      return {
        bind(...args) {
          boundArgs = args;
          return this;
        },
        async all() {
          queryLog.push({ sql, boundArgs });
          if (sql.includes('PRAGMA table_info(slides_quiz_responses)')) {
            return {
              results: [
                { name: 'id' },
                { name: 'lesson' },
                { name: 'student_name' },
                { name: 'student_id' },
                { name: 'score' },
                { name: 'total' },
                { name: 'answers_json' },
                { name: 'preset_name' },
                { name: 'preset_data' },
                { name: 'created_at' }
              ]
            };
          }
          if (sql.includes('FROM student_aliases') || sql.includes('FROM students')) {
            return { results: [] };
          }
          if (sql.includes('FROM slides_quiz_responses')) {
            if (sql.includes('lesson IN (')) {
              const allowed = new Set(boundArgs);
              const includeBlank = sql.includes('lesson IS NULL OR TRIM(lesson)');
              return {
                results: seedRows.filter((r) => {
                  if (allowed.has(r.lesson)) return true;
                  if (includeBlank && (r.lesson == null || String(r.lesson).trim() === '')) return true;
                  return false;
                })
              };
            }
            return { results: seedRows };
          }
          return { results: [] };
        },
        async first() {
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO slides_quiz_responses')) {
            inserted.push({
              id: boundArgs[0],
              lesson: boundArgs[1],
              student_name: boundArgs[2],
              student_id: boundArgs[3],
              score: boundArgs[4],
              total: boundArgs[5],
              answers_json: boundArgs[6],
              preset_name: boundArgs[7],
              preset_data: boundArgs[8],
              created_at: boundArgs[9]
            });
          }
          return { success: true };
        }
      };
    }
  };
  return db;
}

test('normalizeLessonKey & expandLessonKeyFilter map legacy Synthesis keys to canonical keys', () => {
  assert.equal(LEGACY_TO_CANONICAL_LESSON_KEY.lesson1, 'synthesis:lesson-1');
  assert.equal(LEGACY_TO_CANONICAL_LESSON_KEY.lesson2, 'synthesis:lesson-2');
  assert.equal(LEGACY_TO_CANONICAL_LESSON_KEY.lesson3, 'synthesis:lesson-3');
  assert.equal(LEGACY_TO_CANONICAL_LESSON_KEY['year1-eot'], 'synthesis:assessment');

  assert.equal(normalizeLessonKey('lesson1'), 'synthesis:lesson-1');
  assert.equal(normalizeLessonKey('lesson2'), 'synthesis:lesson-2');
  assert.equal(normalizeLessonKey('lesson3'), 'synthesis:lesson-3');
  assert.equal(normalizeLessonKey('year1-eot'), 'synthesis:assessment');
  assert.equal(normalizeLessonKey(''), 'synthesis:lesson-1');
  assert.equal(normalizeLessonKey('recording-microphones:lesson-1'), 'recording-microphones:lesson-1');

  assert.deepEqual(expandLessonKeyFilter('synthesis:lesson-1'), ['synthesis:lesson-1', 'lesson1']);
  assert.deepEqual(expandLessonKeyFilter('lesson2'), ['synthesis:lesson-2', 'lesson2']);
  assert.deepEqual(expandLessonKeyFilter('recording-microphones:lesson-1'), ['recording-microphones:lesson-1']);
  assert.deepEqual(expandLessonKeyFilter('all'), []);
});

test('slides-quiz POST preserves long canonical lessonKeys and canonicalizes legacy keys', async () => {
  const env = { SESSION_SECRET: 'test-secret-key-for-unit-tests-1234', DB: createMockDb() };
  const token = await createSessionToken(
    {
      role: 'student',
      studentId: 'stu-123',
      name: 'Ada Lovelace',
      email: 'ada@school.example',
      studentKey: 'ada lovelace'
    },
    getSessionSecret(env)
  );

  const longKey = 'history-development-of-recording:assessment';
  assert.ok(longKey.length > 32, 'Test key must exceed old 32-char limit');

  const req1 = new Request('https://example.com/api/v1/slides-quiz', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `${STUDENT_COOKIE}=${encodeURIComponent(token)}`
    },
    body: JSON.stringify({
      lesson: longKey,
      score: 4,
      total: 4,
      answers: { q1: { chosen: 'A', correct: true } }
    })
  });

  const res1 = await slidesQuizPost({ request: req1, env });
  assert.equal(res1.status, 201);
  const data1 = await res1.json();
  assert.equal(data1.lesson, longKey);
  assert.equal(env.DB.inserted[0].lesson, longKey);

  const req2 = new Request('https://example.com/api/v1/slides-quiz', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `${STUDENT_COOKIE}=${encodeURIComponent(token)}`
    },
    body: JSON.stringify({
      lessonKey: 'recording-microphones:lesson-1',
      score: 4,
      total: 4,
      answers: {}
    })
  });
  const res2 = await slidesQuizPost({ request: req2, env });
  assert.equal(res2.status, 201);
  assert.equal(env.DB.inserted[1].lesson, 'recording-microphones:lesson-1');

  const reqLegacy = new Request('https://example.com/api/v1/slides-quiz', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `${STUDENT_COOKIE}=${encodeURIComponent(token)}`
    },
    body: JSON.stringify({
      lesson: 'lesson2',
      score: 5,
      total: 5,
      answers: {}
    })
  });
  const resLegacy = await slidesQuizPost({ request: reqLegacy, env });
  assert.equal(resLegacy.status, 201);
  assert.equal(env.DB.inserted[2].lesson, 'synthesis:lesson-2');

  const reqBlank = new Request('https://example.com/api/v1/slides-quiz', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `${STUDENT_COOKIE}=${encodeURIComponent(token)}`
    },
    body: JSON.stringify({
      lesson: '   ',
      score: 1,
      total: 1,
      answers: {}
    })
  });
  const resBlank = await slidesQuizPost({ request: reqBlank, env });
  assert.equal(resBlank.status, 400);
  assert.equal(env.DB.inserted.length, 3);
});

test('student/responses, teacher/responses, and slides-quiz GET normalize historical Synthesis keys', async () => {
  const seedRows = [
    {
      id: 'r1',
      lesson: 'lesson1',
      student_name: 'Ada Lovelace',
      student_id: 'stu-123',
      score: 5,
      total: 5,
      answers_json: '{}',
      preset_name: null,
      has_preset: 0,
      created_at: '2026-10-01T10:00:00Z'
    },
    {
      id: 'r1-blank',
      lesson: '',
      student_name: 'Ada Lovelace',
      student_id: 'stu-123',
      score: 3,
      total: 5,
      answers_json: '{}',
      preset_name: null,
      has_preset: 0,
      created_at: '2026-10-01T09:00:00Z'
    },
    {
      id: 'r2',
      lesson: 'year1-eot',
      student_name: 'Ada Lovelace',
      student_id: 'stu-123',
      score: 16,
      total: 18,
      answers_json: '{}',
      preset_name: null,
      has_preset: 0,
      created_at: '2026-10-02T10:00:00Z'
    },
    {
      id: 'r3',
      lesson: 'recording-microphones:lesson-1',
      student_name: 'Ada Lovelace',
      student_id: 'stu-123',
      score: 4,
      total: 4,
      answers_json: '{}',
      preset_name: null,
      has_preset: 0,
      created_at: '2026-10-03T10:00:00Z'
    }
  ];
  const env = {
    SESSION_SECRET: 'test-secret-key-for-unit-tests-1234',
    TEACHER_PASSCODE: '99999',
    DB: createMockDb(seedRows)
  };

  const studentToken = await createSessionToken(
    { role: 'student', studentId: 'stu-123', name: 'Ada Lovelace', email: 'ada@school.example', studentKey: 'ada lovelace' },
    getSessionSecret(env)
  );
  const teacherToken = await createSessionToken({ role: 'teacher' }, getSessionSecret(env));

  const stuRes = await studentResponsesGet({
    request: new Request('https://example.com/api/v1/student/responses', {
      headers: { Cookie: `${STUDENT_COOKIE}=${encodeURIComponent(studentToken)}` }
    }),
    env
  });
  assert.equal(stuRes.status, 200);
  const stuData = await stuRes.json();
  assert.deepEqual(
    stuData.responses.map((r) => r.lesson),
    ['synthesis:lesson-1', 'synthesis:lesson-1', 'synthesis:assessment', 'recording-microphones:lesson-1']
  );

  const teaRes = await teacherResponsesGet({
    request: new Request('https://example.com/api/v1/teacher/responses', {
      headers: { Cookie: `ssg_teacher=${encodeURIComponent(teacherToken)}` }
    }),
    env
  });
  assert.equal(teaRes.status, 200);
  const teaData = await teaRes.json();
  assert.deepEqual(
    teaData.responses.map((r) => r.lesson),
    ['synthesis:lesson-1', 'synthesis:lesson-1', 'synthesis:assessment', 'recording-microphones:lesson-1']
  );

  const filteredGet = await slidesQuizGet({
    request: new Request('https://example.com/api/v1/slides-quiz?pin=99999&lesson=synthesis:lesson-1'),
    env
  });
  assert.equal(filteredGet.status, 200);
  const filteredData = await filteredGet.json();
  assert.equal(filteredData.responses.length, 2);
  assert.deepEqual(
    filteredData.responses.map((r) => r.lesson),
    ['synthesis:lesson-1', 'synthesis:lesson-1']
  );
});

test('migrations/0002_remap_synthesis_keys.sql defines all 4 idempotent Synthesis key remaps', () => {
  const sqlPath = path.join(process.cwd(), 'migrations', '0002_remap_synthesis_keys.sql');
  assert.equal(fs.existsSync(sqlPath), true, 'Expected migrations/0002_remap_synthesis_keys.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.match(sql, /SET\s+lesson\s*=\s*'synthesis:lesson-1'/i);
  assert.match(sql, /SET\s+lesson\s*=\s*'synthesis:lesson-2'/i);
  assert.match(sql, /SET\s+lesson\s*=\s*'synthesis:lesson-3'/i);
  assert.match(sql, /SET\s+lesson\s*=\s*'synthesis:assessment'/i);
});
