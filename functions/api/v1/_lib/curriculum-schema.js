export const CANONICAL_TOPICS = Object.freeze([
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
]);

export const CANONICAL_TOPIC_MAP = new Map(CANONICAL_TOPICS.map((t) => [t.slug, t.name]));

export const RESOURCE_CATEGORIES = Object.freeze([
  'Video',
  'DAW Project',
  'Audio Stems',
  'Synth Preset',
  'Cheat Sheet / PDF',
  'Exam Paper / Mark Scheme'
]);

export const VIDEO_PROVIDERS = Object.freeze(['youtube', 'r2', 'stream']);
export const QUESTION_TYPES = Object.freeze(['mcq', 'tf', 'multi', 'fill', 'match', 'order']);

export const VALID_ITEM_TYPES = new Set(['lesson', 'assessment']);
export const VALID_YEARS = new Set(['Year 1', 'Year 2', 'Both']);
export const VALID_COMPONENTS = new Set(['C1', 'C2', 'C3', 'C4']);
export const VALID_AOS = new Set(['AoS1', 'AoS2', 'AoS3']);
export const VALID_STATUSES = new Set(['live', 'draft']);

export const LEGACY_SYNTHESIS_ITEMS = new Map([
  ['lesson1', { url: '/slides.html', type: 'lesson', topicSlug: 'synthesis', canonicalKey: 'synthesis:lesson-1' }],
  ['lesson2', { url: '/slides2.html', type: 'lesson', topicSlug: 'synthesis', canonicalKey: 'synthesis:lesson-2' }],
  ['lesson3', { url: '/slides3.html', type: 'lesson', topicSlug: 'synthesis', canonicalKey: 'synthesis:lesson-3' }],
  ['year1-eot', { url: '/slides-assessment.html', type: 'assessment', topicSlug: 'synthesis', canonicalKey: 'synthesis:assessment' }]
]);

export const LEGACY_TO_CANONICAL_LESSON_KEY = Object.freeze(
  Object.fromEntries(
    Array.from(LEGACY_SYNTHESIS_ITEMS.entries()).map(([legacy, spec]) => [legacy, spec.canonicalKey])
  )
);

const CANONICAL_TO_LEGACY_KEYS = Object.freeze(
  Object.entries(LEGACY_TO_CANONICAL_LESSON_KEY).reduce((acc, [legacy, canonical]) => {
    if (!acc[canonical]) acc[canonical] = [];
    acc[canonical].push(legacy);
    return acc;
  }, {})
);

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeLessonKey(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return 'synthesis:lesson-1';
  const mapped = LEGACY_TO_CANONICAL_LESSON_KEY[trimmed] || trimmed;
  return mapped.slice(0, 80);
}

export function expandLessonKeyFilter(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || trimmed === 'all') return [];
  const canonical = normalizeLessonKey(trimmed);
  const aliases = CANONICAL_TO_LEGACY_KEYS[canonical] || [];
  return Array.from(new Set([canonical, ...aliases]));
}

export function buildCanonicalLessonKey({ topicSlug, type, lessonNumber, assessmentNumber }) {
  if (!isNonEmptyString(topicSlug) || !CANONICAL_TOPIC_MAP.has(topicSlug)) {
    throw new Error(`Unknown topicSlug "${topicSlug}" (must be one of the 18 canonical 9MT0 topics)`);
  }
  if (!VALID_ITEM_TYPES.has(type)) {
    throw new Error(`Invalid type "${type}" (expected "lesson" or "assessment")`);
  }
  if (type === 'lesson') {
    const num = Number(lessonNumber);
    if (!Number.isInteger(num) || num < 1) {
      throw new Error(`Invalid lessonNumber "${lessonNumber}" (must be a positive integer)`);
    }
    return `${topicSlug}:lesson-${num}`;
  }
  if (assessmentNumber !== undefined && assessmentNumber !== null && assessmentNumber !== '') {
    const num = Number(assessmentNumber);
    if (!Number.isInteger(num) || num < 1) {
      throw new Error(`Invalid assessmentNumber "${assessmentNumber}" (must be a positive integer)`);
    }
    return `${topicSlug}:assessment-${num}`;
  }
  return `${topicSlug}:assessment`;
}

export function buildCanonicalTargetUrl(params) {
  const key = buildCanonicalLessonKey(params);
  const suffix = key.split(':')[1];
  return `/topics/${params.topicSlug}/${suffix}.html`;
}

export function matchCanonicalLessonKey(lessonKey, topicSlug, type) {
  if (!isNonEmptyString(lessonKey) || !isNonEmptyString(topicSlug) || !VALID_ITEM_TYPES.has(type)) {
    return null;
  }
  const slugEsc = escapeRegExp(topicSlug);
  const keyPattern =
    type === 'lesson'
      ? new RegExp(`^${slugEsc}:(lesson-[1-9]\\d*)$`)
      : new RegExp(`^${slugEsc}:(assessment(?:-[1-9]\\d*)?)$`);
  const match = lessonKey.match(keyPattern);
  if (!match) return null;
  return {
    suffix: match[1],
    expectedUrl: `/topics/${topicSlug}/${match[1]}.html`
  };
}
