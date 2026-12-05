import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildCanonicalLessonKey,
  formatSourcePackMarkdown,
  parseSourcePackMarkdown,
  fetchRagSources,
  queryRagChunks,
  startExporterServer
} from '../scripts/export-source-pack.mjs';
import { validateContent } from '../scripts/validate-content.mjs';

test('Slice 1: buildCanonicalLessonKey enforces 18 canonical 9MT0 topics and lesson/assessment formats', () => {
  assert.equal(
    buildCanonicalLessonKey({ topicSlug: 'dynamic-control', type: 'lesson', lessonNumber: 1 }),
    'dynamic-control:lesson-1'
  );
  assert.equal(
    buildCanonicalLessonKey({ topicSlug: 'dynamic-control', type: 'assessment' }),
    'dynamic-control:assessment'
  );
  assert.throws(
    () => buildCanonicalLessonKey({ topicSlug: 'not-a-real-topic', type: 'lesson', lessonNumber: 1 }),
    /canonical 9MT0 topic/i
  );
  assert.throws(
    () => buildCanonicalLessonKey({ topicSlug: 'dynamic-control', type: 'lesson', lessonNumber: 0 }),
    /positive integer/i
  );
  assert.throws(
    () => buildCanonicalLessonKey({ topicSlug: 'dynamic-control', type: 'quiz' }),
    /lesson.*assessment/i
  );
});

test('Slice 1: formatSourcePackMarkdown and parseSourcePackMarkdown round-trip metadata, citations, and chunks', () => {
  const md = formatSourcePackMarkdown({
    meta: {
      topicSlug: 'dynamic-control',
      type: 'lesson',
      lessonNumber: 1,
      title: 'Compression Parameters & Ballistics',
      year: 'Year 1',
      components: ['C1', 'C3', 'C4'],
      aos: ['AoS1', 'AoS2'],
      query: 'compressor threshold ratio attack release knee makeup gain',
      sources: ['9MT0-Spec (2024).pdf', 'Dynamic-Control-Notes.pdf'],
      teacherNotes: 'Include vocal vs snare attack-time comparison.',
      exportedAt: '2026-12-05T10:00:00Z'
    },
    queryResponse: {
      query: 'compressor threshold ratio attack release knee makeup gain',
      total_chunks: 2,
      results: [
        {
          chunk_id: 'chunk-001',
          source: '9MT0-Spec (2024).pdf',
          tier: 0,
          component: 'C3',
          aos: 'AoS1',
          score: 0.91,
          text: 'Threshold sets the dB level above which gain reduction begins. Ratio determines how much the signal above threshold is attenuated.'
        },
        {
          chunk_id: 'chunk-002',
          source: 'Dynamic-Control-Notes.pdf',
          tier: 1,
          component: 'C4',
          aos: 'AoS2',
          score: 0.87,
          text: 'Fast attack times clamp initial drum transients, whereas slower attack times (10-30 ms) allow the stick crack to pass before gain reduction.'
        }
      ]
    }
  });

  assert.match(md, /^---\n/);
  assert.match(md, /lessonKey:\s*dynamic-control:lesson-1/);
  assert.match(md, /targetUrl:\s*\/topics\/dynamic-control\/lesson-1\.html/);
  assert.match(md, /## Source Index/);
  assert.match(md, /9MT0-Spec \(2024\)\.pdf/);
  assert.match(md, /Dynamic-Control-Notes\.pdf/);
  assert.match(md, /## Retrieved Chunks/);
  assert.match(md, /Include vocal vs snare attack-time comparison\./);

  const parsed = parseSourcePackMarkdown(md);
  assert.equal(parsed.ok, true, `Expected valid parse, got errors: ${parsed.errors.join('; ')}`);
  assert.equal(parsed.meta.topicSlug, 'dynamic-control');
  assert.equal(parsed.meta.lessonKey, 'dynamic-control:lesson-1');
  assert.equal(parsed.meta.targetUrl, '/topics/dynamic-control/lesson-1.html');
  assert.equal(parsed.meta.type, 'lesson');
  assert.equal(parsed.meta.lessonNumber, 1);
  assert.deepEqual(parsed.meta.components, ['C1', 'C3', 'C4']);
  assert.deepEqual(parsed.meta.aos, ['AoS1', 'AoS2']);
  assert.deepEqual(parsed.meta.sources, ['9MT0-Spec (2024).pdf', 'Dynamic-Control-Notes.pdf']);
  assert.equal(parsed.chunks.length, 2);
  assert.equal(parsed.chunks[0].source, '9MT0-Spec (2024).pdf');
  assert.equal(parsed.chunks[0].tier, 0);
  assert.match(parsed.chunks[1].text, /Fast attack times/);
});

test('Slice 1: parseSourcePackMarkdown rejects missing frontmatter, non-canonical topic, or empty chunks', () => {
  const bad = parseSourcePackMarkdown('# Not a Source Pack\nNo frontmatter here.');
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /frontmatter/i.test(e)));

  const badTopic = parseSourcePackMarkdown([
    '---',
    'topicSlug: invalid-topic',
    'type: lesson',
    'lessonNumber: 1',
    'lessonKey: invalid-topic:lesson-1',
    'targetUrl: /topics/invalid-topic/lesson-1.html',
    'title: Broken',
    'year: Year 1',
    'components: [C3]',
    'aos: [AoS1]',
    'query: test',
    'sources: [a.pdf]',
    '---',
    '## Retrieved Chunks'
  ].join('\n'));
  assert.equal(badTopic.ok, false);
  assert.ok(badTopic.errors.some((e) => /canonical 9MT0 topic/i.test(e)));
  assert.ok(badTopic.errors.some((e) => /at least one chunk/i.test(e)));
});

test('Slice 2: fetchRagSources calls GET /api/v1/rag/sources with query params and X-API-Key', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          total_sources: 2,
          sources: [
            { source: '9MT0-Spec.pdf', tier: 0, component: 'C3', aos: 'AoS1', chunk_count: 14 },
            { source: 'Compression-Notes.pdf', tier: 1, component: 'C4', aos: 'AoS2', chunk_count: 9 }
          ]
        };
      }
    };
  };

  const result = await fetchRagSources({
    apiUrl: 'http://127.0.0.1:8000/',
    apiKey: 'secret-key',
    component: 'C3',
    aos: 'AoS1',
    tier: 0,
    fetchImpl: mockFetch
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:8000/api/v1/rag/sources?component=C3&aos=AoS1&tier=0');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.headers['X-API-Key'], 'secret-key');
  assert.equal(result.sources.length, 2);
  assert.equal(result.total_sources, 2);
});

test('Slice 2: queryRagChunks sends optional sources only when provided and enforces non-empty query', async () => {
  const bodies = [];
  const mockFetch = async (url, init) => {
    bodies.push({ url, body: JSON.parse(init.body), headers: init.headers });
    return {
      ok: true,
      status: 200,
      async json() {
        return { query: 'compression', results: [], total_chunks: 0 };
      }
    };
  };

  await queryRagChunks({
    apiUrl: 'http://127.0.0.1:8000',
    apiKey: 'k1',
    query: 'compression attack release',
    sources: [],
    perTierLimit: 5,
    fetchImpl: mockFetch
  });

  await queryRagChunks({
    apiUrl: 'http://127.0.0.1:8000',
    apiKey: 'k1',
    query: 'compression attack release',
    sources: ['9MT0-Spec.pdf', 'Compression-Notes.pdf'],
    component: 'C4',
    aos: 'AoS2',
    tiers: [0, 1],
    perTierLimit: 4,
    fetchImpl: mockFetch
  });

  assert.equal(bodies.length, 2);
  assert.equal(bodies[0].url, 'http://127.0.0.1:8000/api/v1/rag/query');
  assert.equal('sources' in bodies[0].body, false, 'Must omit sources when empty for backwards compatibility');
  assert.equal(bodies[0].body.per_tier_limit, 5);
  assert.deepEqual(bodies[1].body, {
    query: 'compression attack release',
    sources: ['9MT0-Spec.pdf', 'Compression-Notes.pdf'],
    component: 'C4',
    aos: 'AoS2',
    tiers: [0, 1],
    per_tier_limit: 4
  });

  await assert.rejects(
    () => queryRagChunks({ apiUrl: 'http://127.0.0.1:8000', query: '   ', fetchImpl: mockFetch }),
    /query.*required/i
  );
});

test('Slice 3: startExporterServer serves Source Pack UI and proxies /api/sources, /api/preview, and /api/export', async (t) => {
  const mockFetch = async (url, init) => {
    if (url.includes('/api/v1/rag/sources')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            total_sources: 1,
            sources: [{ source: '9MT0-Spec.pdf', tier: 0, component: 'C3', aos: 'AoS1', chunk_count: 8 }]
          };
        }
      };
    }
    if (url.includes('/api/v1/rag/query')) {
      const reqBody = JSON.parse(init.body);
      lastQueryBody = reqBody;
      const results = emptyNextQuery
        ? []
        : [
            {
              chunk_id: 'c1',
              source: (reqBody.sources && reqBody.sources[0]) || '9MT0-Spec.pdf',
              tier: 0,
              component: 'C3',
              aos: 'AoS1',
              score: 0.94,
              text: 'Compressor threshold and ratio govern dynamic range reduction.'
            }
          ];
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            query: reqBody.query,
            total_chunks: results.length,
            results
          };
        }
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  let lastQueryBody = null;
  let emptyNextQuery = false;

  const handle = await startExporterServer({
    apiUrl: 'http://127.0.0.1:8000',
    apiKey: 'local-key',
    port: 0,
    fetchImpl: mockFetch
  });
  t.after(() => handle.close());

  const uiRes = await fetch(`${handle.url}/`);
  assert.equal(uiRes.status, 200);
  const uiHtml = await uiRes.text();
  assert.match(uiHtml, /Source Pack Exporter/i);
  assert.match(uiHtml, /dynamic-control/);

  const srcRes = await fetch(`${handle.url}/api/sources`);
  assert.equal(srcRes.status, 200);
  const srcJson = await srcRes.json();
  assert.equal(srcJson.sources[0].source, '9MT0-Spec.pdf');

  const exportRes = await fetch(`${handle.url}/api/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topicSlug: 'dynamic-control',
      type: 'lesson',
      lessonNumber: 1,
      title: 'Compression Fundamentals',
      year: 'Year 1',
      components: ['C3', 'C4'],
      aos: ['AoS1'],
      query: 'compressor threshold ratio',
      sources: ['9MT0-Spec.pdf']
    })
  });
  assert.equal(exportRes.status, 200);
  assert.equal(lastQueryBody.aos, undefined, 'Lesson metadata aos must not silently filter RAG queries');
  assert.equal(lastQueryBody.component, undefined, 'Lesson metadata components must not silently filter RAG queries');
  const exportJson = await exportRes.json();
  assert.equal(exportJson.filename, 'dynamic-control-lesson-1.md');
  const parsed = parseSourcePackMarkdown(exportJson.markdown);
  assert.equal(parsed.ok, true, `Exported markdown should parse cleanly: ${parsed.errors.join('; ')}`);
  assert.equal(parsed.chunks.length, 1);

  emptyNextQuery = true;
  const emptyRes = await fetch(`${handle.url}/api/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topicSlug: 'dynamic-control',
      type: 'lesson',
      lessonNumber: 1,
      title: 'Compression Fundamentals',
      year: 'Year 1',
      components: ['C3'],
      aos: ['AoS1'],
      query: 'nonexistent term'
    })
  });
  assert.equal(emptyRes.status, 400);
  const emptyJson = await emptyRes.json();
  assert.match(emptyJson.error, /0 chunks/i);
});

test('Slice 4: author-lesson repo skill and sample Source Pack exist and dry-run authored Lesson passes validateContent(--strict)', (t) => {
  const repoRoot = path.resolve(import.meta.dirname, '..');

  // 1. Verify author-lesson repo skill contract
  const skillPath = path.join(repoRoot, '.agents', 'skills', 'author-lesson', 'SKILL.md');
  assert.equal(fs.existsSync(skillPath), true, 'Expected .agents/skills/author-lesson/SKILL.md to exist');
  const skillText = fs.readFileSync(skillPath, 'utf8');
  assert.match(skillText, /^---\n[\s\S]*name:\s*author-lesson[\s\S]*---/);
  assert.match(skillText, /templates\/lesson\.html/);
  assert.match(skillText, /templates\/assessment\.html/);
  assert.match(skillText, /data\/topics\.json/);
  assert.match(skillText, /data\/glossary\.json/);
  assert.match(skillText, /data\/practice-questions\.json/);
  assert.match(skillText, /validate-content\.mjs --strict/);
  assert.match(skillText, /Cloudflare Pages Preview/i);

  // 2. Parse the checked-in sample Source Pack
  const samplePackPath = path.join(
    repoRoot,
    'docs',
    'examples',
    'sample-source-pack-dynamic-control-lesson-1.md'
  );
  const sampleMd = fs.readFileSync(samplePackPath, 'utf8');
  const parsed = parseSourcePackMarkdown(sampleMd);
  assert.equal(parsed.ok, true, `Sample Source Pack must be valid: ${parsed.errors.join('; ')}`);
  assert.equal(parsed.meta.lessonKey, 'dynamic-control:lesson-1');
  assert.equal(parsed.chunks.length, 3);

  // 3. Dry-run: author a canonical Lesson into an isolated copy of the repo manifests & assets
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ssg-dry-run-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  for (const dir of ['data', 'templates', 'topics', 'labs', 'downloads']) {
    fs.cpSync(path.join(repoRoot, dir), path.join(tmpRoot, dir), { recursive: true });
  }

  // Author /topics/dynamic-control/lesson-1.html directly from templates/lesson.html (following SKILL.md Step 3)
  const lessonTemplate = fs.readFileSync(path.join(tmpRoot, 'templates', 'lesson.html'), 'utf8');
  const lessonCheckConfig = {
    lessonKey: parsed.meta.lessonKey,
    questions: [
      {
        id: 'dc-q1',
        type: 'mcq',
        typeLabel: 'Multiple Choice',
        prompt: 'A signal exceeds threshold by 8 dB at a 4:1 ratio. What is the output level above threshold?',
        options: ['2 dB', '4 dB', '6 dB'],
        answer: '2 dB',
        theory: 'At 4:1, 8 dB above threshold is reduced to 2 dB above threshold (6 dB of gain reduction).'
      },
      {
        id: 'dc-q2',
        type: 'tf',
        typeLabel: 'True / False',
        prompt: 'True or False: A slow attack time (15-30 ms) lets an initial snare transient pass before gain reduction engages.',
        answer: 'True',
        theory: 'Slower attack times preserve the initial percussive transient before attenuating the sustain tail.'
      },
      {
        id: 'dc-q3',
        type: 'mcq',
        typeLabel: 'Multiple Choice',
        prompt: 'Which knee setting introduces gain reduction gradually around the threshold for transparent vocal control?',
        options: ['Soft knee', 'Hard knee', 'Brickwall limiting'],
        answer: 'Soft knee',
        theory: 'A soft knee eases into the target ratio across a transition range around the threshold.'
      }
    ]
  };
  const authoredHtml = lessonTemplate
    .replaceAll('example-topic:lesson-1', parsed.meta.lessonKey)
    .replaceAll('example-topic', parsed.meta.topicSlug)
    .replaceAll('Example Topic', parsed.meta.topicName)
    .replaceAll('Example Lesson Title', parsed.meta.title)
    .replace(/data-lesson-subtitle="[^"]*"/, 'data-lesson-subtitle="Threshold, ratio, attack, release &amp; knee"')
    .replace(
      /<section class="slide" data-slide="1"[\s\S]*?<\/section>/,
      `<section class="slide" data-slide="1" data-outline="Lesson Content" data-badge="Fundamentals">
      <h2>${parsed.meta.title}</h2>
      <p class="subtitle">${parsed.chunks[0].text}</p>
    </section>`
    )
    .replace(
      /<section class="slide" data-slide="2"[\s\S]*?<\/section>/,
      `<section class="slide" data-slide="2" data-outline="Attack, Release &amp; Knee" data-badge="Ballistics">
      <h2>Attack, Release &amp; Knee</h2>
      <p class="subtitle">${parsed.chunks[1].text}</p>
      <p>${parsed.chunks[2].text}</p>
    </section>`
    )
    .replace(
      /<script type="application\/json" id="lesson-check-config">[\s\S]*?<\/script>/,
      `<script type="application/json" id="lesson-check-config">\n${JSON.stringify(lessonCheckConfig, null, 2)}\n  </script>`
    )
    .replace(/<script type="application\/json" id="lesson-resources-fallback">[\s\S]*?<\/script>/, '');

  assert.doesNotMatch(authoredHtml, /example-topic|Example Lesson Title|Option A|ex-q1|lesson-resources-fallback/);

  const targetHtmlPath = path.join(tmpRoot, parsed.meta.targetUrl.replace(/^\//, ''));
  fs.mkdirSync(path.dirname(targetHtmlPath), { recursive: true });
  fs.writeFileSync(targetHtmlPath, authoredHtml, 'utf8');

  // Deduplicate & append Key Terms in data/glossary.json (reusing an existing term without duplicating)
  const glossaryPath = path.join(tmpRoot, 'data', 'glossary.json');
  const glossary = JSON.parse(fs.readFileSync(glossaryPath, 'utf8'));
  const existingById = new Map(glossary.map((g) => [g.id, g]));
  const reusedTerm = existingById.get('transient') || glossary[0];
  reusedTerm.lessons.push({ lessonId: parsed.meta.lessonKey, label: 'Dynamic Control · Lesson 1' });

  const newTerms = [
    {
      id: 'compressor-threshold',
      term: 'Threshold',
      aliases: ['compressor threshold'],
      shortDefinition: 'The dB level above which a compressor begins reducing gain.',
      explanation: parsed.chunks[0].text,
      lessons: [{ lessonId: parsed.meta.lessonKey, label: 'Dynamic Control · Lesson 1' }],
      relatedTermIds: ['compression-ratio']
    },
    {
      id: 'compression-ratio',
      term: 'Compression Ratio',
      aliases: ['ratio'],
      shortDefinition: 'The proportion of input-to-output level applied to signals above threshold.',
      explanation: parsed.chunks[0].text,
      lessons: [{ lessonId: parsed.meta.lessonKey, label: 'Dynamic Control · Lesson 1' }],
      relatedTermIds: ['compressor-threshold']
    }
  ];
  for (const term of newTerms) {
    if (!existingById.has(term.id)) glossary.push(term);
  }
  fs.writeFileSync(glossaryPath, JSON.stringify(glossary, null, 2), 'utf8');

  // Append 3 Practice Questions in data/practice-questions.json
  const pqPath = path.join(tmpRoot, 'data', 'practice-questions.json');
  const pqs = JSON.parse(fs.readFileSync(pqPath, 'utf8'));
  pqs.push(
    {
      id: 'pq-dc-ratio-1',
      termIds: ['compressor-threshold', 'compression-ratio'],
      difficulty: 'foundation',
      type: 'mcq',
      typeLabel: 'Multiple Choice',
      prompt: 'A signal exceeds the compressor threshold by 8 dB with a 4:1 ratio. How much gain reduction is applied?',
      options: ['6 dB', '2 dB', '4 dB', '8 dB'],
      answer: '6 dB',
      theory: 'At 4:1, 8 dB above threshold is reduced to 2 dB above threshold, resulting in 6 dB of gain reduction.'
    },
    {
      id: 'pq-dc-attack-2',
      termIds: ['compressor-threshold'],
      difficulty: 'standard',
      type: 'tf',
      typeLabel: 'True / False',
      prompt: 'True or False: Raising the compressor threshold closer to 0 dBFS causes more of the signal to be compressed.',
      answer: 'False',
      theory: 'A higher threshold lets more of the signal pass untouched; lowering the threshold engages compression earlier.'
    },
    {
      id: 'pq-dc-makeup-3',
      termIds: ['compression-ratio'],
      difficulty: 'stretch',
      type: 'mcq',
      typeLabel: 'Multiple Choice',
      prompt: 'What is the main purpose of make-up gain after compression?',
      options: [
        'Restore perceived loudness after peak gain reduction',
        'Lower the threshold automatically',
        'Increase stereo width',
        'Convert hard knee into soft knee'
      ],
      answer: 'Restore perceived loudness after peak gain reduction',
      theory: 'Make-up gain compensates for the attenuation applied to peaks so the compressed track matches target loudness.'
    }
  );
  fs.writeFileSync(pqPath, JSON.stringify(pqs, null, 2), 'utf8');

  // Register new Lesson in data/topics.json
  const topicsPath = path.join(tmpRoot, 'data', 'topics.json');
  const topicsManifest = JSON.parse(fs.readFileSync(topicsPath, 'utf8'));
  topicsManifest.items.push({
    id: parsed.meta.lessonKey,
    lessonKey: parsed.meta.lessonKey,
    topicSlug: parsed.meta.topicSlug,
    type: parsed.meta.type,
    order: 1,
    title: `Lesson ${parsed.meta.lessonNumber} · ${parsed.meta.title}`,
    url: parsed.meta.targetUrl,
    summary: 'Master compressor threshold, ratio, attack, release, knee, and make-up gain for 9MT0.',
    tags: ['Threshold', 'Ratio', 'Attack', 'Release', 'Knee'],
    keyTermIds: [reusedTerm.id, 'compressor-threshold', 'compression-ratio'],
    year: parsed.meta.year,
    components: parsed.meta.components,
    aos: parsed.meta.aos,
    status: 'live',
    accent: 'violet',
    artType: 'wave'
  });
  fs.writeFileSync(topicsPath, JSON.stringify(topicsManifest, null, 2), 'utf8');

  // 4. Verify validateContent passes in --strict mode with zero warnings
  const validation = validateContent(tmpRoot, { strict: true });
  assert.equal(validation.ok, true, `Dry-run validation failed: ${validation.errors.join('; ')}`);
  assert.equal(validation.warnings.length, 0, `Expected 0 warnings, got: ${validation.warnings.join('; ')}`);
});



