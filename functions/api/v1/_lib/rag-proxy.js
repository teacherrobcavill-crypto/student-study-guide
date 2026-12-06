import { jsonResponse, requireTeacher } from './auth.js';
import { TOPIC_MAP } from './content-contract.js';

export function getRagConfig(env) {
  const rawUrl = String(env?.RAG_API_URL || '').trim().replace(/\/+$/, '');
  const apiUrl = rawUrl.replace(/\/api\/v1(?:\/rag(?:\/(?:sources|query|draft))?)?$/i, '');
  const apiKey = String(env?.RAG_API_KEY || '').trim();
  return { apiUrl, apiKey, configured: Boolean(apiUrl) };
}

export async function callRagUpstream(env, path, { method = 'GET', body = null, fetchImpl = fetch } = {}) {
  const { apiUrl, apiKey, configured } = getRagConfig(env);
  if (!configured) {
    return {
      ok: false,
      status: 503,
      data: {
        error: 'RAG_API_URL is not configured in Cloudflare Pages environment variables.',
        code: 'RAG_NOT_CONFIGURED'
      }
    };
  }

  const headers = { Accept: 'application/json' };
  if (apiKey) headers['X-API-Key'] = apiKey;
  if (body !== null) headers['Content-Type'] = 'application/json';

  try {
    const res = await fetchImpl(`${apiUrl}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { error: text || `Upstream returned HTTP ${res.status}` };
    }
    if (!res.ok && !parsed.error && parsed.detail) {
      parsed = { ...parsed, error: typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail) };
    }
    return { ok: res.ok, status: res.status, data: parsed };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: {
        error: `Could not reach Mac Studio RAG service (${err?.message || 'network error'}). Make sure cloudflared and mac-studio-automarker are running.`,
        code: 'RAG_UNREACHABLE'
      }
    };
  }
}

export async function proxyRagRequest(request, env, path, { method = 'GET', body = null } = {}) {
  const denied = await requireTeacher(request, env);
  if (denied) return denied;

  const res = await callRagUpstream(env, path, { method, body });
  return jsonResponse(res.data, res.status);
}

const DISCOVERY_QUERIES = [
  'A-Level Music Technology 9MT0 recording microphones mixing EQ compression effects',
  'synthesis oscillator filter envelope acoustics history eras digital audio MIDI',
  'mark scheme specification assessment rubric Component 1 2 3 4 Area of Study'
];

export function aggregateSourcesFromChunks(chunks) {
  const grouped = new Map();
  const seenChunks = new Set();

  for (const c of chunks || []) {
    if (!c || typeof c !== 'object') continue;
    const src = String(c.source || 'unknown').trim() || 'unknown';
    const chunkKey = `${src}::${c.chunk ?? String(c.text || '').slice(0, 64)}`;
    if (seenChunks.has(chunkKey)) continue;
    seenChunks.add(chunkKey);

    let entry = grouped.get(src);
    if (!entry) {
      entry = {
        source: src,
        tier: null,
        components: new Set(),
        aos_list: new Set(),
        chunk_count: 0
      };
      grouped.set(src, entry);
    }

    if (typeof c.tier === 'number' && (entry.tier === null || c.tier < entry.tier)) {
      entry.tier = c.tier;
    }
    if (c.component) entry.components.add(String(c.component));
    if (c.aos) entry.aos_list.add(String(c.aos));
    entry.chunk_count += 1;
  }

  const sources = Array.from(grouped.values())
    .map((entry) => {
      const comps = Array.from(entry.components).sort();
      const aosVals = Array.from(entry.aos_list).sort();
      return {
        source: entry.source,
        tier: entry.tier,
        component: comps.length === 1 ? comps[0] : comps.length ? comps.join(',') : null,
        aos: aosVals.length === 1 ? aosVals[0] : aosVals.length ? aosVals.join(',') : null,
        components: comps,
        aos_list: aosVals,
        chunk_count: entry.chunk_count
      };
    })
    .sort((a, b) => (a.tier ?? 99) - (b.tier ?? 99) || a.source.localeCompare(b.source));

  return { total_sources: sources.length, sources };
}

export async function listRagSourcesWithFallback(env, { component, aos, tier } = {}, { fetchImpl = fetch } = {}) {
  const params = new URLSearchParams();
  if (component) params.set('component', component);
  if (aos) params.set('aos', aos);
  if (tier !== undefined && tier !== null && tier !== '') params.set('tier', String(tier));
  const qs = params.toString();

  const direct = await callRagUpstream(env, `/api/v1/rag/sources${qs ? `?${qs}` : ''}`, { fetchImpl });
  if (direct.status !== 404) return direct;

  const basePayload = {
    per_tier_limit: 20,
    ...(component ? { component } : {}),
    ...(aos ? { aos } : {}),
    ...(tier !== undefined && tier !== null && tier !== '' ? { tiers: [Number(tier)] } : {})
  };

  const responses = await Promise.all(
    DISCOVERY_QUERIES.map((query) =>
      callRagUpstream(env, '/api/v1/rag/query', {
        method: 'POST',
        body: { ...basePayload, query },
        fetchImpl
      })
    )
  );

  const okResponses = responses.filter((r) => r.ok);
  if (okResponses.length === 0) {
    return responses[0];
  }

  const allChunks = okResponses.flatMap((r) => r.data?.results || r.data?.chunks || []);
  const aggregated = aggregateSourcesFromChunks(allChunks);
  return {
    ok: true,
    status: 200,
    data: { ...aggregated, discovered_via: 'rag_query_fallback' }
  };
}

function sourceNameToPhrase(sourceName) {
  return String(sourceName || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function queryRagWithFallback(env, body = {}, { fetchImpl = fetch } = {}) {
  const { sources, ...rest } = body || {};
  const allowedSources = Array.isArray(sources)
    ? new Set(sources.map((s) => String(s || '').trim()).filter(Boolean))
    : new Set();

  const sourceHint = Array.from(allowedSources).map(sourceNameToPhrase).filter(Boolean).join(' ');
  const rawQuery = String(rest.query || '').trim();
  const cleanPayload = {
    query: rawQuery || sourceHint || 'A-Level Music Technology 9MT0',
    ...(rest.component ? { component: rest.component } : {}),
    ...(rest.aos ? { aos: rest.aos } : {}),
    ...(Array.isArray(rest.tiers) && rest.tiers.length ? { tiers: rest.tiers } : {}),
    per_tier_limit: Math.min(20, Math.max(1, Number(rest.per_tier_limit) || 4))
  };

  if (allowedSources.size > 0) {
    const nativeRes = await callRagUpstream(env, '/api/v1/rag/query', {
      method: 'POST',
      body: { ...cleanPayload, sources: Array.from(allowedSources) },
      fetchImpl
    });
    if (nativeRes.status !== 422) return nativeRes;

    const fallbackQuery =
      sourceHint && !cleanPayload.query.toLowerCase().includes(sourceHint.toLowerCase())
        ? `${cleanPayload.query} ${sourceHint}`.trim()
        : cleanPayload.query;

    const fallbackRes = await callRagUpstream(env, '/api/v1/rag/query', {
      method: 'POST',
      body: { ...cleanPayload, query: fallbackQuery, per_tier_limit: 20 },
      fetchImpl
    });
    if (!fallbackRes.ok) return fallbackRes;

    const rawResults = fallbackRes.data?.results || fallbackRes.data?.chunks || [];
    const filtered = rawResults.filter((c) => allowedSources.has(String(c?.source || '').trim()));
    const byTier = {};
    const limited = [];
    for (const chunk of filtered) {
      const tierKey = String(chunk.tier ?? '0');
      if (!byTier[tierKey]) byTier[tierKey] = [];
      if (byTier[tierKey].length < cleanPayload.per_tier_limit) {
        byTier[tierKey].push(chunk);
        limited.push(chunk);
      }
    }
    return {
      ok: true,
      status: 200,
      data: {
        query: fallbackRes.data?.query || cleanPayload.query,
        by_tier: byTier,
        results: limited,
        total_chunks: limited.length
      }
    };
  }

  return callRagUpstream(env, '/api/v1/rag/query', {
    method: 'POST',
    body: cleanPayload,
    fetchImpl
  });
}

export function cleanPdfChunkText(text) {
  return String(text || '')
    .replace(/(\w)-\s*\n\s*(\w)/g, '$1$2')
    .replace(/\bPage\s+\d+(?:\s+of\s+\d+)?\b/gi, ' ')
    .replace(/©\s*Pearson[^\n]*/gi, ' ')
    .replace(/[•▪●■►]/g, '. ')
    .replace(/(?:\.\s*){2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitCleanSentences(text, maxItems = 4) {
  const cleaned = cleanPdfChunkText(text);
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[\s\-–—:,;]+/, '').trim())
    .filter((s) => s.length >= 25 && /[a-zA-Z]{3,}/.test(s));
  if (parts.length === 0) return [cleaned.slice(0, 220)];
  return parts.slice(0, maxItems).map((s) => (s.length > 220 ? `${s.slice(0, 217)}...` : s));
}

function chunkToCard(chunk, index, tone = 'cyan') {
  const sentences = splitCleanSentences(chunk?.text || chunk?.content || '', 3);
  const title = chunk?.source ? sourceNameToPhrase(chunk.source) : `Concept ${index + 1}`;
  return {
    type: 'card',
    badge: chunk?.source || `RAG Tier ${chunk?.tier ?? 0}`,
    badgeTone: tone,
    title: title.slice(0, 80),
    body: sentences[0] || '',
    items: sentences.slice(1)
  };
}

export function buildDraftFromChunks({ topicSlug, lessonNumber = 1, query = '', chunks = [] }) {
  const topicName = TOPIC_MAP.get(topicSlug) || topicSlug || 'Music Technology';
  const num = Number(lessonNumber) || 1;
  const focus = String(query || '').trim() || topicName;
  const topChunks = (chunks || []).slice(0, 6);

  const firstSentence = splitCleanSentences(topChunks[0]?.text || '', 1)[0];
  const summary =
    firstSentence ||
    `Core concepts, practical studio techniques, and 9MT0 exam application for ${topicName} (${focus}).`;

  const leftCards = [];
  const rightCards = [];
  topChunks.slice(0, 4).forEach((chunk, idx) => {
    const card = chunkToCard(chunk, idx, idx % 2 === 0 ? 'cyan' : 'violet');
    if (idx % 2 === 0) leftCards.push(card);
    else rightCards.push(card);
  });

  if (leftCards.length === 0) {
    leftCards.push({
      type: 'card',
      badge: 'Learning Objectives',
      badgeTone: 'cyan',
      title: `Mastering ${topicName}`,
      body: `Apply ${focus} techniques with measurable control settings and audible outcomes.`,
      items: ['Pair technique + parameter + audible sonic outcome.']
    });
  }
  if (rightCards.length === 0) {
    rightCards.push({
      type: 'card',
      badge: 'Exam Context',
      badgeTone: 'violet',
      title: '9MT0 Mark-Scheme Focus',
      body: 'Link technical controls directly to their measurable frequency, dynamic, or spatial effect.',
      items: []
    });
  }

  const tipChunk = topChunks.find((c) => c.tier === 0) || topChunks[0];
  const tipText =
    splitCleanSentences(tipChunk?.text || '', 2).join(' ') ||
    'Always link the specific control parameter directly to its audible sonic outcome in 9MT0 responses.';

  const slides = [
    {
      outline: 'Lesson Content',
      badge: `9MT0 Lesson ${num}`,
      blocks: [
        {
          type: 'hero',
          eyebrow: `${topicName} · 9MT0`,
          title: `${topicName} · Lesson ${num}`,
          subtitle: summary
        },
        {
          type: 'grid-2',
          left: leftCards,
          right: rightCards
        },
        {
          type: 'exam-tip',
          summary: '9MT0 Mark-Scheme Tip (Click to expand)',
          body: tipText
        }
      ]
    }
  ];

  if (topChunks.length > 4) {
    slides.push({
      outline: 'Studio Application',
      badge: `9MT0 Lesson ${num}`,
      blocks: [
        {
          type: 'grid-2',
          left: [chunkToCard(topChunks[4], 4, 'cyan')],
          right: topChunks[5] ? [chunkToCard(topChunks[5], 5, 'violet')] : []
        }
      ]
    });
  }

  const qPrefix = `${topicSlug || 'lesson'}-l${num}`;
  const questions = [
    {
      id: `${qPrefix}-q1`,
      type: 'mcq',
      typeLabel: 'Multiple Choice',
      prompt: `In 9MT0 exam answers on ${topicName}, which approach earns full marks when discussing ${focus}?`,
      options: [
        'Linking the specific control or technique directly to its measurable audible sonic outcome',
        'Listing plugin brand names without explaining how parameters affect the signal',
        'Describing the sound as "better" or "warmer" without referencing a parameter'
      ],
      answer: 'Linking the specific control or technique directly to its measurable audible sonic outcome',
      theory: tipText
    },
    {
      id: `${qPrefix}-q2`,
      type: 'tf',
      typeLabel: 'True / False',
      prompt: `True or False: When evaluating ${topicName} in Component 3 or 4, identifying both the technical parameter and its audible effect strengthens your response.`,
      answer: 'True',
      theory: summary
    }
  ];

  return {
    title: `${topicName} · Lesson ${num}`,
    summary,
    slides,
    questions,
    generated_via: 'rag_query_fallback',
    chunk_count: topChunks.length
  };
}

export async function draftLessonWithFallback(env, body = {}, { fetchImpl = fetch } = {}) {
  const direct = await callRagUpstream(env, '/api/v1/rag/draft', {
    method: 'POST',
    body,
    fetchImpl
  });
  if (direct.status !== 404) return direct;

  const selectedSources = Array.isArray(body?.sources)
    ? body.sources.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const sourcePhrase = selectedSources.map(sourceNameToPhrase).filter(Boolean).join(', ');
  const effectiveQuery =
    String(body?.query || '').trim() ||
    sourcePhrase ||
    TOPIC_MAP.get(body?.topicSlug) ||
    'A-Level Music Technology 9MT0';

  const queryRes = await queryRagWithFallback(
    env,
    {
      query: effectiveQuery,
      sources: selectedSources.length ? selectedSources : undefined,
      per_tier_limit: 4
    },
    { fetchImpl }
  );
  if (!queryRes.ok) return queryRes;

  const chunks = queryRes.data?.results || queryRes.data?.chunks || [];
  if (selectedSources.length > 0 && chunks.length === 0) {
    return {
      ok: false,
      status: 404,
      data: {
        error:
          'No chunks matched your selected RAG source(s) for this query. Try entering a more specific Lesson Focus / Query or selecting additional sources.',
        code: 'NO_MATCHING_CHUNKS'
      }
    };
  }

  return {
    ok: true,
    status: 200,
    data: buildDraftFromChunks({
      topicSlug: body?.topicSlug,
      lessonNumber: body?.lessonNumber,
      query: effectiveQuery,
      chunks
    })
  };
}
