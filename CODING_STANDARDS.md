# Coding Standards

Judgement-call rules for code review. Mechanical checks (manifest integrity, HTML script load order, lab glossary guards, test suite) live in `scripts/validate-content.mjs` and `.github/workflows/ci.yml`.

## Architecture & Seams

- **Keep D1 persistence behind `study-store.js`**: Pages Functions under `functions/api/v1/` are thin HTTP/auth adapters. Add new queries, mutations, and historical **Quiz Response** attribution rules to `functions/api/v1/_lib/study-store.js` (and keep its in-memory adapter in parity) rather than embedding raw SQL in route handlers.
- **Single source of truth for curriculum rules**: Reference `functions/api/v1/_lib/curriculum-schema.js` for the 18 canonical **Topics**, exam enums, and canonical `lessonKey`/URL rules instead of redefining them in scripts or handlers.
- **Reuse shared frontend modules**:
  - 6-type question rendering, state transitions, and marking belong in `assets/question-kernel.js`.
  - **Global Resources** video facades and thumbnail fallbacks belong in `assets/resource-media.js`.
  - **Student** session state belongs in `assets/study-auth.js` via its headless client interface — keep it free of global `window.fetch` monkey-patching and cross-module DOM mutations.
- **Keep `/labs/` and `/assets/` zero-build**: Ship plain browser-ready JS/ESM without requiring a bundler step; lift utilities shared by two or more labs into `labs/_shared/`.

## Domain & Testing

- **Use `GLOSSARY.md` vocabulary**: Name modules, functions, UI labels, and tests using canonical terms (**Student**, **Roster**, **PIN**, **Teacher Passcode**, **Quiz Response**, **Key Term**, **Practice Quiz**, **Topic**, **Lesson**, **Assessment**, **Global Resources**, **Source Pack**).
- **Test through module interfaces**: Prefer exercising `createInMemoryStudyStore()`, `createStudyAuthClient({ fetchImpl })`, and pure helpers over mocking raw SQL strings or internal DOM structure.
