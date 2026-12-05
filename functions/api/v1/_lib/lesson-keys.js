export const LEGACY_TO_CANONICAL_LESSON_KEY = Object.freeze({
  lesson1: 'synthesis:lesson-1',
  lesson2: 'synthesis:lesson-2',
  lesson3: 'synthesis:lesson-3',
  'year1-eot': 'synthesis:assessment'
});

const CANONICAL_TO_LEGACY_KEYS = Object.freeze(
  Object.entries(LEGACY_TO_CANONICAL_LESSON_KEY).reduce((acc, [legacy, canonical]) => {
    if (!acc[canonical]) acc[canonical] = [];
    acc[canonical].push(legacy);
    return acc;
  }, {})
);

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
