import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { serializeLessonHtml } from '../assets/lesson-codec.js';
import {
  CANONICAL_TOPICS,
  mergeManifests,
  validateQuestion,
  validateStudioSavePayload
} from '../functions/api/v1/_lib/content-contract.js';
import { DraftPublishError, publishDraft } from '../functions/api/v1/_lib/draft-publisher.js';
import { getRagConfig } from '../functions/api/v1/_lib/rag-proxy.js';

const require = createRequire(import.meta.url);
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

test('CANONICAL_TOPICS in content-contract.js matches all 18 slugs in data/topics.json', () => {
  const topicsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/topics.json'), 'utf8'));
  const jsonSlugs = topicsJson.topics.map((t) => t.slug).sort();
  const contractSlugs = CANONICAL_TOPICS.map((t) => t.slug).sort();
  assert.deepEqual(contractSlugs, jsonSlugs);
});

test('serializeLessonHtml generates canonical Lesson HTML with multi-card grid-2 slots, lazy lab iframe, and quiz config', () => {
  const html = serializeLessonHtml({
    topicSlug: 'studio-effects',
    topicName: 'Studio Effects',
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
            type: 'grid-2',
            left: [
              { type: 'card', badge: 'A', title: 'Card 1', body: 'First left card', items: [] },
              { type: 'card', badge: 'B', title: 'Card 2', body: 'Second left card', items: [] }
            ],
            right: [{ type: 'card', badge: 'C', title: 'Card 3', body: 'Right card', items: [] }]
          },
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
  assert.match(html, /data-col="left"/);
  assert.match(html, /Second left card/);
  assert.match(html, /data-lab-subtitle="true"/);
  assert.match(html, /class="lab-frame"\s+data-src="\/labs\/vintage-suite\/index\.html\?module=gated-reverb"\s+loading="lazy"/);
  assert.match(html, /class="readout-grid" data-no-glossary="true"/);
  assert.match(html, /<script defer src="\/assets\/question-engine\.js"><\/script>/);
  assert.match(html, /se-l2-q1/);
});

test('validateStudioSavePayload enforces match left/right/answer schema and rejects duplicate newKeyTerms', () => {
  const bad = validateStudioSavePayload(
    {
      topicSlug: 'dynamic-control',
      lessonNumber: 1,
      title: 'Test',
      summary: 'Summary',
      tags: ['Tag'],
      slides: [{ outline: 'Lesson Content', blocks: [] }],
      questions: [
        {
          id: 'q1',
          type: 'match',
          prompt: 'Match controls',
          left: ['Ratio'],
          right: ['Gain reduction slope'],
          answer: { Ratio: 'Wrong value' },
          theory: 'Ratio sets compression slope.'
        }
      ],
      newKeyTerms: [{ id: 'adsr-envelope', term: 'ADSR Envelope', shortDefinition: 'Duplicate' }]
    },
    { existingGlossary: [{ id: 'adsr-envelope', term: 'ADSR Envelope' }] }
  );

  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.includes('not in right[]')));
  assert.ok(bad.errors.some((e) => e.includes('already exists')));

  const matchErrors = validateQuestion(
    {
      id: 'q-ok',
      type: 'match',
      prompt: 'Match',
      left: ['A'],
      right: ['B'],
      answer: { A: 'B' },
      theory: 'A maps to B.'
    },
    'Check',
    []
  );
  assert.equal(matchErrors.length, 0);
});

test('mergeManifests updates topics.json, deduplicates glossary lessons, and appends practice questions', () => {
  const merged = mergeManifests({
    topicsData: { topics: [{ slug: 'acoustics', name: 'Acoustics' }], items: [] },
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

test('publishDraft validates BEFORE creating branch and commits 4 files via RepoPort', async () => {
  const createdBranches = [];
  const committed = [];
  const prs = [];

  const mockRepoPort = {
    async getFile(filePath, ref) {
      if (ref !== 'main') return null;
      if (filePath === 'data/topics.json') {
        return { content: JSON.stringify({ topics: [{ slug: 'dynamic-control', name: 'Dynamic Control' }], items: [] }) };
      }
      if (filePath === 'data/glossary.json') return { content: '[]' };
      if (filePath === 'data/practice-questions.json') return { content: '[]' };
      return null;
    },
    async ensureBranch(branch) {
      createdBranches.push(branch);
    },
    async commitFiles(opts) {
      committed.push(opts);
      return { commitSha: 'abc123' };
    },
    async ensurePullRequest(opts) {
      prs.push(opts);
      return { prNumber: 99, prUrl: 'https://github.com/example/pr/99' };
    }
  };

  // Invalid payload must NOT create an orphan branch
  await assert.rejects(
    () =>
      publishDraft({
        repoPort: mockRepoPort,
        payload: { topicSlug: 'dynamic-control', lessonNumber: 1, title: '', summary: '', tags: [], slides: [], questions: [] }
      }),
    (err) => err instanceof DraftPublishError && err.status === 400
  );
  assert.equal(createdBranches.length, 0);

  // Valid payload creates branch, commits 4 files, and opens PR
  const result = await publishDraft({
    repoPort: mockRepoPort,
    payload: {
      topicSlug: 'dynamic-control',
      lessonNumber: 1,
      title: 'Compression Fundamentals',
      summary: 'Threshold, ratio, attack, and release.',
      tags: ['Compression'],
      slides: [{ outline: 'Lesson Content', badge: '9MT0', blocks: [{ type: 'hero', title: 'Compression' }] }],
      questions: [
        {
          id: 'dc-l1-q1',
          type: 'tf',
          prompt: 'True or False: Lowering threshold compresses quieter signals.',
          answer: 'True',
          theory: 'Threshold sets the level above which gain reduction engages.'
        }
      ]
    }
  });

  assert.equal(result.ok, true);
  assert.equal(result.prNumber, 99);
  assert.deepEqual(createdBranches, ['content/dynamic-control-lesson-1']);
  assert.equal(committed[0].files.length, 4);
  assert.equal(prs.length, 1);
});

test('SSGQuestionEngine checkCorrect handles all 6 question types consistently', () => {
  const qe = require('../assets/question-engine.js');
  assert.equal(qe.checkCorrect({ type: 'mcq', answer: 'B' }, 'B'), true);
  assert.equal(qe.checkCorrect({ type: 'tf', answer: 'True' }, 'True'), true);
  assert.equal(qe.checkCorrect({ type: 'multi', answer: ['A', 'C'] }, ['C', 'A']), true);
  assert.equal(qe.checkCorrect({ type: 'order', items: ['1', '2'], answer: ['1', '2'] }, ['1', '2']), true);
  assert.equal(qe.checkCorrect({ type: 'fill', answer: { b1: 'X' } }, { b1: 'X' }), true);
  assert.equal(qe.checkCorrect({ type: 'match', left: ['L1'], right: ['R1'], answer: { L1: 'R1' } }, { L1: 'R1' }), true);
  assert.equal(qe.checkCorrect({ type: 'match', left: ['L1'], right: ['R1'], answer: { L1: 'R1' } }, { L1: 'R2' }), false);
});

test('getRagConfig strips trailing slashes and accidental /api/v1/rag suffixes', () => {
  assert.equal(getRagConfig({ RAG_API_URL: 'https://rag.rjcaudio.co.uk/' }).apiUrl, 'https://rag.rjcaudio.co.uk');
  assert.equal(getRagConfig({ RAG_API_URL: 'https://rag.rjcaudio.co.uk/api/v1' }).apiUrl, 'https://rag.rjcaudio.co.uk');
  assert.equal(getRagConfig({ RAG_API_URL: 'https://rag.rjcaudio.co.uk/api/v1/rag/' }).apiUrl, 'https://rag.rjcaudio.co.uk');
  assert.equal(getRagConfig({ RAG_API_URL: 'https://rag.rjcaudio.co.uk/api/v1/rag/sources' }).apiUrl, 'https://rag.rjcaudio.co.uk');
});
