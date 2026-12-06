---
name: author-lesson
description: Author a canonical A-Level Music Technology (9MT0) Lesson or Assessment directly from a Mac Studio RAG Source Pack (.md), update Topic Index, deduplicate Key Terms, append Practice Questions, run validate-content, and open a PR for Cloudflare Pages Preview review. Use when given a Source Pack (.md) or asked to turn RAG chunks into a new Lesson or Assessment.
---

Turn a curated **Source Pack** (`.md`) exported from the Mac Studio RAG service into a validated, zero-build **Lesson** or **Assessment** Pull Request in `student-study-guide`.

Use canonical domain terminology from `GLOSSARY.md` throughout (**Topic**, **Lesson**, **Assessment**, **Topic Index**, **Key Term**, **Practice Question**, **Practice Quiz**, **Quiz Response**, **Global Resources**, **Source Pack**).

## Steps

### 1. Validate the Source Pack
Run `node scripts/export-source-pack.mjs --validate <path-to-source-pack.md>` and read the Source Pack in full.

Confirm:
- `topicSlug` is one of the 18 canonical 9MT0 slugs in `data/topics.json`.
- `type` is `lesson` or `assessment`.
- `lessonKey` matches `<topicSlug>:lesson-<n>` (for `lesson`) or `<topicSlug>:assessment` / `<topicSlug>:assessment-<n>` (for `assessment`).
- `targetUrl` matches `/topics/<topicSlug>/lesson-<n>.html` or `/topics/<topicSlug>/assessment.html` / `/topics/<topicSlug>/assessment-<n>.html`.
- Target HTML file does not already exist unless the user explicitly asked to overwrite or revise it.

### 2. Audit Existing Manifests
Read `data/topics.json`, `data/glossary.json`, `data/practice-questions.json`, and `data/resources.json`.

Identify:
- Next `order` integer within the target **Topic**'s items.
- Existing **Key Terms** (matching `id`, `term`, or `aliases` case-insensitively) that apply to this Source Pack so you reuse their exact `id` rather than creating duplicates.
- Any existing `/labs/<lab-slug>/index.html` or `data/resources.json` entries that should be linked.

### 3. Author Canonical HTML Directly (Zero-Build)
Copy `templates/lesson.html` (for `type: lesson`) or `templates/assessment.html` (for `type: assessment`) directly to `topics/<topicSlug>/<file>.html`. Keep the repo 100% zero-build—populate HTML directly with no intermediate JSON compiler.

Complete every element:
- Set `<title>` and `<body>` attributes: `data-topic-slug`, `data-topic-name`, `data-lesson-key`, `data-lesson-title`, `data-lesson-subtitle`.
- **For Lessons:**
  - Keep Slide 1's `data-outline="Lesson Content"`.
  - Write concise, projector-friendly slides grounded strictly in the Source Pack's retrieved chunks and 9MT0 mark-scheme language (pair technique + parameter + audible sonic outcome).
  - Include `<details class="exam-tip">` callouts and concise tables/comparisons where appropriate.
  - Include an interactive lab slide (`<iframe class="lab-frame" loading="lazy" data-src="/labs/<lab-slug>/index.html">`) ONLY when an existing lab in `/labs/` genuinely serves the pedagogy; add `data-no-glossary="true"` on every live readout container. Remove the template's placeholder lab slide otherwise.
  - Populate `#lesson-check-config` JSON with matching `lessonKey` and 3–5 auto-marked questions grounded in the Source Pack across supported types (`mcq`, `tf`, `multi`, `fill`, `order`, `match`).
  - Remove the template's placeholder `#lesson-resources-fallback` script (or replace it only with real resources linked in `data/resources.json`).
- **For Assessments:**
  - Populate `#assessment-config` JSON with matching `lessonKey`, sections, return links, and auto-marked questions grounded in the Source Pack.

### 4. Update Manifests
Update all relevant JSON manifests cleanly:

- **`data/topics.json` (`items[]`):** Append the new item with `id === lessonKey`, `lessonKey`, `topicSlug`, `type`, `order`, `title`, `url`, `summary`, `tags` (non-empty array), `keyTermIds` (every ID present in `data/glossary.json`), `year`, `components`, `aos`, `status` (`"live"`), `accent`, and `artType`.
- **`data/glossary.json` (Deduplicate First):**
  - For every **Key Term** already present (matching `id`, `term`, or any alias case-insensitively): reuse its `id` and append `{ "lessonId": "<lessonKey>", "label": "<Topic Name> · <Lesson/Assessment Label>" }` to `lessons[]` if not already present.
  - Add new kebab-case entries ONLY for genuinely new terms from the Source Pack, with `id`, `term`, `aliases`, `shortDefinition`, `explanation`, `lessons`, and valid `relatedTermIds` (optional `vitalMapping` only when relevant to Vital). Ensure zero duplicate `id`, `term`, or `aliases` across the entire file.
- **`data/practice-questions.json`:** Append 3–6 new auto-marked **Practice Questions** with unique `pq-*` IDs, `termIds` referencing the lesson's `keyTermIds`, `difficulty` (`"foundation"` | `"exam"`), valid `type` (`mcq`, `tf`, `multi`, `fill`, `order`, `match`), `prompt`, answer schema, and `theory`.
- **`data/resources.json` (only if the Source Pack specifies new downloads or videos):**
  - Files `< 10 MiB`: place in `downloads/`.
  - Files `≥ 10 MiB`: host on Cloudflare R2 (`https://media.rjcaudio.co.uk/...`).
  - Videos: `provider: "youtube"` with `https://www.youtube-nocookie.com/embed/...`, click-to-play only (zero `autoplay=1`).

### 5. Validate Before Publishing
Run both verification commands and resolve every error and warning until both exit `0`:

```bash
node scripts/validate-content.mjs --strict
node --test tests/*.test.mjs
```

### 6. Open PR for Cloudflare Pages Preview Review
1. Create a content branch: `git checkout -b content/<topicSlug>-lesson-<n>` (or `content/<topicSlug>-assessment`).
2. Commit the new HTML file and manifest updates.
3. Push the branch and open a Pull Request (`gh pr create`) summarizing:
   - Target `lessonKey`, URL, and Source Pack citations used.
   - Reused vs. newly added **Key Terms** and count of new **Practice Questions**.
   - Passing `validate-content.mjs --strict` output.
   - Reminder for the teacher to inspect the automatic Cloudflare Pages Preview URL before merging to `main`.
