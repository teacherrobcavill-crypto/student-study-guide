#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const CANONICAL_TOPICS = [
  { slug: 'recording-microphones', name: 'Recording & Microphones' },
  { slug: 'sequencing-daws', name: 'Sequencing & DAWs' },
  { slug: 'synthesis', name: 'Synthesis' },
  { slug: 'sampling', name: 'Sampling' },
  { slug: 'frequency-control', name: 'Frequency Control' },
  { slug: 'dynamic-control', name: 'Dynamic Control' },
  { slug: 'audio-editing', name: 'Audio Editing' },
  { slug: 'studio-effects', name: 'Studio Effects' },
  { slug: 'acoustics', name: 'Acoustics' },
  { slug: 'leads-signals', name: 'Leads & Signals' },
  { slug: 'monitoring', name: 'Monitoring' },
  { slug: 'digital-audio', name: 'Digital Audio' },
  { slug: 'numeracy', name: 'Numeracy' },
  { slug: 'mastering-formats', name: 'Mastering & Formats' },
  { slug: 'history-development-of-recording', name: 'History & Development of Recording' },
  { slug: 'reverse-engineering', name: 'Reverse Engineering' },
  { slug: 'instrument-technology', name: 'Instrument Technology' },
  { slug: 'musical-styles', name: 'Musical Styles' }
];

export const RESOURCE_CATEGORIES = [
  'Video',
  'DAW Project',
  'Audio Stems',
  'Synth Preset',
  'Cheat Sheet / PDF',
  'Exam Paper / Mark Scheme'
];

export const VIDEO_PROVIDERS = ['youtube', 'r2', 'stream'];
export const QUESTION_TYPES = ['mcq', 'tf', 'multi', 'fill', 'match', 'order'];
const VALID_ITEM_TYPES = new Set(['lesson', 'assessment']);
const VALID_YEARS = new Set(['Year 1', 'Year 2', 'Both']);
const VALID_COMPONENTS = new Set(['C1', 'C2', 'C3', 'C4']);
const VALID_AOS = new Set(['AoS1', 'AoS2', 'AoS3']);
const VALID_STATUSES = new Set(['live', 'draft']);
const VALID_QUESTION_TYPE_SET = new Set(QUESTION_TYPES);
const KEBAB_CASE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEGACY_SYNTHESIS_ITEMS = new Map([
  ['lesson1', { url: '/slides.html', type: 'lesson', topicSlug: 'synthesis' }],
  ['lesson2', { url: '/slides2.html', type: 'lesson', topicSlug: 'synthesis' }],
  ['lesson3', { url: '/slides3.html', type: 'lesson', topicSlug: 'synthesis' }],
  ['year1-eot', { url: '/slides-assessment.html', type: 'assessment', topicSlug: 'synthesis' }]
]);

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function validateQuestion(q, context, errors) {
  if (!q || typeof q !== 'object') {
    errors.push(`${context}: question must be an object`);
    return;
  }
  const label = `${context} question "${q.id || '(no-id)'}"`;
  if (!isNonEmptyString(q.id)) errors.push(`${label}: missing non-empty id`);
  if (!isNonEmptyString(q.prompt)) errors.push(`${label}: missing prompt`);
  if (!isNonEmptyString(q.theory)) errors.push(`${label}: missing theory`);

  if (!VALID_QUESTION_TYPE_SET.has(q.type)) {
    errors.push(`${label}: invalid type "${q.type}" (expected one of ${QUESTION_TYPES.join(', ')})`);
    return;
  }

  if (q.type === 'mcq') {
    if (!Array.isArray(q.options) || q.options.length === 0) {
      errors.push(`${label}: mcq requires non-empty options[]`);
    } else if (!q.options.includes(q.answer)) {
      errors.push(`${label}: mcq answer "${q.answer}" is not in options[]`);
    }
  } else if (q.type === 'tf') {
    if (q.answer !== 'True' && q.answer !== 'False') {
      errors.push(`${label}: tf answer must be "True" or "False"`);
    }
  } else if (q.type === 'multi') {
    if (!Array.isArray(q.options) || q.options.length === 0) {
      errors.push(`${label}: multi requires non-empty options[]`);
    } else if (
      !Array.isArray(q.answer) ||
      q.answer.length === 0 ||
      q.answer.some((a) => !q.options.includes(a))
    ) {
      errors.push(`${label}: multi answer must be a non-empty subset of options[]`);
    }
  } else if (q.type === 'fill') {
    if (!Array.isArray(q.parts) || q.parts.length === 0) {
      errors.push(`${label}: fill requires non-empty parts[]`);
      return;
    }
    const blanks = q.parts.filter((p) => p && typeof p === 'object' && !Array.isArray(p));
    if (blanks.length === 0) {
      errors.push(`${label}: fill parts[] must include at least one { key, options[] } blank`);
      return;
    }
    for (const part of blanks) {
      if (!isNonEmptyString(part.key) || !Array.isArray(part.options) || part.options.length === 0) {
        errors.push(`${label}: fill blank requires non-empty key and options[]`);
        continue;
      }
      const ansVal = q.answer && typeof q.answer === 'object' ? q.answer[part.key] : undefined;
      if (!part.options.includes(ansVal)) {
        errors.push(`${label}: fill answer for blank "${part.key}" ("${ansVal}") is not in options[]`);
      }
    }
  } else if (q.type === 'order') {
    if (!Array.isArray(q.items) || q.items.length === 0) {
      errors.push(`${label}: order requires non-empty items[]`);
    } else if (!Array.isArray(q.answer) || q.answer.length !== q.items.length) {
      errors.push(`${label}: order answer[] must have the same length as items[]`);
    } else {
      const sortedItems = [...q.items].sort();
      const sortedAns = [...q.answer].sort();
      if (!sortedItems.every((v, i) => v === sortedAns[i])) {
        errors.push(`${label}: order answer[] must contain the exact same elements as items[]`);
      }
    }
  } else if (q.type === 'match') {
    if (!Array.isArray(q.left) || q.left.length === 0 || !Array.isArray(q.right) || q.right.length === 0) {
      errors.push(`${label}: match requires non-empty left[] and right[]`);
    } else if (!q.answer || typeof q.answer !== 'object') {
      errors.push(`${label}: match requires answer object`);
    } else {
      for (const l of q.left) {
        if (!q.right.includes(q.answer[l])) {
          errors.push(`${label}: match answer for "${l}" ("${q.answer[l]}") is not in right[]`);
        }
      }
    }
  }
}

function readJson(filePath, label, errors) {
  if (!fs.existsSync(filePath)) {
    errors.push(`${label}: file not found (${filePath})`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`${label}: invalid JSON (${err.message})`);
    return null;
  }
}

export function validateContent(rootDir, { strict = false } = {}) {
  const errors = [];
  const warnings = [];
  const stats = {
    topics: 0,
    items: 0,
    glossary: 0,
    practiceQuestions: 0,
    resources: 0,
    htmlFiles: 0
  };

  const topicsManifest = readJson(path.join(rootDir, 'data', 'topics.json'), 'data/topics.json', errors);
  const glossary = readJson(path.join(rootDir, 'data', 'glossary.json'), 'data/glossary.json', errors);
  const practiceQuestions = readJson(
    path.join(rootDir, 'data', 'practice-questions.json'),
    'data/practice-questions.json',
    errors
  );
  const resources = readJson(path.join(rootDir, 'data', 'resources.json'), 'data/resources.json', errors);

  const glossaryIds = new Set();
  if (!Array.isArray(glossary)) {
    if (glossary !== null) errors.push('data/glossary.json: root must be an array');
  } else {
    stats.glossary = glossary.length;
    const seenTermNames = new Map();
    for (const [idx, g] of glossary.entries()) {
      if (!g || typeof g !== 'object') {
        errors.push(`data/glossary.json[${idx}]: entry must be an object`);
        continue;
      }
      const label = `data/glossary.json "${g.id || idx}"`;
      if (!isNonEmptyString(g.id)) {
        errors.push(`${label}: missing non-empty id`);
      } else {
        if (!KEBAB_CASE_RE.test(g.id)) {
          errors.push(`${label}: id "${g.id}" must be kebab-case`);
        }
        if (glossaryIds.has(g.id)) {
          errors.push(`${label}: duplicate id "${g.id}"`);
        }
        glossaryIds.add(g.id);
      }

      if (!isNonEmptyString(g.term)) errors.push(`${label}: missing term`);
      if (!isNonEmptyString(g.shortDefinition)) errors.push(`${label}: missing shortDefinition`);
      if (!isNonEmptyString(g.explanation)) errors.push(`${label}: missing explanation`);

      const names = [g.term, ...(Array.isArray(g.aliases) ? g.aliases : [])].filter(isNonEmptyString);
      const localSeen = new Set();
      for (const rawName of names) {
        const norm = rawName.trim().toLowerCase();
        if (localSeen.has(norm)) continue;
        localSeen.add(norm);
        if (seenTermNames.has(norm)) {
          errors.push(
            `${label}: duplicate term/alias "${rawName}" already used by "${seenTermNames.get(norm)}"`
          );
        } else {
          seenTermNames.set(norm, g.id || String(idx));
        }
      }
    }

    for (const [idx, g] of glossary.entries()) {
      if (!g || typeof g !== 'object') continue;
      for (const relId of g.relatedTermIds || []) {
        if (!glossaryIds.has(relId)) {
          errors.push(`data/glossary.json "${g.id || idx}": relatedTermIds references unknown term "${relId}"`);
        }
      }
    }
  }

  const seenTopicSlugs = new Set();
  const seenLessonKeys = new Set();

  if (
    !topicsManifest ||
    typeof topicsManifest !== 'object' ||
    Array.isArray(topicsManifest) ||
    !Array.isArray(topicsManifest.topics) ||
    !Array.isArray(topicsManifest.items)
  ) {
    errors.push('data/topics.json: root must be an object { topics: [...], items: [...] }');
  } else {
    stats.topics = topicsManifest.topics.length;
    stats.items = topicsManifest.items.length;

    const canonicalSlugSet = new Set(CANONICAL_TOPICS.map((t) => t.slug));
    const seenOrders = new Set();

    for (const topic of topicsManifest.topics) {
      if (!topic || typeof topic !== 'object') {
        errors.push('data/topics.json: each topic entry must be an object');
        continue;
      }
      if (!isNonEmptyString(topic.slug)) {
        errors.push('data/topics.json: topic missing non-empty slug');
        continue;
      }
      if (!canonicalSlugSet.has(topic.slug)) {
        errors.push(`data/topics.json: unknown topic slug "${topic.slug}" (not in 18 canonical 9MT0 topics)`);
      }
      if (seenTopicSlugs.has(topic.slug)) {
        errors.push(`data/topics.json: duplicate topic slug "${topic.slug}"`);
      }
      seenTopicSlugs.add(topic.slug);

      if (!isNonEmptyString(topic.name)) {
        errors.push(`data/topics.json: topic "${topic.slug}" missing name`);
      }
      if (!isNonEmptyString(topic.description)) {
        errors.push(`data/topics.json: topic "${topic.slug}" missing description`);
      }
      if (!isNonEmptyString(topic.accent)) {
        errors.push(`data/topics.json: topic "${topic.slug}" missing accent`);
      }
      if (!Number.isInteger(topic.order) || topic.order < 1) {
        errors.push(`data/topics.json: topic "${topic.slug}" must have a positive integer order`);
      } else if (seenOrders.has(topic.order)) {
        errors.push(`data/topics.json: duplicate topic order ${topic.order}`);
      } else {
        seenOrders.add(topic.order);
      }
    }

    for (const canonical of CANONICAL_TOPICS) {
      if (!seenTopicSlugs.has(canonical.slug)) {
        errors.push(`data/topics.json: missing canonical 9MT0 topic "${canonical.slug}"`);
      }
    }

    const seenItemIds = new Set();

    for (const [idx, item] of topicsManifest.items.entries()) {
      if (!item || typeof item !== 'object') {
        errors.push(`data/topics.json: items[${idx}] must be an object`);
        continue;
      }
      const label = `data/topics.json item "${item.lessonKey || item.id || idx}"`;

      if ('topics' in item || 'subject' in item) {
        errors.push(`${label}: deprecated "topics" or "subject" property is forbidden (use "tags" and "topicSlug")`);
      }
      if (!isNonEmptyString(item.id)) {
        errors.push(`${label}: missing non-empty id`);
      } else if (seenItemIds.has(item.id)) {
        errors.push(`${label}: duplicate item id "${item.id}"`);
      } else {
        seenItemIds.add(item.id);
      }

      if (!isNonEmptyString(item.lessonKey)) {
        errors.push(`${label}: missing non-empty lessonKey`);
      } else if (seenLessonKeys.has(item.lessonKey)) {
        errors.push(`${label}: duplicate lessonKey "${item.lessonKey}"`);
      } else {
        seenLessonKeys.add(item.lessonKey);
      }

      if (isNonEmptyString(item.id) && isNonEmptyString(item.lessonKey) && item.id !== item.lessonKey) {
        errors.push(`${label}: id "${item.id}" must match lessonKey "${item.lessonKey}"`);
      }

      if (!isNonEmptyString(item.topicSlug) || !seenTopicSlugs.has(item.topicSlug)) {
        errors.push(`${label}: unknown topicSlug "${item.topicSlug}"`);
      }

      if (!VALID_ITEM_TYPES.has(item.type)) {
        errors.push(`${label}: invalid type "${item.type}" (expected "lesson" or "assessment")`);
      }

      if (!Number.isInteger(item.order) || item.order < 1) {
        errors.push(`${label}: order must be a positive integer`);
      }

      if (!isNonEmptyString(item.title)) errors.push(`${label}: missing title`);
      if (!isNonEmptyString(item.summary)) errors.push(`${label}: missing summary`);
      if (!isNonEmptyString(item.url)) errors.push(`${label}: missing url`);

      if (!Array.isArray(item.tags) || item.tags.length === 0 || item.tags.some((t) => !isNonEmptyString(t))) {
        errors.push(`${label}: tags must be a non-empty array of strings`);
      }

      if (!Array.isArray(item.keyTermIds)) {
        errors.push(`${label}: keyTermIds must be an array`);
      } else if (Array.isArray(glossary)) {
        for (const tid of item.keyTermIds) {
          if (!glossaryIds.has(tid)) {
            errors.push(`${label}: keyTermIds references unknown term "${tid}"`);
          }
        }
      }

      if (!VALID_YEARS.has(item.year)) {
        errors.push(`${label}: invalid year "${item.year}" (expected "Year 1", "Year 2", or "Both")`);
      }

      if (
        !Array.isArray(item.components) ||
        item.components.length === 0 ||
        item.components.some((c) => !VALID_COMPONENTS.has(c))
      ) {
        errors.push(`${label}: components must be a non-empty subset of ["C1", "C2", "C3", "C4"]`);
      }

      if (!Array.isArray(item.aos) || item.aos.length === 0 || item.aos.some((a) => !VALID_AOS.has(a))) {
        errors.push(`${label}: aos must be a non-empty subset of ["AoS1", "AoS2", "AoS3"]`);
      }

      if (!VALID_STATUSES.has(item.status)) {
        errors.push(`${label}: invalid status "${item.status}" (expected "live" or "draft")`);
      }

      // Canonical URL & lessonKey enforcement (with legacy grace allowance unless --strict)
      const legacySpec = item.legacy === true ? LEGACY_SYNTHESIS_ITEMS.get(item.lessonKey) : null;
      const isAllowedLegacy =
        !strict &&
        legacySpec &&
        item.url === legacySpec.url &&
        item.type === legacySpec.type &&
        item.topicSlug === legacySpec.topicSlug;

      if (isAllowedLegacy) {
        warnings.push(
          `${label}: legacy Synthesis route "${item.url}" permitted temporarily until Ticket #25 migration`
        );
      } else if (isNonEmptyString(item.topicSlug) && isNonEmptyString(item.lessonKey) && VALID_ITEM_TYPES.has(item.type)) {
        if (item.legacy === true && strict) {
          errors.push(`${label}: legacy item is disallowed in --strict mode`);
        }
        const slugEsc = escapeRegExp(item.topicSlug);
        const keyPattern =
          item.type === 'lesson'
            ? new RegExp(`^${slugEsc}:(lesson-[1-9]\\d*)$`)
            : new RegExp(`^${slugEsc}:(assessment(?:-[1-9]\\d*)?)$`);
        const match = item.lessonKey.match(keyPattern);
        if (!match) {
          errors.push(
            `${label}: non-canonical lessonKey "${item.lessonKey}" for type "${item.type}" (expected "${item.topicSlug}:${item.type === 'lesson' ? 'lesson-<n>' : 'assessment'}")`
          );
        } else {
          const expectedUrl = `/topics/${item.topicSlug}/${match[1]}.html`;
          if (item.url !== expectedUrl) {
            errors.push(`${label}: non-canonical url "${item.url}" (expected "${expectedUrl}")`);
          }
        }
      }

      if (isNonEmptyString(item.url)) {
        if (!item.url.startsWith('/')) {
          errors.push(`${label}: url "${item.url}" must start with "/"`);
        } else {
          const diskPath = path.join(rootDir, item.url.replace(/^\//, ''));
          if (!fs.existsSync(diskPath)) {
            errors.push(`${label}: target HTML file missing at ${item.url}`);
          }
        }
      }
    }
  }

  if (!Array.isArray(practiceQuestions)) {
    if (practiceQuestions !== null) errors.push('data/practice-questions.json: root must be an array');
  } else {
    stats.practiceQuestions = practiceQuestions.length;
    const seenQIds = new Set();
    for (const [idx, q] of practiceQuestions.entries()) {
      if (!q || typeof q !== 'object') {
        errors.push(`data/practice-questions.json[${idx}]: entry must be an object`);
        continue;
      }
      if (isNonEmptyString(q.id)) {
        if (seenQIds.has(q.id)) {
          errors.push(`data/practice-questions.json: duplicate question id "${q.id}"`);
        }
        seenQIds.add(q.id);
      }
      if (!Array.isArray(q.termIds) || q.termIds.length === 0) {
        errors.push(`data/practice-questions.json "${q.id || idx}": termIds must be a non-empty array`);
      } else if (Array.isArray(glossary)) {
        for (const tid of q.termIds) {
          if (!glossaryIds.has(tid)) {
            errors.push(`data/practice-questions.json "${q.id || idx}": references unknown term "${tid}"`);
          }
        }
      }
      validateQuestion(q, 'data/practice-questions.json', errors);
    }
  }

  const validCategories = new Set(RESOURCE_CATEGORIES);
  const validProviders = new Set(VIDEO_PROVIDERS);
  const maxLocalBytes = 10 * 1024 * 1024;

  if (!Array.isArray(resources)) {
    if (resources !== null) errors.push('data/resources.json: root must be an array');
  } else {
    stats.resources = resources.length;
    const seenResIds = new Set();
    for (const [idx, r] of resources.entries()) {
      if (!r || typeof r !== 'object') {
        errors.push(`data/resources.json[${idx}]: entry must be an object`);
        continue;
      }
      const label = `data/resources.json "${r.id || idx}"`;
      if (!isNonEmptyString(r.id)) {
        errors.push(`${label}: missing non-empty id`);
      } else {
        if (!KEBAB_CASE_RE.test(r.id)) {
          errors.push(`${label}: id "${r.id}" must be kebab-case`);
        }
        if (seenResIds.has(r.id)) {
          errors.push(`${label}: duplicate id "${r.id}"`);
        }
        seenResIds.add(r.id);
      }

      if (!isNonEmptyString(r.title)) errors.push(`${label}: missing title`);
      if (!isNonEmptyString(r.description)) errors.push(`${label}: missing description`);
      if (!validCategories.has(r.category)) {
        errors.push(`${label}: invalid category "${r.category}" (expected one of ${RESOURCE_CATEGORIES.join(', ')})`);
      }

      if (!Array.isArray(r.topicSlugs) || r.topicSlugs.length === 0) {
        errors.push(`${label}: topicSlugs must be a non-empty array`);
      } else {
        for (const slug of r.topicSlugs) {
          if (slug !== 'global' && !seenTopicSlugs.has(slug)) {
            errors.push(`${label}: topicSlugs references unknown topic "${slug}"`);
          }
        }
      }

      if (r.lessonKeys !== undefined) {
        if (!Array.isArray(r.lessonKeys)) {
          errors.push(`${label}: lessonKeys must be an array when provided`);
        } else {
          for (const lk of r.lessonKeys) {
            if (!seenLessonKeys.has(lk)) {
              errors.push(`${label}: lessonKeys references unknown lessonKey "${lk}"`);
            }
          }
        }
      }

      if (r.category === 'Video') {
        if (!isNonEmptyString(r.duration)) errors.push(`${label}: Video entry requires duration`);
        if (!validProviders.has(r.provider)) {
          errors.push(`${label}: Video entry invalid provider "${r.provider}" (expected youtube, r2, or stream)`);
        }
        if (!isNonEmptyString(r.embedUrl) || !r.embedUrl.startsWith('https://')) {
          errors.push(`${label}: Video entry embedUrl must start with https://`);
        } else if (r.provider === 'youtube') {
          if (!r.embedUrl.startsWith('https://www.youtube-nocookie.com/embed/')) {
            errors.push(`${label}: YouTube embedUrl must start with https://www.youtube-nocookie.com/embed/`);
          }
          if (/[?&]autoplay=1\b/i.test(r.embedUrl)) {
            errors.push(`${label}: Video embedUrl must not enable autoplay=1`);
          }
        }
      } else if (!isNonEmptyString(r.size)) {
        errors.push(`${label}: non-Video resource requires size`);
      }

      if (!isNonEmptyString(r.url)) {
        errors.push(`${label}: missing url`);
      } else if (r.url.startsWith('/')) {
        const cleanRel = r.url.split('?')[0].split('#')[0].replace(/^\//, '');
        const diskPath = path.join(rootDir, cleanRel);
        if (!fs.existsSync(diskPath)) {
          errors.push(`${label}: local resource file missing at ${r.url}`);
        } else {
          const stat = fs.statSync(diskPath);
          if (stat.size >= maxLocalBytes) {
            errors.push(
              `${label}: local file ${r.url} is ${(stat.size / (1024 * 1024)).toFixed(2)} MiB (>= 10 MiB limit); host large files on Cloudflare R2 (https://media.rjcaudio.co.uk/...)`
            );
          }
        }
      } else if (!r.url.startsWith('https://')) {
        errors.push(`${label}: external url "${r.url}" must start with https://`);
      }
    }
  }

  const itemByRelPath = new Map();
  if (topicsManifest && Array.isArray(topicsManifest.items)) {
    for (const item of topicsManifest.items) {
      if (item && isNonEmptyString(item.url) && item.url.startsWith('/')) {
        itemByRelPath.set(item.url.replace(/^\//, ''), item);
      }
    }
  }

  const htmlRelPaths = collectHtmlFilesToValidate(rootDir, itemByRelPath);
  stats.htmlFiles = htmlRelPaths.length;

  for (const relPath of htmlRelPaths) {
    validateHtmlFile(rootDir, relPath, itemByRelPath.get(relPath) || null, errors);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats
  };
}

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
]);

const LAB_READOUT_CLASSES = ['readout-grid', 'readout-box', 'readout-val', 'live-readout'];

function parseHtmlAttrs(attrText) {
  const attrs = {};
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = attrRe.exec(attrText)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = val;
  }
  return attrs;
}

function walkDirHtml(dirPath, rootDir, outSet) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkDirHtml(full, rootDir, outSet);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      outSet.add(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
}

function collectHtmlFilesToValidate(rootDir, itemByRelPath) {
  const files = new Set();
  for (const tmpl of ['templates/lesson.html', 'templates/assessment.html']) {
    if (fs.existsSync(path.join(rootDir, tmpl))) {
      files.add(tmpl);
    }
  }
  walkDirHtml(path.join(rootDir, 'topics'), rootDir, files);
  walkDirHtml(path.join(rootDir, 'labs'), rootDir, files);
  for (const [relPath, item] of itemByRelPath.entries()) {
    if (item.legacy !== true && fs.existsSync(path.join(rootDir, relPath))) {
      files.add(relPath);
    }
  }
  return Array.from(files).sort();
}

function validateHtmlFile(rootDir, relPath, manifestItem, errors) {
  const fullPath = path.join(rootDir, relPath);
  const html = fs.readFileSync(fullPath, 'utf8');
  const isTemplate = relPath.startsWith('templates/');

  // 1. Parse <script> tags for embedded lesson-check-config / assessment-config
  let bodyLessonKey = null;
  let bodyTopicSlug = null;

  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const bodyMatch = withoutComments.match(/<body\b([^>]*)>/i);
  if (bodyMatch) {
    const bodyAttrs = parseHtmlAttrs(bodyMatch[1]);
    bodyLessonKey = bodyAttrs['data-lesson-key'] || null;
    bodyTopicSlug = bodyAttrs['data-topic-slug'] || null;

    if (relPath.startsWith('topics/')) {
      if (!manifestItem) {
        errors.push(`${relPath}: orphaned Topic HTML file is not registered in data/topics.json`);
      } else {
        if (bodyLessonKey !== manifestItem.lessonKey) {
          errors.push(
            `${relPath}: <body> data-lesson-key="${bodyLessonKey || ''}" must match topics.json lessonKey "${manifestItem.lessonKey}"`
          );
        }
        if (bodyTopicSlug !== manifestItem.topicSlug) {
          errors.push(
            `${relPath}: <body> data-topic-slug="${bodyTopicSlug || ''}" must match topics.json topicSlug "${manifestItem.topicSlug}"`
          );
        }
      }
    }
  } else if (relPath.startsWith('topics/')) {
    errors.push(`${relPath}: missing <body> tag`);
  }

  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let sm;
  while ((sm = scriptRe.exec(withoutComments)) !== null) {
    const sAttrs = parseHtmlAttrs(sm[1]);
    if (sAttrs.id === 'lesson-check-config' || sAttrs.id === 'assessment-config') {
      const cfgContext = `${relPath} #${sAttrs.id}`;
      let cfg;
      try {
        cfg = JSON.parse(sm[2]);
      } catch (err) {
        errors.push(`${cfgContext}: invalid JSON (${err.message})`);
        continue;
      }
      if (!cfg || typeof cfg !== 'object') {
        errors.push(`${cfgContext}: config must be a JSON object`);
        continue;
      }
      if (!isNonEmptyString(cfg.lessonKey)) {
        errors.push(`${cfgContext}: missing lessonKey`);
      } else if (bodyLessonKey && cfg.lessonKey !== bodyLessonKey) {
        errors.push(
          `${cfgContext}: lessonKey "${cfg.lessonKey}" does not match <body> data-lesson-key "${bodyLessonKey}"`
        );
      }
      if (!Array.isArray(cfg.questions) || cfg.questions.length === 0) {
        errors.push(`${cfgContext}: questions must be a non-empty array`);
      } else {
        for (const q of cfg.questions) {
          validateQuestion(q, cfgContext, errors);
        }
      }
    }
  }

  // 2. Tag stack scan for lab glossary guards, lab iframes, and YouTube iframe safety
  const cleanHtml = withoutComments
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

  const stack = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/?)>/g;
  let tm;
  while ((tm = tagRe.exec(cleanHtml)) !== null) {
    const fullTag = tm[0];
    const tagName = tm[1].toLowerCase();
    const attrText = tm[2] || '';
    const selfClosing = tm[3] === '/' || VOID_HTML_TAGS.has(tagName);
    const isClosing = fullTag.startsWith('</');

    if (isClosing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tagName === tagName) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const attrs = parseHtmlAttrs(attrText);
    const parentHasNoGlossary = stack.length > 0 ? stack[stack.length - 1].hasNoGlossary : false;
    const hasNoGlossary = parentHasNoGlossary || attrs['data-no-glossary'] === 'true';

    const classTokens = isNonEmptyString(attrs.class) ? attrs.class.trim().split(/\s+/) : [];
    const hasReadoutClass = classTokens.some((c) => LAB_READOUT_CLASSES.includes(c));
    const isLabReadout = hasReadoutClass || Object.prototype.hasOwnProperty.call(attrs, 'data-lab-readout');

    if (isLabReadout && !hasNoGlossary) {
      errors.push(
        `${relPath}: lab readout <${tagName} class="${attrs.class || ''}"> must have data-no-glossary="true" on itself or an ancestor`
      );
    }

    if (tagName === 'iframe') {
      const iframeSrc = attrs['data-src'] || attrs.src || '';
      if (classTokens.includes('lab-frame')) {
        if (attrs.loading !== 'lazy') {
          errors.push(`${relPath}: <iframe class="lab-frame"> must include loading="lazy"`);
        }
        const isPlaceholder = isTemplate && attrs['data-placeholder'] === 'true';
        if (!isPlaceholder) {
          if (!iframeSrc.startsWith('/labs/')) {
            errors.push(`${relPath}: <iframe class="lab-frame"> src/data-src "${iframeSrc}" must start with "/labs/"`);
          } else {
            const diskTarget = path.join(rootDir, iframeSrc.split('?')[0].split('#')[0].replace(/^\//, ''));
            if (!fs.existsSync(diskTarget)) {
              errors.push(`${relPath}: <iframe class="lab-frame"> target missing at ${iframeSrc}`);
            }
          }
        }
      }

      if (/youtube(?:-nocookie)?\.com/i.test(iframeSrc)) {
        if ((attrs.referrerpolicy || '').toLowerCase() === 'no-referrer') {
          errors.push(`${relPath}: YouTube <iframe> must not set referrerpolicy="no-referrer" (breaks HTTP Referer)`);
        }
        if (/[?&]autoplay=1\b/i.test(iframeSrc)) {
          errors.push(`${relPath}: YouTube <iframe> must not enable autoplay=1`);
        }
      }
    }

    if (!selfClosing) {
      stack.push({ tagName, hasNoGlossary });
    }
  }
}

function runCli() {
  const args = process.argv.slice(2);
  const strict = args.includes('--strict');
  const rootIdx = args.indexOf('--root');
  const rootDir = rootIdx !== -1 && args[rootIdx + 1] ? path.resolve(args[rootIdx + 1]) : process.cwd();

  const res = validateContent(rootDir, { strict });
  if (res.warnings.length > 0) {
    console.warn(`Warnings (${res.warnings.length}):`);
    for (const w of res.warnings) console.warn(`  - ${w}`);
  }
  if (!res.ok) {
    console.error(`Validation failed with ${res.errors.length} error(s):`);
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    `Content validation passed: ${res.stats.topics} topics, ${res.stats.items} items, ${res.stats.glossary} key terms, ${res.stats.practiceQuestions} practice questions, ${res.stats.resources} resources, ${res.stats.htmlFiles} HTML files.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli();
}
