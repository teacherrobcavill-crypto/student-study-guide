import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SCENES_3D, Viewport3D } from '../labs/c4-engines/engine3d.js';
import { GRAPHS_2D, GraphPlotter2D } from '../labs/c4-engines/graphs.js';
import { playLessonAudioDemo, stopAudioDemo } from '../labs/c4-engines/audio-lab.js';
import { onRequestPost as slidesQuizPost } from '../functions/api/v1/slides-quiz.js';
import { createSessionToken, getSessionSecret, STUDENT_COOKIE } from '../functions/api/v1/_lib/auth.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Ticket #28: all 7 audio-editing labs exist with data-no-glossary and are embedded across Audio Editing Lessons 1-3', () => {
  const expectedLabs = [
    '/labs/audio-editing-zero-crossing-phase/index.html',
    '/labs/audio-editing-vocal-comping/index.html',
    '/labs/audio-editing-drum-phase/index.html',
    '/labs/audio-editing-bass-phase/index.html',
    '/labs/audio-editing-drum-timing/index.html',
    '/labs/audio-editing-vocal-pitch/index.html',
    '/labs/audio-editing-flashcards/index.html'
  ];

  const lessonHtml = [1, 2, 3]
    .map((n) => fs.readFileSync(path.join(ROOT, 'topics', 'audio-editing', `lesson-${n}.html`), 'utf8'))
    .join('\n');

  for (const labUrl of expectedLabs) {
    const diskPath = path.join(ROOT, labUrl.replace(/^\//, ''));
    assert.equal(fs.existsSync(diskPath), true, `Missing migrated lab ${labUrl}`);
    const labHtml = fs.readFileSync(diskPath, 'utf8');
    assert.match(labHtml, /data-no-glossary="true"/, `${labUrl} must protect live readouts with data-no-glossary="true"`);
    assert.doesNotMatch(
      labHtml,
      /href=["']\/(?:bass_di_amp_phase_alignment|drum_phase_alignment|vocal_comping_crossfades|drum_time_correction|vocal_pitch_correction|audio_editing_flashcards)?["']/,
      `${labUrl} must not contain broken legacy routes or iframe-trapping href="/"`
    );
    assert.ok(
      lessonHtml.includes(`data-src="${labUrl}"`),
      `Expected ${labUrl} to be embedded via lazy <iframe class="lab-frame"> in Audio Editing lessons`
    );
  }
});

test('Ticket #28: all 16 audio-editing flashcards are merged into Key Terms & Practice Questions, and cheatsheet is in Global Resources', () => {
  const glossary = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'glossary.json'), 'utf8'));
  const practiceQuestions = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'practice-questions.json'), 'utf8'));
  const resources = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'resources.json'), 'utf8'));

  const expectedTermIds = [
    'zero-crossing-point',
    'equal-power-crossfade',
    'comping',
    'top-and-tailing',
    'comb-filtering',
    'polarity-inversion',
    'sample-accurate-alignment',
    'three-to-one-rule',
    'transient-detection',
    'rhythmic-slicing-mode',
    'formant-preservation',
    'pitch-drift-vs-centre',
    'non-destructive-editing',
    'varispeed-vs-time-stretching',
    'tape-splicing',
    'dither'
  ];

  const glossaryIds = new Set(glossary.map((g) => g.id));
  const coveredTermIds = new Set(practiceQuestions.flatMap((q) => q.termIds || []));

  for (const id of expectedTermIds) {
    assert.equal(glossaryIds.has(id), true, `Missing Audio Editing Key Term "${id}" in data/glossary.json`);
    assert.equal(coveredTermIds.has(id), true, `Key Term "${id}" is not covered by any Practice Question`);
  }

  const cheatsheet = resources.find((r) => r.id === 'audio-editing-component4-cheatsheet');
  assert.ok(cheatsheet, 'Expected audio-editing-component4-cheatsheet in data/resources.json');
  assert.equal(
    fs.existsSync(path.join(ROOT, cheatsheet.url.replace(/^\//, ''))),
    true,
    `Cheatsheet file missing at ${cheatsheet.url}`
  );
});

test('Ticket #28: component-4-guide 3 zero-dep ESM engines live in /labs/c4-engines/ with L01-L12 scenes/graphs and embed contract', () => {
  assert.equal(typeof Viewport3D, 'function');
  assert.equal(typeof GraphPlotter2D, 'function');
  assert.equal(typeof playLessonAudioDemo, 'function');
  assert.equal(typeof stopAudioDemo, 'function');

  for (let i = 1; i <= 12; i++) {
    const key = `L${String(i).padStart(2, '0')}`;
    assert.ok(SCENES_3D[key], `Missing SCENES_3D.${key}`);
    assert.ok(GRAPHS_2D[key], `Missing GRAPHS_2D.${key}`);
  }

  const embedPath = path.join(ROOT, 'labs', 'c4-engines', 'embed.html');
  const readmePath = path.join(ROOT, 'labs', 'c4-engines', 'README.md');
  assert.equal(fs.existsSync(embedPath), true);
  assert.equal(fs.existsSync(readmePath), true);
  assert.match(fs.readFileSync(embedPath, 'utf8'), /data-no-glossary="true"/);
});

test('Ticket #28: all 6 Q6 scenarios exist as canonical graded Assessments submitting Quiz Responses to D1', async () => {
  const inserted = [];
  const fakeDb = {
    prepare(sql) {
      let boundArgs = [];
      return {
        bind(...args) {
          boundArgs = args;
          return this;
        },
        async run() {
          if (/INSERT INTO slides_quiz_responses/i.test(sql)) {
            inserted.push(boundArgs);
          }
          return { meta: { last_row_id: inserted.length } };
        },
        async first() {
          return null;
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
        }
      };
    }
  };

  const env = { DB: fakeDb, SESSION_SECRET: 'test-secret-for-ticket-28-migration-32chars' };
  const token = await createSessionToken(
    { role: 'student', studentId: 1, name: 'Alex Tester', email: 'alex@school.test' },
    getSessionSecret(env)
  );

  for (let n = 1; n <= 6; n++) {
    const key = `reverse-engineering:assessment-${n}`;
    const htmlPath = path.join(ROOT, 'topics', 'reverse-engineering', `assessment-${n}.html`);
    assert.equal(fs.existsSync(htmlPath), true, `Missing ${htmlPath}`);
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.match(html, /<svg\b[^>]*role="img"/, `Expected Figure SVG in assessment-${n}.html`);
    assert.match(html, new RegExp(`data-lesson-key="${key}"`));

    const cfgMatch = html.match(/<script type="application\/json" id="assessment-config">([\s\S]*?)<\/script>/);
    assert.ok(cfgMatch, `Missing #assessment-config in assessment-${n}.html`);
    const cfg = JSON.parse(cfgMatch[1]);
    assert.equal(cfg.lessonKey, key);
    assert.ok(cfg.questions.length >= 4);

    // Verify canonical D1 submission works for this lessonKey
    const req = new Request('https://studentstudyguide.rjcaudio.co.uk/api/v1/slides-quiz', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${STUDENT_COOKIE}=${token}`
      },
      body: JSON.stringify({
        lesson: key,
        studentName: 'Alex Tester',
        score: cfg.questions.length,
        total: cfg.questions.length,
        percentage: 100,
        answers: cfg.questions.map((q) => ({ id: q.id, correct: true, given: q.answer }))
      })
    });
    const res = await slidesQuizPost({ request: req, env });
    assert.equal(res.status, 201, `Expected 201 Created for ${key} D1 submit`);
  }

  assert.equal(inserted.length, 6);
  assert.ok(inserted[0].includes('reverse-engineering:assessment-1'));
  assert.ok(inserted[5].includes('reverse-engineering:assessment-6'));
});
