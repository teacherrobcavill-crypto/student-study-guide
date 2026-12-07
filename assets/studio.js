import { buildLivePreviewHtml, createDefaultBlock, parseLessonHtml } from '/assets/lesson-codec.js';

const state = {
  authenticated: false,
  status: null,
  topics: [],
  items: [],
  glossary: [],
  practiceQuestions: [],
  labs: [],
  ragSources: [],
  selectedSources: new Set(),
  ragChunks: [],
  activeTopicSlug: '',
  activeSlideIndex: 0,
  activeEditorTab: 'slides',
  mobileView: 'editor',
  dragIndex: null,
  lastDraftPr: null,
  lesson: null,
  preview: {
    open: false,
    fullscreen: false,
    widthMode: 'fit',
    slideIndex: 0,
    viewMode: 'slide',
    smartboardMode: false,
    lightMode: null,
    timer: null
  }
};

const $ = (id) => document.getElementById(id);

function isMobileViewport() {
  return Boolean(window.matchMedia && window.matchMedia('(max-width: 960px)').matches);
}

function updatePreviewStatusLabel(text) {
  const el = $('preview-status-text');
  if (el) el.textContent = text;
}

function renderLivePreviewNow() {
  if (!state.preview.open || !state.lesson) return;
  clearTimeout(state.preview.timer);
  state.preview.timer = null;

  const frame = $('live-preview-frame');
  if (!frame) return;

  const totalSlides = (state.lesson.slides?.length || 1) + 2;
  const clampedIndex = Math.max(0, Math.min(state.preview.slideIndex, totalSlides - 1));
  state.preview.slideIndex = clampedIndex;

  const html = buildLivePreviewHtml(state.lesson, {
    initialSlideIndex: clampedIndex,
    initialViewMode: state.preview.viewMode,
    initialSmartboardMode: state.preview.smartboardMode,
    initialLightMode: state.preview.lightMode
  });
  frame.srcdoc = html;
  updatePreviewStatusLabel(`Slide ${clampedIndex + 1} of ${totalSlides} · synced`);
}

function scheduleLivePreview({ immediate = false, targetSlideIndex = null } = {}) {
  if (!state.preview.open || !state.lesson) return;
  if (Number.isInteger(targetSlideIndex)) {
    state.preview.slideIndex = Math.max(0, targetSlideIndex);
  }
  clearTimeout(state.preview.timer);
  if (immediate) {
    renderLivePreviewNow();
    return;
  }
  updatePreviewStatusLabel('Updating…');
  state.preview.timer = setTimeout(() => {
    renderLivePreviewNow();
  }, 400);
}

function jumpPreviewToSlide(index) {
  if (!state.lesson) return;
  const totalSlides = (state.lesson.slides?.length || 1) + 2;
  const clamped = Math.max(0, Math.min(index, totalSlides - 1));
  state.preview.slideIndex = clamped;
  if (!state.preview.open) return;

  const frame = $('live-preview-frame');
  if (!state.preview.timer && frame?.contentWindow?.LessonShell?.goToSlide) {
    frame.contentWindow.LessonShell.goToSlide(clamped);
    updatePreviewStatusLabel(`Slide ${clamped + 1} of ${totalSlides} · synced`);
  } else {
    scheduleLivePreview({ immediate: !state.preview.timer, targetSlideIndex: clamped });
  }
}

function setPreviewWidthMode(mode) {
  state.preview.widthMode = mode === 'mobile' ? 'mobile' : 'fit';
  const viewport = $('preview-viewport');
  const fitBtn = $('preview-fit-btn');
  const mobileBtn = $('preview-mobile-btn');
  if (viewport) viewport.classList.toggle('mobile-width', state.preview.widthMode === 'mobile');
  if (fitBtn) {
    fitBtn.classList.toggle('primary', state.preview.widthMode === 'fit');
    fitBtn.setAttribute('aria-pressed', String(state.preview.widthMode === 'fit'));
  }
  if (mobileBtn) {
    mobileBtn.classList.toggle('primary', state.preview.widthMode === 'mobile');
    mobileBtn.setAttribute('aria-pressed', String(state.preview.widthMode === 'mobile'));
  }
}

function setPreviewFullscreen(fullscreen) {
  state.preview.fullscreen = Boolean(fullscreen);
  const panel = $('preview-panel');
  const fsBtn = $('preview-fullscreen-btn');
  if (panel) panel.classList.toggle('is-fullscreen', state.preview.fullscreen);
  if (fsBtn) {
    fsBtn.textContent = state.preview.fullscreen ? '✕ Exit Fullscreen' : '⛶ Fullscreen';
    fsBtn.classList.toggle('primary', state.preview.fullscreen);
    fsBtn.setAttribute('aria-pressed', String(state.preview.fullscreen));
  }
}

function setPreviewOpen(open, { syncMobile = true } = {}) {
  const nextOpen = Boolean(open);
  state.preview.open = nextOpen;

  const toggleBtn = $('toggle-preview-btn');
  const workspace = $('studio-workspace');
  const panel = $('preview-panel');

  if (toggleBtn) {
    toggleBtn.classList.toggle('active', nextOpen);
    toggleBtn.setAttribute('aria-pressed', String(nextOpen));
    toggleBtn.textContent = nextOpen ? '👁 Hide Preview' : '👁 Live Preview';
  }
  if (workspace) workspace.classList.toggle('preview-open', nextOpen);
  if (panel) panel.classList.toggle('hidden', !nextOpen);

  if (!nextOpen) {
    clearTimeout(state.preview.timer);
    state.preview.timer = null;
    setPreviewFullscreen(false);
    if (syncMobile && isMobileViewport() && state.mobileView === 'preview') {
      setMobileView('editor');
    }
    return;
  }

  if (syncMobile && isMobileViewport()) {
    setMobileView('preview');
  }

  const targetSlide = state.activeEditorTab === 'quiz'
    ? (state.lesson?.slides?.length || 1)
    : state.activeSlideIndex;
  scheduleLivePreview({ immediate: true, targetSlideIndex: targetSlide });
}

function showBanner(html, tone = 'ok') {
  const el = $('status-banner');
  el.className = `banner ${tone}`;
  el.innerHTML = html;
  el.classList.remove('hidden');
}

function hideBanner() {
  $('status-banner').classList.add('hidden');
}

function makeDefaultLesson(topicSlug) {
  const topic = state.topics.find((t) => t.slug === topicSlug) || {
    slug: topicSlug,
    name: topicSlug,
    components: ['C3', 'C4'],
    aos: ['AoS1']
  };
  const existing = state.items.filter((i) => i.topicSlug === topicSlug && i.type === 'lesson');
  const nextNum = existing.reduce((max, i) => {
    const m = String(i.lessonKey || '').match(/:lesson-(\d+)$/);
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0) + 1;

  return {
    topicSlug: topic.slug,
    topicName: topic.name,
    lessonNumber: nextNum,
    title: `${topic.name} · Lesson ${nextNum}`,
    subtitle: `9MT0 A-Level Music Technology · ${topic.name}`,
    summary: `Core concepts, practical studio techniques, and exam application for ${topic.name}.`,
    tags: [topic.name],
    year: 'Both',
    components: topic.components || ['C3', 'C4'],
    aos: topic.aos || ['AoS1'],
    keyTermIds: [],
    newKeyTerms: [],
    practiceQuestions: [],
    slides: [
      {
        outline: 'Lesson Content',
        badge: `9MT0 Lesson ${nextNum}`,
        blocks: [
          {
            type: 'hero',
            eyebrow: `${topic.name} · 9MT0`,
            title: `${topic.name} · Lesson ${nextNum}`,
            subtitle: 'Click to edit this introduction, or select an existing Lesson to refine in Live Preview.'
          },
          {
            type: 'grid-2',
            left: [
              {
                type: 'card',
                badge: 'Learning Objectives',
                badgeTone: 'cyan',
                title: 'What You Will Master',
                body: '',
                items: ['Pair technique + parameter + audible sonic outcome.']
              }
            ],
            right: [
              {
                type: 'card',
                badge: 'Exam Context',
                badgeTone: 'violet',
                title: '9MT0 Application',
                body: 'Describe measurable frequency, dynamic, or spatial changes.',
                items: []
              }
            ]
          },
          {
            type: 'exam-tip',
            summary: '9MT0 Mark-Scheme Tip (Click to expand)',
            body: 'Always link the control setting directly to its audible outcome.'
          }
        ]
      }
    ],
    questions: [
      {
        id: `${topic.slug}-l${nextNum}-q1`,
        type: 'mcq',
        typeLabel: 'Multiple Choice',
        prompt: 'Which statement best pairs a technical control with an audible outcome?',
        options: [
          'Increasing threshold reduces the amount of signal compressed, preserving dynamic transients',
          'Using a plugin automatically makes the mix louder',
          'Adding reverb removes all background noise'
        ],
        answer: 'Increasing threshold reduces the amount of signal compressed, preserving dynamic transients',
        theory: '9MT0 mark schemes reward linking the specific control adjustment to its sonic result.'
      }
    ]
  };
}

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.details ? `${data.error}: ${data.details.join('; ')}` : data?.error || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

async function initAuthAndLoad() {
  try {
    const auth = await fetchJson('/api/v1/auth/teacher');
    state.authenticated = Boolean(auth.authenticated);
  } catch {
    state.authenticated = false;
  }

  if (!state.authenticated) {
    setPreviewOpen(false, { syncMobile: false });
    $('auth-gate').classList.remove('hidden');
    $('studio-workspace').classList.add('hidden');
    $('mobile-tabs').classList.add('hidden');
    $('signout-btn').classList.add('hidden');
    $('toggle-preview-btn').disabled = true;
    $('save-draft-btn').disabled = true;
    return;
  }

  $('auth-gate').classList.add('hidden');
  $('studio-workspace').classList.remove('hidden');
  $('mobile-tabs').classList.remove('hidden');
  $('signout-btn').classList.remove('hidden');
  $('toggle-preview-btn').disabled = false;
  $('save-draft-btn').disabled = false;

  const [status, topicsRes, glossaryRes, pqRes, labsRes] = await Promise.all([
    fetchJson('/api/v1/studio/status'),
    fetchJson('/data/topics.json'),
    fetchJson('/data/glossary.json'),
    fetchJson('/data/practice-questions.json'),
    fetchJson('/data/labs.json')
  ]);

  state.status = status;
  state.topics = topicsRes.topics || [];
  state.items = topicsRes.items || [];
  state.glossary = Array.isArray(glossaryRes) ? glossaryRes : glossaryRes.terms || [];
  state.practiceQuestions = Array.isArray(pqRes) ? pqRes : pqRes.questions || [];
  state.labs = labsRes.labs || [];

  if (!status.githubConfigured || !status.ragConfigured) {
    const missing = [];
    if (!status.ragConfigured) missing.push('RAG_API_URL');
    if (!status.githubConfigured) missing.push('GITHUB_TOKEN');
    showBanner(
      `<span><strong>Setup needed in Cloudflare Pages:</strong> Missing env vars: <code>${missing.join(', ')}</code>. You can still design slides and labs here; configure them to enable RAG &amp; GitHub PR saving.</span>`,
      'warn'
    );
  }

  populateTopicSelect();
  renderLabsList();
  await loadRagSources();
}

function populateTopicSelect() {
  const sel = $('topic-select');
  sel.innerHTML = state.topics
    .map((t) => `<option value="${t.slug}">${t.name}</option>`)
    .join('');
  state.activeTopicSlug = state.topics[0]?.slug || 'recording-microphones';
  sel.value = state.activeTopicSlug;
  populateLessonSelect();
}

function populateLessonSelect() {
  const slug = state.activeTopicSlug;
  const lessons = state.items.filter((i) => i.topicSlug === slug && i.type === 'lesson');
  const sel = $('lesson-select');
  sel.innerHTML = [
    '<option value="__new__">+ New Lesson</option>',
    ...lessons.map((l) => `<option value="${l.lessonKey}">${l.title}</option>`)
  ].join('');
  sel.value = '__new__';
  loadSelectedLesson('__new__');
}

async function loadSelectedLesson(value) {
  state.lastDraftPr = null;
  $('publish-btn').disabled = true;

  if (value === '__new__') {
    state.lesson = makeDefaultLesson(state.activeTopicSlug);
  } else {
    const item = state.items.find((i) => i.lessonKey === value);
    if (item) {
      try {
        const res = await fetch(item.url);
        const html = await res.text();
        const parsed = parseLessonHtml(html);
        state.lesson = {
          ...parsed,
          summary: item.summary || '',
          tags: item.tags || [state.activeTopicSlug],
          year: item.year || 'Both',
          components: item.components || ['C3', 'C4'],
          aos: item.aos || ['AoS1'],
          keyTermIds: item.keyTermIds || [],
          newKeyTerms: [],
          practiceQuestions: []
        };
      } catch (err) {
        showBanner(`Could not load existing lesson: ${err.message}`, 'err');
        state.lesson = makeDefaultLesson(state.activeTopicSlug);
      }
    }
  }

  state.activeSlideIndex = 0;
  renderAll();
  renderRagSources();
  renderLabsList();
  scheduleLivePreview({ immediate: true, targetSlideIndex: 0 });
}

async function loadRagSources() {
  const statusEl = $('rag-sources-status');
  if (!state.status?.ragConfigured) {
    statusEl.textContent = 'RAG_API_URL not configured yet.';
    state.ragError = 'RAG_API_URL not configured.';
    state.ragSources = [];
    renderRagSources();
    return;
  }
  state.ragError = '';
  statusEl.textContent = 'Loading sources from Mac Studio...';
  try {
    const data = await fetchJson('/api/v1/studio/rag/sources');
    state.ragSources = data.sources || [];
    statusEl.textContent = `${state.ragSources.length} indexed documents available.`;
    renderRagSources();
  } catch (err) {
    state.ragError = err.message;
    statusEl.textContent = err.message;
    state.ragSources = [];
    renderRagSources();
  }
}

function renderRagSources() {
  const listEl = $('rag-source-list');
  if (state.ragError) {
    listEl.innerHTML = `<div style="font-size:0.8rem; color:var(--muted);">RAG sources unavailable (see status above).</div>`;
    return;
  }
  const showAll = $('show-all-sources').checked;
  const topic = state.topics.find((t) => t.slug === state.activeTopicSlug);
  const topicComps = new Set(topic?.components || state.lesson?.components || []);
  const topicAos = new Set(topic?.aos || state.lesson?.aos || []);

  const filtered = showAll
    ? state.ragSources
    : state.ragSources.filter((s) => {
        const comps = s.components?.length ? s.components : s.component ? [s.component] : [];
        const aosList = s.aos_list?.length ? s.aos_list : s.aos ? [s.aos] : [];
        if (comps.length === 0 && aosList.length === 0) return true;
        return comps.some((c) => topicComps.has(c)) || aosList.some((a) => topicAos.has(a));
      });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div style="font-size:0.8rem; color:var(--muted);">No matching RAG sources for this filter. Toggle "Show all" to browse everything.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((s) => {
      const checked = state.selectedSources.has(s.source) ? 'checked' : '';
      const meta = [s.component, s.aos, s.chunk_count ? `${s.chunk_count} chunks` : ''].filter(Boolean).join(' · ');
      return `
        <div class="source-item">
          <label>
            <input type="checkbox" data-source-name="${s.source}" ${checked} />
            <div>
              <div style="font-weight:700;">${s.source}</div>
              <div style="font-size:0.74rem; color:var(--muted);">${meta}</div>
            </div>
          </label>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('input[data-source-name]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const name = cb.getAttribute('data-source-name');
      if (cb.checked) state.selectedSources.add(name);
      else state.selectedSources.delete(name);
      updateRagTargetHint();
    });
  });
  updateRagTargetHint();
}

function cleanSourceLabel(name) {
  return String(name || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function updateRagTargetHint() {
  const el = $('rag-target-hint');
  if (!el) return;
  const topicName =
    state.topics.find((t) => t.slug === state.activeTopicSlug)?.name ||
    state.lesson?.topicName ||
    state.activeTopicSlug;
  const count = state.selectedSources.size;
  const srcText = count > 0 ? `${count} source${count === 1 ? '' : 's'} checked` : 'all matching sources';
  el.textContent = `Target Topic: ${topicName} · Using ${srcText}`;
}

function resolveRagQuery() {
  const typed = $('rag-query-input').value.trim();
  if (typed) return typed;
  if (state.selectedSources.size > 0) {
    return Array.from(state.selectedSources).map(cleanSourceLabel).filter(Boolean).join(', ');
  }
  const topicName =
    state.topics.find((t) => t.slug === state.activeTopicSlug)?.name ||
    state.lesson?.topicName ||
    '';
  return topicName || state.lesson?.title || 'A-Level Music Technology 9MT0';
}

function renderLabsList() {
  const q = $('lab-search-input').value.trim().toLowerCase();
  const slug = state.activeTopicSlug;

  const sorted = [...state.labs]
    .filter((lab) => {
      if (!q) return true;
      return `${lab.title} ${lab.description} ${(lab.tags || []).join(' ')}`.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const aMatch = (a.topicSlugs || []).includes(slug) ? 0 : 1;
      const bMatch = (b.topicSlugs || []).includes(slug) ? 0 : 1;
      return aMatch - bMatch;
    });

  $('lab-list').innerHTML = sorted
    .map((lab) => {
      const isMatch = (lab.topicSlugs || []).includes(slug);
      const moduleSelect = Array.isArray(lab.modules) && lab.modules.length
        ? `<select class="input" data-lab-module="${lab.id}" style="margin-top:4px;">
            ${lab.modules.map((m) => `<option value="${m.url}">${m.label}</option>`).join('')}
           </select>`
        : '';
      return `
        <div class="lab-item">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong style="font-size:0.84rem;">${lab.title}</strong>
            ${isMatch ? '<span class="badge emerald">Topic Match</span>' : ''}
          </div>
          <div style="font-size:0.76rem; color:var(--muted);">${lab.description}</div>
          ${moduleSelect}
          <button type="button" class="btn small primary" data-insert-lab="${lab.id}">+ Add to Current Slide</button>
        </div>
      `;
    })
    .join('');

  $('lab-list').querySelectorAll('button[data-insert-lab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-insert-lab');
      const lab = state.labs.find((l) => l.id === id);
      if (!lab) return;
      const modSel = $('lab-list').querySelector(`select[data-lab-module="${id}"]`);
      const url = modSel ? modSel.value : lab.url;
      const subtitle = modSel ? modSel.options[modSel.selectedIndex].text : lab.description;
      const slide = state.lesson.slides[state.activeSlideIndex];
      slide.blocks.push({
        type: 'lab',
        url,
        title: lab.title,
        subtitle,
        readouts: []
      });
      renderSlides();
      scheduleLivePreview({ targetSlideIndex: state.activeSlideIndex });
      setMobileView('editor');
    });
  });
}

function renderAll() {
  renderSlides();
  renderMeta();
  renderCheckQuestions();
  renderPracticeQuestions();
}

function renderSlides() {
  const slides = state.lesson.slides;
  if (state.activeSlideIndex >= slides.length) state.activeSlideIndex = Math.max(0, slides.length - 1);
  const slide = slides[state.activeSlideIndex];

  $('slide-strip').innerHTML = [
    ...slides.map(
      (s, idx) =>
        `<button type="button" class="slide-chip ${idx === state.activeSlideIndex ? 'active' : ''}" data-slide-idx="${idx}">${
          idx + 1
        }. ${s.outline || 'Slide'}</button>`
    ),
    `<button type="button" id="add-slide-btn" class="btn small primary">+ Add Slide</button>`
  ].join('');

  $('slide-strip').querySelectorAll('button[data-slide-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeSlideIndex = Number(btn.getAttribute('data-slide-idx'));
      renderSlides();
      jumpPreviewToSlide(state.activeSlideIndex);
    });
  });

  $('add-slide-btn').addEventListener('click', () => {
    slides.push({
      outline: `Section ${slides.length + 1}`,
      badge: `9MT0 Lesson ${state.lesson.lessonNumber}`,
      blocks: [{ type: 'heading', title: 'New Section', subtitle: 'Edit heading and add cards or labs below.' }]
    });
    state.activeSlideIndex = slides.length - 1;
    renderSlides();
    scheduleLivePreview({ targetSlideIndex: state.activeSlideIndex });
  });

  $('slide-outline-input').value = state.activeSlideIndex === 0 ? 'Lesson Content' : slide.outline || '';
  $('slide-outline-input').disabled = state.activeSlideIndex === 0;
  $('slide-badge-input').value = slide.badge || '';
  $('slide-del-btn').disabled = slides.length <= 1;

  const onBlocksMutate = () => {
    renderSlides();
    scheduleLivePreview({ targetSlideIndex: state.activeSlideIndex });
  };
  renderBlockList(slide.blocks, $('block-list'), onBlocksMutate);
}

function renderBlockList(blocks, container, onMutate = renderSlides) {
  container.innerHTML = '';
  blocks.forEach((block, idx) => {
    const card = document.createElement('div');
    card.className = 'block-card';
    card.draggable = true;

    card.addEventListener('dragstart', (e) => {
      state.dragIndex = idx;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
      state.dragIndex = null;
    });
    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      card.classList.add('drag-over');
    });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      if (state.dragIndex !== null && state.dragIndex !== idx) {
        const [moved] = blocks.splice(state.dragIndex, 1);
        blocks.splice(idx, 0, moved);
        onMutate();
      }
    });

    const toolbar = document.createElement('div');
    toolbar.className = 'block-toolbar';
    toolbar.innerHTML = `
      <span class="drag-handle">⋮⋮ ${block.type.toUpperCase()}</span>
      <div style="display:flex; gap:4px; flex-wrap:wrap;">
        <button type="button" class="btn small" data-act="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="btn small" data-act="down" ${idx === blocks.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="btn small" data-act="dup">Copy</button>
        <button type="button" class="btn small rose" data-act="del">✕</button>
      </div>
    `;

    toolbar.querySelector('[data-act="up"]').onclick = () => {
      if (idx > 0) {
        [blocks[idx - 1], blocks[idx]] = [blocks[idx], blocks[idx - 1]];
        onMutate();
      }
    };
    toolbar.querySelector('[data-act="down"]').onclick = () => {
      if (idx < blocks.length - 1) {
        [blocks[idx + 1], blocks[idx]] = [blocks[idx], blocks[idx + 1]];
        onMutate();
      }
    };
    toolbar.querySelector('[data-act="dup"]').onclick = () => {
      blocks.splice(idx + 1, 0, structuredClone(block));
      onMutate();
    };
    toolbar.querySelector('[data-act="del"]').onclick = () => {
      blocks.splice(idx, 1);
      onMutate();
    };

    card.appendChild(toolbar);
    card.appendChild(renderBlockBody(block, onMutate));
    container.appendChild(card);
  });
}

function makeInput(label, value, onInput, multiline = false) {
  const wrap = document.createElement('label');
  wrap.className = 'field-label';
  wrap.textContent = label;
  const el = document.createElement(multiline ? 'textarea' : 'input');
  el.className = 'input';
  if (multiline) el.rows = 2;
  else el.type = 'text';
  el.value = value || '';
  el.addEventListener('input', () => {
    onInput(el.value);
    scheduleLivePreview();
  });
  wrap.appendChild(el);
  return wrap;
}

function renderBlockBody(block, onMutate) {
  const body = document.createElement('div');
  body.style.display = 'grid';
  body.style.gap = '8px';

  if (block.type === 'hero') {
    body.appendChild(makeInput('Eyebrow', block.eyebrow, (v) => (block.eyebrow = v)));
    body.appendChild(makeInput('Main Title (H1)', block.title, (v) => (block.title = v)));
    body.appendChild(makeInput('Subtitle', block.subtitle, (v) => (block.subtitle = v), true));
  } else if (block.type === 'heading') {
    body.appendChild(makeInput('Heading (H2)', block.title, (v) => (block.title = v)));
    body.appendChild(makeInput('Subtitle', block.subtitle, (v) => (block.subtitle = v), true));
  } else if (block.type === 'card') {
    const row = document.createElement('div');
    row.className = 'field-grid';
    row.appendChild(makeInput('Badge Label', block.badge, (v) => (block.badge = v)));
    row.appendChild(makeInput('Card Title', block.title, (v) => (block.title = v)));
    body.appendChild(row);
    body.appendChild(makeInput('Paragraph', block.body, (v) => (block.body = v), true));
    body.appendChild(
      makeInput(
        'Bullet Points (one per line)',
        (block.items || []).join('\n'),
        (v) => (block.items = v.split('\n').map((s) => s.trim()).filter(Boolean)),
        true
      )
    );
  } else if (block.type === 'exam-tip') {
    body.appendChild(makeInput('Tip Summary', block.summary, (v) => (block.summary = v)));
    body.appendChild(makeInput('Tip Explanation', block.body, (v) => (block.body = v), true));
  } else if (block.type === 'table') {
    const headersText = (block.headers || []).join(' | ');
    body.appendChild(
      makeInput('Headers (separated by |)', headersText, (v) => {
        block.headers = v.split('|').map((s) => s.trim());
      })
    );
    const rowsText = (block.rows || []).map((r) => r.join(' | ')).join('\n');
    body.appendChild(
      makeInput(
        'Rows (one row per line, cells separated by |)',
        rowsText,
        (v) => {
          block.rows = v
            .split('\n')
            .filter((l) => l.trim())
            .map((l) => l.split('|').map((c) => c.trim()));
        },
        true
      )
    );
  } else if (block.type === 'lab') {
    body.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
        <span class="badge emerald">Embedded Lab: ${block.url}</span>
      </div>
    `;
    body.appendChild(makeInput('Lab Title', block.title, (v) => (block.title = v)));
    body.appendChild(makeInput('Lab Subtitle', block.subtitle, (v) => (block.subtitle = v)));
  } else if (block.type === 'grid-2') {
    const grid = document.createElement('div');
    grid.className = 'grid-2-editor';

    ['left', 'right'].forEach((side) => {
      const col = document.createElement('div');
      col.className = 'col-slot';
      const head = document.createElement('div');
      head.style.cssText = 'display:flex; justify-content:space-between; align-items:center;';
      head.innerHTML = `<strong style="font-size:0.78rem; color:var(--muted);">${side.toUpperCase()} COLUMN</strong>`;
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn small';
      addBtn.textContent = '+ Card';
      addBtn.onclick = () => {
        block[side].push({ type: 'card', badge: 'Note', badgeTone: 'cyan', title: 'New Card', body: '', items: [] });
        onMutate();
      };
      head.appendChild(addBtn);
      col.appendChild(head);

      const subList = document.createElement('div');
      subList.className = 'block-list';
      renderBlockList(block[side], subList, onMutate);
      col.appendChild(subList);
      grid.appendChild(col);
    });

    const swapBtn = document.createElement('button');
    swapBtn.type = 'button';
    swapBtn.className = 'btn small';
    swapBtn.textContent = '⇄ Swap Left / Right Columns';
    swapBtn.onclick = () => {
      [block.left, block.right] = [block.right, block.left];
      onMutate();
    };
    body.appendChild(swapBtn);
    body.appendChild(grid);
  } else if (block.type === 'custom-html') {
    body.appendChild(makeInput('Custom HTML (preserved from existing lesson)', block.html, (v) => (block.html = v), true));
  }

  return body;
}

function renderMeta() {
  const l = state.lesson;
  $('meta-lesson-number').value = l.lessonNumber;
  $('meta-title').value = l.title;
  $('meta-subtitle').value = l.subtitle;
  $('meta-year').value = l.year || 'Both';
  $('meta-components').value = (l.components || []).join(', ');
  $('meta-aos').value = (l.aos || []).join(', ');
  $('meta-tags').value = (l.tags || []).join(', ');
  $('meta-summary').value = l.summary || '';
  renderGlossaryPicker();
  renderNewTermsList();
}

function renderGlossaryPicker() {
  const q = $('glossary-search').value.trim().toLowerCase();
  const linked = new Set(state.lesson.keyTermIds || []);
  const matches = state.glossary
    .filter((t) => !q || `${t.term} ${t.id} ${(t.aliases || []).join(' ')}`.toLowerCase().includes(q))
    .slice(0, 60);

  $('glossary-picker').innerHTML = matches
    .map((t) => {
      const active = linked.has(t.id);
      return `<button type="button" class="tab-pill ${active ? 'active' : ''}" data-term-id="${t.id}">${t.term}</button>`;
    })
    .join('');

  $('glossary-picker').querySelectorAll('button[data-term-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-term-id');
      if (linked.has(id)) linked.delete(id);
      else linked.add(id);
      state.lesson.keyTermIds = Array.from(linked);
      renderGlossaryPicker();
      scheduleLivePreview();
    });
  });
}

function renderNewTermsList() {
  const list = state.lesson.newKeyTerms || [];
  $('new-terms-list').innerHTML = list
    .map(
      (nt, idx) => `
      <div class="source-item" style="display:flex; justify-content:space-between; align-items:center;">
        <div><strong>${nt.term}</strong> — <span style="color:var(--muted);">${nt.shortDefinition}</span></div>
        <button type="button" class="btn small rose" data-rm-term="${idx}">✕</button>
      </div>`
    )
    .join('');
  $('new-terms-list').querySelectorAll('[data-rm-term]').forEach((b) => {
    b.onclick = () => {
      list.splice(Number(b.getAttribute('data-rm-term')), 1);
      renderNewTermsList();
      scheduleLivePreview();
    };
  });
}

function renderCheckQuestions() {
  const list = state.lesson.questions || [];
  const container = $('check-questions-list');
  container.innerHTML = '';
  list.forEach((q, idx) => {
    const card = document.createElement('div');
    card.className = 'block-card';
    card.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;">
      <span class="badge">${q.type.toUpperCase()} · Q${idx + 1}</span>
      <button type="button" class="btn small rose">Delete</button>
    </div>`;
    card.querySelector('button').onclick = () => {
      list.splice(idx, 1);
      renderCheckQuestions();
      scheduleLivePreview({ targetSlideIndex: state.lesson.slides.length });
    };
    card.appendChild(makeInput('Prompt', q.prompt, (v) => (q.prompt = v), true));
    if (q.type === 'mcq') {
      card.appendChild(
        makeInput(
          'Options (one per line)',
          (q.options || []).join('\n'),
          (v) => (q.options = v.split('\n').map((s) => s.trim()).filter(Boolean)),
          true
        )
      );
      card.appendChild(makeInput('Exact Correct Answer', q.answer, (v) => (q.answer = v)));
    } else if (q.type === 'tf') {
      card.appendChild(makeInput('Answer ("True" or "False")', q.answer, (v) => (q.answer = v)));
    }
    card.appendChild(makeInput('Theory / Mark-Scheme Feedback', q.theory, (v) => (q.theory = v), true));
    container.appendChild(card);
  });
}

function renderPracticeQuestions() {
  const list = state.lesson.practiceQuestions || [];
  const container = $('practice-questions-list');
  container.innerHTML = '';
  if (list.length === 0) {
    container.innerHTML = '<div style="font-size:0.84rem; color:var(--muted);">No new Practice Questions added yet.</div>';
    return;
  }
  list.forEach((pq, idx) => {
    const card = document.createElement('div');
    card.className = 'block-card';
    card.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;">
      <span class="badge violet">Practice Q${idx + 1} (${pq.id})</span>
      <button type="button" class="btn small rose">Delete</button>
    </div>`;
    card.querySelector('button').onclick = () => {
      list.splice(idx, 1);
      renderPracticeQuestions();
      scheduleLivePreview();
    };
    card.appendChild(makeInput('Prompt', pq.prompt, (v) => (pq.prompt = v), true));
    card.appendChild(
      makeInput(
        'Options (one per line)',
        (pq.options || []).join('\n'),
        (v) => (pq.options = v.split('\n').map((s) => s.trim()).filter(Boolean)),
        true
      )
    );
    card.appendChild(makeInput('Correct Answer', pq.answer, (v) => (pq.answer = v)));
    card.appendChild(makeInput('Theory Explanation', pq.theory, (v) => (pq.theory = v), true));
    container.appendChild(card);
  });
}

function setMobileView(view) {
  state.mobileView = view;
  document.querySelectorAll('#mobile-tabs .tab-pill').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-mobile-view') === view);
  });
  $('sidebar-panel').classList.toggle('mobile-hidden', view !== 'sidebar');
  $('main-panel').classList.toggle('mobile-hidden', view === 'sidebar' || view === 'preview');
  $('preview-panel').classList.toggle('mobile-hidden', view !== 'preview');

  if (view === 'preview') {
    if (!state.preview.open) setPreviewOpen(true, { syncMobile: false });
  } else if (isMobileViewport() && state.preview.open) {
    setPreviewOpen(false, { syncMobile: false });
  }

  if (view === 'editor') setEditorTab('slides');
  if (view === 'details') setEditorTab('meta');
}

function setEditorTab(tab) {
  state.activeEditorTab = tab;
  document.querySelectorAll('.editor-tabs .tab-pill').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-editor-tab') === tab);
  });
  $('panel-slides').classList.toggle('hidden', tab !== 'slides');
  $('panel-meta').classList.toggle('hidden', tab !== 'meta');
  $('panel-quiz').classList.toggle('hidden', tab !== 'quiz');
  $('panel-practice').classList.toggle('hidden', tab !== 'practice');

  if (state.preview.open && state.lesson) {
    if (tab === 'quiz') {
      jumpPreviewToSlide(state.lesson.slides.length);
    } else if (tab === 'slides') {
      jumpPreviewToSlide(state.activeSlideIndex);
    }
  }
}

function wireEvents() {
  $('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('auth-error').textContent = '';
    try {
      await fetchJson('/api/v1/auth/teacher', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: $('passcode-input').value })
      });
      await initAuthAndLoad();
    } catch (err) {
      $('auth-error').textContent = err.message;
    }
  });

  $('signout-btn').addEventListener('click', async () => {
    await fetch('/api/v1/auth/teacher', { method: 'DELETE' });
    hideBanner();
    await initAuthAndLoad();
  });

  $('toggle-preview-btn').addEventListener('click', () => {
    setPreviewOpen(!state.preview.open);
  });
  $('preview-close-btn').addEventListener('click', () => {
    setPreviewOpen(false);
  });
  $('preview-fit-btn').addEventListener('click', () => setPreviewWidthMode('fit'));
  $('preview-mobile-btn').addEventListener('click', () => setPreviewWidthMode('mobile'));
  $('preview-refresh-btn').addEventListener('click', () => renderLivePreviewNow());
  $('preview-fullscreen-btn').addEventListener('click', () => {
    setPreviewFullscreen(!state.preview.fullscreen);
  });

  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin) return;
    const frame = $('live-preview-frame');
    if (!frame || e.source !== frame.contentWindow) return;
    if (e.data?.type === 'ssg:preview-state') {
      if (Number.isInteger(e.data.slideIndex)) state.preview.slideIndex = e.data.slideIndex;
      if (e.data.viewMode === 'slide' || e.data.viewMode === 'study') state.preview.viewMode = e.data.viewMode;
      if (typeof e.data.smartboardMode === 'boolean') state.preview.smartboardMode = e.data.smartboardMode;
      if (typeof e.data.lightMode === 'boolean') state.preview.lightMode = e.data.lightMode;
      const total = Number(e.data.slidesCount) || ((state.lesson?.slides?.length || 1) + 2);
      updatePreviewStatusLabel(`Slide ${state.preview.slideIndex + 1} of ${total} · synced`);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.preview.fullscreen) {
      setPreviewFullscreen(false);
    }
  });

  $('topic-select').addEventListener('change', (e) => {
    state.activeTopicSlug = e.target.value;
    state.selectedSources.clear();
    $('rag-chunk-list').innerHTML = '';
    populateLessonSelect();
    updateRagTargetHint();
  });

  $('lesson-select').addEventListener('change', (e) => loadSelectedLesson(e.target.value));
  $('show-all-sources').addEventListener('change', renderRagSources);
  $('lab-search-input').addEventListener('input', renderLabsList);
  $('glossary-search').addEventListener('input', renderGlossaryPicker);

  $('tab-rag-btn').onclick = () => {
    $('rag-panel').classList.remove('hidden');
    $('labs-panel').classList.add('hidden');
    $('tab-rag-btn').classList.add('primary');
    $('tab-labs-btn').classList.remove('primary');
  };
  $('tab-labs-btn').onclick = () => {
    $('labs-panel').classList.remove('hidden');
    $('rag-panel').classList.add('hidden');
    $('tab-labs-btn').classList.add('primary');
    $('tab-rag-btn').classList.remove('primary');
  };

  document.querySelectorAll('#mobile-tabs .tab-pill').forEach((b) => {
    b.onclick = () => setMobileView(b.getAttribute('data-mobile-view'));
  });
  document.querySelectorAll('.editor-tabs .tab-pill').forEach((b) => {
    b.onclick = () => setEditorTab(b.getAttribute('data-editor-tab'));
  });

  $('slide-outline-input').addEventListener('input', (e) => {
    state.lesson.slides[state.activeSlideIndex].outline = e.target.value;
    const activeChip = $('slide-strip').querySelector('.slide-chip.active');
    if (activeChip) activeChip.textContent = `${state.activeSlideIndex + 1}. ${e.target.value || 'Slide'}`;
    scheduleLivePreview();
  });
  $('slide-badge-input').addEventListener('input', (e) => {
    state.lesson.slides[state.activeSlideIndex].badge = e.target.value;
    scheduleLivePreview();
  });

  $('slide-up-btn').onclick = () => {
    const i = state.activeSlideIndex;
    if (i > 0) {
      [state.lesson.slides[i - 1], state.lesson.slides[i]] = [state.lesson.slides[i], state.lesson.slides[i - 1]];
      state.activeSlideIndex = i - 1;
      renderSlides();
      scheduleLivePreview({ targetSlideIndex: state.activeSlideIndex });
    }
  };
  $('slide-down-btn').onclick = () => {
    const i = state.activeSlideIndex;
    if (i < state.lesson.slides.length - 1) {
      [state.lesson.slides[i + 1], state.lesson.slides[i]] = [state.lesson.slides[i], state.lesson.slides[i + 1]];
      state.activeSlideIndex = i + 1;
      renderSlides();
      scheduleLivePreview({ targetSlideIndex: state.activeSlideIndex });
    }
  };
  $('slide-del-btn').onclick = () => {
    if (state.lesson.slides.length > 1) {
      state.lesson.slides.splice(state.activeSlideIndex, 1);
      state.activeSlideIndex = Math.max(0, state.activeSlideIndex - 1);
      renderSlides();
      scheduleLivePreview({ targetSlideIndex: state.activeSlideIndex });
    }
  };

  document.querySelectorAll('[data-add-block]').forEach((btn) => {
    btn.onclick = () => {
      const type = btn.getAttribute('data-add-block');
      const slide = state.lesson.slides[state.activeSlideIndex];
      slide.blocks.push(createDefaultBlock(type, state.lesson.topicName));
      renderSlides();
      scheduleLivePreview({ targetSlideIndex: state.activeSlideIndex });
    };
  });

  // Metadata bindings
  $('meta-lesson-number').oninput = (e) => {
    state.lesson.lessonNumber = Number(e.target.value) || 1;
    scheduleLivePreview();
  };
  $('meta-title').oninput = (e) => {
    state.lesson.title = e.target.value;
    scheduleLivePreview();
  };
  $('meta-subtitle').oninput = (e) => {
    state.lesson.subtitle = e.target.value;
    scheduleLivePreview();
  };
  $('meta-year').onchange = (e) => {
    state.lesson.year = e.target.value;
    scheduleLivePreview();
  };
  $('meta-components').oninput = (e) => {
    state.lesson.components = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
    scheduleLivePreview();
  };
  $('meta-aos').oninput = (e) => {
    state.lesson.aos = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
    scheduleLivePreview();
  };
  $('meta-tags').oninput = (e) => {
    state.lesson.tags = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
    scheduleLivePreview();
  };
  $('meta-summary').oninput = (e) => {
    state.lesson.summary = e.target.value;
    scheduleLivePreview();
  };

  $('add-new-term-btn').onclick = () => {
    const term = $('new-term-name').value.trim();
    const shortDefinition = $('new-term-def').value.trim();
    if (!term || !shortDefinition) return;
    state.lesson.newKeyTerms.push({ term, shortDefinition, explanation: shortDefinition });
    $('new-term-name').value = '';
    $('new-term-def').value = '';
    renderNewTermsList();
    scheduleLivePreview();
  };

  document.querySelectorAll('[data-add-check]').forEach((btn) => {
    btn.onclick = () => {
      const type = btn.getAttribute('data-add-check');
      const n = (state.lesson.questions?.length || 0) + 1;
      const id = `${state.lesson.topicSlug}-l${state.lesson.lessonNumber}-q${n}`;
      if (type === 'tf') {
        state.lesson.questions.push({ id, type: 'tf', typeLabel: 'True / False', prompt: 'True or False: ...', answer: 'True', theory: '' });
      } else {
        state.lesson.questions.push({
          id,
          type: 'mcq',
          typeLabel: 'Multiple Choice',
          prompt: 'Question prompt...',
          options: ['Option A', 'Option B', 'Option C'],
          answer: 'Option A',
          theory: ''
        });
      }
      renderCheckQuestions();
      scheduleLivePreview({ targetSlideIndex: state.lesson.slides.length });
    };
  });

  $('add-pq-btn').onclick = () => {
    const n = (state.lesson.practiceQuestions?.length || 0) + 1;
    state.lesson.practiceQuestions.push({
      id: `pq-${state.lesson.topicSlug}-l${state.lesson.lessonNumber}-${Date.now().toString(36)}-${n}`,
      type: 'mcq',
      prompt: 'Practice question prompt...',
      options: ['Option A', 'Option B', 'Option C'],
      answer: 'Option A',
      theory: 'Explanation...'
    });
    renderPracticeQuestions();
    scheduleLivePreview();
  };

  $('preview-chunks-btn').onclick = async () => {
    const query = resolveRagQuery();
    $('rag-chunk-list').innerHTML = '<div style="font-size:0.8rem; color:var(--muted);">Querying RAG...</div>';
    try {
      const data = await fetchJson('/api/v1/studio/rag/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          sources: state.selectedSources.size ? Array.from(state.selectedSources) : undefined,
          per_tier_limit: 4
        })
      });
      const chunks = data.chunks || data.results || [];
      $('rag-chunk-list').innerHTML = chunks.length
        ? chunks
            .map(
              (c, i) => `
            <div class="chunk-item">
              <div style="display:flex; justify-content:space-between;">
                <span class="badge">${c.source || 'Chunk'}</span>
                <button type="button" class="btn small" data-insert-chunk="${i}">+ Card</button>
              </div>
              <div style="font-size:0.78rem; color:var(--muted);">${String(c.text || c.content || '').slice(0, 260)}...</div>
            </div>`
            )
            .join('')
        : '<div style="font-size:0.8rem; color:var(--muted);">No chunks matched. Try a more specific Lesson Focus query or check additional sources.</div>';
      $('rag-chunk-list').querySelectorAll('[data-insert-chunk]').forEach((b) => {
        b.onclick = () => {
          const c = chunks[Number(b.getAttribute('data-insert-chunk'))];
          state.lesson.slides[state.activeSlideIndex].blocks.push({
            type: 'card',
            badge: c.source || 'RAG Note',
            badgeTone: 'cyan',
            title: 'Key Concept',
            body: String(c.text || c.content || ''),
            items: []
          });
          renderSlides();
          scheduleLivePreview({ targetSlideIndex: state.activeSlideIndex });
        };
      });
    } catch (err) {
      $('rag-chunk-list').innerHTML = `<div style="font-size:0.8rem; color:var(--rose);">${err.message}</div>`;
    }
  };

  $('export-source-pack-btn').onclick = async () => {
    const query = resolveRagQuery();
    const sources = state.selectedSources.size ? Array.from(state.selectedSources) : undefined;
    $('export-source-pack-btn').disabled = true;
    showBanner(`Fetching RAG chunks for "${query}" to build Source Pack...`, 'warn');
    try {
      const data = await fetchJson('/api/v1/studio/rag/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, sources, per_tier_limit: 6 })
      });
      const chunks = data.chunks || data.results || [];
      if (chunks.length === 0) {
        showBanner('No RAG chunks matched your selected sources/query. Try broadening your query or checking more sources.', 'warn');
        return;
      }

      const md = formatLessonSourcePack({
        lesson: state.lesson,
        query,
        sources: sources || [],
        chunks
      });

      const filename = `${state.lesson.topicSlug}-lesson-${state.lesson.lessonNumber}-source-pack.md`;
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      showBanner(
        `<span><strong>Source Pack exported!</strong> (<code>${filename}</code> · ${chunks.length} chunks). Drop it into Antigravity and say <em>"Author this lesson using author-lesson"</em>.</span>
         <button type="button" id="copy-source-pack-btn" class="btn small primary">📋 Copy Markdown</button>`,
        'ok'
      );
      const copyBtn = $('copy-source-pack-btn');
      if (copyBtn) {
        copyBtn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(md);
            copyBtn.textContent = '✓ Copied!';
          } catch {
            copyBtn.textContent = 'Copy failed (use downloaded .md)';
          }
        };
      }
    } catch (err) {
      showBanner(`Source Pack export failed: ${err.message}`, 'err');
    } finally {
      $('export-source-pack-btn').disabled = false;
    }
  };

  $('save-draft-btn').onclick = async () => {
    $('save-draft-btn').disabled = true;
    showBanner('Validating and committing draft to GitHub...', 'warn');
    try {
      const res = await fetchJson('/api/v1/studio/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.lesson)
      });
      state.lastDraftPr = res.prNumber;
      $('publish-btn').disabled = false;
      showBanner(
        `<span><strong>Draft saved!</strong> PR #${res.prNumber} on <code>${res.branch}</code> · <a href="${res.prUrl}" target="_blank" style="color:var(--cyan);">View PR</a> · <a href="${res.previewUrl}" target="_blank" style="color:var(--emerald);">Open Draft Preview URL</a></span>`,
        'ok'
      );
    } catch (err) {
      showBanner(`Save failed: ${err.message}`, 'err');
    } finally {
      $('save-draft-btn').disabled = false;
    }
  };

  $('publish-btn').onclick = async () => {
    if (!state.lastDraftPr) return;
    $('publish-btn').disabled = true;
    showBanner(`Merging PR #${state.lastDraftPr} to main...`, 'warn');
    try {
      await fetchJson('/api/v1/studio/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prNumber: state.lastDraftPr })
      });
      showBanner(`<strong>Published!</strong> PR #${state.lastDraftPr} merged to <code>main</code>. Cloudflare Pages is deploying live.`, 'ok');
      state.lastDraftPr = null;
    } catch (err) {
      showBanner(`Publish failed: ${err.message}`, 'err');
      $('publish-btn').disabled = false;
    }
  };
}

wireEvents();
initAuthAndLoad();
