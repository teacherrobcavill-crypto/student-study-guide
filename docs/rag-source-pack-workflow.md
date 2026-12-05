# Mac Studio RAG → Source Pack → GitHub PR Workflow

Repeatable, teacher-reviewed workflow for authoring A-Level Music Technology (9MT0) **Lessons** and **Assessments** from the Mac Studio RAG service (`mac-studio-automarker`) into `student-study-guide` via Pull Requests and Cloudflare Pages Previews.

## 1. End-to-End Flow

1. **Browse & Select Sources (Mac Studio):** Run the local Source Pack Exporter UI (`node scripts/export-source-pack.mjs --ui`) against `mac-studio-automarker`, check the source documents to draw from, preview retrieved chunks, and export a curated **Source Pack** (`.md`).
2. **Author Directly into Canonical HTML (Antigravity):** Drop or reference the **Source Pack** in Antigravity and invoke the `author-lesson` repo skill (`.agents/skills/author-lesson/SKILL.md`). Antigravity populates `templates/lesson.html` or `templates/assessment.html` directly (zero-build), updates `data/topics.json`, deduplicates `data/glossary.json`, appends `data/practice-questions.json`, and validates with `node scripts/validate-content.mjs --strict`.
3. **Preview & Sign Off (GitHub + Cloudflare Pages):** Antigravity opens a PR on `content/<topic-slug>-lesson-<n>` (or `content/<topic-slug>-assessment`). Review the live Cloudflare Pages Preview URL, then merge to `main`.

---

## 2. `mac-studio-automarker` API Contract

Two minimal, backwards-compatible extensions on `mac-studio-automarker` (local Ollama + Firestore `alevel_rubrics`, authenticated via `X-API-Key` or `CF-Access-Jwt-Assertion`):

### A. `GET /api/v1/rag/sources`

Lists distinct indexed source documents so the teacher can pick exact sources before querying.

- **Query parameters (all optional):**
  - `component`: `C1` | `C2` | `C3` | `C4`
  - `aos`: `AoS1` | `AoS2` | `AoS3`
  - `tier`: integer `0`–`3`
- **Response (`200 OK`):**
  ```json
  {
    "total_sources": 2,
    "sources": [
      {
        "source": "9MT0-Spec.pdf",
        "tier": 0,
        "component": "C3",
        "aos": "AoS1",
        "chunk_count": 14
      },
      {
        "source": "Dynamic-Control-Notes.pdf",
        "tier": 1,
        "component": "C4",
        "aos": "AoS2",
        "chunk_count": 9
      }
    ]
  }
  ```

### B. `POST /api/v1/rag/query` (Backwards-Compatible `sources` Filter)

Extends `RagQueryRequest` (`ConfigDict(extra="forbid")`) with one optional field:

- `sources: list[str] | None = None` — when provided and non-empty, restricts retrieved chunks to those whose `source` filename is in `sources`. When omitted or `null`, existing automarker behavior is unchanged.

```json
{
  "query": "compressor threshold ratio attack release knee makeup gain",
  "component": "C4",
  "aos": "AoS2",
  "tiers": [0, 1],
  "per_tier_limit": 4,
  "sources": ["9MT0-Spec.pdf", "Dynamic-Control-Notes.pdf"]
}
```

### Ready-to-Apply FastAPI / Pydantic Snippet (`mac-studio-automarker`)

Add to `app/models.py`:

```python
class RagSourceSummary(BaseModel):
    source: str
    tier: int | None = None
    component: str | None = None
    aos: str | None = None
    components: list[str] = Field(default_factory=list)
    aos_list: list[str] = Field(default_factory=list)
    chunk_count: int


class RagSourcesResponse(BaseModel):
    total_sources: int
    sources: list[RagSourceSummary]


class RagQueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: str = Field(..., min_length=1)
    component: Literal["C1", "C2", "C3", "C4"] | None = None
    aos: Literal["AoS1", "AoS2", "AoS3"] | None = None
    tiers: list[int] | None = None
    per_tier_limit: int = Field(default=3, ge=1, le=20)
    sources: list[str] | None = None
```

Add to `app/main.py` (using your existing auth dependency and Firestore `alevel_rubrics` collection client `db`):

```python
@app.get("/api/v1/rag/sources", response_model=RagSourcesResponse, dependencies=[Depends(verify_auth)])
async def list_rag_sources(
    component: str | None = None,
    aos: str | None = None,
    tier: int | None = None,
) -> RagSourcesResponse:
    ref = db.collection("alevel_rubrics")
    if component:
        ref = ref.where("component", "==", component)
    if aos:
        ref = ref.where("aos", "==", aos)
    if tier is not None:
        ref = ref.where("tier", "==", tier)

    grouped: dict[str, dict] = {}
    for snap in ref.stream():
        doc = snap.to_dict() or {}
        src = doc.get("source") or "unknown"
        if src not in grouped:
            grouped[src] = {
                "source": src,
                "tier": doc.get("tier"),
                "components": set(),
                "aos_list": set(),
                "chunk_count": 0,
            }
        entry = grouped[src]
        if doc.get("tier") is not None and (entry["tier"] is None or doc["tier"] < entry["tier"]):
            entry["tier"] = doc["tier"]
        if doc.get("component"):
            entry["components"].add(doc["component"])
        if doc.get("aos"):
            entry["aos_list"].add(doc["aos"])
        entry["chunk_count"] += 1

    rows = []
    for entry in grouped.values():
        comps = sorted(entry["components"])
        aos_vals = sorted(entry["aos_list"])
        rows.append(
            RagSourceSummary(
                source=entry["source"],
                tier=entry["tier"],
                component=comps[0] if len(comps) == 1 else (",".join(comps) if comps else None),
                aos=aos_vals[0] if len(aos_vals) == 1 else (",".join(aos_vals) if aos_vals else None),
                components=comps,
                aos_list=aos_vals,
                chunk_count=entry["chunk_count"],
            )
        )
    rows.sort(key=lambda r: (r.tier if r.tier is not None else 99, r.source))
    return RagSourcesResponse(total_sources=len(rows), sources=rows)
```

In `POST /api/v1/rag/query`, apply the optional `sources` filter **before** slicing top-`per_tier_limit` candidates (preserving existing automarker behavior when omitted) and recompute `by_tier` / `total_chunks`:

```python
allowed_sources = {s.strip() for s in (req.sources or []) if s.strip()}

# Inside your per-tier retrieval function, filter BEFORE taking top per_tier_limit:
# If using Firestore/vector pre-filtering (max 30 values for Firestore "in"):
#   if allowed_sources and len(allowed_sources) <= 30:
#       tier_query = tier_query.where("source", "in", sorted(allowed_sources))
# Or filter scored candidates for each tier before slicing [:req.per_tier_limit]:
if allowed_sources:
    tier_candidates = [c for c in tier_candidates if c.source in allowed_sources]
tier_chunks = tier_candidates[: req.per_tier_limit]

# Recompute response summary counts from the final filtered chunks:
by_tier: dict[str, int] = {}
for c in chunks:
    key = str(c.tier)
    by_tier[key] = by_tier.get(key, 0) + 1
total_chunks = len(chunks)
```

---

## 3. Running the Local Source Pack Exporter on the Mac Studio

`scripts/export-source-pack.mjs` is zero-dependency Node.js (Node 18+).

### Web UI Mode (Recommended for visual source picking)

```bash
RAG_API_URL=http://127.0.0.1:8000 RAG_API_KEY=<your-key> \
  node scripts/export-source-pack.mjs --ui --port 4173 --out-dir ./source-packs
```

Open `http://127.0.0.1:4173` on the Mac Studio, check the RAG sources, choose the canonical **Topic**, **Lesson** / **Assessment**, Year, Components, AoS, and focus query, click **Preview Chunks**, then click **Export Source Pack (.md)**.

### CLI Mode

```bash
# List available RAG sources
RAG_API_KEY=<your-key> node scripts/export-source-pack.mjs --list-sources --component C3

# Export a Source Pack directly
RAG_API_KEY=<your-key> node scripts/export-source-pack.mjs \
  --topic dynamic-control \
  --type lesson \
  --lesson 1 \
  --title "Compression Parameters & Ballistics" \
  --year "Year 1" \
  --components "C1,C3,C4" \
  --aos-list "AoS1,AoS2" \
  --query "compressor threshold ratio attack release knee makeup gain" \
  --sources "9MT0-Spec.pdf,Dynamic-Control-Notes.pdf" \
  --out ./source-packs/dynamic-control-lesson-1.md

# Validate any Source Pack (.md) before handing to Antigravity
node scripts/export-source-pack.mjs --validate docs/examples/sample-source-pack-dynamic-control-lesson-1.md
```

---

## 4. Canonical **Source Pack** (`.md`) Format

Every **Source Pack** has:

1. **YAML frontmatter** with:
   - `topicSlug`: one of the 18 canonical 9MT0 slugs in `data/topics.json`
   - `topicName`: canonical display name
   - `type`: `lesson` | `assessment`
   - `lessonNumber`: positive integer (required when `type: lesson`)
   - `lessonKey`: `<topicSlug>:lesson-<n>` or `<topicSlug>:assessment`
   - `targetUrl`: `/topics/<topicSlug>/lesson-<n>.html` or `/topics/<topicSlug>/assessment.html`
   - `title`, `year` (`Year 1` | `Year 2` | `Both`), `components` (`C1`–`C4`), `aos` (`AoS1`–`AoS3`), `query`, `sources`, `chunkCount`, `exportedAt`
2. **Optional `## Teacher Notes`** section for exam focus, audio examples, or lab requests.
3. **`## Source Index`** Markdown table listing each cited source filename, tier, component, AoS, and chunk count.
4. **`## Retrieved Chunks`** containing one `### Chunk <n> · <source> (Tier <t> · <comp> · <aos> · score <s>)` block per chunk with an HTML metadata comment and verbatim chunk text.

See [`docs/examples/sample-source-pack-dynamic-control-lesson-1.md`](examples/sample-source-pack-dynamic-control-lesson-1.md) for a complete example.
