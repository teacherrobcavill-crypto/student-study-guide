(() => {
  if (window.LessonShell) return;

  const THEME_STORAGE_KEY = 'ssg_theme_v1';

  const state = {
    isLesson: false,
    isAssessment: false,
    viewMode: 'slide', // 'slide' | 'study'
    smartboardMode: false,
    isFullscreen: false,
    lightMode: false,
    resourcesDrawerOpen: false,
    slideIndex: 0,
    slides: [],
    matchedResources: [],
    loadedVideoIds: new Set(),
    topicSlug: '',
    topicName: '',
    lessonKey: '',
    lessonTitle: '',
    lessonSubtitle: ''
  };

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function safeGetStorage(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function safeSetStorage(key, val) {
    try { localStorage.setItem(key, val); } catch {}
  }

  function showToast(msg) {
    let el = document.getElementById('shellToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'shellToast';
      el.className = 'shell-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => { el.style.display = 'none'; }, 3500);
  }

  function postThemeToFrame(iframe) {
    try {
      if (iframe?.contentWindow) {
        iframe.contentWindow.postMessage(
          { type: 'ssg:theme', light: state.lightMode },
          window.location.origin
        );
      }
    } catch {}
  }

  function syncLabFrameThemes() {
    document.querySelectorAll('iframe.lab-frame').forEach(postThemeToFrame);
  }

  function applyTheme(isLight) {
    state.lightMode = Boolean(isLight);
    document.body.classList.toggle('light', state.lightMode);
    const btn = document.getElementById('shellThemeBtn');
    if (btn) {
      btn.textContent = state.lightMode ? '☀️ Light Mode' : '🌙 Dark Mode';
      btn.setAttribute('aria-pressed', String(state.lightMode));
    }
    syncLabFrameThemes();
    window.dispatchEvent(new CustomEvent('ssg:theme-changed', { detail: { light: state.lightMode } }));
  }

  function openLightbox(src, caption = '') {
    if (!src) return;
    const lb = document.getElementById('shellLightbox');
    const img = document.getElementById('shellLightboxImg');
    const cap = document.getElementById('shellLightboxCap');
    if (!lb || !img) return;
    img.src = src;
    img.alt = caption || 'Zoomed diagram';
    if (cap) cap.textContent = caption || '';
    lb.classList.add('open');
    lb.setAttribute('aria-hidden', 'false');
    document.getElementById('shellLightboxCloseBtn')?.focus();
  }

  function closeLightbox() {
    const lb = document.getElementById('shellLightbox');
    if (!lb || !lb.classList.contains('open')) return;
    lb.classList.remove('open');
    lb.setAttribute('aria-hidden', 'true');
  }

  function mountShellChrome() {
    if (!document.getElementById('progressFill')) {
      const bar = document.createElement('div');
      bar.className = 'progress-bar';
      bar.innerHTML = `<div class="progress-fill" id="progressFill"></div>`;
      document.body.prepend(bar);
    }

    if (!document.getElementById('shellTopbar')) {
      const header = document.createElement('header');
      header.id = 'shellTopbar';
      header.className = 'topbar';
      header.setAttribute('data-no-glossary', 'true');

      const topicHref = state.topicSlug ? `/?topic=${encodeURIComponent(state.topicSlug)}` : '/';
      const topicAria = state.topicName ? `Back to ${state.topicName} on Study Guide Hub` : 'Back to Study Guide Hub';

      const controls = [];
      if (state.isLesson) {
        controls.push(`<button type="button" class="btn cyan-soft" id="shellToggleViewBtn" title="Switch between Slide Mode and Study View"></button>`);
      }
      controls.push(`<button type="button" class="btn violet-soft" id="shellOpenTermsBtn" aria-expanded="false">💡 Key Terms &amp; Quiz</button>`);
      controls.push(`<button type="button" class="btn amber-soft" id="shellOpenResBtn" aria-expanded="false">📦 Resources</button>`);
      if (state.isLesson) {
        controls.push(`<button type="button" class="btn" id="shellSmartboardBtn" aria-pressed="false" title="Toggle 1024×768 classroom Smartboard fill"></button>`);
      }
      controls.push(`<button type="button" class="btn" id="shellFullscreenBtn" aria-pressed="false" title="Toggle Fullscreen (F)"></button>`);
      controls.push(`<button type="button" class="btn" id="shellThemeBtn" aria-pressed="false" title="Toggle Light or Dark mode"></button>`);
      if (state.isAssessment) {
        controls.push(`<a class="btn violet-soft" href="/teacher.html">📊 Teacher Dashboard</a>`);
      }

      header.innerHTML = `
        <div class="brand">
          <a class="topic-pill" href="${escHtml(topicHref)}" aria-label="${escHtml(topicAria)}" title="${escHtml(topicAria)}">Topic</a>
          <div style="min-width:0;">
            <div class="brand-title">${escHtml(state.lessonTitle || document.title)}</div>
            <div class="brand-sub" id="brandSub">${escHtml(state.lessonSubtitle || '9MT0 A-Level Music Technology · Study Guide')}</div>
          </div>
        </div>
        <div class="topbar-actions">${controls.join('')}</div>
      `;

      const authBanner = document.getElementById('ssgAuthBanner');
      const progressBar = document.querySelector('.progress-bar');
      if (authBanner && authBanner.parentNode === document.body) {
        authBanner.insertAdjacentElement('afterend', header);
      } else if (progressBar && progressBar.parentNode === document.body) {
        progressBar.insertAdjacentElement('afterend', header);
      } else {
        document.body.prepend(header);
      }
    }

    if (!document.getElementById('shellDrawer')) {
      const backdrop = document.createElement('div');
      backdrop.id = 'shellDrawerBackdrop';
      backdrop.className = 'shell-drawer-backdrop';
      document.body.appendChild(backdrop);

      const drawer = document.createElement('aside');
      drawer.id = 'shellDrawer';
      drawer.className = 'shell-drawer';
      drawer.setAttribute('data-no-glossary', 'true');
      drawer.setAttribute('aria-hidden', 'true');
      drawer.setAttribute('aria-label', 'Linked Video and Downloads');
      drawer.innerHTML = `
        <div class="shell-drawer-head">
          <strong>📦 Linked Video &amp; Downloads</strong>
          <button type="button" class="btn small" id="shellDrawerCloseBtn">✕ Close</button>
        </div>
        <div class="shell-drawer-body" id="shellDrawerBody"></div>
      `;
      document.body.appendChild(drawer);

      backdrop.onclick = closeResourcesDrawer;
      document.getElementById('shellDrawerCloseBtn').onclick = closeResourcesDrawer;
    }

    if (!document.getElementById('shellLightbox')) {
      const lb = document.createElement('div');
      lb.id = 'shellLightbox';
      lb.className = 'shell-lightbox';
      lb.setAttribute('data-no-glossary', 'true');
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.setAttribute('aria-hidden', 'true');
      lb.setAttribute('aria-label', 'Enlarged image preview');
      lb.innerHTML = `
        <button type="button" class="btn shell-lightbox-close" id="shellLightboxCloseBtn">✕ Close</button>
        <img id="shellLightboxImg" src="" alt="" />
        <div class="shell-lightbox-cap" id="shellLightboxCap"></div>
      `;
      document.body.appendChild(lb);

      lb.addEventListener('click', (e) => {
        if (e.target === lb || e.target.id === 'shellLightboxCloseBtn') {
          closeLightbox();
        }
      });
    }

    wireTopbarButtons();
  }

  function updateTopbarReadouts() {
    const viewBtn = document.getElementById('shellToggleViewBtn');
    if (viewBtn) {
      viewBtn.textContent = state.viewMode === 'slide' ? '🖥️ Slide Mode' : '📄 Study View';
      viewBtn.setAttribute('aria-pressed', String(state.viewMode === 'study'));
    }

    const sbBtn = document.getElementById('shellSmartboardBtn');
    if (sbBtn) {
      sbBtn.textContent = state.smartboardMode ? '🖥️ 1024×768 Fill: On' : '🖥️ 1024×768 Fill: Off';
      sbBtn.classList.toggle('cyan-soft', state.smartboardMode);
      sbBtn.setAttribute('aria-pressed', String(state.smartboardMode));
    }

    const fsBtn = document.getElementById('shellFullscreenBtn');
    if (fsBtn) {
      fsBtn.textContent = state.isFullscreen ? '⛶ Fullscreen: On' : '⛶ Fullscreen: Off';
      fsBtn.classList.toggle('cyan-soft', state.isFullscreen);
      fsBtn.setAttribute('aria-pressed', String(state.isFullscreen));
    }

    const termsBtn = document.getElementById('shellOpenTermsBtn');
    if (termsBtn) {
      const huOpen = Boolean(window.HelpUnderstand?.isOpen?.());
      termsBtn.textContent = huOpen ? '💡 Key Terms & Practice Quiz: Open' : '💡 Key Terms & Practice Quiz';
      termsBtn.setAttribute('aria-expanded', String(huOpen));
    }

    const resBtn = document.getElementById('shellOpenResBtn');
    if (resBtn) {
      const n = state.matchedResources.length;
      const base = n > 0 ? `📦 Resources (${n})` : '📦 Resources';
      resBtn.textContent = state.resourcesDrawerOpen ? `${base}: Open` : base;
      resBtn.setAttribute('aria-expanded', String(state.resourcesDrawerOpen));
    }

    const themeBtn = document.getElementById('shellThemeBtn');
    if (themeBtn) {
      themeBtn.textContent = state.lightMode ? '☀️ Light Mode' : '🌙 Dark Mode';
      themeBtn.setAttribute('aria-pressed', String(state.lightMode));
    }
  }

  function wireTopbarButtons() {
    document.getElementById('shellToggleViewBtn')?.addEventListener('click', () => {
      setViewMode(state.viewMode === 'slide' ? 'study' : 'slide');
    });

    document.getElementById('shellOpenTermsBtn')?.addEventListener('click', () => {
      closeResourcesDrawer();
      if (window.HelpUnderstand?.isOpen?.()) {
        window.HelpUnderstand.closeDrawer();
      } else {
        window.HelpUnderstand?.openDrawer?.();
      }
    });

    document.getElementById('shellOpenResBtn')?.addEventListener('click', () => {
      if (state.resourcesDrawerOpen) {
        closeResourcesDrawer();
      } else {
        openResourcesDrawer();
      }
    });

    document.getElementById('shellSmartboardBtn')?.addEventListener('click', () => {
      state.smartboardMode = !state.smartboardMode;
      if (state.smartboardMode && state.viewMode !== 'slide') {
        state.viewMode = 'slide';
      }
      syncLessonLayout();
    });

    document.getElementById('shellFullscreenBtn')?.addEventListener('click', toggleFullscreen);

    document.getElementById('shellThemeBtn')?.addEventListener('click', () => {
      applyTheme(!state.lightMode);
      if (!globalThis.__SSG_LIVE_PREVIEW__?.enabled) {
        safeSetStorage(THEME_STORAGE_KEY, state.lightMode ? 'light' : 'dark');
      }
      postPreviewStateToParent();
    });
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        state.isFullscreen = true;
        if (state.isLesson) {
          state.smartboardMode = true;
          state.viewMode = 'slide';
        }
      } else {
        await document.exitFullscreen();
        state.isFullscreen = false;
      }
    } catch {
      if (state.isLesson) {
        state.smartboardMode = !state.smartboardMode;
        if (state.smartboardMode) state.viewMode = 'slide';
        showToast('Browser Fullscreen is restricted in this frame — toggled 1024×768 Fill instead.');
      } else {
        showToast('Browser Fullscreen is unavailable in this frame.');
      }
    }
    if (state.isLesson) syncLessonLayout();
    else updateTopbarReadouts();
  }

  function openResourcesDrawer() {
    window.HelpUnderstand?.closeDrawer?.();
    state.resourcesDrawerOpen = true;
    const drawer = document.getElementById('shellDrawer');
    const backdrop = document.getElementById('shellDrawerBackdrop');
    if (drawer) {
      drawer.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
    }
    if (backdrop) backdrop.classList.add('open');
    updateTopbarReadouts();
    renderResourcesContainers();
  }

  function closeResourcesDrawer() {
    if (!state.resourcesDrawerOpen) return;
    state.resourcesDrawerOpen = false;
    const drawer = document.getElementById('shellDrawer');
    const backdrop = document.getElementById('shellDrawerBackdrop');
    if (drawer) {
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
    }
    if (backdrop) backdrop.classList.remove('open');
    updateTopbarReadouts();
  }

  function hydrateLazyLabFrames(container) {
    if (!container) return;
    container.querySelectorAll('iframe.lab-frame[data-src]').forEach((iframe) => {
      if (iframe.dataset.placeholder === 'true') {
        if (!iframe.getAttribute('srcdoc')) {
          iframe.setAttribute(
            'srcdoc',
            '<!doctype html><html><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0f17;color:#94a3b8;font-family:system-ui,sans-serif;text-align:center;padding:24px;"><div><strong style="color:#38bdf8;display:block;margin-bottom:8px;">Optional Interactive Lab Frame Slot</strong><span>Point <code>data-src</code> to <code>/labs/&lt;lab-slug&gt;/index.html</code> and remove <code>data-placeholder=&quot;true&quot;</code> when authoring a Lesson with a lab.</span></div></body></html>'
          );
        }
        return;
      }
      if (!iframe.getAttribute('src')) {
        iframe.addEventListener('load', () => postThemeToFrame(iframe), { once: true });
        iframe.setAttribute('src', iframe.dataset.src);
      }
    });
  }

  function setupLessonDeck() {
    const slides = Array.from(document.querySelectorAll('.lesson-stage .slide'));
    state.slides = slides;
    if (slides.length === 0) return;

    slides.forEach((slide, idx) => {
      if (!slide.id) slide.id = `slide-${idx + 1}`;
      if (!slide.querySelector('.slide-meta')) {
        const meta = document.createElement('div');
        meta.className = 'slide-meta';
        meta.innerHTML = `
          <span class="badge">${escHtml(slide.dataset.badge || state.topicName || 'Lesson')}</span>
          <span class="slide-num">Slide ${idx + 1} of ${slides.length}</span>
        `;
        slide.prepend(meta);
      }
    });

    if (!document.getElementById('shellBottomBar')) {
      const nav = document.createElement('nav');
      nav.id = 'shellBottomBar';
      nav.className = 'deck-bottom-bar';
      nav.setAttribute('data-no-glossary', 'true');
      nav.setAttribute('aria-label', 'Presentation outline and slide navigation');

      const chipsHtml = slides.map((s, idx) => {
        const label = s.dataset.outline || `Slide ${idx + 1}`;
        return `
          <button type="button" role="tab" aria-selected="${idx === 0 ? 'true' : 'false'}" class="outline-chip ${idx === 0 ? 'active' : ''}" data-shell-jump="${idx}" title="${escHtml(`${idx + 1} · ${label}`)}">
            <span class="outline-chip-num">${idx + 1}</span>
            <span>${escHtml(label)}</span>
          </button>
        `;
      }).join('');

      nav.innerHTML = `
        <button type="button" class="btn" id="shellPrevSlideBtn">← Previous</button>
        <div class="outline-strip" role="tablist" aria-label="Slides outline">${chipsHtml}</div>
        <button type="button" class="btn primary" id="shellNextSlideBtn">Next →</button>
      `;
      document.body.appendChild(nav);

      document.getElementById('shellPrevSlideBtn').onclick = () => goToSlide(state.slideIndex - 1);
      document.getElementById('shellNextSlideBtn').onclick = () => goToSlide(state.slideIndex + 1);
      nav.querySelectorAll('[data-shell-jump]').forEach((chip) => {
        chip.onclick = () => {
          const idx = Number(chip.dataset.shellJump);
          if (state.viewMode === 'study') {
            state.slideIndex = idx;
            updateBottomOutlineBar();
            slides[idx]?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
            hydrateLazyLabFrames(slides[idx]);
          } else {
            goToSlide(idx);
          }
        };
      });
    }

    // Track active slide on scroll in Study View
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        if (state.viewMode !== 'study') return;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            hydrateLazyLabFrames(entry.target);
            const idx = slides.indexOf(entry.target);
            if (idx >= 0 && idx !== state.slideIndex) {
              state.slideIndex = idx;
              updateBottomOutlineBar();
            }
          }
        }
      }, { threshold: 0.35 });
      slides.forEach((s) => observer.observe(s));
    }

    // Wire optional lab fullscreen buttons
    document.querySelectorAll('[data-lab-fullscreen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wrap = btn.closest('.lab-embed');
        if (!wrap) return;
        const nextFs = !wrap.classList.contains('is-fullscreen');
        wrap.classList.toggle('is-fullscreen', nextFs);
        btn.textContent = nextFs ? '✕ Exit Fullscreen' : '⛶ Fullscreen Lab';
        btn.setAttribute('aria-pressed', String(nextFs));
        hydrateLazyLabFrames(wrap);
      });
    });

    const previewCfg = globalThis.__SSG_LIVE_PREVIEW__?.enabled ? globalThis.__SSG_LIVE_PREVIEW__ : null;
    const params = new URLSearchParams(window.location.search);
    if (previewCfg) {
      if (previewCfg.initialViewMode === 'study' || previewCfg.initialViewMode === 'slide') {
        state.viewMode = previewCfg.initialViewMode;
      }
      if (typeof previewCfg.initialSmartboardMode === 'boolean') {
        state.smartboardMode = previewCfg.initialSmartboardMode;
      }
      if (Number.isInteger(previewCfg.initialSlideIndex)) {
        state.slideIndex = Math.max(0, Math.min(previewCfg.initialSlideIndex, slides.length - 1));
      }
    } else {
      if (params.get('view') === 'study') state.viewMode = 'study';
      const initialSlide = Number(params.get('slide'));
      if (Number.isInteger(initialSlide) && initialSlide >= 1 && initialSlide <= slides.length) {
        state.slideIndex = initialSlide - 1;
      }
    }

    syncLessonLayout();
  }

  function postPreviewStateToParent() {
    if (!globalThis.__SSG_LIVE_PREVIEW__?.enabled) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(
          {
            type: 'ssg:preview-state',
            slideIndex: state.slideIndex,
            slidesCount: state.slides.length,
            viewMode: state.viewMode,
            smartboardMode: state.smartboardMode,
            lightMode: state.lightMode
          },
          window.location.origin
        );
      }
    } catch {}
  }

  function updateBottomOutlineBar() {
    const isStudy = state.viewMode === 'study';
    const prevBtn = document.getElementById('shellPrevSlideBtn');
    const nextBtn = document.getElementById('shellNextSlideBtn');
    if (prevBtn) prevBtn.disabled = isStudy || state.slideIndex === 0;
    if (nextBtn) nextBtn.disabled = isStudy || state.slideIndex >= state.slides.length - 1;

    document.querySelectorAll('[data-shell-jump]').forEach((chip, idx) => {
      const active = idx === state.slideIndex;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-selected', String(active));
    });

    const progressEl = document.getElementById('progressFill');
    if (progressEl && state.slides.length > 0) {
      const pct = isStudy ? 100 : Math.round(((state.slideIndex + 1) / state.slides.length) * 100);
      progressEl.style.width = `${pct}%`;
    }
  }

  function syncLessonLayout() {
    document.body.classList.toggle('slide-mode', state.viewMode === 'slide');
    document.body.classList.toggle('study-mode', state.viewMode === 'study');
    document.body.classList.toggle('smartboard-mode', state.smartboardMode);

    state.slides.forEach((slide, idx) => {
      const isActive = state.viewMode === 'study' || idx === state.slideIndex;
      slide.classList.toggle('active', isActive);
      if (isActive) hydrateLazyLabFrames(slide);
    });

    updateTopbarReadouts();
    updateBottomOutlineBar();
    postPreviewStateToParent();
    window.dispatchEvent(
      new CustomEvent('ssg:slide-changed', {
        detail: {
          slideIndex: state.slideIndex,
          viewMode: state.viewMode,
          smartboardMode: state.smartboardMode
        }
      })
    );
  }

  function goToSlide(index) {
    if (state.slides.length === 0) return;
    const clamped = Math.max(0, Math.min(index, state.slides.length - 1));
    state.slideIndex = clamped;
    syncLessonLayout();
    window.scrollTo?.({ top: 0, behavior: 'auto' });
  }

  function setViewMode(mode) {
    if (mode !== 'slide' && mode !== 'study') return;
    state.viewMode = mode;
    if (mode === 'study') state.smartboardMode = false;
    syncLessonLayout();
  }

  function extractYouTubeId(embedUrl) {
    const m = String(embedUrl || '').match(/youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : null;
  }

  function buildClickedEmbedUrl(video) {
    const base = String(video?.embedUrl || '');
    if (video?.provider !== 'youtube') return base;
    try {
      const u = new URL(base);
      u.searchParams.set('autoplay', '1');
      u.searchParams.set('rel', '0');
      u.searchParams.set('iv_load_policy', '3');
      return u.toString();
    } catch {
      return base;
    }
  }

  function attachVideoThumbFallbacks(root) {
    if (!root) return;
    root.querySelectorAll('img[data-yt-fallback]').forEach((img) => {
      const fallback = img.dataset.ytFallback;
      if (!fallback) return;
      const swap = () => {
        if (img.dataset.ytFallbackApplied === 'true') return;
        img.dataset.ytFallbackApplied = 'true';
        img.src = fallback;
      };
      img.addEventListener('error', swap, { once: true });
      img.addEventListener('load', () => {
        if (img.naturalWidth <= 120) swap();
      }, { once: true });
      if (img.complete && img.naturalWidth <= 120) swap();
    });
  }

  function renderResourceHtml(resources, compact = false) {
    if (!resources || resources.length === 0) {
      return `<div class="card-2" style="color:var(--muted); font-size:0.88rem;">No linked videos or downloads registered for this page yet.</div>`;
    }
    const videos = resources.filter((r) => r.category === 'Video');
    const files = resources.filter((r) => r.category !== 'Video');

    const videoHtml = videos.map((v) => {
      const loaded = state.loadedVideoIds.has(v.id);
      const providerBadge = v.provider === 'youtube'
        ? 'YouTube (No-Cookie)'
        : (v.provider === 'r2' ? 'Cloudflare R2 Video' : 'Cloudflare Stream');
      const ytId = v.provider === 'youtube' ? extractYouTubeId(v.embedUrl) : null;
      const thumbUrl = v.poster || (ytId ? `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/maxresdefault.jpg` : '');
      const fallbackUrl = !v.poster && ytId ? `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg` : '';

      let playerInner = '';
      if (!loaded) {
        playerInner = `
          <button
            type="button"
            class="video-frame"
            data-shell-play-video="${escHtml(v.id)}"
            aria-label="Play video: ${escHtml(v.title)}"
            style="${compact ? 'aspect-ratio:16/10; padding:14px;' : ''}"
          >
            ${thumbUrl ? `<img class="video-frame-thumb" src="${escHtml(thumbUrl)}" alt="" loading="lazy" decoding="async" ${fallbackUrl ? `data-yt-fallback="${escHtml(fallbackUrl)}"` : ''} />` : ''}
            <span class="video-frame-scrim" aria-hidden="true"></span>
            <span class="video-frame-content">
              <span class="badge violet">${escHtml(providerBadge)}${v.duration ? ` · ${escHtml(v.duration)}` : ''}</span>
              <span style="font-weight:800; font-size:${compact ? '0.94rem' : '1.08rem'}; max-width:36ch;">${escHtml(v.title)}</span>
              <span class="play-circle" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
              </span>
              <span style="font-size:0.78rem; color:#e2e8f0;">Click to play (no preload or autoplay)</span>
            </span>
          </button>
        `;
      } else if (v.provider === 'r2') {
        playerInner = `
          <div class="video-embed-wrap">
            <video controls autoplay preload="metadata" playsinline src="${escHtml(v.embedUrl)}"></video>
          </div>
        `;
      } else {
        playerInner = `
          <div class="video-embed-wrap">
            <iframe
              src="${escHtml(buildClickedEmbedUrl(v))}"
              title="${escHtml(v.title)}"
              referrerpolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowfullscreen
            ></iframe>
          </div>
        `;
      }

      return `
        <div class="video-card">
          ${playerInner}
          ${compact ? '' : `<div style="padding:12px 14px; font-size:0.84rem; color:var(--muted);">${escHtml(v.description || '')}</div>`}
        </div>
      `;
    }).join('');

    const filesHtml = files.map((f) => {
      const isLocal = String(f.url || '').startsWith('/');
      const hostLabel = isLocal ? 'Pages' : 'R2';
      const catBadgeClass = f.category === 'DAW Project'
        ? 'violet'
        : (f.category === 'Audio Stems' ? 'amber' : 'emerald');
      const linkAttrs = isLocal ? 'download' : 'target="_blank" rel="noopener noreferrer"';
      return `
        <div class="resource-row">
          <div style="min-width:0; flex:1;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:3px;">
              <span class="badge ${catBadgeClass}">${escHtml(f.category)}</span>
              <span style="font-size:0.76rem; color:var(--muted); font-weight:700;">${escHtml(f.size || '')}${f.size ? ' · ' : ''}${hostLabel}</span>
            </div>
            <div style="font-weight:800; font-size:0.9rem;">${escHtml(f.title)}</div>
            ${compact ? '' : `<div style="font-size:0.82rem; color:var(--muted);">${escHtml(f.description || '')}</div>`}
          </div>
          <a class="btn cyan-soft" href="${escHtml(f.url)}" ${linkAttrs}>⬇ Download</a>
        </div>
      `;
    }).join('');

    return `<div style="display:flex; flex-direction:column; gap:14px;">${videoHtml}${filesHtml}</div>`;
  }

  function renderResourcesContainers() {
    const drawerBody = document.getElementById('shellDrawerBody');
    if (drawerBody) {
      drawerBody.innerHTML = renderResourceHtml(state.matchedResources, true);
      attachVideoThumbFallbacks(drawerBody);
    }
    document.querySelectorAll('[data-lesson-resources]').forEach((el) => {
      el.innerHTML = renderResourceHtml(state.matchedResources, false);
      attachVideoThumbFallbacks(el);
    });
  }

  async function loadLinkedResources() {
    let all = [];
    try {
      const res = await fetch('/data/resources.json', { cache: 'no-cache' });
      if (res.ok) {
        const parsed = await res.json();
        if (Array.isArray(parsed)) all = parsed;
      }
    } catch {}

    const primary = all.filter((r) => Array.isArray(r.lessonKeys) && state.lessonKey && r.lessonKeys.includes(state.lessonKey));
    const secondary = all.filter((r) =>
      !primary.includes(r) &&
      Array.isArray(r.topicSlugs) &&
      state.topicSlug &&
      r.topicSlugs.includes(state.topicSlug)
    );
    let matched = [...primary, ...secondary];

    if (matched.length === 0) {
      const fallbackEl = document.getElementById('lesson-resources-fallback');
      if (fallbackEl) {
        try {
          const fb = JSON.parse(fallbackEl.textContent || '[]');
          if (Array.isArray(fb)) matched = fb;
        } catch {}
      }
    }

    state.matchedResources = matched;
    updateTopbarReadouts();
    renderResourcesContainers();
  }

  document.addEventListener('click', (e) => {
    if (globalThis.__SSG_LIVE_PREVIEW__?.enabled) {
      const navLink = e.target.closest('a[href]');
      if (navLink) {
        const href = navLink.getAttribute('href') || '';
        const isInternalNav =
          navLink.classList.contains('topic-pill') ||
          href === '/' ||
          href.startsWith('/?') ||
          href === '/teacher.html' ||
          href === '/studio.html';
        if (isInternalNav) {
          e.preventDefault();
          showToast('Navigation to other pages is disabled inside Live Preview.');
          return;
        }
      }
    }
    const zoomBtn = e.target.closest('[data-lightbox-src]');
    if (zoomBtn) {
      openLightbox(zoomBtn.dataset.lightboxSrc, zoomBtn.dataset.lightboxCaption || '');
      return;
    }
    const playBtn = e.target.closest('[data-shell-play-video]');
    if (playBtn) {
      state.loadedVideoIds.add(playBtn.dataset.shellPlayVideo);
      renderResourcesContainers();
    }
  });

  document.addEventListener('fullscreenchange', () => {
    state.isFullscreen = Boolean(document.fullscreenElement);
    updateTopbarReadouts();
  });

  window.addEventListener('hu:drawer-changed', updateTopbarReadouts);

  window.addEventListener('keydown', (e) => {
    const huOpen = Boolean(window.HelpUnderstand?.isOpen?.());
    const lb = document.getElementById('shellLightbox');
    const lbOpen = Boolean(lb && lb.classList.contains('open'));

    if (e.key === 'Escape' && !huOpen) {
      if (lbOpen) {
        e.preventDefault();
        closeLightbox();
        return;
      }
      const fsLab = document.querySelector('.lab-embed.is-fullscreen');
      if (fsLab) {
        e.preventDefault();
        fsLab.classList.remove('is-fullscreen');
        const btn = fsLab.querySelector('[data-lab-fullscreen]');
        if (btn) {
          btn.textContent = '⛶ Fullscreen Lab';
          btn.setAttribute('aria-pressed', 'false');
        }
        return;
      }
      if (state.resourcesDrawerOpen) {
        e.preventDefault();
        closeResourcesDrawer();
        return;
      }
    }

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) {
      return;
    }

    if (huOpen || state.resourcesDrawerOpen || lbOpen) return;

    if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      toggleFullscreen();
      return;
    }

    if (state.isLesson && state.viewMode === 'slide') {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToSlide(state.slideIndex + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToSlide(state.slideIndex - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goToSlide(state.slides.length - 1);
      }
    }
  }, true);

  function boot() {
    const ds = document.body.dataset || {};
    state.topicSlug = ds.topicSlug || '';
    state.topicName = ds.topicName || '';
    state.lessonKey = ds.lessonKey || '';
    state.lessonTitle = ds.lessonTitle || '';
    state.lessonSubtitle = ds.lessonSubtitle || '';
    state.isLesson = document.body.classList.contains('ssg-lesson-shell');
    state.isAssessment = document.body.classList.contains('ssg-assessment-shell');

    const previewCfg = globalThis.__SSG_LIVE_PREVIEW__?.enabled ? globalThis.__SSG_LIVE_PREVIEW__ : null;
    const initialLight =
      previewCfg && typeof previewCfg.initialLightMode === 'boolean'
        ? previewCfg.initialLightMode
        : safeGetStorage(THEME_STORAGE_KEY) === 'light';
    applyTheme(initialLight);
    mountShellChrome();
    if (state.isLesson) {
      setupLessonDeck();
    } else {
      updateTopbarReadouts();
    }
    loadLinkedResources();
  }

  window.LessonShell = {
    goToSlide,
    setViewMode,
    openResourcesDrawer,
    closeDrawer: closeResourcesDrawer,
    openLightbox,
    closeLightbox,
    getState: () => ({ ...state, slidesCount: state.slides.length })
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
