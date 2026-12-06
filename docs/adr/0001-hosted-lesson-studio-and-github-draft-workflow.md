# Hosted Lesson Studio with GitHub Draft-Branch Publishing

The teacher needs to author and visually edit **Lessons** from work and mobile devices with zero terminal commands, while keeping `studentstudyguide.rjcaudio.co.uk` a zero-build static site. We will host **Lesson Studio** at `/studio.html` behind `TEACHER_PASSCODE`, proxy RAG source browsing, chunk retrieval, and Ollama drafting (`POST /api/v1/rag/draft`) to `mac-studio-automarker` over a Cloudflare Tunnel via Pages Functions, and persist edits by committing canonical HTML and JSON manifests to `content/<topic-slug>-lesson-<n>` draft branches (Cloudflare Pages Previews + PR) with 1-click merge to `main`.

**Considered Options:**
- **Local Node UI (`scripts/export-source-pack.mjs --ui`):** Rejected because it requires starting a terminal server and is unreachable from work or mobile.
- **Database-backed runtime CMS (storing slides in D1):** Rejected because it breaks the zero-build static HTML architecture, `validate-content.mjs --strict`, and Cloudflare Pages Preview review.
