import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { buildLivePreviewHtml, formatLessonSourcePack, serializeLessonHtml } from '../assets/lesson-codec.js';
import { parseSourcePackMarkdown } from '../scripts/export-source-pack.mjs';
import {
  CANONICAL_TOPICS,
  mergeManifests,
  validateQuestion,
  validateStudioSavePayload
} from '../functions/api/v1/_lib/content-contract.js';
import { DraftPublishError, publishDraft } from '../functions/api/v1/_lib/draft-publisher.js';
import {
  cleanPdfChunkText,
  draftLessonWithFallback,
  getRagConfig,
  listRagSourcesWithFallback,
  queryRagWithFallback
} from '../functions/api/v1/_lib/rag-proxy.js';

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

test('RAG proxy fallbacks work when upstream only exposes POST /api/v1/rag/query (no /sources, no /draft, strict schema)', async () => {
  const sampleChunks = [
    {
      source: '9MT0-Spec.pdf',
      chunk: 1,
      tier: 0,
      component: 'C3',
      aos: 'AoS1',
      text: 'Dynamic microphones use a moving coil and magnet to handle high SPL sources cleanly. Cardioid polar patterns reject rear spill on stage.'
    },
    {
      source: 'EQ-Guide.pdf',
      chunk: 2,
      tier: 1,
      component: 'C4',
      aos: 'AoS2',
      text: 'A high-pass filter removes low-frequency rumble below 80 Hz without affecting vocal clarity. Narrow Q cuts target resonant frequencies.'
    }
  ];

  const mockFetch = async (url, init = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === '/api/v1/rag/sources' || pathname === '/api/v1/rag/draft') {
      return new Response(JSON.stringify({ detail: 'Not Found' }), { status: 404 });
    }
    if (pathname === '/api/v1/rag/query') {
      const payload = JSON.parse(init.body || '{}');
      if ('sources' in payload) {
        return new Response(JSON.stringify({ detail: [{ msg: 'Extra inputs are not permitted' }] }), { status: 422 });
      }
      return new Response(
        JSON.stringify({ query: payload.query, by_tier: { 0: [sampleChunks[0]], 1: [sampleChunks[1]] }, results: sampleChunks, total_chunks: 2 }),
        { status: 200 }
      );
    }
    return new Response('Not Found', { status: 404 });
  };

  const env = { RAG_API_URL: 'https://marker.rjcmusicproduction.co.uk', RAG_API_KEY: 'test-key' };

  const sourcesRes = await listRagSourcesWithFallback(env, {}, { fetchImpl: mockFetch });
  assert.equal(sourcesRes.status, 200);
  assert.equal(sourcesRes.data.total_sources, 2);
  assert.equal(sourcesRes.data.sources[0].source, '9MT0-Spec.pdf');

  const queryRes = await queryRagWithFallback(
    env,
    { query: 'high-pass filter', sources: ['EQ-Guide.pdf'], per_tier_limit: 4 },
    { fetchImpl: mockFetch }
  );
  assert.equal(queryRes.status, 200);
  assert.equal(queryRes.data.total_chunks, 1);
  assert.equal(queryRes.data.results[0].source, 'EQ-Guide.pdf');

  const draftRes = await draftLessonWithFallback(
    env,
    { topicSlug: 'frequency-control', lessonNumber: 1, query: 'high-pass filter', sources: ['EQ-Guide.pdf'] },
    { fetchImpl: mockFetch }
  );
  assert.equal(draftRes.status, 200);
  assert.ok(draftRes.data.slides.length >= 1);
  assert.ok(draftRes.data.questions.length >= 2);
  for (const q of draftRes.data.questions) {
    assert.deepEqual(validateQuestion(q, 'draft'), []);
  }
});

test('buildLivePreviewHtml injects preview state, merges unsaved Key Terms & Practice Questions, and escapes </script>', () => {
  const html = buildLivePreviewHtml(
    {
      topicSlug: 'dynamic-control',
      topicName: 'Dynamic Control',
      lessonNumber: 1,
      title: 'Compression Essentials',
      subtitle: 'Threshold & Ratio',
      keyTermIds: ['threshold'],
      newKeyTerms: [
        { term: 'Soft Knee', shortDefinition: 'Gradual transition into compression </script><script>alert(1)</script>' }
      ],
      practiceQuestions: [
        {
          id: 'pq-dc-1',
          type: 'tf',
          prompt: 'True or False: Soft knee smooths compression onset.',
          answer: 'True',
          theory: 'Soft knee gradually increases ratio around threshold.'
        }
      ],
      slides: [{ outline: 'Lesson Content', badge: '9MT0', blocks: [{ type: 'hero', title: 'Compression' }] }],
      questions: []
    },
    { initialSlideIndex: 1, initialViewMode: 'study', initialSmartboardMode: true, initialLightMode: true }
  );

  assert.match(html, /window\.__SSG_LIVE_PREVIEW__ = /);
  assert.doesNotMatch(html, /<\/script><script>alert\(1\)<\/script>/);

  const match = html.match(/window\.__SSG_LIVE_PREVIEW__ = (\{.*?\});<\/script>/);
  assert.ok(match, 'Live Preview config script must be injected before </head>');
  const cfg = JSON.parse(match[1].replace(/<\\\//g, '</'));
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.initialSlideIndex, 1);
  assert.equal(cfg.initialViewMode, 'study');
  assert.equal(cfg.initialSmartboardMode, true);
  assert.equal(cfg.initialLightMode, true);
  assert.deepEqual(cfg.keyTermIds, ['threshold', 'soft-knee']);
  assert.equal(cfg.extraGlossary.length, 1);
  assert.equal(cfg.extraGlossary[0].id, 'soft-knee');
  assert.equal(cfg.extraPracticeQuestions.length, 1);
  assert.deepEqual(cfg.extraPracticeQuestions[0].termIds, ['threshold', 'soft-knee']);
});

test('AssessmentEngine.submitQuizResponse runs dry-run in Live Preview without calling fetch or localStorage', async () => {
  const engine = require('../assets/assessment-engine.js');
  const prevPreview = globalThis.__SSG_LIVE_PREVIEW__;
  const prevFetch = globalThis.fetch;
  let fetchCalled = false;

  globalThis.__SSG_LIVE_PREVIEW__ = { enabled: true };
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error('fetch must not be called in Live Preview');
  };

  try {
    const res = await engine.submitQuizResponse({
      lessonKey: 'dynamic-control:lesson-1',
      studentName: 'Preview Teacher',
      score: 2,
      total: 2,
      answers: {}
    });
    assert.equal(res.status, 'preview');
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.__SSG_LIVE_PREVIEW__ = prevPreview;
    globalThis.fetch = prevFetch;
  }
});

test('studio.html exposes Live Preview toggle, mobile tab, header controls, and iframe', () => {
  const studioHtml = fs.readFileSync(path.join(ROOT, 'studio.html'), 'utf8');
  assert.match(studioHtml, /id="toggle-preview-btn"/);
  assert.match(studioHtml, /data-mobile-view="preview"/);
  assert.match(studioHtml, /id="preview-panel"/);
  assert.match(studioHtml, /id="preview-fit-btn"/);
  assert.match(studioHtml, /id="preview-mobile-btn"/);
  assert.match(studioHtml, /id="preview-refresh-btn"/);
  assert.match(studioHtml, /id="preview-fullscreen-btn"/);
  assert.match(studioHtml, /id="preview-close-btn"/);
  assert.match(studioHtml, /id="live-preview-frame"/);
  assert.match(studioHtml, /id="rag-target-hint"/);
  assert.match(studioHtml, /id="export-source-pack-btn"/);
  assert.doesNotMatch(studioHtml, /id="draft-ai-btn"/);
});

test('formatLessonSourcePack generates a canonical Source Pack that parses cleanly via parseSourcePackMarkdown', () => {
  const md = formatLessonSourcePack({
    lesson: {
      topicSlug: 'dynamic-control',
      topicName: 'Dynamic Control',
      lessonNumber: 1,
      title: 'Compression Fundamentals',
      year: 'Year 1',
      components: ['C3', 'C4'],
      aos: ['AoS1']
    },
    query: 'threshold ratio attack release',
    sources: ['Compression-Guide.pdf'],
    chunks: [
      {
        chunk_id: 'c1',
        source: 'Compression-Guide.pdf',
        tier: 0,
        component: 'C4',
        aos: 'AoS1',
        text: 'Threshold sets the dB level above which gain reduction begins.'
      }
    ]
  });

  const parsed = parseSourcePackMarkdown(md);
  assert.equal(parsed.meta.topicSlug, 'dynamic-control');
  assert.equal(parsed.meta.lessonNumber, 1);
  assert.equal(parsed.meta.lessonKey, 'dynamic-control:lesson-1');
  assert.equal(parsed.chunks.length, 1);
  assert.match(parsed.chunks[0].text, /Threshold sets the dB level/);
});

test('RAG 422 fallback biases query with selected source name, errors on 0 matched chunks, and cleans PDF artifacts', async () => {
  assert.equal(
    cleanPdfChunkText('Com-\npression reduces dynamic range. Page 12 of 40 © Pearson Education Ltd.\n• Threshold sets onset.'),
    'Compression reduces dynamic range. Threshold sets onset.'
  );

  const queriesSent = [];
  const mockFetch = async (url, init = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === '/api/v1/rag/draft') {
      return new Response(JSON.stringify({ detail: 'Not Found' }), { status: 404 });
    }
    if (pathname === '/api/v1/rag/query') {
      const payload = JSON.parse(init.body || '{}');
      if ('sources' in payload) {
        return new Response(JSON.stringify({ detail: 'Extra inputs are not permitted' }), { status: 422 });
      }
      queriesSent.push(payload.query);
      return new Response(
        JSON.stringify({
          query: payload.query,
          results: [{ source: 'Unrelated-Mic-Guide.pdf', tier: 0, text: 'Dynamic microphones use moving coils.' }]
        }),
        { status: 200 }
      );
    }
    return new Response('Not Found', { status: 404 });
  };

  const env = { RAG_API_URL: 'https://marker.rjcmusicproduction.co.uk', RAG_API_KEY: 'test-key' };
  const draftRes = await draftLessonWithFallback(
    env,
    { topicSlug: 'dynamic-control', lessonNumber: 1, query: '', sources: ['Compression_Guide.pdf'] },
    { fetchImpl: mockFetch }
  );

  assert.equal(queriesSent[0], 'Compression Guide');
  assert.equal(draftRes.ok, false);
  assert.equal(draftRes.status, 404);
  assert.equal(draftRes.data.code, 'NO_MATCHING_CHUNKS');
});


