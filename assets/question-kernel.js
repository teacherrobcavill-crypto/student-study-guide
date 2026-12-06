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

  /**
   * Pure state transition for any of the 6 question types.
   * Ensures match reassignment always clears any previous left owner of the same right target.
   */
  function applyAnswerMutation(q, currentVal, mutation) {
    if (!q || !mutation) return currentVal;
    switch (mutation.kind) {
      case 'single':
        return mutation.value;
      case 'multi': {
        const cur = Array.isArray(currentVal) ? currentVal : [];
        return cur.includes(mutation.value)
          ? cur.filter((x) => x !== mutation.value)
          : [...cur, mutation.value];
      }
      case 'fill': {
        const cur = currentVal && typeof currentVal === 'object' ? { ...currentVal } : {};
        cur[mutation.key] = mutation.value;
        return cur;
      }
      case 'order-add': {
        const cur = Array.isArray(currentVal) ? currentVal : [];
        return cur.includes(mutation.value) ? cur : [...cur, mutation.value];
      }
      case 'order-remove': {
        const cur = Array.isArray(currentVal) ? currentVal : [];
        return cur.filter((x) => x !== mutation.value);
      }
      case 'match-pair': {
        const next = currentVal && typeof currentVal === 'object' ? { ...currentVal } : {};
        for (const k of Object.keys(next)) {
          if (next[k] === mutation.right) delete next[k];
        }
        next[mutation.left] = mutation.right;
        return next;
      }
      case 'match-unpair': {
        const next = currentVal && typeof currentVal === 'object' ? { ...currentVal } : {};
        delete next[mutation.left];
        return next;
      }
      case 'match-reset':
        return {};
      default:
        return currentVal;
    }
  }

  function renderPracticeQuestionBodyHtml(q, answer, { submitted = false, activeMatchLeft = null } = {}) {
    let html = '';
    if (q.type === 'mcq' || q.type === 'tf') {
      const opts = q.type === 'tf' ? ['True', 'False'] : (q.options || []);
      opts.forEach((opt) => {
        const sel = answer === opt;
        let cls = 'hu-opt' + (sel ? ' selected' : '');
        if (submitted) {
          if (opt === q.answer) cls += ' correct';
          else if (sel) cls += ' wrong';
        }
        html += `<button class="${cls}" type="button" data-hu-ans-single="${escHtml(q.id)}" data-hu-val="${encodeURIComponent(opt)}">${escHtml(opt)}</button>`;
      });
    } else if (q.type === 'multi') {
      const picked = Array.isArray(answer) ? answer : [];
      (q.options || []).forEach((opt) => {
        const sel = picked.includes(opt);
        let cls = 'hu-opt' + (sel ? ' selected' : '');
        if (submitted) {
          if ((q.answer || []).includes(opt)) cls += ' correct';
          else if (sel) cls += ' wrong';
        }
        html += `<button class="${cls}" type="button" data-hu-ans-multi="${escHtml(q.id)}" data-hu-val="${encodeURIComponent(opt)}">${sel ? '☑' : '☐'} ${escHtml(opt)}</button>`;
      });
    } else if (q.type === 'fill') {
      const vals = answer && typeof answer === 'object' ? answer : {};
      html += '<div style="line-height:2;">' + (q.parts || []).map((part) => {
        if (typeof part === 'string') return escHtml(part);
        const cur = vals[part.key] || '';
        return `<select class="hu-select" data-hu-ans-fill="${escHtml(q.id)}" data-hu-key="${escHtml(part.key)}" ${submitted ? 'disabled' : ''}>
          <option value="">-- choose --</option>
          ${(part.options || []).map((o) => `<option value="${escHtml(o)}" ${cur === o ? 'selected' : ''}>${escHtml(o)}</option>`).join('')}
        </select>`;
      }).join('') + '</div>';
    } else if (q.type === 'order') {
      const picked = Array.isArray(answer) ? answer : [];
      const remaining = (q.items || []).filter((it) => !picked.includes(it));
      html += `<div style="font-size:0.82rem; color:#94a3b8;">Your order: ${
        picked.length
          ? picked.map((it, i) => `<button class="hu-btn small" type="button" data-hu-order-rm="${escHtml(q.id)}" data-hu-val="${encodeURIComponent(it)}">${i + 1}. ${escHtml(it)} ×</button>`).join(' ')
          : '<em>click stages below in order</em>'
      }</div>`;
      html += `<div style="display:flex; flex-wrap:wrap; gap:6px;">${remaining.map((it) => `<button class="hu-btn small" type="button" data-hu-order-add="${escHtml(q.id)}" data-hu-val="${encodeURIComponent(it)}">+ ${escHtml(it)}</button>`).join('')}</div>`;
    } else if (q.type === 'match') {
      const pairs = answer && typeof answer === 'object' ? answer : {};
      html += `<div class="hu-match-grid">`;
      html += `<div class="hu-match-col">${(q.left || []).map((l) => {
        const matchedRight = pairs[l];
        const cls = 'hu-opt' + (activeMatchLeft === l ? ' selected' : '') + (matchedRight ? ' correct' : '');
        return `<button class="${cls}" type="button" data-hu-match-left="${escHtml(q.id)}" data-hu-val="${encodeURIComponent(l)}"><strong>${escHtml(l)}</strong>${matchedRight ? `<div style="font-size:0.74rem; color:#94a3b8;">→ ${escHtml(matchedRight.slice(0, 36))}…</div>` : ''}</button>`;
      }).join('')}</div>`;
      html += `<div class="hu-match-col">${(q.right || []).map((r) => {
        const used = Object.values(pairs).includes(r);
        return `<button class="hu-opt ${used ? 'selected' : ''}" type="button" data-hu-match-right="${escHtml(q.id)}" data-hu-val="${encodeURIComponent(r)}">${escHtml(r)}</button>`;
      }).join('')}</div>`;
      html += `</div>`;
    }
    return html;
  }

  const api = {
    escHtml,
    isAnswered,
    checkCorrect,
    formatAnswer,
    applyAnswerMutation,
    renderPracticeQuestionBodyHtml
  };

  globalThis.QuestionKernel = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
