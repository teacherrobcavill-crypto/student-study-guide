---
name: author-lesson
description: Turn a teacher-exported Mac Studio RAG Source Pack (.md) directly into a canonical zero-build HTML Lesson or Assessment, update Topic Index, Key Terms, and Practice Questions, validate with validate-content, and open a PR for Cloudflare Pages Preview review.
---

# Author Lesson / Assessment from Source Pack

Use this skill whenever the teacher provides a **Source Pack** (`.md`) exported from the Mac Studio RAG service (`mac-studio-automarker`) and asks to author a new **Lesson** or **Assessment** in `student-study-guide`.

## Core Rules

- **Zero-build only:** Author directly in HTML using `templates/lesson.html` or `templates/assessment.html`. Do **not** introduce a build step, bundler, or intermediate JSON-to-HTML compiler.
- **Canonical domain language:** Follow `GLOSSARY.md` (**Topic**, **Lesson**, **Assessment**, **Topic Index**, **Key Term**, **Practice Question**, **Practice Quiz**, **Quiz Response**, **Global Resources**, **Source Pack**).
- **Canonical routes and keys:**
  - Lesson: `/topics/<topic-slug>/lesson-<n>.html` with `lessonKey: "<topic-slug>:lesson-<n>"`.
  - Assessment: `/topics/<topic-slug>/assessment.html` (or `assessment-<n>.html`) with `lessonKey: "<topic-slug>:assessment"` (or `assessment-<n>`).
- **Strict classroom & accessibility rules:**
  - Slide 1 `data-outline` MUST be `"Lesson Content"`.
  - Media is strictly click-to-play (never `autoplay=1`, never `referrerpolicy="no-referrer"` on YouTube).
  - Embed an interactive lab (`<iframe class="lab-frame" data-src="/labs/<lab-slug>/index.html" loading="lazy">`) **only** when pedagogy genuinely requires it, and always wrap live readouts in `data-no-glossary="true"`.
  - Never commit `*.csv` files or push directly to `main`.

## Step-by-Step Workflow

### 1. Read and Verify the Source Pack

1. Inspect the provided **Source Pack** (`.md`) frontmatter: `topicSlug`, `lessonKey`, `type`, `title`, `year`, `components`, `aos`, `tags`, optional `labSlug`, and cited chunks.
2. Verify `topicSlug` exists in the 18 canonical topics in `data/topics.json`.
3. Verify `lessonKey` is unique and does not collide with existing entries in `data/topics.json`.

### 2. Author the Canonical HTML Page

- **For a Lesson (`type: lesson`):**
  1. Start from `templates/lesson.html` and write to `/topics/<topic-slug>/lesson-<n>.html`.
  2. Set `<body>` attributes:
     - `data-topic-slug="<topic-slug>"`
     - `data-topic-name="<Canonical Topic Name>"`
     - `data-lesson-key="<topic-slug>:lesson-<n>"`
     - `data-lesson-title="<Topic Name> · <Lesson Title>"`
     - `data-lesson-subtitle="9MT0 A-Level Music Technology · <Year>"`
  3. Structure 4–6 concise, projector-friendly slides grounded in the **Source Pack** chunks:
     - Slide 1 (`data-outline="Lesson Content"`): Learning objectives, exam context, and core concept comparison table.
     - Middle slides: Core theory, signal flow, worked 9MT0 mark-scheme tips (`<details class="exam-tip">`), and (only if `labSlug` is specified) an embedded `<iframe class="lab-frame" data-src="/labs/<labSlug>/index.html" loading="lazy">` with a `[data-lab-fullscreen]` button.
     - Graded Check slide (`data-outline="End-of-Lesson Check"`): `<div data-lesson-check></div>` backed by `<script type="application/json" id="lesson-check-config">` with 3–5 auto-marked questions matching `lessonKey`.
     - Resources slide (`data-outline="Video & Downloads"`): `<div data-lesson-resources></div>`.

- **For an Assessment (`type: assessment`):**
  1. Start from `templates/assessment.html` and write to `/topics/<topic-slug>/assessment.html` (or `assessment-<n>.html`).
  2. Set matching `<body>` `data-topic-slug` and `data-lesson-key` attributes and `#assessment-config` JSON covering varied question types (`mcq`, `tf`, `multi`, `fill`, `order`, `match`), each with clear `theory` feedback.

### 3. Update Manifests & Deduplicate Glossary

1. **`data/glossary.json` (Key Terms):**
   - Extract genuinely new 9MT0 **Key Terms** from the Source Pack.
   - Check existing entries first so you **never** duplicate an `id`, `term`, or `aliases` value (case-insensitive). Reuse existing term IDs whenever a term already exists.
   - Use kebab-case IDs and valid `relatedTermIds`.
2. **`data/practice-questions.json` (Practice Questions):**
   - Append 2–6 ungraded **Practice Questions** linked to the new/existing `termIds` (unique `id`, valid question schema, concise `theory`).
3. **`data/topics.json` (Topic Index):**
   - Add the new entry to `items[]` with `id === lessonKey`, `topicSlug`, `type`, `order`, `title`, `url`, `summary`, `tags`, `keyTermIds`, `year`, `components`, `aos`, `status: "live"`, `accent`, and `artType`.
4. **`data/resources.json` (Global Resources, if applicable):**
   - Register any new `< 10 MiB` local downloads under `/downloads/`, `≥ 10 MiB` R2 packs under `https://media.rjcaudio.co.uk/...`, or privacy-enhanced `https://www.youtube-nocookie.com/embed/...` videos linked via `topicSlugs` and `lessonKeys`.

### 4. Validate and Test

Run both commands from the repository root and fix every error or warning before committing:

```bash
node scripts/validate-content.mjs --strict
node --test tests/*.test.mjs
```

### 5. Open a PR for Cloudflare Pages Preview Review

1. Create a feature branch (e.g., `content/<topic-slug>-lesson-<n>`).
2. Commit the new HTML page and updated JSON manifests with a clear message citing the Source Pack.
3. Push the branch and open a GitHub PR so the teacher can review the Cloudflare Pages Preview URL before merging.
