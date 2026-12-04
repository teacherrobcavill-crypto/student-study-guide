(() => {
  const DEFAULT_PASS_PERCENT = 60;

  function escHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function isAnswered(q, val) {
    if (!q) return false;
    if (q.type === 'mcq' || q.type === 'tf') return typeof val === 'string' && val.length > 0;
    if (q.type === 'multi') return Array.isArray(val) && val.length > 0;
    if (q.type === 'order') return Array.isArray(val) && Array.isArray(q.items) && val.length === q.items.length;
    if (q.type === 'match') return Boolean(val && Array.isArray(q.left) && Object.keys(val).length === q.left.length);
    if (q.type === 'fill') {
      const keys = Object.keys(q.answer || {});
      return Boolean(val && keys.length > 0 && keys.every((k) => typeof val[k] === 'string' && val[k].length > 0));
    }
    return false;
  }

  function checkCorrect(q, val) {
    if (!isAnswered(q, val)) return false;
    if (q.type === 'mcq' || q.type === 'tf') return val === q.answer;
    if (q.type === 'multi') {
      const a = [...val].sort();
      const b = [...(q.answer || [])].sort();
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    if (q.type === 'order') {
      return Array.isArray(q.answer) && val.length === q.answer.length && val.every((v, i) => v === q.answer[i]);
    }
    if (q.type === 'match') {
      return (q.left || []).every((k) => val[k] === (q.answer || {})[k]);
    }
    if (q.type === 'fill') {
      return Object.keys(q.answer || {}).every((k) => val[k] === q.answer[k]);
    }
    return false;
  }

  function formatAnswer(q, val) {
    if (!val || (Array.isArray(val) && !val.length)) return '(Not answered)';
    if (q.type === 'mcq' || q.type === 'tf') return String(val);
    if (q.type === 'multi') return val.join(' • ');
    if (q.type === 'order') return val.join(' → ');
    if (q.type === 'match') {
      return (q.left || []).map((k) => `${k}: ${val[k] || '—'}`).join(' | ');
    }
    if (q.type === 'fill') {
      return Object.keys(q.answer || {}).map((k, idx) => `(${idx + 1}) ${val[k] || '—'}`).join(', ');
    }
    return String(val);
  }

  function gradeQuestions(questions, responses, sections = null) {
    const list = Array.isArray(questions) ? questions : [];
    const respMap = responses || {};
    let score = 0;
    const answersDetail = {};

    const sectionOrder = [];
    const sectionMap = new Map();
    if (Array.isArray(sections)) {
      for (const s of sections) {
        const key = String(s.key);
        const entry = { key, title: s.title || s.label || key, score: 0, total: 0, pct: 0 };
        sectionMap.set(key, entry);
        sectionOrder.push(entry);
      }
    }

    for (const q of list) {
      const correct = checkCorrect(q, respMap[q.id]);
      if (correct) score += 1;

      const secKey = q.section !== undefined && q.section !== null
        ? String(q.section)
        : (q.lesson !== undefined && q.lesson !== null ? String(q.lesson) : null);

      if (secKey !== null) {
        if (!sectionMap.has(secKey)) {
          const entry = {
            key: secKey,
            title: q.sectionLabel || q.lessonLabel || secKey,
            score: 0,
            total: 0,
            pct: 0
          };
          sectionMap.set(secKey, entry);
          sectionOrder.push(entry);
        }
        const st = sectionMap.get(secKey);
        st.total += 1;
        if (correct) st.score += 1;
      }

      answersDetail[q.id] = {
        chosen: formatAnswer(q, respMap[q.id]),
        expected: formatAnswer(q, q.answer),
        correct,
        ...(secKey !== null ? { section: secKey } : {})
      };
    }

    for (const st of sectionOrder) {
      st.pct = st.total > 0 ? Math.round((st.score / st.total) * 100) : 0;
    }

    const total = list.length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;

    return {
      score,
      total,
      pct,
      answersDetail,
      sectionStats: sectionOrder
    };
  }

  function saveLocalQuizResponse(lessonKey, record) {
    try {
      const storageKey = `ssg_quiz_responses_${lessonKey || 'default'}`;
      const existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
      existing.unshift(record);
      localStorage.setItem(storageKey, JSON.stringify(existing.slice(0, 50)));
    } catch {
      // Ignore storage quota errors
    }
  }

  async function submitQuizResponse({
    lessonKey,
    studentName,
    score,
    total,
    answers,
    presetName = null,
    presetData = null
  }) {
    const key = String(lessonKey || '').trim() || 'synthesis:lesson-1';
    const createdAt = new Date().toISOString();
    const record = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      lesson: key,
      lessonKey: key,
      studentName: String(studentName || '').trim(),
      score,
      total,
      answers,
      presetName,
      hasPreset: Boolean(presetData),
      createdAt
    };

    saveLocalQuizResponse(key, record);

    try {
      const res = await fetch('/api/v1/slides-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          lesson: key,
          lessonKey: key,
          studentName: record.studentName,
          score,
          total,
          answers,
          presetName,
          presetData
        })
      });
      if (res.status === 401) {
        return { status: 'auth_required', record };
      }
      if (!res.ok) {
        return { status: 'offline', httpStatus: res.status, record };
      }
      const data = await res.json();
      return { status: 'saved', data, record };
    } catch {
      return { status: 'offline', record };
    }
  }

  function renderQuestionBody(q, currentVal, activeMatchLeft, locked = false) {
    if (q.type === 'mcq') {
      const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
      return `<div class="options-list">
        ${(q.options || []).map((opt, idx) => {
          const sel = currentVal === opt ? 'selected' : '';
          let statusCls = '';
          if (locked) {
            if (opt === q.answer) statusCls = ' is-correct';
            else if (currentVal === opt) statusCls = ' is-wrong';
          }
          return `<button type="button" class="opt-btn ${sel}${statusCls}" data-opt-idx="${idx}" ${locked ? 'disabled' : ''}>
            <span class="opt-marker">${letters[idx] || idx + 1}</span>
            <span>${escHtml(opt)}</span>
          </button>`;
        }).join('')}
      </div>`;
    }

    if (q.type === 'tf') {
      return `<div class="options-list two-col">
        ${['True', 'False'].map((opt) => {
          const sel = currentVal === opt ? 'selected' : '';
          let statusCls = '';
          if (locked) {
            if (opt === q.answer) statusCls = ' is-correct';
            else if (currentVal === opt) statusCls = ' is-wrong';
          }
          return `<button type="button" class="opt-btn ${sel}${statusCls}" data-tf="${opt}" style="justify-content:center; padding:16px;" ${locked ? 'disabled' : ''}>
            <span class="opt-marker">${opt[0]}</span>
            <span>${opt}</span>
          </button>`;
        }).join('')}
      </div>`;
    }

    if (q.type === 'multi') {
      const chosen = Array.isArray(currentVal) ? currentVal : [];
      return `<div class="options-list">
        ${(q.options || []).map((opt, idx) => {
          const sel = chosen.includes(opt) ? 'selected' : '';
          let statusCls = '';
          if (locked) {
            if ((q.answer || []).includes(opt)) statusCls = ' is-correct';
            else if (sel) statusCls = ' is-wrong';
          }
          return `<button type="button" class="opt-btn ${sel}${statusCls}" data-multi-idx="${idx}" ${locked ? 'disabled' : ''}>
            <span class="opt-marker">${sel ? '&#10003;' : ''}</span>
            <span>${escHtml(opt)}</span>
          </button>`;
        }).join('')}
      </div>`;
    }

    if (q.type === 'fill') {
      const chosen = currentVal && typeof currentVal === 'object' ? currentVal : {};
      const sentenceHtml = (q.parts || []).map((part) => {
        if (typeof part === 'string') return escHtml(part);
        const cur = chosen[part.key] || '';
        const opts = [`<option value="">-- select --</option>`]
          .concat((part.options || []).map((o) => `<option value="${escHtml(o)}" ${cur === o ? 'selected' : ''}>${escHtml(o)}</option>`))
          .join('');
        return `<select class="fill-select" data-blank="${escHtml(part.key)}" ${locked ? 'disabled' : ''}>${opts}</select>`;
      }).join('');
      return `<div class="fill-sentence">${sentenceHtml}</div>`;
    }

    if (q.type === 'order') {
      const placed = Array.isArray(currentVal) ? currentVal : [];
      const remaining = (q.items || []).filter((item) => !placed.includes(item));
      const slotsHtml = placed.length
        ? placed.map((item, idx) =>
            `<button type="button" class="order-chip placed" data-remove-order="${idx}" ${locked ? 'disabled' : ''}>${idx + 1}. ${escHtml(item)} &times;</button>` +
            (idx < placed.length - 1 ? '<span class="order-arrow">&rarr;</span>' : '')
          ).join('')
        : `<span style="color:var(--muted); font-size:0.9rem;">Click stages below in order to build the sequence...</span>`;
      const poolHtml = remaining.map((item, idx) =>
        `<button type="button" class="order-chip" data-add-order="${idx}" data-order-val="${escHtml(item)}" ${locked ? 'disabled' : ''}>${escHtml(item)}</button>`
      ).join('');
      return `
        <div class="order-zone">
          <div class="order-slots">${slotsHtml}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <span style="font-size:0.82rem; font-weight:700; color:var(--muted); text-transform:uppercase; letter-spacing:0.06em;">Available Stages</span>
            <button type="button" class="btn small" data-reset-order ${locked ? 'disabled' : ''}>&#8635; Reset Order</button>
          </div>
          <div class="order-pool">${poolHtml || '<span style="color:var(--emerald); font-size:0.88rem; font-weight:700;">All stages placed!</span>'}</div>
        </div>`;
    }

    if (q.type === 'match') {
      const pairs = currentVal && typeof currentVal === 'object' ? currentVal : {};
      const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
      const leftHtml = (q.left || []).map((term, idx) => {
        const paired = Boolean(pairs[term]);
        const isActive = activeMatchLeft === term ? 'active-pick' : '';
        return `<button type="button" class="match-item ${isActive}" data-match-left="${idx}" ${locked ? 'disabled' : ''}>
          <span>${escHtml(term)}</span>
          ${paired ? `<span class="pair-tag pair-${idx % 4}">${letters[idx] || idx + 1}</span>` : `<span style="color:var(--muted); font-size:0.78rem;">Pick</span>`}
        </button>`;
      }).join('');

      const rightHtml = (q.right || []).map((def, rIdx) => {
        const matchedLeftIdx = (q.left || []).findIndex((k) => pairs[k] === def);
        return `<button type="button" class="match-item" data-match-right="${rIdx}" ${locked ? 'disabled' : ''}>
          <span>${escHtml(def)}</span>
          ${matchedLeftIdx >= 0 ? `<span class="pair-tag pair-${matchedLeftIdx % 4}">${letters[matchedLeftIdx] || matchedLeftIdx + 1}</span>` : ''}
        </button>`;
      }).join('');

      return `
        <div style="display:flex; justify-content:flex-end; margin-bottom:10px;">
          <button type="button" class="btn small" data-reset-match ${locked ? 'disabled' : ''}>&#8635; Reset Matches</button>
        </div>
        <div class="match-grid">
          <div class="match-col">
            <div class="match-col-title">1. Select Item</div>
            ${leftHtml}
          </div>
          <div class="match-col">
            <div class="match-col-title">2. Select Matching Description</div>
            ${rightHtml}
          </div>
        </div>`;
    }

    return '';
  }

  function bindQuestionBodyEvents(containerEl, q, responses, matchPickState, onRerender, onPartialUpdate) {
    if (q.type === 'mcq') {
      containerEl.querySelectorAll('[data-opt-idx]').forEach((btn) => {
        btn.onclick = () => {
          responses[q.id] = q.options[Number(btn.dataset.optIdx)];
          onRerender();
        };
      });
    } else if (q.type === 'tf') {
      containerEl.querySelectorAll('[data-tf]').forEach((btn) => {
        btn.onclick = () => {
          responses[q.id] = btn.dataset.tf;
          onRerender();
        };
      });
    } else if (q.type === 'multi') {
      containerEl.querySelectorAll('[data-multi-idx]').forEach((btn) => {
        btn.onclick = () => {
          const opt = q.options[Number(btn.dataset.multiIdx)];
          const cur = Array.isArray(responses[q.id]) ? [...responses[q.id]] : [];
          const i = cur.indexOf(opt);
          if (i >= 0) cur.splice(i, 1);
          else cur.push(opt);
          responses[q.id] = cur;
          onRerender();
        };
      });
    } else if (q.type === 'fill') {
      containerEl.querySelectorAll('[data-blank]').forEach((sel) => {
        sel.onchange = () => {
          responses[q.id] = { ...(responses[q.id] || {}), [sel.dataset.blank]: sel.value };
          onPartialUpdate();
        };
      });
    } else if (q.type === 'order') {
      containerEl.querySelectorAll('[data-add-order]').forEach((btn) => {
        btn.onclick = () => {
          const cur = Array.isArray(responses[q.id]) ? [...responses[q.id]] : [];
          cur.push(btn.dataset.orderVal);
          responses[q.id] = cur;
          onRerender();
        };
      });
      containerEl.querySelectorAll('[data-remove-order]').forEach((btn) => {
        btn.onclick = () => {
          const cur = Array.isArray(responses[q.id]) ? [...responses[q.id]] : [];
          cur.splice(Number(btn.dataset.removeOrder), 1);
          responses[q.id] = cur;
          onRerender();
        };
      });
      const rst = containerEl.querySelector('[data-reset-order]');
      if (rst) {
        rst.onclick = () => {
          responses[q.id] = [];
          onRerender();
        };
      }
    } else if (q.type === 'match') {
      const leftBtns = Array.from(containerEl.querySelectorAll('[data-match-left]'));
      leftBtns.forEach((btn) => {
        btn.onclick = () => {
          const term = q.left[Number(btn.dataset.matchLeft)];
          if (matchPickState[q.id] === term) {
            matchPickState[q.id] = null;
            leftBtns.forEach((b) => b.classList.remove('active-pick'));
            return;
          }
          matchPickState[q.id] = term;
          leftBtns.forEach((b) => b.classList.remove('active-pick'));
          btn.classList.add('active-pick');
        };
      });
      containerEl.querySelectorAll('[data-match-right]').forEach((btn) => {
        btn.onclick = () => {
          const def = q.right[Number(btn.dataset.matchRight)];
          const pairs = { ...(responses[q.id] || {}) };
          const active = matchPickState[q.id];
          if (!active) {
            const owner = q.left.find((k) => pairs[k] === def);
            if (owner) {
              delete pairs[owner];
              responses[q.id] = pairs;
              onRerender();
            }
            return;
          }
          q.left.forEach((k) => { if (pairs[k] === def) delete pairs[k]; });
          pairs[active] = def;
          responses[q.id] = pairs;
          matchPickState[q.id] = null;
          onRerender();
        };
      });
      const rst = containerEl.querySelector('[data-reset-match]');
      if (rst) {
        rst.onclick = () => {
          responses[q.id] = {};
          matchPickState[q.id] = null;
          onRerender();
        };
      }
    }
  }

  function renderSaveStatusHtml(result) {
    if (!result) return '';
    if (result.status === 'saved') {
      return `<div class="save-status ok">✓ Results recorded to Teacher Dashboard.</div>`;
    }
    if (result.status === 'auth_required') {
      return `<div class="save-status warn">
        <span>⚠ Sign in with your Student Name + 4-digit PIN to save your official score.</span>
        <button type="button" class="btn small primary" data-auth-retry>Sign In &amp; Save Score</button>
      </div>`;
    }
    return `<div class="save-status warn">✓ Auto-marked and saved locally (server unavailable).</div>`;
  }

  function wireSaveRetry(rootEl, result, submitPayloadFn, onSaved) {
    if (!result || result.status !== 'auth_required') return;
    let active = true;
    const handleAuth = (ev) => {
      if (ev.detail?.student) doRetry(ev.detail.student);
    };
    const doRetry = async (student) => {
      if (!active || !student?.name) return;
      active = false;
      window.removeEventListener('ssg:auth-changed', handleAuth);
      const res = await submitQuizResponse(submitPayloadFn(student.name));
      onSaved(res);
    };
    window.addEventListener('ssg:auth-changed', handleAuth);

    const retryBtn = rootEl.querySelector('[data-auth-retry]');
    if (retryBtn) {
      retryBtn.onclick = () => {
        const existing = globalThis.StudyAuth?.getStudent?.();
        if (existing?.name) {
          doRetry(existing);
        } else {
          globalThis.StudyAuth?.openLoginModal?.();
        }
      };
    }
  }

  function mountAssessment(rootEl, config) {
    if (!rootEl || !config || !Array.isArray(config.questions)) return null;

    const questions = config.questions;
    const sections = Array.isArray(config.sections) ? config.sections : [];
    const lessonKey = config.lessonKey || document.body?.dataset?.lessonKey || 'assessment';
    const allowAttachment = Boolean(config.allowAttachment);
    const attachmentLabel = config.attachmentLabel || 'Attach File (.vital • Optional)';
    const attachmentAccept = config.attachmentAccept || '.vital,application/json';
    const returnLinks = Array.isArray(config.returnLinks) ? config.returnLinks : [
      { label: '← Back to Study Guide Hub', href: '/' }
    ];

    const state = {
      view: 'start',
      studentName: globalThis.StudyAuth?.getStudent?.()?.name || '',
      attachedPresetName: null,
      attachedPresetData: null,
      currentQ: 0,
      responses: {},
      matchPickState: {},
      lastGrade: null,
      lastSaveResult: null
    };

    const progressFill = document.getElementById('progressFill');
    const brandSub = document.getElementById('brandSub');

    const footerEl = document.createElement('footer');
    footerEl.className = 'quiz-footer';
    footerEl.setAttribute('data-no-glossary', 'true');
    footerEl.innerHTML = `
      <div class="quiz-footer-inner">
        <button class="btn" id="aePrevQBtn" type="button">&larr; Prev</button>
        <div class="q-dots" id="aeQDots"></div>
        <div style="display:flex; gap:8px;">
          <button class="btn primary" id="aeNextQBtn" type="button">Next &rarr;</button>
          <button class="btn emerald" id="aeSubmitBtn" type="button" style="display:none;">Submit &amp; Auto-Mark &#10003;</button>
        </div>
      </div>
    `;
    document.body.appendChild(footerEl);

    function syncStudentFromAuth(student) {
      const nameInput = rootEl.querySelector('#studentNameInput');
      if (student && student.name) {
        state.studentName = student.name;
        if (nameInput) {
          nameInput.value = student.name;
          nameInput.readOnly = true;
        }
      } else if (nameInput) {
        nameInput.readOnly = false;
      }
    }

    window.addEventListener('ssg:auth-changed', (e) => {
      syncStudentFromAuth(e.detail?.student || null);
    });

    function updateProgress() {
      const answeredCount = questions.filter((q) => isAnswered(q, state.responses[q.id])).length;
      if (progressFill) {
        const pct = state.view === 'results'
          ? 100
          : (state.view === 'quiz' ? Math.round((answeredCount / questions.length) * 100) : 0);
        progressFill.style.width = `${pct}%`;
      }
      if (brandSub && state.view === 'quiz') {
        brandSub.textContent = `${answeredCount} / ${questions.length} answered`;
      }
      const dotsEl = document.getElementById('aeQDots');
      if (dotsEl) {
        dotsEl.innerHTML = questions.map((q, idx) => {
          const cls = idx === state.currentQ
            ? 'q-dot current'
            : (isAnswered(q, state.responses[q.id]) ? 'q-dot answered' : 'q-dot');
          return `<button type="button" class="${cls}" data-ae-dot="${idx}" title="Question ${idx + 1}">${idx + 1}</button>`;
        }).join('');
        dotsEl.querySelectorAll('[data-ae-dot]').forEach((btn) => {
          btn.onclick = () => {
            state.currentQ = Number(btn.dataset.aeDot);
            render();
          };
        });
      }
      const prevBtn = document.getElementById('aePrevQBtn');
      const nextBtn = document.getElementById('aeNextQBtn');
      const subBtn = document.getElementById('aeSubmitBtn');
      if (prevBtn) prevBtn.disabled = state.currentQ === 0;
      const isLast = state.currentQ === questions.length - 1;
      if (nextBtn) nextBtn.style.display = isLast ? 'none' : 'inline-flex';
      if (subBtn) subBtn.style.display = isLast || answeredCount === questions.length ? 'inline-flex' : 'none';
    }

    async function handleSubmit() {
      const unanswered = questions.filter((q) => !isAnswered(q, state.responses[q.id]));
      if (unanswered.length > 0 && typeof window.confirm === 'function') {
        const ok = window.confirm(`You still have ${unanswered.length} unanswered question(s). Submit anyway?`);
        if (!ok) return;
      }

      const graded = gradeQuestions(questions, state.responses, sections);
      state.lastGrade = graded;
      state.view = 'results';
      state.lastSaveResult = null;
      render();

      const buildPayload = (nameOverride) => ({
        lessonKey,
        studentName: nameOverride || state.studentName,
        score: graded.score,
        total: graded.total,
        answers: graded.answersDetail,
        presetName: state.attachedPresetName,
        presetData: state.attachedPresetData
      });

      const res = await submitQuizResponse(buildPayload());
      state.lastSaveResult = res;
      renderSaveStatusOnly(buildPayload);
    }

    function renderSaveStatusOnly(buildPayload) {
      const statusSlot = rootEl.querySelector('#aeSaveStatusSlot');
      if (!statusSlot) return;
      statusSlot.innerHTML = renderSaveStatusHtml(state.lastSaveResult);
      wireSaveRetry(statusSlot, state.lastSaveResult, buildPayload, (retryRes) => {
        state.lastSaveResult = retryRes;
        renderSaveStatusOnly(buildPayload);
      });
    }

    function render() {
      footerEl.classList.toggle('active', state.view === 'quiz');

      if (state.view === 'start') {
        if (brandSub) {
          brandSub.textContent = document.body?.dataset?.lessonSubtitle || '9MT0 A-Level Music Technology · Graded Assessment';
        }
        const sectionTilesHtml = sections.length > 0
          ? `<div class="grid-3" style="margin:20px 0;">
              ${sections.map((s, idx) => `
                <div class="card-2">
                  <span class="badge ${idx === 1 ? 'emerald' : idx === 2 ? 'violet' : ''}">${escHtml(s.badge || s.title)}</span>
                  <h3 style="margin-top:8px;">${escHtml(s.title)}</h3>
                  <p style="font-size:0.86rem; color:var(--muted); margin-top:4px;">${escHtml(s.description || '')}</p>
                </div>
              `).join('')}
            </div>`
          : '';

        rootEl.innerHTML = `
          <section class="assessment-root">
            <div class="card">
              <div class="eyebrow">${escHtml(config.eyebrow || '9MT0 Music Technology · End of Topic Assessment')}</div>
              <h1>${escHtml(config.title || document.body?.dataset?.lessonTitle || 'Topic Assessment')}</h1>
              <p class="subtitle">${escHtml(config.subtitle || 'Auto-marked assessment with instant theory review. Sign in with your Name + 4-digit PIN to record your score.')}</p>
              ${sectionTilesHtml}
              <div class="start-form" data-no-glossary="true">
                <div class="field-wrap">
                  <label for="studentNameInput">Student Full Name (Required)</label>
                  <input type="text" id="studentNameInput" class="text-input" placeholder="Enter your full name..." maxlength="80" autocomplete="name" value="${escHtml(state.studentName)}" />
                </div>
                ${allowAttachment ? `
                  <div class="field-wrap">
                    <label for="presetAttachmentInput">${escHtml(attachmentLabel)}</label>
                    <input type="file" id="presetAttachmentInput" accept="${escHtml(attachmentAccept)}" class="text-input" style="padding:8px 12px; font-size:0.86rem; cursor:pointer;" />
                    <div id="presetFileStatus" style="font-size:0.78rem; color:var(--muted); min-height:16px;"></div>
                  </div>
                ` : ''}
                <button class="btn primary" id="aeStartBtn" type="button">
                  Start Assessment (${questions.length} Questions) &rarr;
                </button>
              </div>
              <div class="error-msg" id="aeStartErr"></div>
            </div>
          </section>
        `;

        syncStudentFromAuth(globalThis.StudyAuth?.getStudent?.() || null);

        const fileInput = rootEl.querySelector('#presetAttachmentInput');
        if (fileInput) {
          fileInput.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            const statusEl = rootEl.querySelector('#presetFileStatus');
            if (!file) {
              state.attachedPresetName = null;
              state.attachedPresetData = null;
              if (statusEl) statusEl.textContent = '';
              return;
            }
            if (file.size > 5000000) {
              if (statusEl) {
                statusEl.style.color = 'var(--rose)';
                statusEl.textContent = 'File too large (max 5 MB).';
              }
              e.target.value = '';
              state.attachedPresetName = null;
              state.attachedPresetData = null;
              return;
            }
            const reader = new FileReader();
            reader.onload = () => {
              state.attachedPresetName = file.name;
              state.attachedPresetData = String(reader.result || '');
              if (statusEl) {
                statusEl.style.color = 'var(--emerald)';
                statusEl.textContent = `✓ Attached: ${file.name} (${Math.round(file.size / 1024)} KB)`;
              }
            };
            reader.readAsText(file);
          });
        }

        rootEl.querySelector('#aeStartBtn').onclick = () => {
          const nameInput = rootEl.querySelector('#studentNameInput');
          const nameVal = (nameInput?.value || '').trim();
          const errEl = rootEl.querySelector('#aeStartErr');
          if (!nameVal) {
            if (errEl) errEl.textContent = 'Please enter your full name before starting.';
            nameInput?.focus();
            return;
          }
          state.studentName = nameVal;
          state.currentQ = 0;
          state.view = 'quiz';
          render();
        };

        rootEl.querySelector('#studentNameInput')?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') rootEl.querySelector('#aeStartBtn')?.click();
        });
      } else if (state.view === 'quiz') {
        const q = questions[state.currentQ];
        const bodyHtml = renderQuestionBody(q, state.responses[q.id], state.matchPickState[q.id], false);
        rootEl.innerHTML = `
          <section class="assessment-root" data-active-assessment="true" data-no-glossary="true">
            <div class="card" id="aeQuestionCard">
              <div class="q-header">
                <div class="q-meta">
                  ${q.sectionLabel || q.lessonLabel ? `<span class="badge">${escHtml(q.sectionLabel || q.lessonLabel)}</span>` : ''}
                  <span class="badge amber">${escHtml(q.typeLabel || q.type)}</span>
                </div>
                <span class="q-counter">Question ${state.currentQ + 1} of ${questions.length}</span>
              </div>
              <div class="q-prompt">${escHtml(q.prompt)}</div>
              ${q.hint ? `<div class="q-hint">${escHtml(q.hint)}</div>` : ''}
              <div id="aeQuestionBody">${bodyHtml}</div>
            </div>
          </section>
        `;

        const qBodyEl = rootEl.querySelector('#aeQuestionBody');
        bindQuestionBodyEvents(qBodyEl, q, state.responses, state.matchPickState, render, updateProgress);
      } else if (state.view === 'results' && state.lastGrade) {
        const g = state.lastGrade;
        const passPct = config.passPercent ?? DEFAULT_PASS_PERCENT;
        const passed = g.pct >= passPct;
        const sectionGridHtml = g.sectionStats.length > 0
          ? `<div class="grid-3" style="margin-top:16px;">
              ${g.sectionStats.map((st, idx) => `
                <div class="card-2">
                  <span class="badge ${idx === 1 ? 'emerald' : idx === 2 ? 'violet' : ''}">${escHtml(st.title)}</span>
                  <h3 style="font-size:1.25rem; margin-top:6px;">${st.score} / ${st.total} <span style="font-size:0.86rem; color:var(--muted);">(${st.pct}%)</span></h3>
                </div>
              `).join('')}
            </div>`
          : '';

        const linksHtml = returnLinks.map((l) =>
          `<a class="btn" href="${escHtml(l.href)}">${escHtml(l.label)}</a>`
        ).join('');

        rootEl.innerHTML = `
          <section class="assessment-root">
            <div class="card">
              <div class="score-hero">
                <div>
                  <div class="eyebrow">Assessment Complete</div>
                  <h1>${escHtml(state.studentName)} — Results</h1>
                  <div id="aeSaveStatusSlot">${state.lastSaveResult ? renderSaveStatusHtml(state.lastSaveResult) : '<div class="save-status pending">Saving your results to Teacher Dashboard...</div>'}</div>
                </div>
                <div style="text-align:right;">
                  <div class="score-big">${g.score} / ${g.total}</div>
                  <div style="color:${passed ? 'var(--emerald)' : 'var(--amber)'}; font-weight:700; margin-top:4px;">${g.pct}% overall</div>
                </div>
              </div>
              ${sectionGridHtml}
              <div style="margin-top:18px; display:flex; gap:10px; flex-wrap:wrap;" data-no-glossary="true">
                <button class="btn" id="aeRetakeBtn" type="button">&#8635; Take Again</button>
                ${linksHtml}
              </div>
            </div>

            <h2 style="margin-top:24px; margin-bottom:6px;">Answer Key &amp; Theory Explanations</h2>
            <p class="subtitle" style="font-size:0.92rem; margin-bottom:14px;">Review every question below to see the reasoning behind each answer.</p>
            <div class="review-list">
              ${questions.map((q, idx) => {
                const item = g.answersDetail[q.id];
                return `<article class="review-card ${item.correct ? 'is-correct' : 'is-wrong'}">
                  <div class="q-header" style="margin-bottom:0;">
                    <div class="q-meta">
                      ${q.sectionLabel || q.lessonLabel ? `<span class="badge">${escHtml(q.sectionLabel || q.lessonLabel)}</span>` : ''}
                      <span class="badge ${item.correct ? 'emerald' : 'rose'}">${item.correct ? '&#10003; Correct (1/1)' : '&#10007; Incorrect (0/1)'}</span>
                    </div>
                    <span class="q-counter">Q${idx + 1}</span>
                  </div>
                  <div style="font-weight:700; font-size:1.02rem; line-height:1.4;">${escHtml(q.prompt)}</div>
                  <div class="review-ans-grid">
                    <div class="review-ans-box">
                      <strong>Your Answer</strong>
                      <span style="color:${item.correct ? 'var(--emerald)' : 'var(--rose)'}; font-weight:600;">${escHtml(item.chosen)}</span>
                    </div>
                    <div class="review-ans-box">
                      <strong>Correct Answer</strong>
                      <span style="color:var(--emerald); font-weight:600;">${escHtml(item.expected)}</span>
                    </div>
                  </div>
                  <div class="theory-box">
                    <strong>Theory Behind the Answer:</strong> ${escHtml(q.theory)}
                  </div>
                </article>`;
              }).join('')}
            </div>
          </section>
        `;

        rootEl.querySelector('#aeRetakeBtn').onclick = () => {
          state.responses = {};
          state.matchPickState = {};
          state.currentQ = 0;
          state.lastGrade = null;
          state.lastSaveResult = null;
          state.view = 'quiz';
          render();
        };
      }

      updateProgress();
      window.scrollTo?.({ top: 0, behavior: 'auto' });
    }

    document.getElementById('aePrevQBtn').onclick = () => {
      if (state.currentQ > 0) {
        state.currentQ -= 1;
        render();
      }
    };
    document.getElementById('aeNextQBtn').onclick = () => {
      if (state.currentQ < questions.length - 1) {
        state.currentQ += 1;
        render();
      }
    };
    document.getElementById('aeSubmitBtn').onclick = handleSubmit;

    render();
    return { getState: () => ({ ...state }) };
  }

  function mountLessonCheck(rootEl, config) {
    if (!rootEl || !config || !Array.isArray(config.questions)) return null;

    const questions = config.questions;
    const lessonKey = config.lessonKey || document.body?.dataset?.lessonKey || 'unknown:lesson';
    const state = {
      responses: {},
      matchPickState: {},
      submitted: false,
      gradeResult: null,
      saveResult: null
    };

    function updateCounter() {
      const answeredCount = questions.filter((q) => isAnswered(q, state.responses[q.id])).length;
      const counterEl = rootEl.querySelector('[data-lc-counter]');
      if (counterEl) {
        counterEl.textContent = `${answeredCount} / ${questions.length} answered`;
      }
    }

    function render() {
      const student = globalThis.StudyAuth?.getStudent?.() || null;
      const answeredCount = questions.filter((q) => isAnswered(q, state.responses[q.id])).length;

      const qsHtml = questions.map((q, idx) => {
        const bodyHtml = renderQuestionBody(q, state.responses[q.id], state.matchPickState[q.id], state.submitted);
        const detail = state.submitted && state.gradeResult ? state.gradeResult.answersDetail[q.id] : null;
        return `
          <div class="check-q ${detail ? (detail.correct ? 'is-correct' : 'is-wrong') : ''}" data-q-id="${escHtml(q.id)}">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <span class="badge amber">${escHtml(q.typeLabel || q.type)}</span>
              ${detail
                ? `<span class="badge ${detail.correct ? 'emerald' : 'rose'}">${detail.correct ? '✓ Correct' : '✕ Incorrect'}</span>`
                : `<span style="font-size:0.78rem; font-weight:700; color:var(--muted);">Q${idx + 1} of ${questions.length}</span>`
              }
            </div>
            <div style="font-weight:700; font-size:0.98rem;">${idx + 1}. ${escHtml(q.prompt)}</div>
            ${q.hint ? `<div style="font-size:0.84rem; color:var(--muted);">${escHtml(q.hint)}</div>` : ''}
            <div class="lc-q-body">${bodyHtml}</div>
            ${detail ? `<div class="theory-box"><strong>Theory:</strong> ${escHtml(q.theory)}${!detail.correct ? ` <span>(Expected: ${escHtml(detail.expected)})</span>` : ''}</div>` : ''}
          </div>
        `;
      }).join('');

      const summaryHtml = state.submitted && state.gradeResult
        ? `<div class="callout emerald" style="margin-top:4px;">
             <strong>End-of-Lesson Score: ${state.gradeResult.score} / ${state.gradeResult.total} (${state.gradeResult.pct}%)</strong>
             <div id="lcSaveStatusSlot" style="margin-top:6px;">
               ${state.saveResult ? renderSaveStatusHtml(state.saveResult) : '<span class="save-status pending">Recording score...</span>'}
             </div>
           </div>`
        : '';

      const actionsHtml = state.submitted
        ? `<button type="button" class="btn" id="lcRetakeBtn">↻ Retake End-of-Lesson Check</button>`
        : `<button type="button" class="btn emerald" id="lcSubmitBtn">Submit &amp; Record Score ✓</button>`;

      rootEl.innerHTML = `
        <div class="lesson-check" data-no-glossary="true" ${state.submitted ? '' : 'data-active-assessment="true"'}>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <div>
              <span class="badge emerald">Graded Lesson Check · ${escHtml(lessonKey)}</span>
              <span style="font-size:0.84rem; color:var(--muted); margin-left:8px;" data-lc-counter>${answeredCount} / ${questions.length} answered</span>
            </div>
            ${student
              ? `<span style="font-size:0.82rem; color:var(--emerald); font-weight:700;">Signed in as ${escHtml(student.name)}</span>`
              : `<button type="button" class="btn small cyan-soft" data-lc-signin>Sign In to Record Score</button>`
            }
          </div>
          ${qsHtml}
          ${summaryHtml}
          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            ${actionsHtml}
          </div>
        </div>
      `;

      questions.forEach((q) => {
        const qWrap = rootEl.querySelector(`[data-q-id="${CSS?.escape ? CSS.escape(q.id) : q.id}"] .lc-q-body`);
        if (qWrap && !state.submitted) {
          bindQuestionBodyEvents(qWrap, q, state.responses, state.matchPickState, render, updateCounter);
        }
      });

      const signInBtn = rootEl.querySelector('[data-lc-signin]');
      if (signInBtn) {
        signInBtn.onclick = () => globalThis.StudyAuth?.openLoginModal?.();
      }

      const submitBtn = rootEl.querySelector('#lcSubmitBtn');
      if (submitBtn) {
        submitBtn.onclick = async () => {
          const graded = gradeQuestions(questions, state.responses);
          state.submitted = true;
          state.gradeResult = graded;
          state.saveResult = null;
          render();

          const currentStudent = globalThis.StudyAuth?.getStudent?.();
          const buildPayload = (nameOverride) => ({
            lessonKey,
            studentName: nameOverride || currentStudent?.name || 'Guest Student',
            score: graded.score,
            total: graded.total,
            answers: graded.answersDetail
          });
          const res = await submitQuizResponse(buildPayload());
          state.saveResult = res;
          const slot = rootEl.querySelector('#lcSaveStatusSlot');
          if (slot) {
            slot.innerHTML = renderSaveStatusHtml(res);
            wireSaveRetry(slot, res, buildPayload, (retryRes) => {
              state.saveResult = retryRes;
              slot.innerHTML = renderSaveStatusHtml(retryRes);
            });
          }
        };
      }

      const retakeBtn = rootEl.querySelector('#lcRetakeBtn');
      if (retakeBtn) {
        retakeBtn.onclick = () => {
          state.responses = {};
          state.matchPickState = {};
          state.submitted = false;
          state.gradeResult = null;
          state.saveResult = null;
          render();
        };
      }
    }

    window.addEventListener('ssg:auth-changed', () => {
      if (!state.submitted) render();
    });

    render();
    return { getState: () => ({ ...state }) };
  }

  function parseConfigScript(id) {
    if (typeof document === 'undefined') return null;
    const el = document.getElementById(id);
    if (!el) return null;
    try {
      return JSON.parse(el.textContent || '{}');
    } catch {
      return null;
    }
  }

  function autoBoot() {
    if (typeof document === 'undefined') return;
    const assessRoot = document.getElementById('assessmentRoot');
    if (assessRoot) {
      const cfg = parseConfigScript('assessment-config') || globalThis.ASSESSMENT_CONFIG;
      if (cfg) mountAssessment(assessRoot, cfg);
    }

    document.querySelectorAll('[data-lesson-check]').forEach((el) => {
      const cfgId = el.dataset.configId || 'lesson-check-config';
      const cfg = parseConfigScript(cfgId) || globalThis.LESSON_CHECK_CONFIG;
      if (cfg) mountLessonCheck(el, cfg);
    });
  }

  const api = {
    isAnswered,
    checkCorrect,
    formatAnswer,
    gradeQuestions,
    submitQuizResponse,
    mountAssessment,
    mountLessonCheck
  };

  globalThis.AssessmentEngine = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', autoBoot);
    } else {
      autoBoot();
    }
  }
})();
