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

export const TOPIC_MAP = new Map(CANONICAL_TOPICS.map((t) => [t.slug, t.name]));

export const QUESTION_TYPES = ['mcq', 'tf', 'multi', 'fill', 'match', 'order'];
export const VALID_TYPES = new Set(['lesson', 'assessment']);
export const VALID_YEARS = new Set(['Year 1', 'Year 2', 'Both']);
export const VALID_COMPONENTS = new Set(['C1', 'C2', 'C3', 'C4']);
export const VALID_AOS = new Set(['AoS1', 'AoS2', 'AoS3']);
export const VALID_STATUSES = new Set(['live', 'draft']);
export const VALID_QUESTION_TYPE_SET = new Set(QUESTION_TYPES);

export function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

export function slugifyKebab(str) {
  return String(str ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildCanonicalLessonKey({ topicSlug, type, lessonNumber }) {
  if (!isNonEmptyString(topicSlug) || !TOPIC_MAP.has(topicSlug)) {
    throw new Error(`Unknown topicSlug "${topicSlug}" (must be one of the 18 canonical 9MT0 topics)`);
  }
  if (!VALID_TYPES.has(type)) {
    throw new Error(`Invalid type "${type}" (expected "lesson" or "assessment")`);
  }
  if (type === 'lesson') {
    const num = Number(lessonNumber);
    if (!Number.isInteger(num) || num < 1) {
      throw new Error(`Invalid lessonNumber "${lessonNumber}" (must be a positive integer)`);
    }
    return `${topicSlug}:lesson-${num}`;
  }
  return `${topicSlug}:assessment`;
}

export function buildCanonicalTargetUrl({ topicSlug, type, lessonNumber }) {
  buildCanonicalLessonKey({ topicSlug, type, lessonNumber });
  if (type === 'lesson') {
    return `/topics/${topicSlug}/lesson-${Number(lessonNumber)}.html`;
  }
  return `/topics/${topicSlug}/assessment.html`;
}

export function validateQuestion(q, context, errors = []) {
  if (!q || typeof q !== 'object') {
    errors.push(`${context}: question must be an object`);
    return errors;
  }
  const label = `${context} question "${q.id || '(no-id)'}"`;
  if (!isNonEmptyString(q.id)) errors.push(`${label}: missing non-empty id`);
  if (!isNonEmptyString(q.prompt)) errors.push(`${label}: missing prompt`);
  if (!isNonEmptyString(q.theory)) errors.push(`${label}: missing theory`);

  if (!VALID_QUESTION_TYPE_SET.has(q.type)) {
    errors.push(`${label}: invalid type "${q.type}" (expected one of ${QUESTION_TYPES.join(', ')})`);
    return errors;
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
      return errors;
    }
    const blanks = q.parts.filter((p) => p && typeof p === 'object' && !Array.isArray(p));
    if (blanks.length === 0) {
      errors.push(`${label}: fill parts[] must include at least one { key, options[] } blank`);
      return errors;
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

  return errors;
}

export function validateStudioSavePayload(payload, { existingGlossary = [] } = {}) {
  const errors = [];
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['Payload must be a JSON object'] };
  }

  const topicSlug = String(payload.topicSlug || '').trim();
  if (!TOPIC_MAP.has(topicSlug)) {
    errors.push(`topicSlug "${topicSlug}" is not one of the 18 canonical 9MT0 topics`);
  }

  const lessonNumber = Number(payload.lessonNumber);
  if (!Number.isInteger(lessonNumber) || lessonNumber < 1) {
    errors.push('lessonNumber must be a positive integer');
  }

  if (!isNonEmptyString(payload.title)) {
    errors.push('Lesson title is required');
  }

  if (!isNonEmptyString(payload.summary)) {
    errors.push('Lesson summary is required for the Topic Index');
  }

  if (!Array.isArray(payload.tags) || payload.tags.length === 0) {
    errors.push('At least one tag is required');
  }

  if (!Array.isArray(payload.slides) || payload.slides.length === 0) {
    errors.push('At least one content slide is required');
  }

  if (payload.year && !VALID_YEARS.has(payload.year)) {
    errors.push(`Invalid year "${payload.year}"`);
  }

  if (Array.isArray(payload.components)) {
    for (const c of payload.components) {
      if (!VALID_COMPONENTS.has(c)) errors.push(`Invalid component "${c}"`);
    }
  }

  if (Array.isArray(payload.aos)) {
    for (const a of payload.aos) {
      if (!VALID_AOS.has(a)) errors.push(`Invalid AoS "${a}"`);
    }
  }

  const questions = Array.isArray(payload.questions) ? payload.questions : [];
  if (questions.length === 0) {
    errors.push('At least 1 End-of-Lesson Check question is required');
  }
  questions.forEach((q, idx) => {
    validateQuestion(q, `End-of-Lesson Check #${idx + 1}`, errors);
  });

  const existingIds = new Set(existingGlossary.map((t) => String(t.id || '').toLowerCase()));
  const existingTerms = new Set(existingGlossary.map((t) => String(t.term || '').toLowerCase()));
  const newTerms = Array.isArray(payload.newKeyTerms) ? payload.newKeyTerms : [];
  for (const nt of newTerms) {
    const id = slugifyKebab(nt.id || nt.term);
    const term = String(nt.term || '').trim();
    if (!id || !term) {
      errors.push('Every new Key Term requires a term name');
      continue;
    }
    if (existingIds.has(id)) {
      errors.push(`New Key Term ID "${id}" already exists in data/glossary.json — reuse it instead`);
    }
    if (existingTerms.has(term.toLowerCase())) {
      errors.push(`New Key Term "${term}" already exists in data/glossary.json — reuse it instead`);
    }
    if (!isNonEmptyString(nt.shortDefinition)) {
      errors.push(`New Key Term "${term}" requires a shortDefinition`);
    }
  }

  const practiceQuestions = Array.isArray(payload.practiceQuestions) ? payload.practiceQuestions : [];
  practiceQuestions.forEach((pq, idx) => {
    validateQuestion(pq, `Practice Question #${idx + 1}`, errors);
  });

  return { valid: errors.length === 0, errors };
}

export function mergeManifests({ topicsData, glossaryData, practiceData, payload }) {
  const topicSlug = String(payload.topicSlug).trim();
  const topicName = TOPIC_MAP.get(topicSlug);
  const lessonNumber = Number(payload.lessonNumber);
  const lessonKey = buildCanonicalLessonKey({ topicSlug, type: 'lesson', lessonNumber });
  const url = buildCanonicalTargetUrl({ topicSlug, type: 'lesson', lessonNumber });

  const nextTopics = structuredClone(topicsData || { topics: [], items: [] });
  const nextGlossary = structuredClone(glossaryData ?? []);
  const nextPractice = structuredClone(practiceData ?? []);

  const glossaryList = Array.isArray(nextGlossary) ? nextGlossary : nextGlossary.terms || [];
  const lessonRef = {
    lessonId: lessonKey,
    label: `${topicName} · Lesson ${lessonNumber}`
  };

  const reusedIds = Array.isArray(payload.keyTermIds)
    ? payload.keyTermIds.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const addedIds = [];

  for (const nt of payload.newKeyTerms || []) {
    const id = slugifyKebab(nt.id || nt.term);
    addedIds.push(id);
    glossaryList.push({
      id,
      term: String(nt.term).trim(),
      aliases: Array.isArray(nt.aliases) ? nt.aliases : [],
      shortDefinition: String(nt.shortDefinition).trim(),
      explanation: String(nt.explanation || nt.shortDefinition).trim(),
      lessons: [lessonRef],
      relatedTermIds: Array.isArray(nt.relatedTermIds) ? nt.relatedTermIds : []
    });
  }

  const allKeyTermIds = Array.from(new Set([...reusedIds, ...addedIds]));
  for (const termObj of glossaryList) {
    if (allKeyTermIds.includes(termObj.id)) {
      if (!Array.isArray(termObj.lessons)) termObj.lessons = [];
      if (!termObj.lessons.some((l) => l.lessonId === lessonKey)) {
        termObj.lessons.push(lessonRef);
      }
    }
  }

  const items = Array.isArray(nextTopics.items) ? nextTopics.items : [];
  const existingIdx = items.findIndex((item) => item.lessonKey === lessonKey || item.id === lessonKey);
  const topicItems = items.filter((item) => item.topicSlug === topicSlug);
  const maxOrder = topicItems.reduce((max, item) => Math.max(max, Number(item.order) || 0), 0);

  const newItem = {
    id: lessonKey,
    lessonKey,
    topicSlug,
    type: 'lesson',
    order: existingIdx >= 0 ? items[existingIdx].order : maxOrder + 1,
    title: String(payload.title).trim(),
    url,
    summary: String(payload.summary).trim(),
    tags: payload.tags.map((t) => String(t).trim()).filter(Boolean),
    keyTermIds: allKeyTermIds,
    year: payload.year || 'Both',
    components: Array.isArray(payload.components) && payload.components.length ? payload.components : ['C3', 'C4'],
    aos: Array.isArray(payload.aos) && payload.aos.length ? payload.aos : ['AoS1'],
    status: 'live',
    accent: payload.accent || 'cyan',
    artType: payload.artType || 'waveform'
  };

  if (existingIdx >= 0) {
    items[existingIdx] = { ...items[existingIdx], ...newItem };
  } else {
    items.push(newItem);
  }

  const pqList = Array.isArray(nextPractice) ? nextPractice : nextPractice.questions || [];
  for (const pq of payload.practiceQuestions || []) {
    const idx = pqList.findIndex((existing) => existing.id === pq.id);
    const normalizedPq = {
      ...pq,
      termIds: Array.isArray(pq.termIds) && pq.termIds.length ? pq.termIds : allKeyTermIds.slice(0, 2),
      difficulty: pq.difficulty === 'exam' ? 'exam' : 'foundation'
    };
    if (idx >= 0) {
      pqList[idx] = normalizedPq;
    } else {
      pqList.push(normalizedPq);
    }
  }

  return {
    topicsData: nextTopics,
    glossaryData: nextGlossary,
    practiceData: nextPractice,
    lessonKey,
    targetPath: `topics/${topicSlug}/lesson-${lessonNumber}.html`
  };
}
