# Hosted Lesson Studio with GitHub Draft-Branch Publishing

The teacher needs to visually edit **Lessons**, swap **Interactive Labs**, inspect changes in **Live Preview**, and publish fixes from work and mobile devices with zero terminal commands, while keeping `studentstudyguide.rjcaudio.co.uk` a zero-build static site. We host **Lesson Studio** at `/studio.html` behind `TEACHER_PASSCODE`, proxy Mac Studio RAG source/chunk lookup for quick reference cards, and persist edits by committing canonical HTML and JSON manifests to `content/<topic-slug>-lesson-<n>` draft branches (**Draft Previews** + PR) with 1-click merge to `main`. Full AI **Lesson** synthesis from **Source Packs** remains with Antigravity (`author-lesson` skill) rather than browser-side chunk assembly.

**Considered Options:**
- **Browser-side RAG-to-Slide Auto-Drafting (`POST /api/v1/rag/draft` chunk-assembly fallback):** Rejected as the primary authoring path because raw chunk assembly without a reasoning model produces fragmented slides and generic quiz questions compared to Antigravity + **Source Packs**.
- **Local Node UI (`scripts/export-source-pack.mjs --ui`) for all edits:** Rejected for quick visual edits because it requires a terminal and is unreachable from work or mobile.
- **Database-backed runtime CMS (storing slides in D1):** Rejected because it breaks the zero-build static HTML architecture, `validate-content.mjs --strict`, and Cloudflare Pages **Draft Preview** review.
