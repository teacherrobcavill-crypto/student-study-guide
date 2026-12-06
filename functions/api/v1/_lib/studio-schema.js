export const CANONICAL_TOPICS = [
  { slug: 'recording-microphones', name: 'Recording & Microphones' },
  { slug: 'stereo-miking', name: 'Stereo Miking Techniques' },
  { slug: 'phase-polarity', name: 'Phase & Polarity' },
  { slug: 'audio-editing', name: 'Audio Editing & Comping' },
  { slug: 'sequencing-midi', name: 'Sequencing & MIDI' },
  { slug: 'synthesis', name: 'Synthesis' },
  { slug: 'sampling-digital', name: 'Sampling & Digital Audio' },
  { slug: 'eq-filtering', name: 'EQ & Filtering' },
  { slug: 'dynamic-processing', name: 'Dynamic Processing' },
  { slug: 'studio-effects', name: 'Studio Effects & Creative Processing' },
  { slug: 'mixing-balance', name: 'Mixing & Balance' },
  { slug: 'acoustics', name: 'Acoustics & Studio Design' },
  { slug: 'signals-cables-gain', name: 'Signals, Cables & Gain Staging' },
  { slug: 'live-sound', name: 'Live Sound & PA Systems' },
  { slug: 'mastering-delivery', name: 'Mastering & Audio Delivery' },
  { slug: 'history-of-recording', name: 'History of Recording & Production' },
  { slug: 'music-styles-listening', name: 'Music Styles & Critical Listening' },
  { slug: 'exam-technique', name: 'Exam Technique & Component 4' }
];

const TOPIC_MAP = new Map(CANONICAL_TOPICS.map((t) => [t.slug, t.name]));
const VALID_QUESTION_TYPES = new Set(['mcq', 'tf', 'multi', 'fill', 'order', 'match']);
const VALID_YEARS = new Set(['Year 1', 'Year 2', 'Both']);
const VALID_COMPONENTS = new Set(['C1', 'C2', 'C3', 'C4']);
const VALID_AOS = new Set(['AoS1', 'AoS2', 'AoS3']);

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugifyKebab(str) {
  return String(str ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function renderBlockHtml(block) {
  if (!block || typeof block !== 'object') return '';
  switch (block.type) {
    case 'hero': {
      const eyebrow = block.eyebrow ? `<div class="eyebrow">${escapeHtml(block.eyebrow)}</div>\n        ` : '';
      const heading = `<h1>${escapeHtml(block.title || 'Untitled Lesson')}</h1>`;
      const subtitle = block.subtitle
        ? `\n        <p class="subtitle" style="margin-top:8px;">${escapeHtml(block.subtitle)}</p>`
        : '';
      return `      <div>\n        ${eyebrow}${heading}${subtitle}\n      </div>`;
    }
    case 'heading': {
      const heading = `<h2>${escapeHtml(block.title || 'Section')}</h2>`;
      const subtitle = block.subtitle
        ? `\n        <p class="subtitle" style="margin-top:6px;">${escapeHtml(block.subtitle)}</p>`
        : '';
      return `      <div>\n        ${heading}${subtitle}\n      </div>`;
    }
    case 'card': {
      const badgeClass = block.badgeTone && block.badgeTone !== 'cyan' ? ` ${escapeHtml(block.badgeTone)}` : '';
      const badge = block.badge ? `<span class="badge${badgeClass}">${escapeHtml(block.badge)}</span>\n        ` : '';
      const title = block.title ? `<h3 style="margin-top:8px;">${escapeHtml(block.title)}</h3>\n        ` : '';
      const body = block.body
        ? `<p style="margin-top:8px; color:var(--muted); font-size:0.92rem;">${escapeHtml(block.body)}</p>\n        `
        : '';
      const items = Array.isArray(block.items) && block.items.length
        ? `<ul style="margin-top:8px; padding-left:18px; color:var(--muted); font-size:0.92rem; display:grid; gap:6px;">\n          ${block.items
            .filter((item) => String(item).trim())
            .map((item) => `<li>${escapeHtml(item)}</li>`)
            .join('\n          ')}\n        </ul>\n        `
        : '';
      return `      <div class="card-2">\n        ${badge}${title}${body}${items}</div>`;
    }
    case 'grid-2': {
      const left = Array.isArray(block.left) ? block.left.map(renderBlockHtml).join('\n') : '';
      const right = Array.isArray(block.right) ? block.right.map(renderBlockHtml).join('\n') : '';
      return `      <div class="grid-2">\n${left}\n${right}\n      </div>`;
    }
    case 'exam-tip': {
      const summary = escapeHtml(block.summary || '9MT0 Mark-Scheme Tip (Click to expand)');
      const body = escapeHtml(block.body || '');
      return `      <details class="exam-tip">\n        <summary>${summary}</summary>\n        <p>${body}</p>\n      </details>`;
    }
    case 'table': {
      const headers = Array.isArray(block.headers) ? block.headers : ['Concept', 'Control', 'Audible Outcome'];
      const rows = Array.isArray(block.rows) ? block.rows : [];
      const thead = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
      const tbody = rows
        .map((row) => {
          const cells = (Array.isArray(row) ? row : []).map((cell, idx) =>
            idx === 0 ? `<td><strong>${escapeHtml(cell)}</strong></td>` : `<td>${escapeHtml(cell)}</td>`
          );
          return `            <tr>${cells.join('')}</tr>`;
        })
        .join('\n');
      return `      <div class="table-wrap">\n        <table class="spec-table">\n          <thead>\n            <tr>${thead}</tr>\n          </thead>\n          <tbody>\n${tbody}\n          </tbody>\n        </table>\n      </div>`;
    }
    case 'lab': {
      const url = String(block.url || '').trim();
      if (!url) return '';
      const labTitle = escapeHtml(block.title || 'Interactive Lab');
      const labSubtitle = escapeHtml(block.subtitle || 'Interactive Web Audio demonstration');
      const readouts = Array.isArray(block.readouts) && block.readouts.length
        ? `\n        <div class="readout-grid" data-no-glossary="true">\n${block.readouts
            .map(
              (r) =>
                `          <div class="readout-box">\n            <div class="readout-label">${escapeHtml(
                  r.label || ''
                )}</div>\n            <div class="readout-val">${escapeHtml(r.value || '')}</div>\n          </div>`
            )
            .join('\n')}\n        </div>`
        : '';
      return `      <div class="lab-embed">\n        <div class="lab-header">\n          <div>\n            <span class="badge emerald">Interactive Lab</span>\n            <span style="font-size:0.82rem; color:var(--muted); margin-left:8px;">${labSubtitle}</span>\n          </div>\n          <button type="button" class="btn" data-lab-fullscreen aria-pressed="false">⛶ Fullscreen Lab</button>\n        </div>\n        <iframe\n          class="lab-frame"\n          data-src="${escapeHtml(url)}"\n          loading="lazy"\n          title="${labTitle}"\n        ></iframe>${readouts}\n      </div>`;
    }
    case 'custom-html': {
      return `      ${String(block.html || '').trim()}`;
    }
    default:
      return '';
  }
}

export function serializeLessonHtml(model) {
  const topicSlug = String(model.topicSlug || '').trim();
  const topicName = TOPIC_MAP.get(topicSlug) || String(model.topicName || topicSlug);
  const lessonNumber = Number(model.lessonNumber) || 1;
  const lessonKey = `${topicSlug}:lesson-${lessonNumber}`;
  const lessonTitle = String(model.title || `${topicName} · Lesson ${lessonNumber}`).trim();
  const lessonSubtitle = String(model.subtitle || `9MT0 A-Level Music Technology · ${topicName}`).trim();

  const contentSlides = Array.isArray(model.slides) && model.slides.length
    ? model.slides
    : [
        {
          outline: 'Lesson Content',
          badge: `9MT0 Lesson ${lessonNumber}`,
          blocks: [{ type: 'hero', eyebrow: topicName, title: lessonTitle, subtitle: lessonSubtitle }]
        }
      ];

  const renderedSlides = contentSlides.map((slide, idx) => {
    const slideNum = idx + 1;
    const outline = idx === 0 ? 'Lesson Content' : String(slide.outline || `Slide ${slideNum}`).trim();
    const badge = String(slide.badge || `9MT0 Lesson ${lessonNumber}`).trim();
    const blocksHtml = (Array.isArray(slide.blocks) ? slide.blocks : [])
      .map(renderBlockHtml)
      .filter(Boolean)
      .join('\n\n');

    return `    <section class="slide" data-slide="${slideNum}" data-outline="${escapeHtml(outline)}" data-badge="${escapeHtml(badge)}">\n${blocksHtml}\n    </section>`;
  });

  const checkSlideNum = renderedSlides.length + 1;
  const resSlideNum = renderedSlides.length + 2;

  renderedSlides.push(
    `    <section class="slide" data-slide="${checkSlideNum}" data-outline="End-of-Lesson Check" data-badge="Graded Check">\n      <div>\n        <h2>End-of-Lesson Check</h2>\n        <p class="subtitle" style="margin-top:6px;">\n          Auto-marked check submitting a canonical <strong>Quiz Response</strong> to the Teacher Dashboard under this lesson's <code>${escapeHtml(lessonKey)}</code> key.\n        </p>\n      </div>\n\n      <div data-lesson-check></div>\n    </section>`
  );

  renderedSlides.push(
    `    <section class="slide" data-slide="${resSlideNum}" data-outline="Video &amp; Downloads" data-badge="Resources">\n      <div>\n        <h2>Linked Walkthrough Video &amp; Downloads</h2>\n        <p class="subtitle" style="margin-top:6px;">\n          Automatically populated from <code>data/resources.json</code> by <code>lessonKey</code> and <code>topicSlug</code>.\n        </p>\n      </div>\n\n      <div data-lesson-resources></div>\n    </section>`
  );

  const checkConfig = {
    lessonKey,
    questions: Array.isArray(model.questions) ? model.questions : []
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(lessonTitle)} | RJC Audio Study Guide</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/assets/lesson-shell.css" />
  <link rel="stylesheet" href="/assets/help-understand.css" />
</head>
<body
  class="ssg-shell ssg-lesson-shell"
  data-topic-slug="${escapeHtml(topicSlug)}"
  data-topic-name="${escapeHtml(topicName)}"
  data-lesson-key="${escapeHtml(lessonKey)}"
  data-lesson-title="${escapeHtml(lessonTitle)}"
  data-lesson-subtitle="${escapeHtml(lessonSubtitle)}"
>
  <main class="lesson-stage">
${renderedSlides.join('\n\n')}
  </main>

  <script type="application/json" id="lesson-check-config">
${JSON.stringify(checkConfig, null, 2)}
  </script>

  <script defer src="/assets/study-auth.js"></script>
  <script defer src="/assets/help-understand.js"></script>
  <script defer src="/assets/lesson-shell.js"></script>
  <script defer src="/assets/assessment-engine.js"></script>
</body>
</html>
`;
}

export function validateQuestionShape(q, label = 'question') {
  const errors = [];
  if (!q || typeof q !== 'object') {
    return [`${label}: must be an object`];
  }
  if (!String(q.id || '').trim()) errors.push(`${label}: missing id`);
  if (!VALID_QUESTION_TYPES.has(q.type)) errors.push(`${label}: invalid type "${q.type}"`);
  if (!String(q.prompt || '').trim()) errors.push(`${label}: missing prompt`);

  if (q.type === 'mcq' && (!Array.isArray(q.options) || q.options.length < 2)) {
    errors.push(`${label}: mcq requires at least 2 options`);
  }
  if (q.type === 'tf' && q.answer !== 'True' && q.answer !== 'False') {
    errors.push(`${label}: tf answer must be "True" or "False"`);
  }
  if (q.type === 'multi' && (!Array.isArray(q.options) || !Array.isArray(q.answer) || q.answer.length === 0)) {
    errors.push(`${label}: multi requires options[] and non-empty answer[]`);
  }
  if (q.type === 'order' && (!Array.isArray(q.items) || q.items.length < 2)) {
    errors.push(`${label}: order requires at least 2 items`);
  }
  if (q.type === 'match' && (!Array.isArray(q.pairs) || q.pairs.length < 2)) {
    errors.push(`${label}: match requires at least 2 pairs`);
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

  if (!String(payload.title || '').trim()) {
    errors.push('Lesson title is required');
  }

  if (!String(payload.summary || '').trim()) {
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
    errors.push(...validateQuestionShape(q, `End-of-Lesson Check Q${idx + 1}`));
  });

  // Validate new key terms for duplicate IDs/terms against existingGlossary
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
    if (!String(nt.shortDefinition || '').trim()) {
      errors.push(`New Key Term "${term}" requires a shortDefinition`);
    }
  }

  const practiceQuestions = Array.isArray(payload.practiceQuestions) ? payload.practiceQuestions : [];
  practiceQuestions.forEach((pq, idx) => {
    errors.push(...validateQuestionShape(pq, `Practice Question ${idx + 1}`));
  });

  return { valid: errors.length === 0, errors };
}

export function mergeManifests({ topicsData, glossaryData, practiceData, payload }) {
  const topicSlug = String(payload.topicSlug).trim();
  const topicName = TOPIC_MAP.get(topicSlug);
  const lessonNumber = Number(payload.lessonNumber);
  const lessonKey = `${topicSlug}:lesson-${lessonNumber}`;
  const url = `/topics/${topicSlug}/lesson-${lessonNumber}.html`;

  const nextTopics = structuredClone(topicsData || { topics: [], items: [] });
  const nextGlossary = structuredClone(glossaryData || { terms: [] });
  const nextPractice = structuredClone(practiceData || { questions: [] });

  // 1. Key Terms: reuse existing IDs + add newKeyTerms
  const glossaryList = Array.isArray(nextGlossary.terms) ? nextGlossary.terms : nextGlossary;
  const lessonRef = {
    lessonId: lessonKey,
    label: `${topicName} · Lesson ${lessonNumber}`
  };

  const reusedIds = Array.isArray(payload.keyTermIds) ? payload.keyTermIds.map((s) => String(s).trim()).filter(Boolean) : [];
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

  // 2. Topic Index item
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

  // 3. Practice Questions
  const pqList = Array.isArray(nextPractice.questions) ? nextPractice.questions : nextPractice;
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
