(() => {
  if (typeof window !== 'undefined' && window.HelpUnderstand) return;

  const kernel =
    globalThis.QuestionKernel ||
    (typeof require === 'function' ? require('./question-kernel.js') : null);

  const PRACTICED_STORAGE_KEY = 'ssg_practiced_terms_v1';

  const state = {
    glossary: [],
    questions: null,
    drawerOpen: false,
    mode: 'browse', // 'browse' | 'term' | 'quiz'
    activeTermId: null,
    trayTermIds: [],
    browseFilter: '',
    quizQuestions: [],
    quizAnswers: {},
    quizSubmitted: false,
    matchPickLeft: {},
    practicedTerms: loadPracticedTerms(),
    lessonKey: null,
    lessonTermIds: null
  };

  async function ensureLessonTermIds() {
    if (Array.isArray(state.lessonTermIds)) return state.lessonTermIds;
    const lk = document.body?.dataset?.lessonKey || '';
    state.lessonKey = lk || null;
    if (!lk) {
      state.lessonTermIds = [];
      return state.lessonTermIds;
    }
    try {
      const res = await fetch('/data/topics.json', { cache: 'no-cache' });
      if (!res.ok) {
        state.lessonTermIds = [];
        return state.lessonTermIds;
      }
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
      const match = items.find((it) => it && it.lessonKey === lk);
      state.lessonTermIds = Array.isArray(match?.keyTermIds) ? match.keyTermIds : [];
    } catch {
      state.lessonTermIds = [];
    }
    return state.lessonTermIds;
  }

  function loadPracticedTerms() {
    try {
      const raw = localStorage.getItem(PRACTICED_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function savePracticedTerms() {
    try {
      localStorage.setItem(PRACTICED_STORAGE_KEY, JSON.stringify(state.practicedTerms));
    } catch {
      // Ignore storage quota errors
    }
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function ensureGlossary() {
    if (state.glossary.length > 0) return state.glossary;
    try {
      const res = await fetch('/data/glossary.json', { cache: 'no-cache' });
      if (res.ok) state.glossary = await res.json();
    } catch {
      state.glossary = [];
    }
    return state.glossary;
  }

  async function ensureQuestions() {
    if (Array.isArray(state.questions)) return state.questions;
    try {
      const res = await fetch('/data/practice-questions.json', { cache: 'no-cache' });
      if (res.ok) state.questions = await res.json();
      else state.questions = [];
    } catch {
      state.questions = [];
    }
    return state.questions;
  }

  function assemblePracticeQuiz(allQuestions, termIds) {
    const idSet = new Set(termIds);
    const matching = (allQuestions || []).filter(
      (q) => Array.isArray(q.termIds) && q.termIds.some((t) => idSet.has(t))
    );
    const cap = termIds.length <= 1 ? 5 : 10;

    if (termIds.length <= 1) {
      return matching
        .map((q) => ({ q, r: Math.random() }))
        .sort((a, b) => a.r - b.r)
        .slice(0, cap)
        .map((x) => x.q);
    }

    // Prioritize multi-term overlap first, then balance across selected terms
    const withOverlap = matching.map((q) => ({
      q,
      overlap: q.termIds.filter((t) => idSet.has(t)).length,
      r: Math.random()
    }));
    const multiOverlap = withOverlap.filter((x) => x.overlap > 1).sort((a, b) => (b.overlap - a.overlap) || (a.r - b.r));
    const singleOverlap = withOverlap.filter((x) => x.overlap === 1).sort((a, b) => a.r - b.r);

    const picked = [];
    const pickedIds = new Set();
    for (const item of multiOverlap) {
      if (picked.length >= cap) break;
      picked.push(item.q);
      pickedIds.add(item.q.id);
    }

    // Round-robin across selected terms for remaining slots
    const buckets = termIds.map((tid) =>
      singleOverlap.filter((x) => !pickedIds.has(x.q.id) && x.q.termIds.includes(tid))
    );
    let progressed = true;
    while (picked.length < cap && progressed) {
      progressed = false;
      for (const bucket of buckets) {
        if (picked.length >= cap) break;
        while (bucket.length > 0) {
          const next = bucket.shift();
          if (!pickedIds.has(next.q.id)) {
            picked.push(next.q);
            pickedIds.add(next.q.id);
            progressed = true;
            break;
          }
        }
      }
    }
    return picked;
  }

  function isQuestionCorrect(q, val) {
    return kernel ? kernel.checkCorrect(q, val) : false;
  }

  function scanRoot(rootEl) {
    if (!rootEl || state.glossary.length === 0) return;

    const patterns = [];
    for (const item of state.glossary) {
      const names = [item.term, ...(item.aliases || [])];
      for (const n of names) {
        if (n && n.trim().length >= 2) {
          patterns.push({ termId: item.id, text: n.trim() });
        }
      }
    }
    if (patterns.length === 0) return;
    patterns.sort((a, b) => b.text.length - a.text.length);

    const escaped = patterns.map((p) => p.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
    const lookup = new Map(patterns.map((p) => [p.text.toLowerCase(), p.termId]));

    // Group sections/slides so each term is highlighted at most once per slide/section
    const slides = rootEl.querySelectorAll('.slide, section[data-slide], [data-hu-section]');
    const targets = slides.length > 0 ? Array.from(slides) : [rootEl];

    for (const section of targets) {
      if (section.closest('[data-no-glossary="true"], [data-active-assessment="true"]')) continue;
      const seen = new Set();

      const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const p = node.parentElement;
          if (!p) return NodeFilter.FILTER_REJECT;
          if (
            p.closest(
              'script, style, button, a, input, select, textarea, code, pre, svg, .hu-drawer, .hu-fab, .ssg-auth-banner, .ssg-auth-modal-bg, .hu-glossary-term, .topbar, .deck-bottom-bar, .shell-drawer, .lesson-check, .assessment-root, [data-no-glossary="true"], [data-active-assessment="true"], #quizView, #teacherModal'
            )
          ) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);

      for (const textNode of nodes) {
        const text = textNode.nodeValue;
        regex.lastIndex = 0;
        let match;
        let lastIdx = 0;
        const frag = document.createDocumentFragment();
        let replaced = false;

        while ((match = regex.exec(text)) !== null) {
          const matchedText = match[0];
          const termId = lookup.get(matchedText.toLowerCase());
          if (!termId || seen.has(termId)) continue;

          seen.add(termId);
          replaced = true;
          if (match.index > lastIdx) {
            frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
          }
          const span = document.createElement('span');
          span.className = 'hu-glossary-term';
          span.dataset.huTermId = termId;
          span.tabIndex = 0;
          span.setAttribute('role', 'button');
          span.textContent = matchedText;
          span.title = 'Click for Help me understand';
          frag.appendChild(span);
          lastIdx = match.index + matchedText.length;
        }

        if (replaced) {
          if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
          textNode.parentNode.replaceChild(frag, textNode);
        }
      }
    }
  }

  function mountUi() {
    if (document.getElementById('huDrawer')) return;

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'huFab';
    fab.className = 'hu-fab';
    fab.innerHTML = `💡 Help me understand <span class="hu-fab-badge" id="huFabBadge">0</span>`;
    document.body.appendChild(fab);

    const drawer = document.createElement('aside');
    drawer.id = 'huDrawer';
    drawer.className = 'hu-drawer';
    drawer.setAttribute('aria-hidden', 'true');
    drawer.innerHTML = `
      <div class="hu-drawer-head">
        <strong id="huDrawerTitle">💡 Help me understand</strong>
        <div style="display:flex; gap:8px;">
          <button class="hu-btn small" id="huBrowseBtn" type="button">All Terms</button>
          <button class="hu-btn small" id="huCloseBtn" type="button">✕ Close</button>
        </div>
      </div>
      <div class="hu-drawer-body" id="huDrawerBody"></div>
      <div class="hu-tray-bar">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <span style="font-size:0.8rem; color:#94a3b8;">Practice Tray (<span id="huTrayCount">0</span> selected)</span>
          <button class="hu-btn small emerald" id="huStartTrayBtn" type="button" disabled>Start Practice Quiz</button>
        </div>
        <div class="hu-tray-chips" id="huTrayChips"></div>
      </div>
    `;
    document.body.appendChild(drawer);

    fab.onclick = () => {
      state.drawerOpen = !state.drawerOpen;
      if (state.drawerOpen) {
        window.LessonShell?.closeDrawer?.();
        if (!state.activeTermId) state.mode = 'browse';
      }
      renderDrawer();
    };
    document.getElementById('huCloseBtn').onclick = () => {
      state.drawerOpen = false;
      renderDrawer();
    };
    document.getElementById('huBrowseBtn').onclick = () => {
      state.mode = 'browse';
      renderDrawer();
    };
    document.getElementById('huStartTrayBtn').onclick = () => startQuizForTerms(state.trayTermIds);
  }

  async function startQuizForTerms(termIds) {
    window.LessonShell?.closeDrawer?.();
    const allQuestions = await ensureQuestions();
    state.quizQuestions = assemblePracticeQuiz(allQuestions, termIds);
    state.quizAnswers = {};
    state.matchPickLeft = {};
    state.quizSubmitted = false;
    state.mode = 'quiz';
    state.drawerOpen = true;
    renderDrawer();
  }

  function renderTray() {
    const count = state.trayTermIds.length;
    const badge = document.getElementById('huFabBadge');
    const countEl = document.getElementById('huTrayCount');
    const startBtn = document.getElementById('huStartTrayBtn');
    const chipsEl = document.getElementById('huTrayChips');
    if (!badge) return;

    badge.textContent = String(count);
    countEl.textContent = String(count);
    startBtn.disabled = count === 0;
    startBtn.textContent = count > 0 ? `Start Multi-Term Quiz (${count})` : 'Start Practice Quiz';

    chipsEl.innerHTML = '';
    for (const id of state.trayTermIds) {
      const term = state.glossary.find((t) => t.id === id);
      if (!term) continue;
      const chip = document.createElement('span');
      chip.className = 'hu-chip';
      chip.innerHTML = `${escHtml(term.term)} <button type="button" data-hu-remove-tray="${escHtml(id)}" title="Remove">×</button>`;
      chipsEl.appendChild(chip);
    }
  }

  function renderDrawer() {
    const drawer = document.getElementById('huDrawer');
    const titleEl = document.getElementById('huDrawerTitle');
    const body = document.getElementById('huDrawerBody');
    if (!drawer || !body) return;

    drawer.classList.toggle('open', state.drawerOpen);
    drawer.setAttribute('aria-hidden', String(!state.drawerOpen));

    if (state.mode === 'term' && state.activeTermId) {
      const t = state.glossary.find((x) => x.id === state.activeTermId);
      if (!t) {
        state.mode = 'browse';
        renderDrawer();
        return;
      }
      titleEl.textContent = '📖 Key Term';
      const inTray = state.trayTermIds.includes(t.id);
      const practiced = Boolean(state.practicedTerms[t.id]);

      body.innerHTML = `
        <div>
          <h2 style="margin:0 0 4px; font-size:1.2rem;">${escHtml(t.term)} ${practiced ? '<span class="hu-badge">Practiced ✓</span>' : ''}</h2>
          ${t.aliases?.length ? `<div style="font-size:0.78rem; color:#94a3b8;">Also known as: ${escHtml(t.aliases.join(', '))}</div>` : ''}
        </div>
        <div class="hu-card">
          <div style="font-size:0.75rem; color:#38bdf8; font-weight:700; text-transform:uppercase;">In one line</div>
          <div>${escHtml(t.shortDefinition)}</div>
        </div>
        <div>
          <div style="font-size:0.75rem; color:#94a3b8; font-weight:700; text-transform:uppercase; margin-bottom:4px;">Plain-English Explanation</div>
          <div>${escHtml(t.explanation)}</div>
        </div>
        ${t.vitalMapping ? `
          <div class="hu-vital-box">
            <strong>🎛️ In Vital: ${escHtml(t.vitalMapping.control)}</strong>
            <div style="margin-top:4px; color:#cbd5e1;">${escHtml(t.vitalMapping.tip)}</div>
          </div>
        ` : ''}
        ${t.examTip ? `
          <div class="hu-exam-box">
            <strong>🎯 9MT0 Exam Tip</strong>
            <div class="hu-exam-tip-body">${escHtml(t.examTip)}</div>
          </div>
        ` : ''}
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="hu-btn primary" type="button" data-hu-practice-single="${escHtml(t.id)}">⚡ Practice this term</button>
          <button class="hu-btn ${inTray ? 'emerald' : ''}" type="button" data-hu-toggle-tray="${escHtml(t.id)}">
            ${inTray ? '✓ In Practice Tray' : '+ Add to Practice Tray'}
          </button>
        </div>
        ${t.lessons?.length ? `
          <div style="font-size:0.82rem; color:#94a3b8;">
            <strong>Appears in:</strong> ${t.lessons.map((l) => escHtml(l.label)).join(' · ')}
          </div>
        ` : ''}
        ${t.relatedTermIds?.length ? `
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; font-size:0.82rem; color:#94a3b8;">
            <span>Related:</span>
            ${t.relatedTermIds.map((rid) => {
              const rt = state.glossary.find((x) => x.id === rid);
              return rt ? `<button class="hu-btn small" type="button" data-hu-open-term="${escHtml(rt.id)}">${escHtml(rt.term)}</button>` : '';
            }).join('')}
          </div>
        ` : ''}
      `;
    } else if (state.mode === 'quiz') {
      titleEl.textContent = `📝 Practice Quiz (${state.quizQuestions.length})`;
      if (state.quizQuestions.length === 0) {
        body.innerHTML = `<div class="hu-card">No practice questions are tagged for the selected term(s) yet.</div>`;
      } else {
        let html = '';
        state.quizQuestions.forEach((q, idx) => {
          html += `<div class="hu-card">`;
          html += `<div style="display:flex; justify-content:space-between; align-items:center;"><span class="hu-badge">${escHtml(q.typeLabel || q.type)}</span><span style="font-size:0.78rem; color:#94a3b8;">Q${idx + 1}</span></div>`;
          html += `<div><strong>${escHtml(q.prompt)}</strong></div>`;
          if (q.hint) html += `<div style="font-size:0.78rem; color:#94a3b8;">${escHtml(q.hint)}</div>`;

          if (kernel) {
            html += kernel.renderPracticeQuestionBodyHtml(q, state.quizAnswers[q.id], {
              submitted: state.quizSubmitted,
              activeMatchLeft: state.matchPickLeft[q.id] || null
            });
          }

          if (state.quizSubmitted) {
            const ok = isQuestionCorrect(q, state.quizAnswers[q.id]);
            html += `<div class="hu-feedback ${ok ? 'ok' : 'bad'}"><strong>${ok ? '✓ Correct!' : '✕ Not quite.'}</strong> ${escHtml(q.theory || '')}</div>`;
          }
          html += `</div>`;
        });

        if (!state.quizSubmitted) {
          html += `<button class="hu-btn emerald" type="button" id="huSubmitQuizBtn">Check My Answers ✓</button>`;
        } else {
          const score = state.quizQuestions.filter((q) => isQuestionCorrect(q, state.quizAnswers[q.id])).length;
          html += `<div class="hu-card"><strong>Practice Score: ${score} / ${state.quizQuestions.length}</strong><div style="font-size:0.8rem; color:#94a3b8;">Practice quizzes are ungraded and kept separate from official lesson scores.</div><button class="hu-btn" type="button" id="huRetryQuizBtn">↻ Try Another Shuffle</button></div>`;
        }
        body.innerHTML = html;
      }
    } else {
      titleEl.textContent = '📚 Glossary Key Terms';
      const q = state.browseFilter.trim().toLowerCase();
      const filtered = state.glossary.filter((t) => {
        if (!q) return true;
        return [t.term, t.shortDefinition, ...(t.aliases || [])].join(' ').toLowerCase().includes(q);
      });
      const lessonIdSet = new Set(Array.isArray(state.lessonTermIds) ? state.lessonTermIds : []);
      const inLesson = lessonIdSet.size > 0 ? filtered.filter((t) => lessonIdSet.has(t.id)) : [];
      const restTerms = lessonIdSet.size > 0 ? filtered.filter((t) => !lessonIdSet.has(t.id)) : filtered;

      const renderTermCard = (t) => {
        const inTray = state.trayTermIds.includes(t.id);
        return `
          <div class="hu-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <strong>${escHtml(t.term)}</strong>
              <div style="display:flex; gap:6px;">
                <button class="hu-btn small ${inTray ? 'emerald' : ''}" type="button" data-hu-toggle-tray="${escHtml(t.id)}">${inTray ? '✓' : '+ Tray'}</button>
                <button class="hu-btn small" type="button" data-hu-open-term="${escHtml(t.id)}">Open</button>
              </div>
            </div>
            <div class="hu-card-sub" style="font-size:0.84rem; color:#94a3b8;">${escHtml(t.shortDefinition)}</div>
          </div>
        `;
      };

      const lessonShortcutHtml = lessonIdSet.size > 0
        ? `<button class="hu-btn primary" type="button" data-hu-practice-lesson-terms="true">⚡ Practice This Lesson's Terms (${lessonIdSet.size})</button>`
        : '';

      const inLessonHtml = inLesson.length > 0
        ? `<div class="hu-section-label">In This Lesson (${inLesson.length})</div>${inLesson.map(renderTermCard).join('')}`
        : '';

      const restLabel = inLesson.length > 0
        ? `<div class="hu-section-label">Other Key Terms (${restTerms.length})</div>`
        : '';

      body.innerHTML = `
        ${lessonShortcutHtml}
        <input class="hu-search" id="huBrowseInput" type="search" placeholder="Filter key terms..." value="${escHtml(state.browseFilter)}" />
        ${inLessonHtml}
        ${restLabel}
        ${restTerms.map(renderTermCard).join('')}
      `;
      const input = document.getElementById('huBrowseInput');
      if (input) {
        if (state.drawerOpen && state.refocusBrowseInput) {
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        }
        state.refocusBrowseInput = false;
        input.oninput = (e) => {
          state.browseFilter = e.target.value;
          state.refocusBrowseInput = true;
          renderDrawer();
        };
      }
    }

    renderTray();
    window.dispatchEvent(new CustomEvent('hu:drawer-changed', { detail: { open: state.drawerOpen } }));
  }

  // Global delegated click & keyboard handlers (browser-only)
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const termSpan = e.target.closest?.('.hu-glossary-term[data-hu-term-id]');
    if (!termSpan) return;
    e.preventDefault();
    window.LessonShell?.closeDrawer?.();
    state.activeTermId = termSpan.dataset.huTermId;
    state.mode = 'term';
    state.drawerOpen = true;
    renderDrawer();
  });

  document.addEventListener('click', (e) => {
    const termEl = e.target.closest('[data-hu-term-id], [data-hu-open-term]');
    if (termEl) {
      window.LessonShell?.closeDrawer?.();
      state.activeTermId = termEl.dataset.huTermId || termEl.dataset.huOpenTerm;
      state.mode = 'term';
      state.drawerOpen = true;
      renderDrawer();
      return;
    }
    const practiceLessonBtn = e.target.closest('[data-hu-practice-lesson-terms]');
    if (practiceLessonBtn) {
      if (Array.isArray(state.lessonTermIds) && state.lessonTermIds.length > 0) {
        startQuizForTerms(state.lessonTermIds);
      }
      return;
    }
    const toggleTray = e.target.closest('[data-hu-toggle-tray]');
    if (toggleTray) {
      const id = toggleTray.dataset.huToggleTray;
      if (state.trayTermIds.includes(id)) state.trayTermIds = state.trayTermIds.filter((x) => x !== id);
      else state.trayTermIds.push(id);
      renderDrawer();
      return;
    }
    const rmTray = e.target.closest('[data-hu-remove-tray]');
    if (rmTray) {
      const id = rmTray.dataset.huRemoveTray;
      state.trayTermIds = state.trayTermIds.filter((x) => x !== id);
      renderDrawer();
      return;
    }
    const practiceSingle = e.target.closest('[data-hu-practice-single]');
    if (practiceSingle) {
      startQuizForTerms([practiceSingle.dataset.huPracticeSingle]);
      return;
    }
    const findQ = (qid) => state.quizQuestions.find((x) => x.id === qid) || { id: qid };
    const ansSingle = e.target.closest('[data-hu-ans-single]');
    if (ansSingle && !state.quizSubmitted) {
      const qid = ansSingle.dataset.huAnsSingle;
      state.quizAnswers[qid] = kernel.applyAnswerMutation(findQ(qid), state.quizAnswers[qid], {
        kind: 'single',
        value: decodeURIComponent(ansSingle.dataset.huVal)
      });
      renderDrawer();
      return;
    }
    const ansMulti = e.target.closest('[data-hu-ans-multi]');
    if (ansMulti && !state.quizSubmitted) {
      const qid = ansMulti.dataset.huAnsMulti;
      state.quizAnswers[qid] = kernel.applyAnswerMutation(findQ(qid), state.quizAnswers[qid], {
        kind: 'multi',
        value: decodeURIComponent(ansMulti.dataset.huVal)
      });
      renderDrawer();
      return;
    }
    const orderAdd = e.target.closest('[data-hu-order-add]');
    if (orderAdd && !state.quizSubmitted) {
      const qid = orderAdd.dataset.huOrderAdd;
      state.quizAnswers[qid] = kernel.applyAnswerMutation(findQ(qid), state.quizAnswers[qid], {
        kind: 'order-add',
        value: decodeURIComponent(orderAdd.dataset.huVal)
      });
      renderDrawer();
      return;
    }
    const orderRm = e.target.closest('[data-hu-order-rm]');
    if (orderRm && !state.quizSubmitted) {
      const qid = orderRm.dataset.huOrderRm;
      state.quizAnswers[qid] = kernel.applyAnswerMutation(findQ(qid), state.quizAnswers[qid], {
        kind: 'order-remove',
        value: decodeURIComponent(orderRm.dataset.huVal)
      });
      renderDrawer();
      return;
    }
    const matchLeft = e.target.closest('[data-hu-match-left]');
    if (matchLeft && !state.quizSubmitted) {
      const qid = matchLeft.dataset.huMatchLeft;
      state.matchPickLeft[qid] = decodeURIComponent(matchLeft.dataset.huVal);
      renderDrawer();
      return;
    }
    const matchRight = e.target.closest('[data-hu-match-right]');
    if (matchRight && !state.quizSubmitted) {
      const qid = matchRight.dataset.huMatchRight;
      const leftVal = state.matchPickLeft[qid];
      if (leftVal) {
        state.quizAnswers[qid] = kernel.applyAnswerMutation(findQ(qid), state.quizAnswers[qid], {
          kind: 'match-pair',
          left: leftVal,
          right: decodeURIComponent(matchRight.dataset.huVal)
        });
        state.matchPickLeft[qid] = null;
        renderDrawer();
      }
      return;
    }
    if (e.target.id === 'huSubmitQuizBtn') {
      state.quizSubmitted = true;
      for (const q of state.quizQuestions) {
        for (const tid of q.termIds || []) {
          state.practicedTerms[tid] = true;
        }
      }
      savePracticedTerms();
      renderDrawer();
      return;
    }
    if (e.target.id === 'huRetryQuizBtn') {
      const ids = state.trayTermIds.length ? state.trayTermIds : (state.activeTermId ? [state.activeTermId] : []);
      startQuizForTerms(ids);
    }
  });

  document.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-hu-ans-fill]');
    if (sel && !state.quizSubmitted) {
      const qid = sel.dataset.huAnsFill;
      const q = state.quizQuestions.find((x) => x.id === qid) || { id: qid };
      state.quizAnswers[qid] = kernel.applyAnswerMutation(q, state.quizAnswers[qid], {
        kind: 'fill',
        key: sel.dataset.huKey,
        value: sel.value
      });
    }
  });

  // Capture phase so slide navigation arrow keys don't flip slides behind the drawer
  window.addEventListener('keydown', (e) => {
    if (!state.drawerOpen) return;
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      state.drawerOpen = false;
      renderDrawer();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'PageUp' || e.key === 'PageDown') {
      e.stopImmediatePropagation();
    }
  }, true);
  }

  async function init() {
    mountUi();
    await Promise.all([ensureGlossary(), ensureLessonTermIds()]);
    scanRoot(document.body);
    renderDrawer();
  }

  const publicApi = {
    openDrawer() {
      window.LessonShell?.closeDrawer?.();
      if (!state.activeTermId) state.mode = 'browse';
      state.drawerOpen = true;
      renderDrawer();
    },
    closeDrawer() {
      if (!state.drawerOpen) return;
      state.drawerOpen = false;
      renderDrawer();
    },
    isOpen() {
      return state.drawerOpen;
    },
    openTerm(termId) {
      window.LessonShell?.closeDrawer?.();
      state.activeTermId = termId;
      state.mode = 'term';
      state.drawerOpen = true;
      renderDrawer();
    },
    startQuiz(termIds) {
      return startQuizForTerms(termIds);
    },
    rescan(root = document.body) {
      scanRoot(root);
    },
    assemblePracticeQuiz,
    isQuestionCorrect
  };

  if (typeof window !== 'undefined') {
    window.HelpUnderstand = publicApi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { assemblePracticeQuiz, isQuestionCorrect };
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})();
