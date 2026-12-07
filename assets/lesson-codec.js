export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createDefaultBlock(type, topicName = 'Topic') {
  switch (type) {
    case 'hero':
      return { type: 'hero', eyebrow: topicName, title: 'Hero Heading', subtitle: 'Intro text...' };
    case 'heading':
      return { type: 'heading', title: 'Section Heading', subtitle: 'Key takeaway...' };
    case 'card':
      return { type: 'card', badge: 'Concept', badgeTone: 'cyan', title: 'Card Title', body: 'Explanation...', items: [] };
    case 'grid-2':
      return {
        type: 'grid-2',
        left: [{ type: 'card', badge: 'Left', badgeTone: 'cyan', title: 'Left Card', body: '', items: [] }],
        right: [{ type: 'card', badge: 'Right', badgeTone: 'violet', title: 'Right Card', body: '', items: [] }]
      };
    case 'exam-tip':
      return {
        type: 'exam-tip',
        summary: '9MT0 Mark-Scheme Tip (Click to expand)',
        body: 'Pair technique + parameter + audible outcome.'
      };
    case 'table':
      return {
        type: 'table',
        headers: ['Parameter', 'Control', 'Sonic Outcome'],
        rows: [['Threshold', 'dB', 'Sets level where gain reduction starts']]
      };
    default:
      return { type: 'card', badge: 'Note', badgeTone: 'cyan', title: 'Note', body: '', items: [] };
  }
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
      return `      <div class="grid-2">\n        <div class="grid-col" data-col="left" style="display:grid; gap:14px;">\n${left}\n        </div>\n        <div class="grid-col" data-col="right" style="display:grid; gap:14px;">\n${right}\n        </div>\n      </div>`;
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
      return `      <div class="lab-embed">\n        <div class="lab-header">\n          <div>\n            <span class="badge emerald">Interactive Lab</span>\n            <span data-lab-subtitle="true" style="font-size:0.82rem; color:var(--muted); margin-left:8px;">${labSubtitle}</span>\n          </div>\n          <button type="button" class="btn" data-lab-fullscreen aria-pressed="false">⛶ Fullscreen Lab</button>\n        </div>\n        <iframe\n          class="lab-frame"\n          data-src="${escapeHtml(url)}"\n          loading="lazy"\n          title="${labTitle}"\n        ></iframe>${readouts}\n      </div>`;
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
  const topicName = String(model.topicName || topicSlug).trim();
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
  <script defer src="/assets/question-engine.js"></script>
  <script defer src="/assets/help-understand.js"></script>
  <script defer src="/assets/lesson-shell.js"></script>
  <script defer src="/assets/assessment-engine.js"></script>
</body>
</html>
`;
}

function slugifyTermId(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildLivePreviewHtml(model, options = {}) {
  const html = serializeLessonHtml(model || {});
  const topicSlug = String(model?.topicSlug || '').trim();
  const lessonNumber = Number(model?.lessonNumber) || 1;
  const lessonKey = `${topicSlug}:lesson-${lessonNumber}`;
  const lessonTitle = String(model?.title || `Lesson ${lessonNumber}`).trim();

  const linkedIds = Array.isArray(model?.keyTermIds)
    ? model.keyTermIds.map((id) => String(id || '').trim()).filter(Boolean)
    : [];

  const extraGlossary = (Array.isArray(model?.newKeyTerms) ? model.newKeyTerms : [])
    .map((nt) => {
      const term = String(nt?.term || '').trim();
      const id = String(nt?.id || slugifyTermId(term)).trim();
      if (!id || !term) return null;
      const shortDef = String(nt?.shortDefinition || '').trim();
      const explanation = String(nt?.explanation || shortDef).trim();
      return {
        id,
        term,
        aliases: Array.isArray(nt?.aliases) ? nt.aliases : [],
        shortDefinition: shortDef,
        explanation,
        lessons: [{ lessonId: lessonKey, title: lessonTitle, url: '#' }],
        relatedTermIds: Array.isArray(nt?.relatedTermIds) ? nt.relatedTermIds : []
      };
    })
    .filter(Boolean);

  const keyTermIds = Array.from(new Set([...linkedIds, ...extraGlossary.map((t) => t.id)]));

  const extraPracticeQuestions = (Array.isArray(model?.practiceQuestions) ? model.practiceQuestions : [])
    .filter((pq) => pq && pq.id && pq.prompt)
    .map((pq) => ({
      ...pq,
      termIds: Array.isArray(pq.termIds) && pq.termIds.length ? pq.termIds : keyTermIds
    }));

  const previewConfig = {
    enabled: true,
    initialSlideIndex: Number.isInteger(options.initialSlideIndex) ? Math.max(0, options.initialSlideIndex) : 0,
    initialViewMode: options.initialViewMode === 'study' ? 'study' : 'slide',
    initialSmartboardMode: Boolean(options.initialSmartboardMode),
    initialLightMode: typeof options.initialLightMode === 'boolean' ? options.initialLightMode : null,
    keyTermIds,
    extraGlossary,
    extraPracticeQuestions
  };

  const safeJson = JSON.stringify(previewConfig).replace(/<\//g, '<\\/');
  const previewScript = `  <script>window.__SSG_LIVE_PREVIEW__ = ${safeJson};</script>\n</head>`;
  return html.replace('</head>', previewScript);
}

function yamlScalar(val) {
  const str = String(val ?? '');
  if (/[:#\n\r"']|^\s|\s$/.test(str) || str === '') {
    return JSON.stringify(str);
  }
  return str;
}

function yamlArray(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return '[]';
  return `[${arr.map((item) => yamlScalar(item)).join(', ')}]`;
}

export function formatLessonSourcePack({ lesson = {}, query = '', sources = [], chunks = [] } = {}) {
  const topicSlug = String(lesson.topicSlug || 'recording-microphones').trim();
  const topicName = String(lesson.topicName || topicSlug).trim();
  const lessonNumber = Number(lesson.lessonNumber) || 1;
  const lessonKey = `${topicSlug}:lesson-${lessonNumber}`;
  const targetUrl = `/topics/${topicSlug}/lesson-${lessonNumber}.html`;
  const title = String(lesson.title || `${topicName} · Lesson ${lessonNumber}`).trim();
  const year = String(lesson.year || 'Both').trim() || 'Both';
  const components = Array.isArray(lesson.components) && lesson.components.length ? lesson.components : ['C3', 'C4'];
  const aos = Array.isArray(lesson.aos) && lesson.aos.length ? lesson.aos : ['AoS1'];
  const list = Array.isArray(chunks) ? chunks : [];

  const sourceCounts = new Map();
  for (const chunk of list) {
    const src = String(chunk?.source ?? chunk?.source_file ?? chunk?.filename ?? 'unknown-source').trim();
    const prev = sourceCounts.get(src) || {
      source: src,
      tier: chunk?.tier ?? '—',
      component: chunk?.component || '—',
      aos: chunk?.aos || '—',
      count: 0
    };
    prev.count += 1;
    sourceCounts.set(src, prev);
  }

  const declaredSources =
    Array.isArray(sources) && sources.length > 0 ? sources : Array.from(sourceCounts.keys());

  const frontmatter = [
    '---',
    `topicSlug: ${topicSlug}`,
    `topicName: ${yamlScalar(topicName)}`,
    'type: lesson',
    `lessonNumber: ${lessonNumber}`,
    `lessonKey: ${lessonKey}`,
    `targetUrl: ${targetUrl}`,
    `title: ${yamlScalar(title)}`,
    `year: ${yamlScalar(year)}`,
    `components: ${yamlArray(components)}`,
    `aos: ${yamlArray(aos)}`,
    `query: ${yamlScalar(String(query || '').trim())}`,
    `sources: ${yamlArray(declaredSources)}`,
    `chunkCount: ${list.length}`,
    `exportedAt: ${yamlScalar(new Date().toISOString())}`,
    '---'
  ].join('\n');

  const lines = [
    frontmatter,
    '',
    `# Source Pack: ${title}`,
    '',
    `- **Topic:** ${topicName} (\`${topicSlug}\`)`,
    `- **Target:** \`${lessonKey}\` → \`${targetUrl}\``,
    `- **Focus Query:** ${String(query || '').trim() || '_(none)_'}`,
    '',
    '## Source Index',
    '',
    '| Source | Tier | Component | AoS | Chunks |',
    '| --- | --- | --- | --- | --- |'
  ];

  if (sourceCounts.size === 0) {
    for (const src of declaredSources) {
      lines.push(`| ${src} | — | — | — | 0 |`);
    }
  } else {
    for (const row of sourceCounts.values()) {
      lines.push(`| ${row.source} | ${row.tier} | ${row.component} | ${row.aos} | ${row.count} |`);
    }
  }

  lines.push('', '## Retrieved Chunks', '');

  list.forEach((chunk, index) => {
    const src = String(chunk?.source ?? chunk?.source_file ?? chunk?.filename ?? 'unknown-source').trim();
    const tier = chunk?.tier !== undefined && chunk?.tier !== null ? `Tier ${chunk.tier}` : 'Tier ?';
    const comp = chunk?.component || '—';
    const chunkAos = chunk?.aos || '—';
    const score = typeof chunk?.score === 'number' ? ` · score ${chunk.score.toFixed(2)}` : '';
    const chunkId = chunk?.chunk_id || chunk?.id || `chunk-${index + 1}`;
    const text = String(chunk?.text ?? chunk?.content ?? chunk?.chunk_text ?? '').trim();

    lines.push(
      `### Chunk ${index + 1} · ${src} (${tier} · ${comp} · ${chunkAos}${score})`,
      `<!-- chunk_id: ${chunkId} | source: ${src} | tier: ${chunk?.tier ?? ''} | component: ${comp} | aos: ${chunkAos} -->`,
      '',
      text,
      ''
    );
  });

  return `${lines.join('\n').trimEnd()}\n`;
}

function textOf(el) {
  return (el?.textContent || '').replace(/\s+/g, ' ').trim();
}

function parseBlockElement(el) {
  if (!el || el.nodeType !== 1) return null;

  if (el.hasAttribute('data-lesson-check') || el.hasAttribute('data-lesson-resources')) {
    return null;
  }

  if (el.classList.contains('grid-2')) {
    const leftCol = el.querySelector(':scope > [data-col="left"]');
    const rightCol = el.querySelector(':scope > [data-col="right"]');
    if (leftCol || rightCol) {
      return {
        type: 'grid-2',
        left: leftCol ? Array.from(leftCol.children).map(parseBlockElement).filter(Boolean) : [],
        right: rightCol ? Array.from(rightCol.children).map(parseBlockElement).filter(Boolean) : []
      };
    }
    const children = Array.from(el.children);
    const left = children[0] ? [parseBlockElement(children[0])].filter(Boolean) : [];
    const right = children[1] ? [parseBlockElement(children[1])].filter(Boolean) : [];
    return { type: 'grid-2', left, right };
  }

  if (el.classList.contains('card-2') || el.classList.contains('card')) {
    const badgeEl = el.querySelector(':scope > .badge');
    const h3 = el.querySelector(':scope > h3, :scope > h4');
    const p = el.querySelector(':scope > p');
    const ul = el.querySelector(':scope > ul');
    const badgeClasses = badgeEl ? Array.from(badgeEl.classList) : [];
    const badgeTone = badgeClasses.find((c) => c !== 'badge') || 'cyan';
    const items = ul ? Array.from(ul.querySelectorAll(':scope > li')).map((li) => textOf(li)) : [];

    const knownTags = new Set(['SPAN', 'H3', 'H4', 'P', 'UL']);
    const hasUnknown = Array.from(el.children).some((c) => !knownTags.has(c.tagName));
    if (hasUnknown) {
      return { type: 'custom-html', html: el.outerHTML };
    }

    return {
      type: 'card',
      badge: textOf(badgeEl),
      badgeTone,
      title: textOf(h3),
      body: textOf(p),
      items
    };
  }

  if (el.tagName === 'DETAILS' && el.classList.contains('exam-tip')) {
    const summary = el.querySelector(':scope > summary');
    const p = el.querySelector(':scope > p');
    return {
      type: 'exam-tip',
      summary: textOf(summary) || '9MT0 Mark-Scheme Tip (Click to expand)',
      body: p ? textOf(p) : textOf(el).replace(textOf(summary), '').trim()
    };
  }

  if (el.classList.contains('table-wrap')) {
    const table = el.querySelector('table');
    if (table) {
      const headers = Array.from(table.querySelectorAll('thead th')).map((th) => textOf(th));
      const rows = Array.from(table.querySelectorAll('tbody tr')).map((tr) =>
        Array.from(tr.querySelectorAll('td')).map((td) => textOf(td))
      );
      return { type: 'table', headers, rows };
    }
  }

  if (el.classList.contains('lab-embed')) {
    const iframe = el.querySelector('iframe.lab-frame');
    const url = iframe?.getAttribute('data-src') || iframe?.getAttribute('src') || '';
    const title = iframe?.getAttribute('title') || 'Interactive Lab';
    const subEl =
      el.querySelector('[data-lab-subtitle]') ||
      el.querySelector('.lab-header span:nth-child(2)');
    const readouts = Array.from(el.querySelectorAll('.readout-box')).map((box) => ({
      label: textOf(box.querySelector('.readout-label')),
      value: textOf(box.querySelector('.readout-val'))
    }));
    return {
      type: 'lab',
      url,
      title,
      subtitle: textOf(subEl) || 'Interactive Web Audio demonstration',
      readouts
    };
  }

  if (el.tagName === 'DIV') {
    const h1 = el.querySelector(':scope > h1');
    const h2 = el.querySelector(':scope > h2');
    const eyebrow = el.querySelector(':scope > .eyebrow');
    const subtitle = el.querySelector(':scope > .subtitle');
    if (h1) {
      return {
        type: 'hero',
        eyebrow: textOf(eyebrow),
        title: textOf(h1),
        subtitle: textOf(subtitle)
      };
    }
    if (h2 && el.children.length <= 2) {
      return {
        type: 'heading',
        title: textOf(h2),
        subtitle: textOf(subtitle)
      };
    }
  }

  return { type: 'custom-html', html: el.outerHTML };
}

export function parseLessonHtml(html, { DOMParserImpl = globalThis.DOMParser } = {}) {
  if (!DOMParserImpl) {
    throw new Error('DOMParser is required to parse Lesson HTML.');
  }
  const parser = new DOMParserImpl();
  const doc = parser.parseFromString(String(html || ''), 'text/html');
  const body = doc.body;

  const topicSlug = body?.getAttribute('data-topic-slug') || '';
  const topicName = body?.getAttribute('data-topic-name') || '';
  const lessonKey = body?.getAttribute('data-lesson-key') || '';
  const title = body?.getAttribute('data-lesson-title') || textOf(doc.querySelector('title')).split('|')[0].trim();
  const subtitle = body?.getAttribute('data-lesson-subtitle') || '';

  const match = lessonKey.match(/:lesson-(\d+)$/);
  const lessonNumber = match ? Number(match[1]) : 1;

  const slideEls = Array.from(doc.querySelectorAll('section.slide'));
  const slides = [];

  for (const slideEl of slideEls) {
    if (slideEl.querySelector('[data-lesson-check]') || slideEl.querySelector('[data-lesson-resources]')) {
      continue;
    }

    const outline = slideEl.getAttribute('data-outline') || 'Slide';
    const badge = slideEl.getAttribute('data-badge') || '';
    const blocks = Array.from(slideEl.children).map(parseBlockElement).filter(Boolean);

    slides.push({
      outline,
      badge,
      blocks
    });
  }

  let questions = [];
  const configEl = doc.getElementById('lesson-check-config');
  if (configEl && configEl.textContent) {
    try {
      const parsed = JSON.parse(configEl.textContent);
      if (Array.isArray(parsed.questions)) {
        questions = parsed.questions;
      }
    } catch {
      questions = [];
    }
  }

  return {
    topicSlug,
    topicName,
    lessonKey,
    lessonNumber,
    title,
    subtitle,
    slides,
    questions
  };
}
