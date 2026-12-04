import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/v1/slides-quiz.js';
import { createSessionToken, getSessionSecret, STUDENT_COOKIE } from '../functions/api/v1/_lib/auth.js';

function createMockDb() {
  const inserted = [];
  const db = {
    inserted,
    prepare(sql) {
      let boundArgs = [];
      return {
        bind(...args) {
          boundArgs = args;
          return this;
        },
        async all() {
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

test('slides-quiz POST preserves long canonical lessonKey (up to 80 chars) via lesson or lessonKey fields', async () => {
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

  const res1 = await onRequestPost({ request: req1, env });
  assert.equal(res1.status, 201);
  const data1 = await res1.json();
  assert.equal(data1.lesson, longKey);
  assert.equal(env.DB.inserted[0].lesson, longKey);

  const longLesson2 = 'history-development-of-recording:lesson-12';
  const req2 = new Request('https://example.com/api/v1/slides-quiz', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `${STUDENT_COOKIE}=${encodeURIComponent(token)}`
    },
    body: JSON.stringify({
      lessonKey: longLesson2,
      score: 3,
      total: 4,
      answers: {}
    })
  });

  const res2 = await onRequestPost({ request: req2, env });
  assert.equal(res2.status, 201);
  const data2 = await res2.json();
  assert.equal(data2.lesson, longLesson2);
  assert.equal(env.DB.inserted[1].lesson, longLesson2);
});
