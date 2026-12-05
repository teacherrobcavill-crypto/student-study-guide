# Student Study Guide (`studentstudyguide.rjcaudio.co.uk`)

Zero-build static HTML/CSS/vanilla JS + Cloudflare Pages Functions + shared Cloudflare D1 (`env.DB`) study guide and teacher review platform for A-Level Music Technology.

## Architecture Overview

- **Student Hub (`/` → `index.html`):** Searchable, filterable 18-Topic **Topic Index** (`data/topics.json` `{ topics, items }`, hiding unauthored **Topics**), Year/Component/Status filters, **Global Resources** (`data/resources.json`, Pages + Cloudflare R2 + click-to-play 1-hour videos), **Student Sign In** (Name/Email + 4-digit PIN via `HttpOnly` signed cookie), and **View My Answers** breakdown (`GET /api/v1/student/responses`).
- **Shared Lesson & Assessment Shell (`/assets/lesson-shell.css`, `/assets/lesson-shell.js`, `/assets/assessment-engine.js`):** Zero-build Variant A classroom **Lesson** shell (top-left `Topic` pill, active-state top-bar toggles, `1024×768 Fill`, Fullscreen, Light/Dark mode, Study View, pinned bottom slide outline, slide-over Resources drawer, lazy `<iframe class="lab-frame">` slots, and shared auto-marked 6-type Assessment / End-of-Lesson Check engine) backing canonical starter templates (`templates/lesson.html` and `templates/assessment.html`).
- **Live Curriculum Pages (`/topics/` & `/labs/`):**
  - **Recording & Microphones** (`recording-microphones:lesson-1` + standalone interactive `/labs/polar-pattern-lab/index.html`)
  - **Synthesis** (`synthesis:lesson-1`..`lesson-3` and `synthesis:assessment` on `/topics/synthesis/...`, with Cloudflare Pages `_redirects` from legacy `/slides*` routes and `migrations/0002_remap_synthesis_keys.sql` remapping historical D1 `slides_quiz_responses.lesson` keys)
- **"Help me understand" (`/assets/help-understand.js` + `/assets/help-understand.css`):** Client-side longest-match-first glossary scanner + non-blocking drawer + single-term and multi-term auto-marked **Practice Quiz** driven by static RAG-exported JSON (`data/glossary.json` and `data/practice-questions.json`).
- **Teacher Dashboard (`/teacher.html`):** Protected by `TEACHER_PASSCODE` (`HttpOnly` cookie) with three tabs: **Responses & Scores** (Student/Lesson/Score filters + expandable breakdowns + filtered CSV export), **Roster & PINs** (CSV upload + one-time PIN reset), and **Unmatched Names** (`student_aliases` linker).

## Cloudflare Pages Setup

1. **Create Pages Project:** Connect `teacherrobcavill-crypto/student-study-guide` (`main` branch) with **no build command** and **build output directory** `.`.
2. **Bind Shared D1 Database:** Under *Settings → Functions → D1 database bindings*, add binding `DB` pointing to the shared D1 database used by `synthesis.rjcaudio.co.uk`.
3. **Run Idempotent D1 Migration (Once):** Remap historical Synthesis keys to canonical `synthesis:*` keys:
   ```bash
   wrangler d1 execute <db-name> --remote --file=migrations/0002_remap_synthesis_keys.sql
   ```
4. **Set Encrypted Environment Variables:** Under *Settings → Environment variables* (Production & Preview):
   - `SESSION_SECRET`: random 32+ character secret for signing `HttpOnly` session cookies.
   - `TEACHER_PASSCODE`: shared secret passcode for `/teacher.html`.
5. **Custom Domain:** Attach `studentstudyguide.rjcaudio.co.uk` under *Custom domains*. (`synthesis.rjcaudio.co.uk` can remain running in parallel on the shared D1 database.)

## Importing the Student Roster CSV (Never Committed to Git)

`*.csv` is gitignored. You can import/update `email,name,pin` either:
- **In-app:** Sign in to `/teacher.html` → **Roster & PINs** → **Upload Roster CSV**.
- **Via local CLI:**
  ```bash
  node scripts/import-students.mjs path/to/students.csv --db synthesis-db --remote
  ```
  *(Add `--overwrite-pins` to overwrite existing in-app PIN resets; omit it to preserve them.)*

## Updating Content & Source Packs

- **Export a curated Source Pack from Mac Studio RAG (`mac-studio-automarker`):** Run `node scripts/export-source-pack.mjs --ui` (or CLI mode) to browse sources (`GET /api/v1/rag/sources`), filter chunks (`POST /api/v1/rag/query`), and export a `.md` **Source Pack**. See [`docs/rag-source-pack-workflow.md`](docs/rag-source-pack-workflow.md) for the API contract and setup instructions.
- **Author a new Lesson or Assessment from a Source Pack:** Invoke the reusable `author-lesson` repo skill ([`.agents/skills/author-lesson/SKILL.md`](.agents/skills/author-lesson/SKILL.md)), which populates `templates/lesson.html` or `templates/assessment.html` directly into `/topics/<topic-slug>/lesson-<n>.html` (or `assessment.html`), updates `data/topics.json`, deduplicates `data/glossary.json`, appends `data/practice-questions.json`, runs strict content validation, and opens a PR for Cloudflare Pages Preview review.
- **Add downloadable files or 1-hour videos:** Place files `< 10 MiB` in `downloads/` (host `≥ 10 MiB` files in Cloudflare R2 via `media.rjcaudio.co.uk` and 1-hour videos on `youtube-nocookie.com`) and register entries in `data/resources.json`.
- **Validate all content before committing:**
  ```bash
  node scripts/validate-content.mjs --strict
  ```

See `GLOSSARY.md` for canonical project terminology.
