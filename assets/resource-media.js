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

  function getYouTubeThumbUrls(video) {
    const ytId = video?.provider === 'youtube' ? extractYouTubeId(video.embedUrl) : null;
    const thumbUrl = video?.poster || (ytId ? `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/maxresdefault.jpg` : '');
    const fallbackUrl = !video?.poster && ytId ? `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg` : '';
    return { ytId, thumbUrl, fallbackUrl };
  }

  function getProviderLabel(provider, variant = 'shell') {
    if (provider === 'youtube') return 'YouTube (No-Cookie)';
    if (provider === 'r2') return variant === 'hub' ? 'R2 Video' : 'Cloudflare R2 Video';
    return 'Cloudflare Stream';
  }

  function attachVideoThumbFallbacks(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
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

  function renderVideoPlayerHtml(video, options = {}) {
    const loaded = Boolean(options.loaded);
    const variant = options.variant === 'hub' ? 'hub' : 'shell';
    const compact = Boolean(options.compact);
    const playAttr = options.playAttr || (variant === 'hub' ? 'data-play-video' : 'data-shell-play-video');
    const providerBadge = getProviderLabel(video?.provider, variant);

    if (!loaded) {
      const { thumbUrl, fallbackUrl } = getYouTubeThumbUrls(video);
      const thumbAttr = fallbackUrl ? `data-yt-fallback="${escHtml(fallbackUrl)}"` : '';
      if (variant === 'hub') {
        return `
          <button type="button" class="video-facade" ${playAttr}="${escHtml(video.id)}" aria-label="Play video: ${escHtml(video.title)}">
            ${thumbUrl ? `<img class="video-facade-thumb" src="${escHtml(thumbUrl)}" alt="" loading="lazy" decoding="async" ${thumbAttr} />` : ''}
            <span class="video-facade-scrim" aria-hidden="true"></span>
            <span class="video-facade-content">
              <span class="res-type">${escHtml(providerBadge)}${video.duration ? ` · ${escHtml(video.duration)}` : ''}</span>
              <span class="video-play-btn" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
              </span>
              <span style="font-size:0.76rem; color:#e2e8f0;">Click to play (no preload or autoplay)</span>
            </span>
          </button>
        `;
      }

      return `
        <button
          type="button"
          class="video-frame"
          ${playAttr}="${escHtml(video.id)}"
          aria-label="Play video: ${escHtml(video.title)}"
          style="${compact ? 'aspect-ratio:16/10; padding:14px;' : ''}"
        >
          ${thumbUrl ? `<img class="video-frame-thumb" src="${escHtml(thumbUrl)}" alt="" loading="lazy" decoding="async" ${thumbAttr} />` : ''}
          <span class="video-frame-scrim" aria-hidden="true"></span>
          <span class="video-frame-content">
            <span class="badge violet">${escHtml(providerBadge)}${video.duration ? ` · ${escHtml(video.duration)}` : ''}</span>
            <span style="font-weight:800; font-size:${compact ? '0.94rem' : '1.08rem'}; max-width:36ch;">${escHtml(video.title)}</span>
            <span class="play-circle" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </span>
            <span style="font-size:0.78rem; color:#e2e8f0;">Click to play (no preload or autoplay)</span>
          </span>
        </button>
      `;
    }

    const wrapClass = variant === 'hub' ? 'video-player-wrap' : 'video-embed-wrap';
    if (video?.provider === 'r2') {
      return `
        <div class="${wrapClass}">
          <video controls autoplay preload="metadata" playsinline src="${escHtml(video.embedUrl)}"></video>
        </div>
      `;
    }
    return `
      <div class="${wrapClass}">
        <iframe
          src="${escHtml(buildClickedEmbedUrl(video))}"
          title="${escHtml(video.title)}"
          referrerpolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          allowfullscreen
        ></iframe>
      </div>
    `;
  }

  function renderLessonResourceListHtml(resources, { loadedVideoIds = new Set(), compact = false } = {}) {
    if (!resources || resources.length === 0) {
      return `<div class="card-2" style="color:var(--muted); font-size:0.88rem;">No linked videos or downloads registered for this page yet.</div>`;
    }
    const videos = resources.filter((r) => r.category === 'Video');
    const files = resources.filter((r) => r.category !== 'Video');

    const videoHtml = videos
      .map((v) => {
        const playerInner = renderVideoPlayerHtml(v, {
          loaded: loadedVideoIds.has(v.id),
          variant: 'shell',
          compact
        });
        return `
          <div class="video-card">
            ${playerInner}
            ${compact ? '' : `<div style="padding:12px 14px; font-size:0.84rem; color:var(--muted);">${escHtml(v.description || '')}</div>`}
          </div>
        `;
      })
      .join('');

    const filesHtml = files
      .map((f) => {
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
      })
      .join('');

    return `<div style="display:flex; flex-direction:column; gap:14px;">${videoHtml}${filesHtml}</div>`;
  }

  const api = {
    escHtml,
    extractYouTubeId,
    buildClickedEmbedUrl,
    getYouTubeThumbUrls,
    getProviderLabel,
    attachVideoThumbFallbacks,
    renderVideoPlayerHtml,
    renderLessonResourceListHtml
  };

  globalThis.ResourceMedia = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
