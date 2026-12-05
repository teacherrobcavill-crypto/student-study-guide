#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CANONICAL_TOPICS } from './validate-content.mjs';

const CANONICAL_TOPIC_MAP = new Map(CANONICAL_TOPICS.map((t) => [t.slug, t.name]));
const VALID_TYPES = new Set(['lesson', 'assessment']);
const VALID_YEARS = new Set(['Year 1', 'Year 2', 'Both']);
const VALID_COMPONENTS = new Set(['C1', 'C2', 'C3', 'C4']);
const VALID_AOS = new Set(['AoS1', 'AoS2', 'AoS3']);

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

export function buildCanonicalLessonKey({ topicSlug, type, lessonNumber }) {
  if (!isNonEmptyString(topicSlug) || !CANONICAL_TOPIC_MAP.has(topicSlug)) {
    throw new Error(`Unknown topicSlug "${topicSlug}" (must be one of the 18 canonical 9MT0 topics)`);
  }
  if (!VALID_TYPES.has(type)) {
    throw new Error(`Invalid type "${type}" (expected "lesson" or "assessment")`);
  }
  if (type === 'lesson') {
    const num = Number(lessonNumber);
    if (!Number.isInteger(num) || num < 1) {
      throw new Error(`Invalid lessonNumber "${lessonNumber}" (must be a positive integer)`);
    }
    return `${topicSlug}:lesson-${num}`;
  }
  return `${topicSlug}:assessment`;
}

export function buildCanonicalTargetUrl({ topicSlug, type, lessonNumber }) {
  const key = buildCanonicalLessonKey({ topicSlug, type, lessonNumber });
  const suffix = key.split(':')[1];
  return `/topics/${topicSlug}/${suffix}.html`;
}

function yamlScalar(val) {
  const str = String(val ?? '');
  if (/[:#\n\r"']|^\s|\s$/.test(str) || str === '') {
    return JSON.stringify(str);
  }
  return str;
}

function yamlArray(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return '[]';
  return `[${arr.map((item) => yamlScalar(item)).join(', ')}]`;
}

function normalizeChunks(queryResponse) {
  if (!queryResponse || typeof queryResponse !== 'object') return [];
  if (Array.isArray(queryResponse.results)) return queryResponse.results;
  if (queryResponse.by_tier && typeof queryResponse.by_tier === 'object') {
    const out = [];
    for (const [tierKey, chunks] of Object.entries(queryResponse.by_tier)) {
      if (!Array.isArray(chunks)) continue;
      for (const c of chunks) {
        out.push({ tier: Number(tierKey), ...c });
      }
    }
    return out;
  }
  return [];
}

function pickChunkText(chunk) {
  return String(chunk?.text ?? chunk?.content ?? chunk?.chunk_text ?? '').trim();
}

function pickChunkSource(chunk) {
  return String(chunk?.source ?? chunk?.source_file ?? chunk?.filename ?? 'unknown-source').trim();
}

export function formatSourcePackMarkdown({ meta, queryResponse }) {
  const lessonKey = buildCanonicalLessonKey(meta);
  const targetUrl = buildCanonicalTargetUrl(meta);
  const topicName = CANONICAL_TOPIC_MAP.get(meta.topicSlug);
  const chunks = normalizeChunks(queryResponse);
  const exportedAt = meta.exportedAt || new Date().toISOString();
  const components = Array.isArray(meta.components) && meta.components.length > 0 ? meta.components : ['C3'];
  const aos = Array.isArray(meta.aos) && meta.aos.length > 0 ? meta.aos : ['AoS1'];
  const year = VALID_YEARS.has(meta.year) ? meta.year : 'Year 1';
  const query = String(meta.query ?? queryResponse?.query ?? '').trim();

  const sourceCounts = new Map();
  for (const chunk of chunks) {
    const src = pickChunkSource(chunk);
    const prev = sourceCounts.get(src) || {
      source: src,
      tier: chunk.tier ?? '—',
      component: chunk.component || '—',
      aos: chunk.aos || '—',
      count: 0
    };
    prev.count += 1;
    sourceCounts.set(src, prev);
  }

  const declaredSources =
    Array.isArray(meta.sources) && meta.sources.length > 0
      ? meta.sources
      : Array.from(sourceCounts.keys());

  const frontmatter = [
    '---',
    `topicSlug: ${meta.topicSlug}`,
    `topicName: ${yamlScalar(topicName)}`,
    `type: ${meta.type}`,
    ...(meta.type === 'lesson' ? [`lessonNumber: ${Number(meta.lessonNumber)}`] : []),
    `lessonKey: ${lessonKey}`,
    `targetUrl: ${targetUrl}`,
    `title: ${yamlScalar(meta.title || `${topicName} · ${meta.type === 'lesson' ? `Lesson ${meta.lessonNumber}` : 'Assessment'}`)}`,
    `year: ${yamlScalar(year)}`,
    `components: ${yamlArray(components)}`,
    `aos: ${yamlArray(aos)}`,
    `query: ${yamlScalar(query)}`,
    `sources: ${yamlArray(declaredSources)}`,
    `chunkCount: ${chunks.length}`,
    `exportedAt: ${yamlScalar(exportedAt)}`,
    '---'
  ].join('\n');

  const lines = [
    frontmatter,
    '',
    `# Source Pack: ${meta.title || lessonKey}`,
    '',
    `- **Topic:** ${topicName} (\`${meta.topicSlug}\`)`,
    `- **Target:** \`${lessonKey}\` → \`${targetUrl}\``,
    `- **Focus Query:** ${query || '_(none)_'}`,
    ''
  ];

  if (isNonEmptyString(meta.teacherNotes)) {
    lines.push('## Teacher Notes', '', meta.teacherNotes.trim(), '');
  }

  lines.push(
    '## Source Index',
    '',
    '| Source | Tier | Component | AoS | Chunks |',
    '| --- | --- | --- | --- | --- |'
  );

  if (sourceCounts.size === 0) {
    for (const src of declaredSources) {
      lines.push(`| ${src} | — | — | — | 0 |`);
    }
  } else {
    for (const row of sourceCounts.values()) {
      lines.push(`| ${row.source} | ${row.tier} | ${row.component} | ${row.aos} | ${row.count} |`);
    }
  }

  lines.push('', '## Retrieved Chunks', '');

  chunks.forEach((chunk, index) => {
    const src = pickChunkSource(chunk);
    const tier = chunk.tier !== undefined && chunk.tier !== null ? `Tier ${chunk.tier}` : 'Tier ?';
    const comp = chunk.component || '—';
    const chunkAos = chunk.aos || '—';
    const score = typeof chunk.score === 'number' ? ` · score ${chunk.score.toFixed(2)}` : '';
    const chunkId = chunk.chunk_id || chunk.id || `chunk-${index + 1}`;
    const text = pickChunkText(chunk);

    lines.push(
      `### Chunk ${index + 1} · ${src} (${tier} · ${comp} · ${chunkAos}${score})`,
      `<!-- chunk_id: ${chunkId} | source: ${src} | tier: ${chunk.tier ?? ''} | component: ${comp} | aos: ${chunkAos} -->`,
      '',
      text,
      ''
    );
  });

  return `${lines.join('\n').trimEnd()}\n`;
}

function parseYamlValue(raw) {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (inQuotes) {
        if (ch === '\\' && i + 1 < inner.length) {
          current += inner[++i];
        } else if (ch === quoteChar) {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"' || ch === "'") {
        inQuotes = true;
        quoteChar = ch;
      } else if (ch === ',') {
        items.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim().length > 0) items.push(current.trim());
    return items;
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    try {
      if (trimmed.startsWith('"')) return JSON.parse(trimmed);
    } catch {
      // fall back to slice
    }
    return trimmed.slice(1, -1);
  }
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

export function parseSourcePackMarkdown(markdown) {
  const errors = [];
  const meta = {};
  const chunks = [];

  if (!isNonEmptyString(markdown)) {
    return { ok: false, errors: ['Source Pack markdown is empty'], meta, chunks };
  }

  const fmMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!fmMatch) {
    return { ok: false, errors: ['Source Pack missing YAML frontmatter (--- ... ---)'], meta, chunks };
  }

  const fmLines = fmMatch[1].split(/\r?\n/);
  const body = fmMatch[2];

  for (const line of fmLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    const val = trimmed.slice(colonIdx + 1);
    meta[key] = parseYamlValue(val);
  }

  if (!isNonEmptyString(meta.topicSlug) || !CANONICAL_TOPIC_MAP.has(meta.topicSlug)) {
    errors.push(`Invalid topicSlug "${meta.topicSlug}" (must be one of the 18 canonical 9MT0 topics)`);
  }
  if (!VALID_TYPES.has(meta.type)) {
    errors.push(`Invalid type "${meta.type}" (expected "lesson" or "assessment")`);
  }
  if (meta.type === 'lesson' && (!Number.isInteger(meta.lessonNumber) || meta.lessonNumber < 1)) {
    errors.push(`Invalid lessonNumber "${meta.lessonNumber}" (must be a positive integer)`);
  }
  if (errors.length === 0) {
    const expectedKey = buildCanonicalLessonKey(meta);
    const expectedUrl = buildCanonicalTargetUrl(meta);
    if (meta.lessonKey !== expectedKey) {
      errors.push(`lessonKey "${meta.lessonKey}" does not match expected "${expectedKey}"`);
    }
    if (meta.targetUrl !== expectedUrl) {
      errors.push(`targetUrl "${meta.targetUrl}" does not match expected "${expectedUrl}"`);
    }
  }
  if (!isNonEmptyString(meta.title)) {
    errors.push('title must be a non-empty string');
  }
  if (!Array.isArray(meta.sources)) {
    errors.push('sources must be an array');
  }
  if (!VALID_YEARS.has(meta.year)) {
    errors.push(`Invalid year "${meta.year}" (expected Year 1, Year 2, or Both)`);
  }
  if (!Array.isArray(meta.components) || meta.components.length === 0 || meta.components.some((c) => !VALID_COMPONENTS.has(c))) {
    errors.push('components must be a non-empty subset of [C1, C2, C3, C4]');
  }
  if (!Array.isArray(meta.aos) || meta.aos.length === 0 || meta.aos.some((a) => !VALID_AOS.has(a))) {
    errors.push('aos must be a non-empty subset of [AoS1, AoS2, AoS3]');
  }

  const chunkSectionMatch = body.match(/##\s+Retrieved Chunks\s*\r?\n([\s\S]*)$/i);
  if (chunkSectionMatch) {
    const chunkBody = chunkSectionMatch[1];
    const headingRe = /^###\s+Chunk\s+\d+\s+·\s+(.+)\s+\(([^()]*)\)\s*$/gm;
    const matches = [];
    let m;
    while ((m = headingRe.exec(chunkBody)) !== null) {
      matches.push({
        source: m[1].trim(),
        details: m[2].trim(),
        start: m.index,
        contentStart: headingRe.lastIndex
      });
    }
    for (let i = 0; i < matches.length; i++) {
      const cur = matches[i];
      const nextStart = i + 1 < matches.length ? matches[i + 1].start : chunkBody.length;
      const rawBlock = chunkBody.slice(cur.contentStart, nextStart).trim();
      const commentMatch = rawBlock.match(/^<!--([\s\S]*?)-->\s*/);
      let chunkMeta = {};
      let text = rawBlock;
      if (commentMatch) {
        text = rawBlock.slice(commentMatch[0].length).trim();
        for (const pair of commentMatch[1].split('|')) {
          const idx = pair.indexOf(':');
          if (idx === -1) continue;
          const k = pair.slice(0, idx).trim();
          const v = pair.slice(idx + 1).trim();
          chunkMeta[k] = v;
        }
      }
      const tierMatch = cur.details.match(/Tier\s+(\d+)/i);
      const tier =
        chunkMeta.tier !== undefined && chunkMeta.tier !== ''
          ? Number(chunkMeta.tier)
          : tierMatch
            ? Number(tierMatch[1])
            : null;
      chunks.push({
        chunk_id: chunkMeta.chunk_id || `chunk-${i + 1}`,
        source: chunkMeta.source || cur.source,
        tier,
        component: chunkMeta.component || null,
        aos: chunkMeta.aos || null,
        text
      });
    }
  }

  if (chunks.length === 0) {
    errors.push('Source Pack must contain at least one chunk under "## Retrieved Chunks"');
  }

  return {
    ok: errors.length === 0,
    errors,
    meta,
    chunks
  };
}

function normalizeBaseUrl(apiUrl) {
  return String(apiUrl || process.env.RAG_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
}

function buildAuthHeaders(apiKey, extra = {}) {
  const headers = { Accept: 'application/json', ...extra };
  const resolvedKey = apiKey ?? process.env.RAG_API_KEY;
  if (isNonEmptyString(resolvedKey)) {
    headers['X-API-Key'] = resolvedKey.trim();
  }
  return headers;
}

export async function fetchRagSources({
  apiUrl,
  apiKey,
  component,
  aos,
  tier,
  fetchImpl = globalThis.fetch
} = {}) {
  const base = normalizeBaseUrl(apiUrl);
  const params = new URLSearchParams();
  if (isNonEmptyString(component)) params.set('component', component.trim());
  if (isNonEmptyString(aos)) params.set('aos', aos.trim());
  if (tier !== undefined && tier !== null && String(tier).trim() !== '') {
    params.set('tier', String(tier).trim());
  }
  const qs = params.toString();
  const url = `${base}/api/v1/rag/sources${qs ? `?${qs}` : ''}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: buildAuthHeaders(apiKey)
  });
  if (!res.ok) {
    const body = typeof res.text === 'function' ? await res.text() : '';
    throw new Error(`GET /api/v1/rag/sources failed (${res.status}): ${body || 'HTTP error'}`);
  }
  return res.json();
}

export async function queryRagChunks({
  apiUrl,
  apiKey,
  query,
  sources,
  component,
  aos,
  tiers,
  perTierLimit,
  fetchImpl = globalThis.fetch
} = {}) {
  if (!isNonEmptyString(query)) {
    throw new Error('query is required and must be non-empty');
  }
  const base = normalizeBaseUrl(apiUrl);
  const payload = { query: query.trim() };
  if (isNonEmptyString(component)) payload.component = component.trim();
  if (isNonEmptyString(aos)) payload.aos = aos.trim();
  if (Array.isArray(tiers) && tiers.length > 0) {
    payload.tiers = tiers.map((t) => Number(t)).filter((t) => Number.isInteger(t));
  }
  if (perTierLimit !== undefined && perTierLimit !== null && Number.isInteger(Number(perTierLimit))) {
    payload.per_tier_limit = Number(perTierLimit);
  }
  if (Array.isArray(sources)) {
    const cleanSources = sources.map((s) => String(s).trim()).filter(Boolean);
    if (cleanSources.length > 0) {
      payload.sources = cleanSources;
    }
  }

  const res = await fetchImpl(`${base}/api/v1/rag/query`, {
    method: 'POST',
    headers: buildAuthHeaders(apiKey, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const body = typeof res.text === 'function' ? await res.text() : '';
    throw new Error(`POST /api/v1/rag/query failed (${res.status}): ${body || 'HTTP error'}`);
  }
  return res.json();
}

function defaultExportFilename({ topicSlug, type, lessonNumber }) {
  const key = buildCanonicalLessonKey({ topicSlug, type, lessonNumber });
  return `${key.replace(':', '-')}.md`;
}

function renderExporterUiHtml() {
  const topicOptions = CANONICAL_TOPICS.map(
    (t) => `<option value="${t.slug}">${t.name} (${t.slug})</option>`
  ).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Mac Studio RAG · Source Pack Exporter</title>
  <style>
    :root { color-scheme: dark; --bg: #0b1120; --panel: #111827; --border: #263248; --text: #e5edf7; --muted: #94a3b8; --accent: #38bdf8; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); padding: 20px; }
    h1 { margin: 0 0 6px; font-size: 1.35rem; }
    .sub { color: var(--muted); margin: 0 0 18px; font-size: 0.92rem; }
    .layout { display: grid; grid-template-columns: minmax(280px, 380px) 1fr; gap: 18px; align-items: start; }
    @media (max-width: 900px) { .layout { grid-template-columns: 1fr; } }
    .panel { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
    label { display: block; font-size: 0.82rem; color: var(--muted); margin: 10px 0 4px; }
    input, select, textarea { width: 100%; background: #0f172a; color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; font: inherit; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
    .chip { display: inline-flex; align-items: center; gap: 5px; font-size: 0.84rem; background: #0f172a; border: 1px solid var(--border); border-radius: 999px; padding: 4px 10px; }
    .chip input { width: auto; margin: 0; }
    .sources-list { max-height: 360px; overflow: auto; display: grid; gap: 6px; margin-top: 10px; }
    .source-row { display: flex; align-items: flex-start; gap: 8px; padding: 8px; border: 1px solid var(--border); border-radius: 8px; background: #0f172a; font-size: 0.86rem; }
    .source-row input { width: auto; margin-top: 2px; }
    .actions { display: flex; gap: 10px; margin-top: 14px; flex-wrap: wrap; }
    button { background: var(--accent); color: #082f49; border: 0; border-radius: 8px; padding: 9px 14px; font-weight: 700; cursor: pointer; }
    button.secondary { background: #1e293b; color: var(--text); border: 1px solid var(--border); }
    pre { white-space: pre-wrap; word-break: break-word; background: #0f172a; border: 1px solid var(--border); border-radius: 8px; padding: 12px; max-height: 480px; overflow: auto; font-size: 0.82rem; }
    .status { font-size: 0.85rem; color: var(--muted); margin-top: 8px; }
  </style>
</head>
<body>
  <h1>Mac Studio RAG · Source Pack Exporter</h1>
  <p class="sub">Select indexed RAG sources, preview retrieved chunks, and export a curated Source Pack (.md) for Antigravity's <code>author-lesson</code> skill.</p>
  <div class="layout">
    <section class="panel">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>1. RAG Sources</strong>
        <button type="button" class="secondary" id="refreshBtn">Refresh</button>
      </div>
      <label for="sourceSearch">Filter sources</label>
      <input id="sourceSearch" placeholder="Search filename, tier, component..." />
      <div id="sourcesList" class="sources-list">Loading sources...</div>
    </section>
    <section class="panel">
      <strong>2. Target Topic / Lesson &amp; Query</strong>
      <div class="row">
        <div>
          <label for="topicSlug">Canonical 9MT0 Topic</label>
          <select id="topicSlug">${topicOptions}</select>
        </div>
        <div>
          <label for="itemType">Type</label>
          <select id="itemType">
            <option value="lesson">Lesson</option>
            <option value="assessment">Assessment</option>
          </select>
        </div>
      </div>
      <div class="row">
        <div>
          <label for="lessonNumber">Lesson Number</label>
          <input id="lessonNumber" type="number" min="1" value="1" />
        </div>
        <div>
          <label for="year">Year</label>
          <select id="year">
            <option value="Year 1">Year 1</option>
            <option value="Year 2">Year 2</option>
            <option value="Both">Both</option>
          </select>
        </div>
      </div>
      <label for="title">Lesson / Assessment Title</label>
      <input id="title" placeholder="e.g. Compression Parameters & Ballistics" />
      <div class="row">
        <div>
          <label>Components</label>
          <div class="chips" id="compChips">
            <label class="chip"><input type="checkbox" value="C1" />C1</label>
            <label class="chip"><input type="checkbox" value="C2" />C2</label>
            <label class="chip"><input type="checkbox" value="C3" checked />C3</label>
            <label class="chip"><input type="checkbox" value="C4" checked />C4</label>
          </div>
        </div>
        <div>
          <label>Areas of Study</label>
          <div class="chips" id="aosChips">
            <label class="chip"><input type="checkbox" value="AoS1" checked />AoS1</label>
            <label class="chip"><input type="checkbox" value="AoS2" />AoS2</label>
            <label class="chip"><input type="checkbox" value="AoS3" />AoS3</label>
          </div>
        </div>
      </div>
      <label for="query">Focus Query</label>
      <textarea id="query" rows="2" placeholder="e.g. compressor threshold ratio attack release knee makeup gain"></textarea>
      <label for="teacherNotes">Teacher Notes (optional)</label>
      <textarea id="teacherNotes" rows="2" placeholder="Specific exam angles, audio examples, or labs to include..."></textarea>
      <div class="actions">
        <button type="button" class="secondary" id="previewBtn">Preview Chunks</button>
        <button type="button" id="exportBtn">Export Source Pack (.md)</button>
      </div>
      <div id="status" class="status"></div>
      <pre id="output">Preview or export output will appear here.</pre>
    </section>
  </div>
  <script>
    let allSources = [];
    const selected = new Set();
    const el = (id) => document.getElementById(id);

    function renderSources() {
      const q = el('sourceSearch').value.trim().toLowerCase();
      const filtered = allSources.filter((s) =>
        !q || [s.source, 'tier ' + s.tier, s.component, s.aos].join(' ').toLowerCase().includes(q)
      );
      el('sourcesList').innerHTML = filtered.length
        ? filtered.map((s) => {
            const checked = selected.has(s.source) ? 'checked' : '';
            return '<label class="source-row"><input type="checkbox" data-src="' + s.source.replace(/"/g, '&quot;') + '" ' + checked + ' />' +
              '<div><div><strong>' + s.source + '</strong></div><div style="color:#94a3b8;font-size:0.78rem;">Tier ' +
              (s.tier ?? '?') + ' · ' + (s.component || '—') + ' · ' + (s.aos || '—') + ' · ' + (s.chunk_count ?? 0) + ' chunks</div></div></label>';
          }).join('')
        : '<div class="status">No matching sources found.</div>';
      el('sourcesList').querySelectorAll('input[data-src]').forEach((cb) => {
        cb.addEventListener('change', () => {
          if (cb.checked) selected.add(cb.dataset.src);
          else selected.delete(cb.dataset.src);
        });
      });
    }

    async function loadSources() {
      el('status').textContent = 'Loading RAG sources...';
      try {
        const res = await fetch('/api/sources');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load sources');
        allSources = data.sources || [];
        renderSources();
        el('status').textContent = 'Loaded ' + allSources.length + ' source(s).';
      } catch (err) {
        el('status').textContent = 'Error: ' + err.message;
      }
    }

    function collectPayload() {
      const components = Array.from(el('compChips').querySelectorAll('input:checked')).map((i) => i.value);
      const aos = Array.from(el('aosChips').querySelectorAll('input:checked')).map((i) => i.value);
      return {
        topicSlug: el('topicSlug').value,
        type: el('itemType').value,
        lessonNumber: Number(el('lessonNumber').value || 1),
        title: el('title').value.trim(),
        year: el('year').value,
        components,
        aos,
        query: el('query').value.trim(),
        teacherNotes: el('teacherNotes').value.trim(),
        sources: Array.from(selected)
      };
    }

    el('sourceSearch').addEventListener('input', renderSources);
    el('refreshBtn').addEventListener('click', loadSources);
    el('previewBtn').addEventListener('click', async () => {
      el('status').textContent = 'Querying RAG chunks...';
      const res = await fetch('/api/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(collectPayload()) });
      const data = await res.json();
      el('status').textContent = res.ok ? 'Retrieved ' + (data.total_chunks ?? (data.results || []).length) + ' chunk(s).' : 'Error: ' + (data.error || res.status);
      el('output').textContent = JSON.stringify(data, null, 2);
    });
    el('exportBtn').addEventListener('click', async () => {
      el('status').textContent = 'Generating Source Pack...';
      const res = await fetch('/api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(collectPayload()) });
      const data = await res.json();
      if (!res.ok) { el('status').textContent = 'Error: ' + (data.error || res.status); return; }
      el('output').textContent = data.markdown;
      el('status').textContent = data.savedPath ? 'Saved to ' + data.savedPath : 'Exported ' + data.filename;
      const blob = new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = data.filename;
      a.click();
    });
    loadSources();
  </script>
</body>
</html>`;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

export async function startExporterServer({
  apiUrl,
  apiKey,
  host = '127.0.0.1',
  port = 4173,
  outDir = null,
  fetchImpl = globalThis.fetch
} = {}) {
  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${host}`);
    try {
      if (req.method === 'GET' && reqUrl.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderExporterUiHtml());
        return;
      }

      if (req.method === 'GET' && reqUrl.pathname === '/api/sources') {
        const data = await fetchRagSources({
          apiUrl,
          apiKey,
          component: reqUrl.searchParams.get('component') || undefined,
          aos: reqUrl.searchParams.get('aos') || undefined,
          tier: reqUrl.searchParams.get('tier') || undefined,
          fetchImpl
        });
        sendJson(res, 200, data);
        return;
      }

      const queryFromRequestBody = (body) =>
        queryRagChunks({
          apiUrl,
          apiKey,
          query: body.query,
          sources: body.sources,
          component: body.filterComponent || undefined,
          aos: body.filterAos || undefined,
          tiers: body.tiers,
          perTierLimit: body.perTierLimit,
          fetchImpl
        });

      if (req.method === 'POST' && reqUrl.pathname === '/api/preview') {
        const body = await readJsonBody(req);
        const data = await queryFromRequestBody(body);
        sendJson(res, 200, data);
        return;
      }

      if (req.method === 'POST' && reqUrl.pathname === '/api/export') {
        const body = await readJsonBody(req);
        const queryResponse = await queryFromRequestBody(body);
        const chunks = normalizeChunks(queryResponse);
        if (chunks.length === 0) {
          throw new Error('RAG query returned 0 chunks; broaden your query or selected sources before exporting.');
        }
        const markdown = formatSourcePackMarkdown({ meta: body, queryResponse });
        const filename = defaultExportFilename(body);
        let savedPath = null;
        if (isNonEmptyString(outDir)) {
          fs.mkdirSync(outDir, { recursive: true });
          savedPath = path.join(outDir, filename);
          fs.writeFileSync(savedPath, markdown, 'utf8');
        }
        sendJson(res, 200, { filename, savedPath, markdown });
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;

  return {
    server,
    port: actualPort,
    url: `http://${host}:${actualPort}`,
    close: () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
  };
}

function getArg(args, flag, fallback = undefined) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

function splitCsv(val) {
  if (!isNonEmptyString(val)) return [];
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function runCli() {
  const args = process.argv.slice(2);
  const apiUrl = getArg(args, '--api-url', process.env.RAG_API_URL || 'http://127.0.0.1:8000');
  const apiKey = getArg(args, '--api-key', process.env.RAG_API_KEY);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(
      [
        'Usage:',
        '  node scripts/export-source-pack.mjs --ui [--port 4173] [--out-dir source-packs] [--api-url http://127.0.0.1:8000]',
        '  node scripts/export-source-pack.mjs --list-sources [--component C3] [--aos AoS1] [--tier 0]',
        '  node scripts/export-source-pack.mjs --topic <slug> --type <lesson|assessment> [--lesson <n>] --query "<focus>" [--sources "a.pdf,b.pdf"] [--out file.md]',
        '  node scripts/export-source-pack.mjs --validate <source-pack.md>'
      ].join('\n')
    );
    return;
  }

  const validateFile = getArg(args, '--validate');
  if (validateFile) {
    const raw = fs.readFileSync(path.resolve(validateFile), 'utf8');
    const parsed = parseSourcePackMarkdown(raw);
    if (!parsed.ok) {
      console.error(`Source Pack validation failed (${parsed.errors.length} error(s)):`);
      for (const e of parsed.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    console.log(
      `Source Pack valid: ${parsed.meta.lessonKey} (${parsed.chunks.length} chunk(s) from ${(parsed.meta.sources || []).length} source(s)).`
    );
    return;
  }

  if (args.includes('--ui')) {
    const port = Number(getArg(args, '--port', '4173'));
    const outDir = getArg(args, '--out-dir', null);
    const handle = await startExporterServer({ apiUrl, apiKey, port, outDir });
    console.log(`Source Pack Exporter UI listening at ${handle.url} (RAG API: ${apiUrl})`);
    return;
  }

  if (args.includes('--list-sources')) {
    const res = await fetchRagSources({
      apiUrl,
      apiKey,
      component: getArg(args, '--component'),
      aos: getArg(args, '--aos'),
      tier: getArg(args, '--tier')
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  const topicSlug = getArg(args, '--topic');
  const type = getArg(args, '--type', 'lesson');
  const lessonNumber = Number(getArg(args, '--lesson', '1'));
  const query = getArg(args, '--query');
  const sources = splitCsv(getArg(args, '--sources'));
  const components = splitCsv(getArg(args, '--components', 'C3'));
  const aos = splitCsv(getArg(args, '--aos-list', 'AoS1'));
  const tiers = splitCsv(getArg(args, '--tiers')).map(Number);
  const perTierLimit = getArg(args, '--per-tier-limit');
  const title = getArg(args, '--title');
  const year = getArg(args, '--year', 'Year 1');
  const teacherNotes = getArg(args, '--notes');
  const outPath = getArg(args, '--out');

  const queryResponse = await queryRagChunks({
    apiUrl,
    apiKey,
    query,
    sources,
    component: getArg(args, '--component'),
    aos: getArg(args, '--aos'),
    tiers: tiers.length > 0 ? tiers : undefined,
    perTierLimit: perTierLimit ? Number(perTierLimit) : undefined
  });

  const chunks = normalizeChunks(queryResponse);
  if (chunks.length === 0) {
    throw new Error('RAG query returned 0 chunks; broaden your query or selected sources before exporting.');
  }

  const md = formatSourcePackMarkdown({
    meta: { topicSlug, type, lessonNumber, title, year, components, aos, query, sources, teacherNotes },
    queryResponse
  });

  if (outPath) {
    const resolved = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, md, 'utf8');
    console.log(`Wrote Source Pack to ${resolved}`);
  } else {
    process.stdout.write(md);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}


