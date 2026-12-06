(() => {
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
    const sectionBreakdown = {};

    if (Array.isArray(sections)) {
      for (const sec of sections) {
        sectionBreakdown[sec.id] = {
          id: sec.id,
          label: sec.label || sec.id,
          correct: 0,
          total: 0
        };
      }
    }

    for (const q of list) {
      const raw = respMap[q.id];
      const ok = checkCorrect(q, raw);
      if (ok) score += 1;
      answersDetail[q.id] = {
        prompt: q.prompt,
        given: formatAnswer(q, raw),
        correct: formatAnswer(q, q.answer),
        isCorrect: ok
      };

      if (q.section) {
        if (!sectionBreakdown[q.section]) {
          sectionBreakdown[q.section] = {
            id: q.section,
            label: q.sectionLabel || q.section,
            correct: 0,
            total: 0
          };
        }
        sectionBreakdown[q.section].total += 1;
        if (ok) sectionBreakdown[q.section].correct += 1;
      }
    }

    const total = list.length;
    const percent = total > 0 ? Math.round((score / total) * 100) : 0;
    return {
      score,
      total,
      percent,
      answersDetail,
      sectionBreakdown: Object.values(sectionBreakdown)
    };
  }

  function renderQuestionInputs(q, opts = {}) {
    const val = opts.value;
    const submitted = Boolean(opts.submitted);
    const activeLeft = opts.activeLeft || null;
    const optCls = opts.optionClass || 'hu-opt';
    const selCls = opts.selectClass || 'hu-select';
    const btnCls = opts.buttonClass || 'hu-btn small';
    const matchGridCls = opts.matchGridClass || 'hu-match-grid';
    const matchColCls = opts.matchColClass || 'hu-match-col';
    const prefix = opts.dataPrefix || 'qe';

    let html = '';
    if (q.type === 'mcq' || q.type === 'tf') {
      const choices = q.type === 'tf' ? ['True', 'False'] : (q.options || []);
      choices.forEach((opt) => {
        const sel = val === opt;
        let cls = optCls + (sel ? ' selected' : '');
        if (submitted) {
          if (opt === q.answer) cls += ' correct';
          else if (sel) cls += ' wrong';
        }
        html += `<button class="${cls}" type="button" data-${prefix}-ans-single="${escHtml(q.id)}" data-${prefix}-val="${encodeURIComponent(opt)}">${escHtml(opt)}</button>`;
      });
    } else if (q.type === 'multi') {
      const picked = Array.isArray(val) ? val : [];
      (q.options || []).forEach((opt) => {
        const sel = picked.includes(opt);
        let cls = optCls + (sel ? ' selected' : '');
        if (submitted) {
          if ((q.answer || []).includes(opt)) cls += ' correct';
          else if (sel) cls += ' wrong';
        }
        html += `<button class="${cls}" type="button" data-${prefix}-ans-multi="${escHtml(q.id)}" data-${prefix}-val="${encodeURIComponent(opt)}">${sel ? '☑' : '☐'} ${escHtml(opt)}</button>`;
      });
    } else if (q.type === 'fill') {
      const vals = val && typeof val === 'object' ? val : {};
      html += '<div style="line-height:2;">' + (q.parts || []).map((part) => {
        if (typeof part === 'string') return escHtml(part);
        const cur = vals[part.key] || '';
        return `<select class="${selCls}" data-${prefix}-ans-fill="${escHtml(q.id)}" data-${prefix}-key="${escHtml(part.key)}" ${submitted ? 'disabled' : ''}>
          <option value="">-- choose --</option>
          ${(part.options || []).map((o) => `<option value="${escHtml(o)}" ${cur === o ? 'selected' : ''}>${escHtml(o)}</option>`).join('')}
        </select>`;
      }).join('') + '</div>';
    } else if (q.type === 'order') {
      const picked = Array.isArray(val) ? val : [];
      const remaining = (q.items || []).filter((it) => !picked.includes(it));
      html += `<div style="font-size:0.82rem; color:#94a3b8;">Your order: ${
        picked.length
          ? picked.map((it, i) => `<button class="${btnCls}" type="button" data-${prefix}-order-rm="${escHtml(q.id)}" data-${prefix}-val="${encodeURIComponent(it)}">${i + 1}. ${escHtml(it)} ×</button>`).join(' ')
          : '<em>click stages below in order</em>'
      }</div>`;
      html += `<div style="display:flex; flex-wrap:wrap; gap:6px;">${remaining.map((it) => `<button class="${btnCls}" type="button" data-${prefix}-order-add="${escHtml(q.id)}" data-${prefix}-val="${encodeURIComponent(it)}">+ ${escHtml(it)}</button>`).join('')}</div>`;
    } else if (q.type === 'match') {
      const pairs = val && typeof val === 'object' ? val : {};
      html += `<div class="${matchGridCls}">`;
      html += `<div class="${matchColCls}">${(q.left || []).map((l) => {
        const matchedRight = pairs[l];
        const cls = optCls + (activeLeft === l ? ' selected' : '') + (matchedRight ? ' correct' : '');
        return `<button class="${cls}" type="button" data-${prefix}-match-left="${escHtml(q.id)}" data-${prefix}-val="${encodeURIComponent(l)}"><strong>${escHtml(l)}</strong>${matchedRight ? `<div style="font-size:0.74rem; color:#94a3b8;">→ ${escHtml(matchedRight.slice(0, 36))}…</div>` : ''}</button>`;
      }).join('')}</div>`;
      html += `<div class="${matchColCls}">${(q.right || []).map((r) => {
        const used = Object.values(pairs).includes(r);
        return `<button class="${optCls} ${used ? 'selected' : ''}" type="button" data-${prefix}-match-right="${escHtml(q.id)}" data-${prefix}-val="${encodeURIComponent(r)}">${escHtml(r)}</button>`;
      }).join('')}</div>`;
      html += `</div>`;
    }
    return html;
  }

  function applyQuestionClick(target, state, prefix = 'hu') {
    const cap = (s) => prefix + s.charAt(0).toUpperCase() + s.slice(1);
    const ansSingle = target.closest(`[data-${prefix}-ans-single]`);
    if (ansSingle) {
      const qid = ansSingle.dataset[cap('ansSingle')];
      state.answers[qid] = decodeURIComponent(ansSingle.dataset[cap('val')]);
      return true;
    }
    const ansMulti = target.closest(`[data-${prefix}-ans-multi]`);
    if (ansMulti) {
      const qid = ansMulti.dataset[cap('ansMulti')];
      const val = decodeURIComponent(ansMulti.dataset[cap('val')]);
      const cur = state.answers[qid] || [];
      state.answers[qid] = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
      return true;
    }
    const orderAdd = target.closest(`[data-${prefix}-order-add]`);
    if (orderAdd) {
      const qid = orderAdd.dataset[cap('orderAdd')];
      const val = decodeURIComponent(orderAdd.dataset[cap('val')]);
      state.answers[qid] = [...(state.answers[qid] || []), val];
      return true;
    }
    const orderRm = target.closest(`[data-${prefix}-order-rm]`);
    if (orderRm) {
      const qid = orderRm.dataset[cap('orderRm')];
      const val = decodeURIComponent(orderRm.dataset[cap('val')]);
      state.answers[qid] = (state.answers[qid] || []).filter((x) => x !== val);
      return true;
    }
    const matchLeft = target.closest(`[data-${prefix}-match-left]`);
    if (matchLeft) {
      const qid = matchLeft.dataset[cap('matchLeft')];
      state.matchPickLeft[qid] = decodeURIComponent(matchLeft.dataset[cap('val')]);
      return true;
    }
    const matchRight = target.closest(`[data-${prefix}-match-right]`);
    if (matchRight) {
      const qid = matchRight.dataset[cap('matchRight')];
      const leftVal = state.matchPickLeft[qid];
      if (leftVal) {
        state.answers[qid] = { ...(state.answers[qid] || {}), [leftVal]: decodeURIComponent(matchRight.dataset[cap('val')]) };
        state.matchPickLeft[qid] = null;
        return true;
      }
    }
    return false;
  }

  const api = {
    escHtml,
    isAnswered,
    checkCorrect,
    formatAnswer,
    gradeQuestions,
    renderQuestionInputs,
    applyQuestionClick
  };

  if (typeof window !== 'undefined') {
    window.SSGQuestionEngine = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
