import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  mergeManifests,
  serializeLessonHtml,
  validateStudioSavePayload
} from '../functions/api/v1/_lib/studio-schema.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('data/labs.json registers all 16 Interactive Labs with existing HTML files and vintage-suite gated-reverb module', () => {
  const labsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/labs.json'), 'utf8'));
  assert.ok(Array.isArray(labsJson.labs) && labsJson.labs.length >= 16);

  for (const lab of labsJson.labs) {
    const relPath = lab.url.split('?')[0].replace(/^\//, '');
    assert.ok(fs.existsSync(path.join(ROOT, relPath)), `Missing lab file for ${lab.id}: ${relPath}`);
  }

  const vintage = labsJson.labs.find((l) => l.id === 'vintage-suite');
  assert.ok(vintage, 'vintage-suite must exist in data/labs.json');
  assert.ok(
    vintage.modules.some((m) => m.id === 'gated-reverb' && m.url.includes('?module=gated-reverb')),
    'vintage-suite must expose ?module=gated-reverb'
  );
});

test('serializeLessonHtml generates canonical Lesson HTML with Slide 1 Lesson Content, lazy lab iframe, and quiz config', () => {
  const html = serializeLessonHtml({
    topicSlug: 'studio-effects',
    lessonNumber: 2,
    title: 'Gated Reverb & 1980s Space',
    subtitle: 'Townhouse Studio 2 & SSL LMC',
    slides: [
      {
        outline: 'Anything',
        badge: '9MT0 Lesson 2',
        blocks: [
          { type: 'hero', eyebrow: 'Studio Effects', title: 'Gated Reverb', subtitle: 'Explosive snare decay.' },
          {
            type: 'lab',
            url: '/labs/vintage-suite/index.html?module=gated-reverb',
            title: 'Gated Reverb Lab',
            subtitle: 'SSL LMC + Stone Room',
            readouts: [{ label: 'Hold', value: '180 ms' }]
          }
        ]
      }
    ],
    questions: [
      {
        id: 'se-l2-q1',
        type: 'tf',
        typeLabel: 'True / False',
        prompt: 'True or False: Gated reverb cuts off the reverb tail abruptly.',
        answer: 'True',
        theory: 'A noise gate closes after the hold time, truncating the room decay.'
      }
    ]
  });

  assert.match(html, /data-topic-slug="studio-effects"/);
  assert.match(html, /data-lesson-key="studio-effects:lesson-2"/);
  assert.match(html, /data-slide="1" data-outline="Lesson Content"/);
  assert.match(html, /class="lab-frame"\s+data-src="\/labs\/vintage-suite\/index\.html\?module=gated-reverb"\s+loading="lazy"/);
  assert.match(html, /class="readout-grid" data-no-glossary="true"/);
  assert.match(html, /id="lesson-check-config"/);
  assert.match(html, /se-l2-q1/);
});

test('validateStudioSavePayload rejects invalid topicSlug and duplicate newKeyTerms', () => {
  const bad = validateStudioSavePayload(
    {
      topicSlug: 'not-a-topic',
      lessonNumber: 1,
      title: 'Test',
      summary: 'Summary',
      tags: ['Tag'],
      slides: [{ outline: 'Lesson Content', blocks: [] }],
      questions: [{ id: 'q1', type: 'tf', prompt: 'True?', answer: 'True' }],
      newKeyTerms: [{ id: 'adsr-envelope', term: 'ADSR Envelope', shortDefinition: 'Duplicate' }]
    },
    { existingGlossary: [{ id: 'adsr-envelope', term: 'ADSR Envelope' }] }
  );

  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.includes('canonical 9MT0 topics')));
  assert.ok(bad.errors.some((e) => e.includes('already exists')));
});

test('mergeManifests updates topics.json, deduplicates glossary lessons, and appends practice questions', () => {
  const merged = mergeManifests({
    topicsData: { topics: [{ slug: 'acoustics', name: 'Acoustics & Studio Design' }], items: [] },
    glossaryData: [
      { id: 'rt60', term: 'RT60', aliases: [], shortDefinition: 'Decay time', explanation: '...', lessons: [], relatedTermIds: [] }
    ],
    practiceData: [],
    payload: {
      topicSlug: 'acoustics',
      lessonNumber: 2,
      title: 'Room Modes & RT60',
      summary: 'Calculate standing waves and RT60.',
      tags: ['RT60', 'Room Modes'],
      keyTermIds: ['rt60'],
      newKeyTerms: [{ term: 'Standing Wave', shortDefinition: 'Modal resonance between parallel walls.' }],
      practiceQuestions: [
        {
          id: 'pq-ac-2-1',
          type: 'tf',
          prompt: 'True or False: Parallel walls cause standing waves.',
          answer: 'True',
          theory: 'Axial modes form between parallel reflective boundaries.'
        }
      ]
    }
  });

  assert.equal(merged.targetPath, 'topics/acoustics/lesson-2.html');
  assert.equal(merged.topicsData.items.length, 1);
  assert.deepEqual(merged.topicsData.items[0].keyTermIds, ['rt60', 'standing-wave']);
  assert.equal(merged.glossaryData.length, 2);
  assert.equal(merged.glossaryData[0].lessons[0].lessonId, 'acoustics:lesson-2');
  assert.equal(merged.practiceData.length, 1);
});
