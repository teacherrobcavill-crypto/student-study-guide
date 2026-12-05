import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const EXPECTED_SIMULATORS = [
  'emt140-plate',
  'plate-reverb',
  'tape-flanging',
  'vintage-suite',
  'lexicon-224',
  'tape-echoes',
  '1950s-studio',
  '3d-acoustics'
];

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

test('Ticket #29: all 8 studio_effects simulators exist zero-build under /labs/ with data-no-glossary and no ?raw imports', () => {
  for (const slug of EXPECTED_SIMULATORS) {
    const labDir = path.join(ROOT, 'labs', slug);
    const indexPath = path.join(labDir, 'index.html');
    assert.equal(fs.existsSync(indexPath), true, `Missing /labs/${slug}/index.html`);

    const html = fs.readFileSync(indexPath, 'utf8');
    assert.match(html, /data-no-glossary="true"/, `/labs/${slug}/index.html must include data-no-glossary="true"`);
    assert.doesNotMatch(
      html,
      /<a\b[^>]*href=["'](?:\/|index\.html)["']/i,
      `/labs/${slug}/index.html must not contain iframe-leaking back-to-hub links`
    );

    const scriptSrcRe = /<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["']/gi;
    let sm;
    while ((sm = scriptSrcRe.exec(html)) !== null) {
      const src = sm[1];
      if (!src.startsWith('http://') && !src.startsWith('https://')) {
        const target = path.resolve(labDir, src);
        assert.equal(fs.existsSync(target), true, `/labs/${slug}/index.html references missing module script "${src}"`);
      }
    }

    for (const file of walkFiles(labDir)) {
      if (!file.endsWith('.js')) continue;
      const code = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(code, /\?raw['"]/, `${path.relative(ROOT, file)} must not contain Vite ?raw imports`);
      assert.doesNotMatch(code, /import\s+['"][^'"]+\.css['"]/, `${path.relative(ROOT, file)} must not import CSS via JS`);
      const importRe = /(?:from\s+|import\s+)['"](\.[^'"]+)['"]/g;
      let im;
      while ((im = importRe.exec(code)) !== null) {
        const resolved = path.resolve(path.dirname(file), im[1]);
        assert.equal(
          fs.existsSync(resolved),
          true,
          `${path.relative(ROOT, file)} imports missing relative module "${im[1]}"`
        );
      }
    }
  }
});

test('Ticket #29: lexicon-224, tape-echoes, and 1950s-studio load AudioWorklets directly from /labs/<slug>/worklets/ and 3d-acoustics uses importmap', () => {
  const workletChecks = [
    {
      engine: 'labs/lexicon-224/src/audio/Lexicon224AudioEngine.js',
      paths: ['/labs/lexicon-224/worklets/Lexicon224Worklet.js']
    },
    {
      engine: 'labs/tape-echoes/src/audio/TapeEchoAudioEngine.js',
      paths: ['/labs/tape-echoes/worklets/TapeEchoWorklet.js']
    },
    {
      engine: 'labs/1950s-studio/src/audio/Studio1950AudioEngine.js',
      paths: [
        '/labs/1950s-studio/worklets/MicWorklet.js',
        '/labs/1950s-studio/worklets/VariMuWorklet.js',
        '/labs/1950s-studio/worklets/PultecWorklet.js',
        '/labs/1950s-studio/worklets/TapeWorklet.js',
        '/labs/1950s-studio/worklets/LatheWorklet.js'
      ]
    }
  ];

  for (const check of workletChecks) {
    const engineCode = fs.readFileSync(path.join(ROOT, check.engine), 'utf8');
    for (const wp of check.paths) {
      assert.ok(engineCode.includes(wp), `${check.engine} must reference ${wp}`);
      assert.equal(fs.existsSync(path.join(ROOT, wp.replace(/^\//, ''))), true, `Missing worklet file ${wp}`);
    }
  }

  const acousticsHtml = fs.readFileSync(path.join(ROOT, 'labs', '3d-acoustics', 'index.html'), 'utf8');
  assert.match(acousticsHtml, /<script type="importmap">/);
  assert.match(acousticsHtml, /"three":\s*"https:\/\/cdn\.jsdelivr\.net\/npm\/three@/);
  assert.match(acousticsHtml, /<link rel="stylesheet" href="\.\/src\/style\.css"/);
});

test('Ticket #29: all 8 simulators are embedded across Studio Effects, Acoustics, and History of Recording Lessons with Fullscreen pop-out', () => {
  const lessonFiles = [
    'topics/studio-effects/lesson-1.html',
    'topics/studio-effects/lesson-2.html',
    'topics/acoustics/lesson-1.html',
    'topics/history-development-of-recording/lesson-1.html',
    'topics/history-development-of-recording/lesson-2.html'
  ];

  const combined = lessonFiles
    .map((rel) => {
      const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.match(html, /data-lab-fullscreen/, `${rel} must include Fullscreen pop-out button`);
      return html;
    })
    .join('\n');

  for (const slug of EXPECTED_SIMULATORS) {
    assert.ok(
      combined.includes(`data-src="/labs/${slug}/index.html"`),
      `Expected /labs/${slug}/index.html to be embedded via lazy <iframe class="lab-frame">`
    );
  }
});

test('Ticket #29: Eras-Guides Era 2 prose is absorbed into canonical History Lesson 2 (no 100vh clipping) with vintage-suite, lexicon-224, Key Terms & Practice Questions', () => {
  const era2Html = fs.readFileSync(
    path.join(ROOT, 'topics', 'history-development-of-recording', 'lesson-2.html'),
    'utf8'
  );

  assert.doesNotMatch(era2Html, /100vh/i, 'Era 2 canonical lesson must not use legacy 100vh clipping');
  assert.ok(era2Html.includes('data-src="/labs/vintage-suite/index.html"'));
  assert.ok(era2Html.includes('data-src="/labs/lexicon-224/index.html"'));

  for (const phrase of [
    'Dolby Noise Reduction',
    'SMPTE Timecode',
    'VCA Automation',
    'Total Recall',
    'Roland TR-808',
    'Fairlight CMI',
    'Sony PCM-3348',
    'Tape Saturation'
  ]) {
    assert.ok(era2Html.includes(phrase), `Expected Era 2 lesson to absorb "${phrase}"`);
  }

  const glossary = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'glossary.json'), 'utf8'));
  const pqs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'practice-questions.json'), 'utf8'));
  const glossaryIds = new Set(glossary.map((g) => g.id));
  const coveredTermIds = new Set(pqs.flatMap((q) => q.termIds || []));

  for (const id of [
    'plate-reverb',
    'spring-reverb',
    'lexicon-224',
    'tape-echo',
    'tape-flanging',
    'rt60',
    'dolby-noise-reduction',
    'smpte-timecode',
    'vca-automation',
    'gated-reverb',
    'tape-saturation'
  ]) {
    assert.equal(glossaryIds.has(id), true, `Missing Key Term "${id}" in data/glossary.json`);
    assert.equal(coveredTermIds.has(id), true, `Key Term "${id}" must be covered by data/practice-questions.json`);
  }
});
