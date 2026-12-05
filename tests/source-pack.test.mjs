import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  formatSourcePack,
  parseSourcePack,
  listRagSources,
  exportSourcePack
} from '../scripts/export-source-pack.mjs';
import { validateContent } from '../scripts/validate-content.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Ticket #27: formatSourcePack and parseSourcePack preserve metadata and chunk citations', () => {
  const md = formatSourcePack(
    {
      topicSlug: 'dynamic-control',
      lessonKey: 'dynamic-control:lesson-1',
      type: 'lesson',
      title: 'Lesson 1 · Compression Fundamentals',
      year: 'Year 1',
      components: ['C1', 'C3', 'C4'],
      aos: ['AoS1'],
      tags: ['Compression', 'Threshold'],
      query: 'compressor threshold ratio',
      sources: ['9mt0-spec-2017.pdf'],
      exportedAt: '2026-12-05T09:00:00Z'
    },
    [
      {
        id: 'chunk-01',
        sourceId: '9mt0-spec-2017.pdf',
        sourceTitle: '9MT0 Spec',
        page: 31,
        section: 'Dynamics',
        score: 0.93,
        text: 'Threshold sets the level above which compression begins.'
      }
    ]
  );

  const parsed = parseSourcePack(md);
  assert.equal(parsed.meta.topicSlug, 'dynamic-control');
  assert.equal(parsed.meta.lessonKey, 'dynamic-control:lesson-1');
  assert.deepEqual(parsed.meta.components, ['C1', 'C3', 'C4']);
  assert.deepEqual(parsed.meta.sources, ['9mt0-spec-2017.pdf']);
  assert.equal(parsed.chunks.length, 1);
  assert.equal(parsed.chunks[0].sourceId, '9mt0-spec-2017.pdf');
  assert.equal(parsed.chunks[0].id, 'chunk-01');
  assert.equal(parsed.chunks[0].page, 31);
  assert.match(parsed.chunks[0].text, /Threshold sets the level/);
});

test('Ticket #27: exportSourcePack calls GET /api/v1/rag/sources and POST /api/v1/rag/query with sources filter', async () => {
  let receivedQueryPayload = null;
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/api/v1/rag/sources') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          sources: [
            { id: '9mt0-spec-2017.pdf', title: '9MT0 Specification', chunkCount: 412 },
            { id: 'y1-dynamics-notes.pdf', title: 'Year 1 Dynamics Notes', chunkCount: 64 }
          ]
        })
      );
      return;
    }
    if (req.method === 'POST' && req.url === '/api/v1/rag/query') {
      let body = '';
      req.on('data', (d) => (body += d));
      req.on('end', () => {
        receivedQueryPayload = JSON.parse(body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            query: receivedQueryPayload.query,
            sources: receivedQueryPayload.sources || [],
            chunks: [
              {
                id: 'c-42',
                sourceId: 'y1-dynamics-notes.pdf',
                sourceTitle: 'Year 1 Dynamics Notes',
                page: 4,
                score: 0.91,
                text: 'A fast attack clamps down on initial drum transients.'
              }
            ]
          })
        );
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const sources = await listRagSources(baseUrl);
    assert.equal(sources.length, 2);
    assert.equal(sources[0].id, '9mt0-spec-2017.pdf');

    const md = await exportSourcePack({
      ragUrl: baseUrl,
      topicSlug: 'dynamic-control',
      lessonKey: 'dynamic-control:lesson-1',
      title: 'Lesson 1 · Compression Ballistics',
      query: 'fast attack drum transients',
      sources: ['y1-dynamics-notes.pdf'],
      topK: 6
    });

    assert.deepEqual(receivedQueryPayload, {
      query: 'fast attack drum transients',
      topK: 6,
      sources: ['y1-dynamics-notes.pdf']
    });
    const parsed = parseSourcePack(md);
    assert.equal(parsed.chunks.length, 1);
    assert.equal(parsed.chunks[0].sourceId, 'y1-dynamics-notes.pdf');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Ticket #27: dry-run authoring from sample-source-pack.md passes validate-content --strict', () => {
  const skillPath = path.join(REPO_ROOT, '.agents', 'skills', 'author-lesson', 'SKILL.md');
  assert.ok(fs.existsSync(skillPath), 'author-lesson SKILL.md must exist');
  const skillText = fs.readFileSync(skillPath, 'utf8');
  assert.match(skillText, /validate-content\.mjs --strict/);
  assert.match(skillText, /templates\/lesson\.html/);

  const samplePath = path.join(REPO_ROOT, 'docs', 'examples', 'sample-source-pack.md');
  const parsed = parseSourcePack(fs.readFileSync(samplePath, 'utf8'));
  assert.equal(parsed.meta.topicSlug, 'dynamic-control');
  assert.equal(parsed.meta.lessonKey, 'dynamic-control:lesson-1');
  assert.ok(parsed.chunks.length >= 2);

  // Dry-run into an isolated temp copy of data/, templates/, topics/, labs/, downloads/
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ssg-dryrun-'));
  try {
    for (const dir of ['data', 'templates', 'topics', 'labs', 'downloads']) {
      const src = path.join(REPO_ROOT, dir);
      if (fs.existsSync(src)) {
        fs.cpSync(src, path.join(tmpRoot, dir), { recursive: true });
      }
    }

    const templateHtml = fs.readFileSync(path.join(tmpRoot, 'templates', 'lesson.html'), 'utf8');
    const generatedHtml = templateHtml
      .replaceAll('example-topic:lesson-1', parsed.meta.lessonKey)
      .replaceAll('example-topic', parsed.meta.topicSlug)
      .replaceAll('Example Topic', 'Dynamic Control')
      .replace(/<section class="slide" data-slide="2"[\s\S]*?<\/section>/, '');

    const outLessonDir = path.join(tmpRoot, 'topics', parsed.meta.topicSlug);
    fs.mkdirSync(outLessonDir, { recursive: true });
    fs.writeFileSync(path.join(outLessonDir, 'lesson-1.html'), generatedHtml, 'utf8');

    const topicsPath = path.join(tmpRoot, 'data', 'topics.json');
    const topicsManifest = JSON.parse(fs.readFileSync(topicsPath, 'utf8'));
    topicsManifest.items.push({
      id: parsed.meta.lessonKey,
      lessonKey: parsed.meta.lessonKey,
      topicSlug: parsed.meta.topicSlug,
      type: parsed.meta.type,
      order: 1,
      title: parsed.meta.title,
      url: `/topics/${parsed.meta.topicSlug}/lesson-1.html`,
      summary: 'Dry-run generated lesson from sample Source Pack.',
      tags: parsed.meta.tags,
      keyTermIds: [],
      year: parsed.meta.year,
      components: parsed.meta.components,
      aos: parsed.meta.aos,
      status: 'live',
      accent: 'violet',
      artType: 'wave'
    });
    fs.writeFileSync(topicsPath, JSON.stringify(topicsManifest, null, 2), 'utf8');

    const res = validateContent(tmpRoot, { strict: true });
    assert.deepEqual(res.errors, []);
    assert.deepEqual(res.warnings, []);
    assert.equal(res.ok, true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
