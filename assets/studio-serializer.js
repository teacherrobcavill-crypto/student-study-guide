function textOf(el) {
  return (el?.textContent || '').replace(/\s+/g, ' ').trim();
}

function parseBlockElement(el) {
  if (!el || el.nodeType !== 1) return null;

  // Skip auto-generated check / resources placeholders
  if (el.hasAttribute('data-lesson-check') || el.hasAttribute('data-lesson-resources')) {
    return null;
  }

  if (el.classList.contains('grid-2')) {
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

    // If the card has complex nested markup beyond badge/h3/p/ul, preserve as custom-html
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
    const subEl = el.querySelector('.lab-header span[style*="muted"], .lab-header span:nth-child(2)');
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

export function parseLessonHtml(html) {
  const parser = new DOMParser();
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
    // Skip the auto-managed End-of-Lesson Check and Video & Downloads slides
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
