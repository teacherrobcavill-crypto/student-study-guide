# student-study-guide

Zero-build A-Level Music Technology (9MT0) study guide deployed on Cloudflare Pages + D1.

## Checks

Run both before finishing any change:

```bash
node scripts/validate-content.mjs --strict
node --test tests/*.test.mjs
```

## Navigation

- **Domain language**: [GLOSSARY.md](GLOSSARY.md) — use exact terms (**Topic**, **Lesson**, **Assessment**, **Quiz Response**, **Key Term**, **Practice Quiz**, **Roster**, **Student Alias**, **Source Pack**).
- **Review standards**: [CODING_STANDARDS.md](CODING_STANDARDS.md) — consult during code review.
- **Authoring a Lesson/Assessment from a Source Pack**: [.agents/skills/author-lesson/SKILL.md](.agents/skills/author-lesson/SKILL.md) and [docs/rag-source-pack-workflow.md](docs/rag-source-pack-workflow.md).
- **Backend persistence & attribution seam**: `functions/api/v1/_lib/study-store.js` (D1 + in-memory adapters) and `functions/api/v1/_lib/curriculum-schema.js` (18 canonical Topics & key rules).
- **Shared frontend modules**: `assets/study-auth.js`, `assets/question-kernel.js`, `assets/resource-media.js`, `assets/help-understand.js`, `assets/lesson-shell.js`, `assets/assessment-engine.js`.
- **Shared interactive lab modules**: `labs/_shared/`.
