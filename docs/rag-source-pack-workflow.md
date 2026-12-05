# Mac Studio RAG Source Pack Workflow

This document defines the minimal API contract between the local Mac Studio RAG service (`mac-studio-automarker`) and the `student-study-guide` repository, plus the **Source Pack** (`.md`) format consumed by the reusable `author-lesson` repo skill.

## 1. End-to-End Authoring Flow

1. **Select sources on Mac Studio:** List indexed PDFs/notes via `GET /api/v1/rag/sources`, then query with optional `sources` filtering via `POST /api/v1/rag/query`.
2. **Export a Source Pack (`.md`):** Run `node scripts/export-source-pack.mjs ...` (or open `tools/source-pack-exporter.html` locally on the Mac Studio) to save a curated Markdown **Source Pack** containing YAML metadata, source citations, and teacher-selected chunks.
3. **Generate a Lesson or Assessment PR:** Hand the **Source Pack** to an agent with the [`author-lesson`](../.agents/skills/author-lesson/SKILL.md) skill. The agent writes the canonical zero-build HTML page directly from `templates/lesson.html` or `templates/assessment.html`, updates `data/topics.json`, deduplicates `data/glossary.json`, appends `data/practice-questions.json`, runs `node scripts/validate-content.mjs --strict`, and opens a GitHub PR.
4. **Review on Cloudflare Pages Preview:** Inspect the live Preview URL across desktop, `1024×768` Smartboard, and mobile viewports before merging to `main`.

---

## 2. Minimal `mac-studio-automarker` API Contract

Base URL (local Mac Studio default): `http://127.0.0.1:8000` (override with `MAC_STUDIO_RAG_URL`).

### `GET /api/v1/rag/sources`

Returns the list of indexed documents available for filtering.

**Response `200 OK`:**
```json
{
  "sources": [
    {
      "id": "9mt0-spec-2017.pdf",
      "filename": "9mt0-spec-2017.pdf",
      "title": "Edexcel A-Level Music Technology (9MT0) Specification",
      "chunkCount": 412,
      "topicHints": ["recording-microphones", "synthesis", "audio-editing"],
      "updatedAt": "2026-11-18T14:22:00Z"
    }
  ]
}
```

### `POST /api/v1/rag/query`

Queries the vector index with optional document-level filtering.

**Request Body:**
```json
{
  "query": "moving coil dynamic vs condenser microphone transient response and proximity effect",
  "topK": 12,
  "sources": ["9mt0-spec-2017.pdf", "y1-microphones-notes.pdf"]
}
```

- `query` (`string`, required): Natural-language search prompt.
- `topK` (`integer`, optional, default `10`): Maximum number of chunks to return.
- `sources` (`string[]`, optional): Array of `source.id` (or `filename`) values. When omitted or empty, query across all indexed documents.

**Response `200 OK`:**
```json
{
  "query": "moving coil dynamic vs condenser microphone transient response and proximity effect",
  "sources": ["9mt0-spec-2017.pdf", "y1-microphones-notes.pdf"],
  "chunks": [
    {
      "id": "chunk-0412",
      "sourceId": "9mt0-spec-2017.pdf",
      "sourceTitle": "Edexcel A-Level Music Technology (9MT0) Specification",
      "page": 28,
      "section": "Area of Study 1: Recording and Production Techniques",
      "score": 0.91,
      "text": "Condenser microphones use a lightweight diaphragm as one plate of a capacitor..."
    }
  ]
}
```

### Reference FastAPI Drop-In Snippet (Mac Studio)

```python
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/api/v1/rag", tags=["rag"])

class RagQueryRequest(BaseModel):
    query: str
    topK: int = 10
    sources: list[str] | None = None

@router.get("/sources")
def list_rag_sources():
    # Return distinct source documents from your Chroma/Qdrant/SQLite index
    return {"sources": rag_store.list_sources()}

@router.post("/query")
def query_rag(req: RagQueryRequest):
    where = {"sourceId": {"$in": req.sources}} if req.sources else None
    chunks = rag_store.search(req.query, top_k=req.topK, where=where)
    return {
        "query": req.query,
        "sources": req.sources or [],
        "chunks": chunks,
    }
```

---

## 3. Source Pack (`.md`) Specification

A **Source Pack** is a plain Markdown file with YAML frontmatter followed by numbered, cited source chunks. See [sample-source-pack.md](./examples/sample-source-pack.md) for a complete example.

### Required Frontmatter Fields

| Field | Example | Notes |
| --- | --- | --- |
| `topicSlug` | `dynamic-control` | Must match one of the 18 canonical 9MT0 slugs in `data/topics.json`. |
| `lessonKey` | `dynamic-control:lesson-1` | Canonical `<topic-slug>:lesson-<n>` or `<topic-slug>:assessment` / `assessment-<n>`. |
| `type` | `lesson` | Either `lesson` or `assessment`. |
| `title` | `Lesson 1 · Compression Threshold, Ratio & Ballistics` | Display title for `data/topics.json` and `<title>`. |
| `year` | `Year 1` | `Year 1`, `Year 2`, or `Both`. |
| `components` | `[C1, C3, C4]` | Non-empty subset of `C1`, `C2`, `C3`, `C4`. |
| `aos` | `[AoS1]` | Non-empty subset of `AoS1`, `AoS2`, `AoS3`. |
| `exportedAt` | `2026-12-05T09:00:00Z` | ISO-8601 timestamp. |
| `query` | `compressor threshold ratio attack release` | Original RAG query. |
| `sources` | `[9mt0-spec-2017.pdf]` | Filtered source IDs (or empty for all). |

### Optional Frontmatter Fields

- `labSlug`: e.g. `polar-pattern-lab` (only if an existing `/labs/<labSlug>/index.html` should be embedded).
- `tags`: Short sub-topic chips for the Student Hub.
- `learningObjectives`: Teacher-curated bullet list of outcomes for Slide 1.
- `teacherNotes`: Extra exam emphasis or classroom tips.

---

## 4. Using the Exporter CLI

List indexed sources on the Mac Studio:
```bash
node scripts/export-source-pack.mjs --list-sources --rag-url http://127.0.0.1:8000
```

Export a curated **Source Pack**:
```bash
node scripts/export-source-pack.mjs \
  --rag-url http://127.0.0.1:8000 \
  --topic dynamic-control \
  --lesson dynamic-control:lesson-1 \
  --title "Lesson 1 · Compression Threshold, Ratio & Ballistics" \
  --year "Year 1" \
  --components C1,C3,C4 \
  --aos AoS1 \
  --sources 9mt0-spec-2017.pdf,dynamics-notes.pdf \
  --query "compressor threshold ratio attack release knee makeup gain" \
  --top-k 12 \
  --out ./source-packs/dynamic-control-lesson-1.md
```

For a browser-based local picker on the Mac Studio, open `tools/source-pack-exporter.html` directly in a browser (make sure `mac-studio-automarker` allows CORS from `null` / `http://127.0.0.1:*`).
