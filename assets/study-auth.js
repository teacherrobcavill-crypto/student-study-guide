(() => {
  if (window.StudyAuth) return;

  let currentStudent = null;

  async function refreshSession() {
    try {
      const res = await fetch('/api/v1/auth/student', { credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json();
        currentStudent = data.authenticated ? data.student : null;
      } else {
        currentStudent = null;
      }
    } catch {
      currentStudent = null;
    }
    syncLessonPageUi();
    return currentStudent;
  }

  function syncLessonPageUi() {
    const nameInput = document.getElementById('studentNameInput');
    if (nameInput && currentStudent) {
      nameInput.value = currentStudent.name;
      nameInput.readOnly = true;
      nameInput.title = 'Signed in via Student Study Guide';
    } else if (nameInput) {
      nameInput.readOnly = false;
    }

    const banner = document.getElementById('ssgAuthBanner');
    if (!banner) return;

    if (currentStudent) {
      banner.innerHTML = `
        <span><a href="/">← Study Guide Hub</a> &nbsp;·&nbsp; Signed in as <strong>${escHtml(currentStudent.name)}</strong></span>
        <button class="hu-btn small" type="button" id="ssgSignOutBtn">Sign Out</button>
      `;
      document.getElementById('ssgSignOutBtn').onclick = async () => {
        await fetch('/api/v1/auth/student', { method: 'DELETE', credentials: 'same-origin' });
        await refreshSession();
      };
    } else {
      banner.innerHTML = `
        <span><a href="/">← Study Guide Hub</a> &nbsp;·&nbsp; Reading mode — sign in with your Name + 4-digit PIN to submit quizzes or view saved answers.</span>
        <button class="hu-btn small primary" type="button" id="ssgOpenLoginBtn">Student Sign In</button>
      `;
      document.getElementById('ssgOpenLoginBtn').onclick = openLoginModal;
    }

    window.dispatchEvent(new CustomEvent('ssg:auth-changed', {
      detail: { student: currentStudent }
    }));
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function mountBannerAndModal() {
    if (!document.getElementById('ssgAuthBanner')) {
      const banner = document.createElement('div');
      banner.id = 'ssgAuthBanner';
      banner.className = 'ssg-auth-banner';
      document.body.prepend(banner);
    }

    if (!document.getElementById('ssgLoginModalBg')) {
      const bg = document.createElement('div');
      bg.id = 'ssgLoginModalBg';
      bg.className = 'ssg-auth-modal-bg';
      bg.innerHTML = `
        <form class="ssg-auth-modal" id="ssgLoginForm">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>Student Sign In</strong>
            <button class="hu-btn small" type="button" id="ssgCloseLoginBtn">✕</button>
          </div>
          <div style="font-size:0.84rem; color:#94a3b8;">Enter your full name (or school email) and 4-digit PIN to submit quizzes and track progress.</div>
          <input class="hu-search" id="ssgIdentInput" type="text" placeholder="Full Name or School Email" required autocomplete="name" />
          <input class="hu-search" id="ssgEmailInput" type="email" placeholder="School Email (for disambiguation)" style="display:none;" autocomplete="email" />
          <input class="hu-search" id="ssgPinInput" type="password" inputmode="numeric" maxlength="4" placeholder="4-digit PIN" required />
          <div id="ssgLoginErr" style="color:#fb7185; font-size:0.82rem; display:none;"></div>
          <button class="hu-btn primary" type="submit">Sign In</button>
        </form>
      `;
      document.body.appendChild(bg);

      document.getElementById('ssgCloseLoginBtn').onclick = closeLoginModal;
      document.getElementById('ssgLoginForm').onsubmit = async (e) => {
        e.preventDefault();
        const errEl = document.getElementById('ssgLoginErr');
        errEl.style.display = 'none';

        const identifier = document.getElementById('ssgIdentInput').value.trim();
        const emailInput = document.getElementById('ssgEmailInput');
        const email = emailInput.style.display !== 'none' ? emailInput.value.trim() : '';
        const pin = document.getElementById('ssgPinInput').value.trim();

        try {
          const res = await fetch('/api/v1/auth/student', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ identifier, email, pin })
          });
          const data = await res.json();
          if (res.status === 409 && data.needsEmail) {
            emailInput.style.display = 'block';
            emailInput.required = true;
            emailInput.focus();
            errEl.textContent = data.error;
            errEl.style.display = 'block';
            return;
          }
          if (!res.ok) {
            errEl.textContent = data.error || 'Sign in failed.';
            errEl.style.display = 'block';
            return;
          }
          closeLoginModal();
          await refreshSession();
        } catch {
          errEl.textContent = 'Network error. Please try again.';
          errEl.style.display = 'block';
        }
      };
    }
  }

  function openLoginModal() {
    const bg = document.getElementById('ssgLoginModalBg');
    if (bg) {
      bg.classList.add('open');
      document.getElementById('ssgIdentInput')?.focus();
    }
  }

  function closeLoginModal() {
    const bg = document.getElementById('ssgLoginModalBg');
    if (bg) bg.classList.remove('open');
  }

  // Intercept 401 from POST /api/v1/slides-quiz so logged-out students are prompted cleanly
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await originalFetch(input, init);
    const url = typeof input === 'string' ? input : input?.url || '';
    const method = (init?.method || 'GET').toUpperCase();
    if (url.includes('/api/v1/slides-quiz') && method === 'POST' && res.status === 401) {
      openLoginModal();
    }
    return res;
  };

  const isLivePreview = () => Boolean(globalThis.__SSG_LIVE_PREVIEW__?.enabled);

  function mountPreviewBanner() {
    let banner = document.getElementById('ssgAuthBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'ssgAuthBanner';
      banner.className = 'ssg-auth-banner';
      document.body.prepend(banner);
    }
    banner.setAttribute('data-no-glossary', 'true');
    banner.innerHTML = `
      <span><strong>Live Preview</strong> &nbsp;·&nbsp; Student PIN bypassed — End-of-Lesson Check responses are graded locally and not saved.</span>
      <span style="font-size:0.78rem; color:#38bdf8; font-weight:700;">Preview Mode</span>
    `;
  }

  window.StudyAuth = {
    refreshSession: () => (isLivePreview() ? Promise.resolve(null) : refreshSession()),
    openLoginModal: () => {
      if (!isLivePreview()) openLoginModal();
    },
    getStudent: () => (isLivePreview() ? null : currentStudent)
  };

  const boot = () => {
    if (isLivePreview()) {
      mountPreviewBanner();
      return;
    }
    mountBannerAndModal();
    refreshSession();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
