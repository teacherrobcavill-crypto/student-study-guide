import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STUDENT_COOKIE,
  TEACHER_COOKIE,
  createSessionToken,
  getSessionSecret,
  hashPin
} from '../functions/api/v1/_lib/auth.js';
import {
  buildCanonicalLessonKey,
  buildCanonicalTargetUrl,
  matchCanonicalLessonKey
} from '../functions/api/v1/_lib/curriculum-schema.js';
import { createInMemoryStudyStore } from '../functions/api/v1/_lib/study-store.js';

import * as studentAuth from '../functions/api/v1/auth/student.js';
import * as teacherAuth from '../functions/api/v1/auth/teacher.js';
import * as studentResponses from '../functions/api/v1/student/responses.js';
import * as teacherResponses from '../functions/api/v1/teacher/responses.js';
import * as teacherStudents from '../functions/api/v1/teacher/students.js';
import * as teacherImport from '../functions/api/v1/teacher/students/import.js';
import * as teacherResetPin from '../functions/api/v1/teacher/students/[id]/reset-pin.js';
import * as teacherAliases from '../functions/api/v1/teacher/aliases.js';
import * as slidesQuiz from '../functions/api/v1/slides-quiz.js';

const TEST_ENV_BASE = {
  SESSION_SECRET: 'unit-test-secret-key',
  TEACHER_PASSCODE: '9999'
};

async function makeStudentCookie(student, env = TEST_ENV_BASE) {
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
  return `${STUDENT_COOKIE}=${token}`;
}

async function makeTeacherCookie(env = TEST_ENV_BASE) {
  const token = await createSessionToken({ role: 'teacher' }, getSessionSecret(env));
  return `${TEACHER_COOKIE}=${token}`;
}

test('Candidate 5: curriculum-schema supports numbered Assessments alongside single Assessment and Lessons', () => {
  assert.equal(
    buildCanonicalLessonKey({ topicSlug: 'reverse-engineering', type: 'assessment', assessmentNumber: 3 }),
    'reverse-engineering:assessment-3'
  );
  assert.equal(
    buildCanonicalTargetUrl({ topicSlug: 'reverse-engineering', type: 'assessment', assessmentNumber: 3 }),
    '/topics/reverse-engineering/assessment-3.html'
  );
  assert.deepEqual(
    matchCanonicalLessonKey('reverse-engineering:assessment-3', 'reverse-engineering', 'assessment'),
    { suffix: 'assessment-3', expectedUrl: '/topics/reverse-engineering/assessment-3.html' }
  );
});

test('Candidate 1: same-name Students do not leak each other historical unlinked Quiz Responses', async () => {
  const { pinHash, pinSalt } = await hashPin('1234');
  const s1 = {
    id: 'stu-sam-1',
    email: 'sam.a@school.edu',
    name: 'Sam Taylor',
    student_key: 'sam taylor',
    pin_hash: pinHash,
    pin_salt: pinSalt,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z'
  };
  const s2 = {
    id: 'stu-sam-2',
    email: 'sam.b@school.edu',
    name: 'Sam Taylor',
    student_key: 'sam taylor',
    pin_hash: pinHash,
    pin_salt: pinSalt,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z'
  };

  const store = createInMemoryStudyStore({
    students: [s1, s2],
    responses: [
      {
        id: 'resp-legacy-ambiguous',
        lesson: 'lesson1',
        student_name: 'Sam Taylor',
        student_id: null,
        score: 4,
        total: 5,
        answers_json: '{}',
        created_at: '2026-02-01T10:00:00Z'
      },
      {
        id: 'resp-linked-s1',
        lesson: 'synthesis:lesson-2',
        student_name: 'Sam Taylor',
        student_id: 'stu-sam-1',
        score: 5,
        total: 5,
        answers_json: '{}',
        created_at: '2026-02-02T10:00:00Z'
      }
    ]
  });
  const env = { ...TEST_ENV_BASE, STUDY_STORE: store };

  const c1 = await makeStudentCookie(s1, env);
  const c2 = await makeStudentCookie(s2, env);
  const ct = await makeTeacherCookie(env);

  const res1 = await studentResponses.onRequestGet({
    request: new Request('https://example.test/api/v1/student/responses', { headers: { Cookie: c1 } }),
    env
  });
  const body1 = await res1.json();
  assert.deepEqual(body1.responses.map((r) => r.id), ['resp-linked-s1']);

  const res2 = await studentResponses.onRequestGet({
    request: new Request('https://example.test/api/v1/student/responses', { headers: { Cookie: c2 } }),
    env
  });
  const body2 = await res2.json();
  assert.deepEqual(body2.responses, []);

  // Teacher dashboard reports the ambiguous historical response as unmatched
  const resT = await teacherResponses.onRequestGet({
    request: new Request('https://example.test/api/v1/teacher/responses', { headers: { Cookie: ct } }),
    env
  });
  const bodyT = await resT.json();
  assert.equal(bodyT.unmatchedNames.length, 1);
  assert.equal(bodyT.unmatchedNames[0].rawName, 'Sam Taylor');
});

test('Candidate 1: auth/student disambiguates same-name login with 409 needsEmail and authenticates by email', async () => {
  const pin1 = await hashPin('1111');
  const pin2 = await hashPin('2222');
  const store = createInMemoryStudyStore({
    students: [
      { id: 's1', email: 'alex1@school.edu', name: 'Alex Reed', student_key: 'alex reed', pin_hash: pin1.pinHash, pin_salt: pin1.pinSalt },
      { id: 's2', email: 'alex2@school.edu', name: 'Alex Reed', student_key: 'alex reed', pin_hash: pin2.pinHash, pin_salt: pin2.pinSalt }
    ]
  });
  const env = { ...TEST_ENV_BASE, STUDY_STORE: store };

  // Ambiguous name -> 409 needsEmail
  const res409 = await studentAuth.onRequestPost({
    request: new Request('https://example.test/api/v1/auth/student', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'Alex Reed', pin: '1111' })
    }),
    env
  });
  assert.equal(res409.status, 409);
  const body409 = await res409.json();
  assert.equal(body409.needsEmail, true);

  // Disambiguated by email -> 200 with session cookie
  const res200 = await studentAuth.onRequestPost({
    request: new Request('https://example.test/api/v1/auth/student', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'Alex Reed', email: 'alex2@school.edu', pin: '2222' })
    }),
    env
  });
  assert.equal(res200.status, 200);
  const body200 = await res200.json();
  assert.equal(body200.student.id, 's2');
  assert.match(res200.headers.get('Set-Cookie') || '', new RegExp(`${STUDENT_COOKIE}=`));
});

test('Candidate 1: teacher routes (auth, CSV import, PIN reset, aliases, preset download) work end-to-end via Study Store', async () => {
  const store = createInMemoryStudyStore();
  const env = { ...TEST_ENV_BASE, STUDY_STORE: store };

  // Teacher login
  const loginRes = await teacherAuth.onRequestPost({
    request: new Request('https://example.test/api/v1/auth/teacher', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: '9999' })
    }),
    env
  });
  assert.equal(loginRes.status, 200);
  const teacherCookie = await makeTeacherCookie(env);

  // Import Roster CSV
  const importRes = await teacherImport.onRequestPost({
    request: new Request('https://example.test/api/v1/teacher/students/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        csv: 'email,name,pin\njordan@school.edu,Jordan Lee,4321\n',
        overwritePins: false
      })
    }),
    env
  });
  assert.equal(importRes.status, 200);
  const importBody = await importRes.json();
  assert.equal(importBody.inserted, 1);

  // List Roster
  const listRes = await teacherStudents.onRequestGet({
    request: new Request('https://example.test/api/v1/teacher/students', { headers: { Cookie: teacherCookie } }),
    env
  });
  const listBody = await listRes.json();
  assert.equal(listBody.students.length, 1);
  const studentId = listBody.students[0].id;

  // Reset PIN
  const resetRes = await teacherResetPin.onRequestPost({
    request: new Request(`https://example.test/api/v1/teacher/students/${studentId}/reset-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ pin: '8765' })
    }),
    env,
    params: { id: studentId }
  });
  assert.equal(resetRes.status, 200);
  assert.equal((await resetRes.json()).pin, '8765');

  // Create & delete Student Alias
  const aliasRes = await teacherAliases.onRequestPost({
    request: new Request('https://example.test/api/v1/teacher/aliases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({ rawName: 'Jordy', studentId })
    }),
    env
  });
  assert.equal(aliasRes.status, 201);

  const listAfterAlias = await (
    await teacherStudents.onRequestGet({
      request: new Request('https://example.test/api/v1/teacher/students', { headers: { Cookie: teacherCookie } }),
      env
    })
  ).json();
  assert.equal(listAfterAlias.students[0].aliases.length, 1);
  const aliasId = listAfterAlias.students[0].aliases[0].id;

  const delRes = await teacherAliases.onRequestDelete({
    request: new Request(`https://example.test/api/v1/teacher/aliases?id=${aliasId}`, {
      method: 'DELETE',
      headers: { Cookie: teacherCookie }
    }),
    env
  });
  assert.equal(delRes.status, 200);

  // Shared preset attachment download via both slides-quiz and teacher/responses
  const saved = await store.recordQuizResponse({
    lesson: 'synthesis:lesson-1',
    studentName: 'Jordan Lee',
    studentId,
    score: 5,
    total: 5,
    answers: { q1: 'A' },
    presetName: 'my synth!.vital',
    presetData: '{"preset":"ok"}'
  });

  for (const handler of [slidesQuiz.onRequestGet, teacherResponses.onRequestGet]) {
    const dlRes = await handler({
      request: new Request(`https://example.test/api/v1/teacher/responses?downloadPreset=${saved.id}`, {
        headers: { Cookie: teacherCookie }
      }),
      env
    });
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('Content-Disposition'), 'attachment; filename="my_synth_.vital"');
    assert.equal(await dlRes.text(), '{"preset":"ok"}');
  }
});
