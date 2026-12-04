# Student Study Guide (`studentstudyguide.rjcaudio.co.uk`)

Zero-build static HTML/CSS/vanilla JS + Cloudflare Pages Functions + shared Cloudflare D1 (`env.DB`) study guide and teacher review platform for A-Level Music Technology.

## Architecture Overview

- **Student Hub (`/` → `index.html`):** Searchable, filterable **Topic Index** (`data/topics.json`), **Global Files & Resources** (`data/resources.json`), **Student Sign In** (Name/Email + 4-digit PIN via `HttpOnly` signed cookie), and **View My Answers** breakdown (`GET /api/v1/student/responses`).
- **Lesson & Assessment Pages (`slides.html`, `slides2.html`, `slides3.html`, `slides-assessment.html`):** Duplicated from `synthesis` with `slides-media/` and `downloads/`, wired to `/assets/study-auth.js` and `/assets/help-understand.js`.
- **"Help me understand" (`/assets/help-understand.js` + `/assets/help-understand.css`):** Client-side longest-match-first glossary scanner + non-blocking drawer + single-term and multi-term auto-marked **Practice Quiz** driven by static RAG-exported JSON (`data/glossary.json` and `data/practice-questions.json`).
- **Teacher Dashboard (`/teacher.html`):** Protected by `TEACHER_PASSCODE` (`HttpOnly` cookie) with three tabs: **Responses & Scores** (Student/Lesson/Score filters + expandable breakdowns + filtered CSV export), **Roster & PINs** (CSV upload + one-time PIN reset), and **Unmatched Names** (`student_aliases` linker).

## Cloudflare Pages Setup

1. **Create Pages Project:** Connect `teacherrobcavill-crypto/student-study-guide` (`main` branch) with **no build command** and **build output directory** `.`.
2. **Bind Shared D1 Database:** Under *Settings → Functions → D1 database bindings*, add binding `DB` pointing to the shared D1 database used by `synthesis.rjcaudio.co.uk`.
3. **Set Encrypted Environment Variables:** Under *Settings → Environment variables* (Production & Preview):
   - `SESSION_SECRET`: random 32+ character secret for signing `HttpOnly` session cookies.
   - `TEACHER_PASSCODE`: shared secret passcode for `/teacher.html`.
4. **Custom Domain:** Attach `studentstudyguide.rjcaudio.co.uk` under *Custom domains*. (`synthesis.rjcaudio.co.uk` can remain running in parallel on the shared D1 database.)

## Importing the Student Roster CSV (Never Committed to Git)

`*.csv` is gitignored. You can import/update `email,name,pin` either:
- **In-app:** Sign in to `/teacher.html` → **Roster & PINs** → **Upload Roster CSV**.
- **Via local CLI:**
  ```bash
  node scripts/import-students.mjs path/to/students.csv --db synthesis-db --remote
  ```
  *(Add `--overwrite-pins` to overwrite existing in-app PIN resets; omit it to preserve them.)*

## Updating Content & RAG Exports

- **Add a new lesson or subject:** Add an entry to `data/topics.json` and include `/assets/help-understand.css`, `/assets/study-auth.js`, and `/assets/help-understand.js` in the page.
- **Add downloadable files:** Place files in `downloads/` and register them in `data/resources.json`.
- **Update glossary & practice questions from your RAG service:** Replace or append entries in `data/glossary.json` and `data/practice-questions.json`.

See `GLOSSARY.md` for canonical project terminology.
