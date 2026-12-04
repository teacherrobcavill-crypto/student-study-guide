import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CANONICAL_TOPICS,
  RESOURCE_CATEGORIES,
  VIDEO_PROVIDERS,
  QUESTION_TYPES,
  validateContent
} from '../scripts/validate-content.mjs';

function makeValidTopics() {
  return CANONICAL_TOPICS.map((t, idx) => ({
    slug: t.slug,
    name: t.name,
    description: `${t.name} description`,
    accent: 'cyan',
    order: idx + 1
  }));
}

function createFixtureRepo(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssg-validate-'));
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'downloads'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'templates'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'topics', 'recording-microphones'), { recursive: true });

  const glossary = overrides.glossary ?? [
    {
      id: 'cardioid',
      term: 'Cardioid',
      aliases: ['Cardioid pattern'],
      shortDefinition: 'Heart-shaped polar pattern.',
      explanation: 'Rejects sound at 180 degrees.',
      relatedTermIds: []
    }
  ];

  const topicsManifest = overrides.topicsManifest ?? {
    topics: makeValidTopics(),
    items: [
      {
        id: 'recording-microphones:lesson-1',
        lessonKey: 'recording-microphones:lesson-1',
        topicSlug: 'recording-microphones',
        type: 'lesson',
        order: 1,
        title: 'Lesson 1 · Microphones',
        url: '/topics/recording-microphones/lesson-1.html',
        summary: 'Core mic types and polar patterns.',
        tags: ['Dynamic', 'Condenser'],
        keyTermIds: ['cardioid'],
        year: 'Year 1',
        components: ['C1', 'C3'],
        aos: ['AoS1'],
        status: 'live'
      }
    ]
  };

  const practiceQuestions = overrides.practiceQuestions ?? [
    {
      id: 'pq-cardioid-1',
      termIds: ['cardioid'],
      difficulty: 'foundation',
      type: 'mcq',
      typeLabel: 'Multiple Choice',
      prompt: 'Where is the null point on a cardioid mic?',
      options: ['0°', '90°', '180°', '270°'],
      answer: '180°',
      theory: 'Cardioid mics reject rear sound at 180°.'
    }
  ];

  const resources = overrides.resources ?? [];

  fs.writeFileSync(path.join(dir, 'data', 'glossary.json'), JSON.stringify(glossary, null, 2));
  fs.writeFileSync(path.join(dir, 'data', 'topics.json'), JSON.stringify(topicsManifest, null, 2));
  fs.writeFileSync(path.join(dir, 'data', 'practice-questions.json'), JSON.stringify(practiceQuestions, null, 2));
  fs.writeFileSync(path.join(dir, 'data', 'resources.json'), JSON.stringify(resources, null, 2));

  const defaultLessonHtml = `<!doctype html>
<html lang="en">
<body class="ssg-shell ssg-lesson-shell" data-topic-slug="recording-microphones" data-lesson-key="recording-microphones:lesson-1">
  <main class="lesson-stage"><section class="slide" data-slide="1" data-outline="Lesson Content"><h1>Microphones</h1></section></main>
</body>
</html>`;
  const hasDefaultItem = Array.isArray(topicsManifest?.items) &&
    topicsManifest.items.some((it) => it && it.url === '/topics/recording-microphones/lesson-1.html');
  if (overrides.lessonHtml !== undefined || hasDefaultItem) {
    fs.writeFileSync(
      path.join(dir, 'topics', 'recording-microphones', 'lesson-1.html'),
      overrides.lessonHtml ?? defaultLessonHtml
    );
  }

  if (overrides.extraFiles) {
    for (const [relPath, content] of Object.entries(overrides.extraFiles)) {
      const target = path.join(dir, relPath);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
    }
  }

  return dir;
}

test('Slice 1: exports canonical 18 topics and passes on valid manifest fixture', () => {
  assert.equal(CANONICAL_TOPICS.length, 18);
  assert.deepEqual(RESOURCE_CATEGORIES, [
    'Video',
    'DAW Project',
    'Audio Stems',
    'Synth Preset',
    'Cheat Sheet / PDF',
    'Exam Paper / Mark Scheme'
  ]);
  assert.deepEqual(VIDEO_PROVIDERS, ['youtube', 'r2', 'stream']);
  assert.deepEqual(QUESTION_TYPES, ['mcq', 'tf', 'multi', 'fill', 'match', 'order']);

  const repo = createFixtureRepo();
  try {
    const result = validateContent(repo);
    assert.equal(result.ok, true, `Unexpected errors: ${result.errors.join('; ')}`);
    assert.equal(result.errors.length, 0);
    assert.equal(result.stats.topics, 18);
    assert.equal(result.stats.items, 1);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('Slice 1: fails when topics.json is missing a canonical 9MT0 topic slug or has wrong shape', () => {
  const repoBadShape = createFixtureRepo({ topicsManifest: [] });
  const repoMissingTopic = createFixtureRepo({
    topicsManifest: {
      topics: makeValidTopics().slice(0, 17),
      items: []
    }
  });
  try {
    const res1 = validateContent(repoBadShape);
    assert.equal(res1.ok, false);
    assert.ok(res1.errors.some((e) => /topics\.json/i.test(e) && /topics.*items/i.test(e)));

    const res2 = validateContent(repoMissingTopic);
    assert.equal(res2.ok, false);
    assert.ok(res2.errors.some((e) => /musical-styles/.test(e)));
  } finally {
    fs.rmSync(repoBadShape, { recursive: true, force: true });
    fs.rmSync(repoMissingTopic, { recursive: true, force: true });
  }
});

test('Slice 2: enforces canonical lessonKey, URLs, metadata, tags, keyTermIds, and file existence', () => {
  const repoBadItem = createFixtureRepo({
    topicsManifest: {
      topics: makeValidTopics(),
      items: [
        {
          id: 'bad-id',
          lessonKey: 'recording-microphones:lesson-1',
          topicSlug: 'recording-microphones',
          type: 'lesson',
          order: 1,
          title: 'Bad Lesson',
          url: '/slides-bad.html',
          summary: 'Summary',
          topics: ['Old'],
          subject: 'Deprecated',
          tags: [],
          keyTermIds: ['missing-term'],
          year: 'Year 3',
          components: ['C9'],
          aos: ['AoS9'],
          status: 'archived'
        }
      ]
    }
  });
  try {
    const res = validateContent(repoBadItem);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /id.*must match lessonKey/i.test(e)));
    assert.ok(res.errors.some((e) => /canonical.*url/i.test(e)));
    assert.ok(res.errors.some((e) => /deprecated.*topics|subject/i.test(e)));
    assert.ok(res.errors.some((e) => /tags/i.test(e)));
    assert.ok(res.errors.some((e) => /missing-term/.test(e)));
    assert.ok(res.errors.some((e) => /year/i.test(e)));
    assert.ok(res.errors.some((e) => /components/i.test(e)));
    assert.ok(res.errors.some((e) => /aos/i.test(e)));
    assert.ok(res.errors.some((e) => /status/i.test(e)));
    assert.ok(res.errors.some((e) => /slides-bad\.html/i.test(e)));
  } finally {
    fs.rmSync(repoBadItem, { recursive: true, force: true });
  }
});

test('Slice 2: allows the 4 legacy Synthesis items with warnings unless strict=true, and rejects unknown legacy items', () => {
  const legacyItems = [
    {
      id: 'lesson1',
      lessonKey: 'lesson1',
      topicSlug: 'synthesis',
      type: 'lesson',
      order: 1,
      title: 'Lesson 1',
      url: '/slides.html',
      summary: 'S1',
      tags: ['Oscillators'],
      keyTermIds: ['cardioid'],
      year: 'Year 1',
      components: ['C2', 'C3'],
      aos: ['AoS1'],
      status: 'live',
      legacy: true
    }
  ];
  const repoLegacy = createFixtureRepo({
    topicsManifest: { topics: makeValidTopics(), items: legacyItems },
    extraFiles: { 'slides.html': '<!doctype html><html><body>Legacy</body></html>' }
  });
  const repoBogusLegacy = createFixtureRepo({
    topicsManifest: {
      topics: makeValidTopics(),
      items: [
        {
          ...legacyItems[0],
          id: 'bogus',
          lessonKey: 'bogus',
          url: '/bogus.html'
        }
      ]
    },
    extraFiles: { 'bogus.html': '<!doctype html><html><body>Bogus</body></html>' }
  });

  try {
    const resNonStrict = validateContent(repoLegacy, { strict: false });
    assert.equal(resNonStrict.ok, true, `Unexpected errors: ${resNonStrict.errors.join('; ')}`);
    assert.ok(resNonStrict.warnings.some((w) => /legacy/i.test(w) && /#25/.test(w)));

    const resStrict = validateContent(repoLegacy, { strict: true });
    assert.equal(resStrict.ok, false);

    const resBogus = validateContent(repoBogusLegacy, { strict: false });
    assert.equal(resBogus.ok, false);
  } finally {
    fs.rmSync(repoLegacy, { recursive: true, force: true });
    fs.rmSync(repoBogusLegacy, { recursive: true, force: true });
  }
});

test('Slice 3: validates glossary.json duplicate ids/terms/aliases and broken relatedTermIds', () => {
  const repoBadGlossary = createFixtureRepo({
    glossary: [
      {
        id: 'BadId',
        term: 'Cardioid',
        aliases: ['Uni-directional'],
        shortDefinition: 'Heart pattern.',
        explanation: 'Rejects rear sound.',
        relatedTermIds: ['non-existent-term']
      },
      {
        id: 'BadId',
        term: 'uni-directional',
        aliases: ['CARDIOID'],
        shortDefinition: '',
        explanation: '',
        relatedTermIds: []
      }
    ]
  });

  try {
    const res = validateContent(repoBadGlossary);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /kebab-case/i.test(e)));
    assert.ok(res.errors.some((e) => /duplicate.*id/i.test(e)));
    assert.ok(res.errors.some((e) => /duplicate.*term|alias/i.test(e)));
    assert.ok(res.errors.some((e) => /non-existent-term/.test(e)));
    assert.ok(res.errors.some((e) => /shortDefinition/i.test(e)));
  } finally {
    fs.rmSync(repoBadGlossary, { recursive: true, force: true });
  }
});

test('Slice 3: validates practice-questions.json across all 6 question types and broken termIds', () => {
  const validAllTypes = [
    {
      id: 'q-mcq',
      termIds: ['cardioid'],
      type: 'mcq',
      prompt: 'MCQ?',
      options: ['A', 'B'],
      answer: 'A',
      theory: 'Because A.'
    },
    {
      id: 'q-tf',
      termIds: ['cardioid'],
      type: 'tf',
      prompt: 'TF?',
      answer: 'True',
      theory: 'Because True.'
    },
    {
      id: 'q-multi',
      termIds: ['cardioid'],
      type: 'multi',
      prompt: 'Multi?',
      options: ['A', 'B', 'C'],
      answer: ['A', 'C'],
      theory: 'Because A and C.'
    },
    {
      id: 'q-fill',
      termIds: ['cardioid'],
      type: 'fill',
      prompt: 'Fill?',
      parts: ['Null at ', { key: 'b1', options: ['90°', '180°'] }, '.'],
      answer: { b1: '180°' },
      theory: '180°.'
    },
    {
      id: 'q-order',
      termIds: ['cardioid'],
      type: 'order',
      prompt: 'Order?',
      items: ['Mic', 'Preamp'],
      answer: ['Mic', 'Preamp'],
      theory: 'Mic then preamp.'
    },
    {
      id: 'q-match',
      termIds: ['cardioid'],
      type: 'match',
      prompt: 'Match?',
      left: ['Cardioid'],
      right: ['Heart-shaped'],
      answer: { Cardioid: 'Heart-shaped' },
      theory: 'Heart-shaped.'
    }
  ];

  const repoValid = createFixtureRepo({ practiceQuestions: validAllTypes });
  const repoInvalid = createFixtureRepo({
    practiceQuestions: [
      { id: 'bad-q', termIds: ['unknown-term'], type: 'mcq', prompt: 'Q?', options: ['A'], answer: 'Z', theory: 'T' },
      { id: 'bad-fill', termIds: ['cardioid'], type: 'fill', prompt: 'F?', parts: [{ key: 'b1', options: ['X'] }], answer: { b1: 'Y' }, theory: 'T' },
      { id: 'bad-order', termIds: ['cardioid'], type: 'order', prompt: 'O?', items: ['1', '2'], answer: ['1', '3'], theory: 'T' },
      { id: 'bad-match', termIds: ['cardioid'], type: 'match', prompt: 'M?', left: ['L'], right: ['R'], answer: { L: 'Wrong' }, theory: 'T' }
    ]
  });

  try {
    const okRes = validateContent(repoValid);
    assert.equal(okRes.ok, true, `Unexpected errors: ${okRes.errors.join('; ')}`);

    const badRes = validateContent(repoInvalid);
    assert.equal(badRes.ok, false);
    assert.ok(badRes.errors.some((e) => /unknown-term/.test(e)));
    assert.ok(badRes.errors.some((e) => /bad-q.*answer/i.test(e)));
    assert.ok(badRes.errors.some((e) => /bad-fill.*b1/i.test(e)));
    assert.ok(badRes.errors.some((e) => /bad-order/i.test(e)));
    assert.ok(badRes.errors.some((e) => /bad-match/i.test(e)));
  } finally {
    fs.rmSync(repoValid, { recursive: true, force: true });
    fs.rmSync(repoInvalid, { recursive: true, force: true });
  }
});

test('Slice 4: validates resources.json schema, video providers, lessonKeys, and < 10 MiB local file cap', () => {
  const repoOk = createFixtureRepo({
    resources: [
      {
        id: 'mic-walkthrough-video',
        title: 'Mic Placement Walkthrough',
        description: '1-hour studio mic walkthrough.',
        duration: '54 min',
        category: 'Video',
        provider: 'youtube',
        embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        topicSlugs: ['recording-microphones'],
        lessonKeys: ['recording-microphones:lesson-1']
      },
      {
        id: 'drum-stems-pack',
        title: 'Drum Stems Pack',
        description: 'Large stems in R2.',
        size: '42 MB',
        category: 'Audio Stems',
        topicSlugs: ['global', 'recording-microphones'],
        url: 'https://media.rjcaudio.co.uk/stems/drums.zip'
      },
      {
        id: 'small-pdf-guide',
        title: 'Mic Guide PDF',
        description: 'Cheat sheet on Pages.',
        size: '12 KB',
        category: 'Cheat Sheet / PDF',
        topicSlugs: ['recording-microphones'],
        url: '/downloads/mic-guide.pdf'
      }
    ],
    extraFiles: {
      'downloads/mic-guide.pdf': 'PDF dummy small bytes'
    }
  });

  const repoBad = createFixtureRepo({
    resources: [
      {
        id: 'BadResId',
        title: 'Bad Video',
        description: 'Bad embed',
        category: 'Video',
        provider: 'youtube',
        embedUrl: 'https://youtube.com/embed/abc?autoplay=1',
        url: 'http://insecure.example/v',
        topicSlugs: ['unknown-topic'],
        lessonKeys: ['missing:lesson-9']
      },
      {
        id: 'too-big-local',
        title: 'Oversized Local File',
        description: 'Should be on R2',
        size: '10.5 MB',
        category: 'DAW Project',
        topicSlugs: ['recording-microphones'],
        url: '/downloads/huge.zip'
      }
    ],
    extraFiles: {
      'downloads/huge.zip': Buffer.alloc(10 * 1024 * 1024)
    }
  });

  try {
    const okRes = validateContent(repoOk);
    assert.equal(okRes.ok, true, `Unexpected errors: ${okRes.errors.join('; ')}`);

    const badRes = validateContent(repoBad);
    assert.equal(badRes.ok, false);
    assert.ok(badRes.errors.some((e) => /kebab-case/i.test(e)));
    assert.ok(badRes.errors.some((e) => /duration/i.test(e)));
    assert.ok(badRes.errors.some((e) => /youtube-nocookie\.com/i.test(e)));
    assert.ok(badRes.errors.some((e) => /autoplay=1/i.test(e)));
    assert.ok(badRes.errors.some((e) => /https:\/\//i.test(e)));
    assert.ok(badRes.errors.some((e) => /unknown-topic/.test(e)));
    assert.ok(badRes.errors.some((e) => /missing:lesson-9/.test(e)));
    assert.ok(badRes.errors.some((e) => /10 MiB|media\.rjcaudio\.co\.uk|R2/i.test(e)));
  } finally {
    fs.rmSync(repoOk, { recursive: true, force: true });
    fs.rmSync(repoBad, { recursive: true, force: true });
  }
});

test('Slice 5: validates HTML lessonKey/topicSlug attributes, embedded quiz configs, lab glossary exclusions, lazy iframes, and YouTube embed safety', () => {
  const repoOk = createFixtureRepo({
    lessonHtml: `<!doctype html>
<html lang="en">
<body class="ssg-shell ssg-lesson-shell" data-topic-slug="recording-microphones" data-lesson-key="recording-microphones:lesson-1">
  <main class="lesson-stage">
    <section class="slide" data-slide="1">
      <div class="readout-grid" data-no-glossary="true"><div class="readout-box"><span class="readout-val">100%</span></div></div>
      <iframe class="lab-frame" data-src="/labs/polar-lab/index.html" loading="lazy" title="Polar Lab"></iframe>
    </section>
    <section class="slide" data-slide="2">
      <div data-lesson-check></div>
      <script type="application/json" id="lesson-check-config">
        {
          "lessonKey": "recording-microphones:lesson-1",
          "questions": [
            { "id": "c1", "type": "tf", "prompt": "True?", "answer": "True", "theory": "Yes." }
          ]
        }
      </script>
    </section>
  </main>
</body>
</html>`,
    extraFiles: {
      'labs/polar-lab/index.html': '<!doctype html><html><body>Lab</body></html>',
      'templates/lesson.html': `<!doctype html><html><body data-topic-slug="example-topic" data-lesson-key="example-topic:lesson-1"><iframe class="lab-frame" data-src="/labs/example/index.html" loading="lazy" data-placeholder="true" title="Example"></iframe></body></html>`
    }
  });

  const repoBad = createFixtureRepo({
    lessonHtml: `<!doctype html>
<html lang="en">
<body class="ssg-shell ssg-lesson-shell" data-topic-slug="wrong-topic" data-lesson-key="wrong:key">
  <main class="lesson-stage">
    <div class="readout-box"><span class="readout-val">0 dB</span></div>
    <iframe class="lab-frame" data-src="/labs/missing-lab/index.html" title="Missing lab"></iframe>
    <iframe src="https://www.youtube-nocookie.com/embed/abc?autoplay=1" referrerpolicy="no-referrer"></iframe>
    <script type="application/json" id="lesson-check-config">
      {
        "lessonKey": "mismatch:key",
        "questions": [
          { "id": "bad1", "type": "mcq", "prompt": "Q?", "options": ["A"], "answer": "B", "theory": "T" }
        ]
      }
    </script>
  </main>
</body>
</html>`
  });

  try {
    const okRes = validateContent(repoOk);
    assert.equal(okRes.ok, true, `Unexpected errors: ${okRes.errors.join('; ')}`);
    assert.ok(okRes.stats.htmlFiles >= 2);

    const badRes = validateContent(repoBad);
    assert.equal(badRes.ok, false);
    assert.ok(badRes.errors.some((e) => /data-topic-slug/i.test(e)));
    assert.ok(badRes.errors.some((e) => /data-lesson-key/i.test(e)));
    assert.ok(badRes.errors.some((e) => /data-no-glossary="true"/i.test(e)));
    assert.ok(badRes.errors.some((e) => /loading="lazy"/i.test(e)));
    assert.ok(badRes.errors.some((e) => /missing-lab/i.test(e)));
    assert.ok(badRes.errors.some((e) => /no-referrer/i.test(e)));
    assert.ok(badRes.errors.some((e) => /autoplay=1/i.test(e)));
    assert.ok(badRes.errors.some((e) => /lesson-check-config.*lessonKey/i.test(e)));
    assert.ok(badRes.errors.some((e) => /bad1.*answer/i.test(e)));
  } finally {
    fs.rmSync(repoOk, { recursive: true, force: true });
    fs.rmSync(repoBad, { recursive: true, force: true });
  }
});

test('Live repository manifests, Topics, Labs, and PDF assets pass validateContent in --strict mode with zero warnings', () => {
  const res = validateContent(process.cwd(), { strict: true });
  assert.equal(res.ok, true, `Live repo errors: ${res.errors.join('; ')}`);
  assert.equal(res.warnings.length, 0, `Unexpected warnings: ${res.warnings.join('; ')}`);
  assert.equal(res.stats.topics, 18);
  assert.ok(res.stats.items >= 5);
  assert.ok(res.stats.htmlFiles >= 8);
});

test('Ticket #25: _redirects maps all legacy Synthesis URLs cleanly and no root slides*.html shadows remain', () => {
  const root = process.cwd();
  const redirectsPath = path.join(root, '_redirects');
  assert.equal(fs.existsSync(redirectsPath), true, 'Expected Cloudflare Pages _redirects file');

  const lines = fs
    .readFileSync(redirectsPath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  const ruleMap = new Map();
  for (const line of lines) {
    const [src, dest, status] = line.split(/\s+/);
    ruleMap.set(src, { dest, status });
  }

  const expectedRedirects = [
    ['/slides', '/topics/synthesis/lesson-1.html'],
    ['/slides.html', '/topics/synthesis/lesson-1.html'],
    ['/slides2', '/topics/synthesis/lesson-2.html'],
    ['/slides2.html', '/topics/synthesis/lesson-2.html'],
    ['/slides3', '/topics/synthesis/lesson-3.html'],
    ['/slides3.html', '/topics/synthesis/lesson-3.html'],
    ['/slides-assessment', '/topics/synthesis/assessment.html'],
    ['/slides-assessment.html', '/topics/synthesis/assessment.html']
  ];

  for (const [legacyPath, targetPath] of expectedRedirects) {
    const rule = ruleMap.get(legacyPath);
    assert.ok(rule, `Missing _redirects rule for ${legacyPath}`);
    assert.equal(rule.dest, targetPath);
    assert.equal(rule.status, '301');
    assert.equal(fs.existsSync(path.join(root, targetPath.replace(/^\//, ''))), true);
  }

  for (const shadow of ['slides.html', 'slides2.html', 'slides3.html', 'slides-assessment.html']) {
    assert.equal(fs.existsSync(path.join(root, shadow)), false, `Root shadow ${shadow} must be removed so _redirects fires on Cloudflare Pages`);
  }
});

test('Slice 5: rejects orphaned HTML files under topics/ and unsafe readouts inside labs/', () => {
  const repoOrphan = createFixtureRepo({
    extraFiles: {
      'topics/acoustics/lesson-99.html':
        '<!doctype html><html><body data-topic-slug="acoustics" data-lesson-key="acoustics:lesson-99">Orphan</body></html>',
      'labs/bad-lab/index.html':
        '<!doctype html><html><body><span class="readout-val">100%</span></body></html>'
    }
  });
  try {
    const res = validateContent(repoOrphan);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => /orphaned/i.test(e) && /acoustics\/lesson-99\.html/.test(e)));
    assert.ok(res.errors.some((e) => /bad-lab\/index\.html/.test(e) && /data-no-glossary="true"/.test(e)));
  } finally {
    fs.rmSync(repoOrphan, { recursive: true, force: true });
  }
});
