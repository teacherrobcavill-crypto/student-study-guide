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

  /**
   * Headless Student Auth & Session client with an injectable fetch adapter.
   * No DOM reach-in and no global window.fetch monkey-patching.
   */
  function createStudyAuthClient({ fetchImpl } = {}) {
    const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    let currentStudent = null;
    const listeners = new Set();

    function notify() {
      for (const fn of listeners) {
        try {
          fn(currentStudent);
        } catch {}
      }
    }

    function setStudent(next) {
      currentStudent = next || null;
      notify();
      return currentStudent;
    }

    async function refreshSession() {
      if (!doFetch) return setStudent(null);
      try {
        const res = await doFetch('/api/v1/auth/student', { credentials: 'same-origin' });
        if (res.ok) {
          const data = await res.json();
          return setStudent(data.authenticated ? data.student : null);
        }
        return setStudent(null);
      } catch {
        return setStudent(null);
      }
    }

    async function signIn({ identifier = '', email = '', pin = '' } = {}) {
      if (!doFetch) {
        return { ok: false, needsEmail: false, error: 'Fetch client unavailable.' };
      }
      try {
        const res = await doFetch('/api/v1/auth/student', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            identifier: String(identifier).trim(),
            email: String(email).trim(),
            pin: String(pin).trim()
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 409 && data.needsEmail) {
          return {
            ok: false,
            needsEmail: true,
            error: data.error || 'Multiple students share that name. Please enter your school email.'
          };
        }
        if (!res.ok) {
          return { ok: false, needsEmail: false, error: data.error || 'Sign in failed.' };
        }
        const student = data.student || (await refreshSession());
        if (data.student) setStudent(data.student);
        return { ok: true, needsEmail: false, student };
      } catch {
        return { ok: false, needsEmail: false, error: 'Network error. Please try again.' };
      }
    }

    async function signOut() {
      if (doFetch) {
        try {
          await doFetch('/api/v1/auth/student', { method: 'DELETE', credentials: 'same-origin' });
        } catch {}
      }
      return setStudent(null);
    }

    function subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    return {
      getStudent: () => currentStudent,
      refreshSession,
      signIn,
      signOut,
      subscribe
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createStudyAuthClient };
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.StudyAuth) return;

  const client = createStudyAuthClient();

  function renderBanner(student) {
    const banner = document.getElementById('ssgAuthBanner');
    if (!banner) return;

    if (student) {
      banner.innerHTML = `
        <span><a href="/">← Study Guide Hub</a> &nbsp;·&nbsp; Signed in as <strong>${escHtml(student.name)}</strong></span>
        <button class="hu-btn small" type="button" id="ssgSignOutBtn">Sign Out</button>
      `;
      const signOutBtn = document.getElementById('ssgSignOutBtn');
      if (signOutBtn) signOutBtn.onclick = () => client.signOut();
    } else {
      banner.innerHTML = `
        <span><a href="/">← Study Guide Hub</a> &nbsp;·&nbsp; Reading mode — sign in with your Name + 4-digit PIN to submit quizzes or view saved answers.</span>
        <button class="hu-btn small primary" type="button" id="ssgOpenLoginBtn">Student Sign In</button>
      `;
      const loginBtn = document.getElementById('ssgOpenLoginBtn');
      if (loginBtn) loginBtn.onclick = openLoginModal;
    }
  }

  client.subscribe((student) => {
    renderBanner(student);
    window.dispatchEvent(new CustomEvent('ssg:auth-changed', {
      detail: { student }
    }));
  });

  function mountBannerAndModal() {
    if (document.body?.dataset?.studyAuthUi === 'custom') return;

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

        const result = await client.signIn({ identifier, email, pin });
        if (result.needsEmail) {
          emailInput.style.display = 'block';
          emailInput.required = true;
          emailInput.focus();
          errEl.textContent = result.error;
          errEl.style.display = 'block';
          return;
        }
        if (!result.ok) {
          errEl.textContent = result.error || 'Sign in failed.';
          errEl.style.display = 'block';
          return;
        }
        closeLoginModal();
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

  window.StudyAuth = {
    createStudyAuthClient,
    refreshSession: client.refreshSession,
    signIn: client.signIn,
    signOut: client.signOut,
    subscribe: client.subscribe,
    getStudent: client.getStudent,
    openLoginModal,
    closeLoginModal
  };

  const boot = () => {
    mountBannerAndModal();
    client.refreshSession();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
