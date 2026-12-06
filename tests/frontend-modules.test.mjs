import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const QuestionKernel = require('../assets/question-kernel.js');
const HelpUnderstand = require('../assets/help-understand.js');
const ResourceMedia = require('../assets/resource-media.js');
const { createStudyAuthClient } = require('../assets/study-auth.js');

test('Candidate 2: QuestionKernel match-pair clears previous left owner and marks all 6 types consistently', () => {
  const matchQ = {
    id: 'm1',
    type: 'match',
    left: ['Cardioid', 'Figure-8'],
    right: ['Rejects rear', 'Rejects sides'],
    answer: { Cardioid: 'Rejects rear', 'Figure-8': 'Rejects sides' }
  };

  let pairs = QuestionKernel.applyAnswerMutation(matchQ, {}, { kind: 'match-pair', left: 'Cardioid', right: 'Rejects rear' });
  assert.deepEqual(pairs, { Cardioid: 'Rejects rear' });

  // Reassigning 'Rejects rear' to 'Figure-8' must strip it from 'Cardioid'
  pairs = QuestionKernel.applyAnswerMutation(matchQ, pairs, { kind: 'match-pair', left: 'Figure-8', right: 'Rejects rear' });
  assert.deepEqual(pairs, { 'Figure-8': 'Rejects rear' });
  assert.equal(QuestionKernel.checkCorrect(matchQ, pairs), false);

  // Pair both correctly
  pairs = QuestionKernel.applyAnswerMutation(matchQ, pairs, { kind: 'match-pair', left: 'Cardioid', right: 'Rejects rear' });
  pairs = QuestionKernel.applyAnswerMutation(matchQ, pairs, { kind: 'match-pair', left: 'Figure-8', right: 'Rejects sides' });
  assert.equal(QuestionKernel.checkCorrect(matchQ, pairs), true);
  assert.equal(HelpUnderstand.isQuestionCorrect(matchQ, pairs), true);

  // Practice HTML renders all 6 types without throwing
  const html = QuestionKernel.renderPracticeQuestionBodyHtml(matchQ, pairs, { submitted: false, activeMatchLeft: 'Cardioid' });
  assert.match(html, /hu-match-grid/);
  assert.match(html, /Cardioid/);
});

test('Candidate 2: HelpUnderstand.assemblePracticeQuiz prioritizes multi-term overlap and respects caps', () => {
  const bank = [
    { id: 'q-both', termIds: ['t1', 't2'] },
    { id: 'q-t1-a', termIds: ['t1'] },
    { id: 'q-t1-b', termIds: ['t1'] },
    { id: 'q-t1-c', termIds: ['t1'] },
    { id: 'q-t1-d', termIds: ['t1'] },
    { id: 'q-t1-e', termIds: ['t1'] },
    { id: 'q-t1-f', termIds: ['t1'] },
    { id: 'q-t2-a', termIds: ['t2'] },
    { id: 'q-t2-b', termIds: ['t2'] }
  ];

  const singleTerm = HelpUnderstand.assemblePracticeQuiz(bank, ['t1']);
  assert.equal(singleTerm.length, 5);

  const multiTerm = HelpUnderstand.assemblePracticeQuiz(bank, ['t1', 't2']);
  assert.equal(multiTerm[0].id, 'q-both');
  assert.ok(multiTerm.some((q) => q.id === 'q-t2-a' || q.id === 'q-t2-b'));
  assert.ok(multiTerm.length <= 10);
});

test('Candidate 3: ResourceMedia builds YouTube nocookie URLs, thumbnail fallbacks, and Hub/Shell facades', () => {
  const ytVideo = {
    id: 'vid-1',
    title: 'Compressor Walkthrough',
    provider: 'youtube',
    duration: '12:34',
    embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
  };

  assert.equal(ResourceMedia.extractYouTubeId(ytVideo.embedUrl), 'dQw4w9WgXcQ');
  const clicked = ResourceMedia.buildClickedEmbedUrl(ytVideo);
  assert.match(clicked, /autoplay=1/);
  assert.match(clicked, /rel=0/);
  assert.match(clicked, /iv_load_policy=3/);

  const thumbs = ResourceMedia.getYouTubeThumbUrls(ytVideo);
  assert.equal(thumbs.thumbUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');
  assert.equal(thumbs.fallbackUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  const hubFacade = ResourceMedia.renderVideoPlayerHtml(ytVideo, { loaded: false, variant: 'hub' });
  assert.match(hubFacade, /class="video-facade"/);
  assert.match(hubFacade, /data-play-video="vid-1"/);
  assert.match(hubFacade, /data-yt-fallback=/);

  const shellLoaded = ResourceMedia.renderVideoPlayerHtml(ytVideo, { loaded: true, variant: 'shell' });
  assert.match(shellLoaded, /<iframe/);
  assert.match(shellLoaded, /referrerpolicy="strict-origin-when-cross-origin"/);
});

test('Candidate 4: StudyAuth headless client handles session refresh, 409 disambiguation, sign-in, and sign-out via fetch adapter', async () => {
  const calls = [];
  const events = [];

  const mockFetch = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
    if (init.method === 'POST') {
      const body = JSON.parse(init.body);
      if (!body.email) {
        return {
          ok: false,
          status: 409,
          json: async () => ({ needsEmail: true, error: 'Please enter your school email.' })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, student: { id: 's1', name: 'Sam Taylor', email: body.email } })
      };
    }
    if (init.method === 'DELETE') {
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    return { ok: true, status: 200, json: async () => ({ authenticated: false, student: null }) };
  };

  const client = createStudyAuthClient({ fetchImpl: mockFetch });
  client.subscribe((student) => events.push(student ? student.id : null));

  await client.refreshSession();
  assert.equal(client.getStudent(), null);

  const step1 = await client.signIn({ identifier: 'Sam Taylor', pin: '1234' });
  assert.equal(step1.ok, false);
  assert.equal(step1.needsEmail, true);

  const step2 = await client.signIn({ identifier: 'Sam Taylor', email: 'sam@school.edu', pin: '1234' });
  assert.equal(step2.ok, true);
  assert.equal(client.getStudent().id, 's1');

  await client.signOut();
  assert.equal(client.getStudent(), null);
  assert.deepEqual(events, [null, 's1', null]);
  assert.equal(calls.length, 4);
});

test('Candidate 6: /labs/_shared/ holds single canonical copies of LearningTooltips.js and ProceduralStemGenerator.js', () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  assert.ok(fs.existsSync(path.join(root, 'labs/_shared/LearningTooltips.js')));
  assert.ok(fs.existsSync(path.join(root, 'labs/_shared/ProceduralStemGenerator.js')));

  const found = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name === 'LearningTooltips.js' || ent.name === 'ProceduralStemGenerator.js') {
        found.push(path.relative(root, full).replace(/\\/g, '/'));
      }
    }
  }
  walk(path.join(root, 'labs'));
  assert.deepEqual(found.sort(), [
    'labs/_shared/LearningTooltips.js',
    'labs/_shared/ProceduralStemGenerator.js'
  ]);
});
