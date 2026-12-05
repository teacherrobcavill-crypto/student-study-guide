#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function yamlEscape(val) {
  const s = String(val ?? '');
  if (/[:#\[\]{},&*!|>'"%@`\n]/.test(s) || s.trim() !== s || s === '') {
    return JSON.stringify(s);
  }
  return s;
}

function formatYamlArray(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return '[]';
  return `[${arr.map((item) => yamlEscape(item)).join(', ')}]`;
}

/**
 * Formats a curated Source Pack (.md) with YAML frontmatter and cited chunks.
 */
export function formatSourcePack(meta, chunks = []) {
  const {
    topicSlug,
    lessonKey,
    type = 'lesson',
    title,
    year = 'Year 1',
    components = ['C3', 'C4'],
    aos = ['AoS1'],
    query = '',
    sources = [],
    tags = [],
    labSlug = '',
    exportedAt = new Date().toISOString(),
    teacherNotes = ''
  } = meta;

  const frontmatter = [
    '---',
    `topicSlug: ${yamlEscape(topicSlug)}`,
    `lessonKey: ${yamlEscape(lessonKey)}`,
    `type: ${yamlEscape(type)}`,
    `title: ${yamlEscape(title)}`,
    `year: ${yamlEscape(year)}`,
    `components: ${formatYamlArray(components)}`,
    `aos: ${formatYamlArray(aos)}`,
    `tags: ${formatYamlArray(tags)}`,
    ...(labSlug ? [`labSlug: ${yamlEscape(labSlug)}`] : []),
    `exportedAt: ${yamlEscape(exportedAt)}`,
    `query: ${yamlEscape(query)}`,
    `sources: ${formatYamlArray(sources)}`,
    '---',
    ''
  ];

  const body = [
    `# Source Pack: ${title || lessonKey}`,
    '',
    `- **Topic:** \`${topicSlug}\``,
    `- **Target Key:** \`${lessonKey}\` (${type})`,
    `- **Exam Metadata:** ${year} · ${components.join(', ')} · ${aos.join(', ')}`,
    `- **RAG Query:** ${query || '(none)'}`,
    `- **Selected Sources:** ${sources.length > 0 ? sources.join(', ') : 'All indexed sources'}`,
    ''
  ];

  if (teacherNotes) {
    body.push('## Teacher Notes', '', teacherNotes.trim(), '');
  }

  body.push('## Cited Source Chunks', '');

  if (chunks.length === 0) {
    body.push('_No chunks returned for this query._', '');
  } else {
    chunks.forEach((chunk, idx) => {
      const sourceLabel = chunk.sourceTitle || chunk.sourceId || 'Unknown Source';
      const pageLabel = chunk.page !== undefined && chunk.page !== null ? `p. ${chunk.page}` : '';
      const secLabel = chunk.section ? `${chunk.section}` : '';
      const scoreLabel = typeof chunk.score === 'number' ? `score ${chunk.score.toFixed(2)}` : '';
      const citationParts = [sourceLabel, pageLabel, secLabel, scoreLabel].filter(Boolean);

      body.push(`### Chunk ${idx + 1} · ${citationParts.join(' · ')}`);
      if (chunk.id || chunk.sourceId) {
        body.push(
          `> Citation: \`${chunk.sourceId || 'unknown'}\`${chunk.id ? ` (\`${chunk.id}\`)` : ''}${pageLabel ? `, ${pageLabel}` : ''}`
        );
        body.push('');
      }
      body.push((chunk.text || '').trim(), '');
    });
  }

  return `${frontmatter.join('\n')}${body.join('\n')}`;
}

/**
 * Parses a Source Pack (.md) back into { meta, chunks, rawBody }.
 */
export function parseSourcePack(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    throw new Error('Source Pack is missing YAML frontmatter (--- ... ---)');
  }

  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    const rawVal = trimmed.slice(colonIdx + 1).trim();

    if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
      const inner = rawVal.slice(1, -1).trim();
      meta[key] = inner
        ? inner.split(',').map((s) => s.trim().replace(/^["']|["']$/g, ''))
        : [];
    } else if (rawVal.startsWith('"') && rawVal.endsWith('"')) {
      meta[key] = JSON.parse(rawVal);
    } else {
      meta[key] = rawVal.replace(/^['"]|['"]$/g, '');
    }
  }

  const rawBody = match[2];
  const chunks = [];
  const chunkRe = /^###\s+Chunk\s+\d+\s+·\s+(.+)$/gm;
  const matches = [...rawBody.matchAll(chunkRe)];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : rawBody.length;
    const block = rawBody.slice(start, end).trim();
    const citeMatch = block.match(/^>\s*Citation:\s*`([^`]+)`(?:\s*\(`([^`]+)`\))?(?:,\s*p\.\s*(\d+))?/m);
    const text = block.replace(/^>\s*Citation:.*$/m, '').trim();
    chunks.push({
      heading: matches[i][1].trim(),
      sourceId: citeMatch ? citeMatch[1] : '',
      id: citeMatch && citeMatch[2] ? citeMatch[2] : '',
      page: citeMatch && citeMatch[3] ? Number(citeMatch[3]) : undefined,
      text
    });
  }

  return { meta, chunks, rawBody };
}

export async function listRagSources(ragUrl) {
  const base = ragUrl.replace(/\/+$/, '');
  const res = await fetch(`${base}/api/v1/rag/sources`);
  if (!res.ok) {
    throw new Error(`GET ${base}/api/v1/rag/sources failed (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data.sources) ? data.sources : [];
}

export async function queryRag(ragUrl, { query, topK = 10, sources = [] }) {
  const base = ragUrl.replace(/\/+$/, '');
  const payload = { query, topK };
  if (Array.isArray(sources) && sources.length > 0) {
    payload.sources = sources;
  }
  const res = await fetch(`${base}/api/v1/rag/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    throw new Error(`POST ${base}/api/v1/rag/query failed (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data.chunks) ? data.chunks : [];
}

export async function exportSourcePack({
  ragUrl = process.env.MAC_STUDIO_RAG_URL || 'http://127.0.0.1:8000',
  topicSlug,
  lessonKey,
  type = 'lesson',
  title,
  year = 'Year 1',
  components = ['C3', 'C4'],
  aos = ['AoS1'],
  tags = [],
  labSlug = '',
  query,
  sources = [],
  topK = 10,
  teacherNotes = ''
}) {
  if (!topicSlug) throw new Error('topicSlug is required');
  if (!lessonKey) throw new Error('lessonKey is required');
  if (!query) throw new Error('query is required');

  const chunks = await queryRag(ragUrl, { query, topK, sources });
  return formatSourcePack(
    {
      topicSlug,
      lessonKey,
      type,
      title: title || lessonKey,
      year,
      components,
      aos,
      tags,
      labSlug,
      query,
      sources,
      teacherNotes
    },
    chunks
  );
}

function parseCliArgs(argv) {
  const opts = {
    ragUrl: process.env.MAC_STUDIO_RAG_URL || 'http://127.0.0.1:8000',
    listSources: false,
    type: 'lesson',
    year: 'Year 1',
    components: ['C3', 'C4'],
    aos: ['AoS1'],
    tags: [],
    sources: [],
    topK: 10
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list-sources') opts.listSources = true;
    else if (arg === '--rag-url') opts.ragUrl = argv[++i];
    else if (arg === '--topic') opts.topicSlug = argv[++i];
    else if (arg === '--lesson') opts.lessonKey = argv[++i];
    else if (arg === '--type') opts.type = argv[++i];
    else if (arg === '--title') opts.title = argv[++i];
    else if (arg === '--year') opts.year = argv[++i];
    else if (arg === '--components') opts.components = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--aos') opts.aos = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--tags') opts.tags = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--lab') opts.labSlug = argv[++i];
    else if (arg === '--sources') opts.sources = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--query') opts.query = argv[++i];
    else if (arg === '--top-k') opts.topK = Number(argv[++i]) || 10;
    else if (arg === '--notes') opts.teacherNotes = argv[++i];
    else if (arg === '--out') opts.out = argv[++i];
  }
  return opts;
}

async function runCli() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.listSources) {
    const sources = await listRagSources(opts.ragUrl);
    if (sources.length === 0) {
      console.log('No RAG sources returned.');
      return;
    }
    for (const s of sources) {
      console.log(`${s.id || s.filename} — ${s.title || s.filename} (${s.chunkCount ?? '?'} chunks)`);
    }
    return;
  }

  const md = await exportSourcePack(opts);
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(opts.out, md, 'utf8');
    console.log(`Exported Source Pack to ${opts.out}`);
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
