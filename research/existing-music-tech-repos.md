# Audit of Existing Music Tech GitHub Repos

**Ticket**: [#13 — Audit existing Music Tech GitHub repos for reusable interactive labs, media, and curriculum coverage](https://github.com/teacherrobcavill-crypto/student-study-guide/issues/13)  
**Parent Map**: [#12](https://github.com/teacherrobcavill-crypto/student-study-guide/issues/12)  
**Date**: 2026-12-04  
**Sources audited**: Primary source inspection via GitHub REST API (`git/trees` and `contents`) of `teacherrobcavill-crypto/{audio-editing,component-4-guide,studio_effects,Eras-Guides}` (`main` branch) and local workspace inspection of `teacherrobcavill-crypto/student-study-guide`.

---

## Executive Summary

1. **Zero binary media overhead across all 4 repos**: None of the 4 existing repos contain `.mp3`, `.wav`, `.png`, `.jpg`, `.svg`, `.pdf`, or `.glb` files. Every audio demonstration, impulse response, stem, 2D graph, and 3D model is **procedurally generated** via Web Audio API, AudioWorklets, HTML5 Canvas 2D, or Three.js WebGL. Total source footprint across all 4 repos combined is **2.27 MB** (106 files).
2. **Two repos are immediately zero-build compatible** (`audio-editing` and `component-4-guide`):
   - `audio-editing` is 7 standalone, zero-dependency HTML pages (already deployed to Cloudflare Workers Static Assets at `audioediting.rjcaudio.co.uk`) and can drop directly into `student-study-guide` as a **Subject**.
   - `component-4-guide` uses native ES modules with **zero npm dependencies and zero JS CDNs**, providing three reusable visualization/audio engines (`Viewport3D` with 12 scenes, `GraphPlotter2D` with 12 exam curves, and `audio-lab.js`) plus full Component 4 Year 2 coverage (12 lessons + 6 Q6 scenarios).
3. **`studio_effects` is the richest interactive lab suite (8 historical studio/FX simulators) but requires a build step** (Vite 6 + `three@^0.170.0` + Vite `?raw` AudioWorklet imports in 3 engines). Three of its labs (`emt140-webapp.html`, `app-tape-flanging.html`, `app-vintage-suite.html`) have no Vite `?raw` or npm `three` imports and can be ported cleanly; the remaining labs can either be served as pre-built static bundles / linked from their own Workers deployment, or adapted by swapping `?raw` for direct `audioWorklet.addModule()` URLs and using a Three.js CDN/importmap.
4. **`Eras-Guides` is prose-only** (single 15 KB static HTML file covering Component 3 Era 2, 1970–1995) and is best absorbed as text content into a new Component 3 **Lesson** paired with `studio_effects` labs.
5. **Wireframe integration is lightweight**: Reusable **Lessons** and labs only need 3 shared asset tags (`help-understand.css`, `study-auth.js`, `help-understand.js`), a `data/topics.json` entry, `data-no-glossary="true"` on interactive lab chrome, and `window.HelpUnderstand.rescan(el)` for dynamically rendered SPAs.

---

## Repo-by-Repo Audit

| Repo | Primary Source | Files / Size | Binary Media | Build System | Zero-Build Fit | Reuse Effort |
| :--- | :--- | :---: | :---: | :--- | :---: | :---: |
| `audio-editing` | [GitHub](https://github.com/teacherrobcavill-crypto/audio-editing) | 11 / 164 KB | 0 | None (CF Workers static `./public`) | **Drop-in** | Trivial |
| `component-4-guide` | [GitHub](https://github.com/teacherrobcavill-crypto/component-4-guide) | 12 / 570 KB | 0 | None (native ES Modules, GH Pages) | **Drop-in** | Low–Moderate |
| `studio_effects` | [GitHub](https://github.com/teacherrobcavill-crypto/studio_effects) | 82 / 1.52 MB | 0 | **Vite 6** + `three` (`./dist`) | **Partial** (3 vanilla, 5 Vite) | Moderate |
| `Eras-Guides` | [GitHub](https://github.com/teacherrobcavill-crypto/Eras-Guides) | 1 / 15.4 KB | 0 | None (single HTML, GH Pages) | **Drop-in** (prose only) | Trivial |
| `student-study-guide` *(baseline)* | Local workspace | — | 1.3 MB `slides-media/` + 451 KB `.vital` | None (CF Pages static + Functions/D1) | Native | — |

---

### 1. `teacherrobcavill-crypto/audio-editing`

- **Live deployment**: `https://audioediting.rjcaudio.co.uk` via `wrangler.jsonc` (`assets.directory: "./public"`).
- **Architecture**: 7 self-contained HTML files in `public/` with inline CSS/JS, HTML5 Canvas 2D scopes/plots, and procedural Web Audio API (`AudioContext`, `createOscillator`). Zero external JS/CSS CDNs and zero build step.
- **Reusable interactive labs & resources** (`README.md`, `public/*`):
  - `public/index.html` (46.6 KB): Main Component 4 Audio Editing hub with inline Zero-Crossing (`#zeroCanvas`), Phase (`#phaseCanvas`), and Comb-Filter (`#combCanvas`) Canvas + Web Audio labs, AoS 1–3 theory, mark-scheme terminology, and exam practice.
  - `public/bass_di_amp_phase_alignment.html` (32.5 KB): Scenario 1 — Bass DI + Amp phase alignment with time-domain waveform (`#waveCanvas`), comb-filtering frequency plot (`#freqCanvas`), and Web Audio bass synth.
  - `public/drum_phase_alignment.html` (15.5 KB): Scenario 2 — Snare top/bottom 180° polarity + overhead distance delay (`#drumCanvas`).
  - `public/vocal_comping_crossfades.html` (19.0 KB): Scenario 3 — Logic Pro Quick Swipe Comping simulator (4 synthesized takes + metronome click).
  - `public/drum_time_correction.html` (13.1 KB): Scenario 4 — Drum time-correction, transient grid (`#gridCanvas`), and Flex/Elastic Audio algorithms.
  - `public/vocal_pitch_correction.html` (18.9 KB): Scenario 5 — Vocal pitch correction (Flex Pitch / Melodyne / Auto-Tune) and formant preservation (`#pitchCanvas`).
  - `public/audio_editing_flashcards.html` (13.1 KB): Interactive 16-card 3D-flip terminology flashcard game with category filters, mastery, and streak tracker.
  - `docs/audio_editing_component4_cheatsheet.md` (3.5 KB): Printable Section A practical DAW checklist and mark-loss pitfalls.
- **Adaptation notes**: Drop files directly into a subject folder (e.g. `/audio-editing/`), inject the 3 wireframe tags, and register in `data/topics.json`. Add `data-no-glossary="true"` around interactive Canvas control readouts if needed.

---

### 2. `teacherrobcavill-crypto/component-4-guide`

- **Architecture**: Zero-build SPA (`index.html`, `css/study-guide.css`, and 8 native ES modules in `js/`). Zero npm dependencies and zero JS CDNs (loads only Google Fonts in `index.html`).
- **Reusable zero-dependency engines** (can be imported directly as native ES modules into any **Lesson** page):
  - `js/engine3d.js` (72.2 KB) — `Viewport3D`: Bespoke zero-dependency HTML5 Canvas 3D perspective projection engine (depth-sorted polygons, CAD wireframes, drag-orbit yaw/pitch/zoom) with **12 scenes (`L01`–`L12`)**:
    - `L01` Studio room modes & monitor triangle · `L02` 3D spherical polar mesh & snare polarity · `L03` Balanced XLR CMRR · `L04` PCM sampling lattice & Nyquist aliasing · `L05` Multi-sampler keyzones/velocity layers · `L06` Subtractive synth spectrum/VCF/ADSR · `L07` Spectral mix allocation & EQ unmasking · `L08` Transient envelope & sidechain gain-reduction · `L09` Reverb IR field · `L10` Stereo imaging & Haas dome · `L11` Q6 signal-flow diagnostic inspector · `L12` Q6 1960s 3-mic Glyn Johns vs 2020s 10-mic drums.
  - `js/graphs.js` (54.2 KB) — `GraphPlotter2D`: Precision 2D interactive exam curve plotter with **12 graphs (`L01`–`L12`)** and an optional `hideAxesQuiz` toggle:
    - Phase superposition (`L01`), multi-mic comb filtering & proximity (`L02`), chained gain staging SNR/clipping (`L03`), 7-bit MIDI binary & tempo-sync delay (`L04`), zero-crossing & `-3 dB` vs `-6 dB` crossfades (`L05`), filter cutoff/Q/slope (`L06`), parametric EQ Q-factor (`L07`), dynamics input/output dBFS transfer curve (`L08`), saturation/clipping odd vs even harmonics (`L09`), stereo pan laws (`L10`), Q6 AO3/AO4 marking matrix (`L11`), and 9MT0/04 exam time budget (`L12`).
  - `js/audio-lab.js` (9.0 KB) — `playLessonAudioDemo(lessonId, params)` / `stopAudioDemo()`: Calibrated ~2.5-second Web Audio demonstrations covering `L01`–`L04`, `L06`–`L09`, and `L11`.
- **Curriculum content** (`js/lessons-mod1.js` through `js/lessons-mod4.js`, 320 KB total):
  - **Module I (`L01`–`L03`)**: Wave physics & acoustics; microphone transducers, polar patterns & stereo arrays; leads, balanced signals, impedance & console gain staging.
  - **Module II (`L04`–`L06`)**: Digital audio conversion, MIDI binary (incl. 14-bit pitch bend) & non-calculator numeracy; audio editing, pitch/time & multi-sampling; subtractive synthesis, filter poles & modulation.
  - **Module III (`L07`–`L10`)**: EQ & spectral unmasking; dynamics (FET/Opto/VCA/Vari-Mu, gating, sidechains); reverb, delay, modulation & distortion; stereo imaging, automation, Q5 mixdown & mastering.
  - **Module IV (`L11`–`L12` + `SCEN_A`–`SCEN_F`)**: Section B Question 6 (20-mark) AO3/AO4 rubric, I–E–J–I paragraph structure, examiner traps, and 6 interactive diagnostic scenarios (`SCEN_A`–`SCEN_F`).
- **Adaptation notes**: Either import `Viewport3D`, `GraphPlotter2D`, and `audio-lab.js` into individual **Lesson** pages, or mount the full SPA under a **Subject** route and call `window.HelpUnderstand.rescan(container)` inside `js/app.js` whenever a lesson view renders dynamically.

---

### 3. `teacherrobcavill-crypto/studio_effects`

- **Architecture**: Multi-page **Vite 6** project (`vite.config.js` with 9 HTML entry points, `package.json` with `three@^0.170.0`, `wrangler.jsonc` serving `./dist`). Contains 7 custom `AudioWorkletProcessor` DSP files under `src/audio/worklets/` plus 2 under `public/` (`plate-reverb-processor.js`, `spring-reverb-processor.js`), all driven by procedural stem/sound synthesizers (`StemGenerator.js`, `ProceduralStemGenerator.js`, `FlangeStemGenerator.js`, `SoundSynthesizer.js`).
- **Interactive simulators & zero-build blockers**:

| Entry Point | Topic / Era | External / Build Dependencies | Zero-Build Status |
| :--- | :--- | :--- | :--- |
| `emt140-webapp.html` (116 KB) | 1960s EMT-140 Plate Reverb | Three.js r128 + OrbitControls via cdnjs/jsDelivr | **Standalone** (no Vite needed) |
| `app-emt140-plate.html` / `plate-reverb.html` | EMT Plate & Spring Tanks | Three.js r128 CDN + `app.js` + `public/*-reverb-processor.js` | **Near-vanilla** (native ESM + worklet paths) |
| `app-tape-flanging.html` | 1960s Studer J37 / Abbey Road ADT | Pure Web Audio + Canvas (`FlangeAudioEngine.js`, no `three`, no `?raw`) | **Near-vanilla** (native ESM) |
| `app-vintage-suite.html` | 1970s–90s SSL/Drawmer Gated Reverb, Dolby A, SMPTE Sync | Pure Web Audio + scoped CSS (`VintageStudioSuite.js`, no `three`, no `?raw`) | **Near-vanilla** (native ESM) |
| `app-lexicon-224.html` | 1978 Lexicon 224 Algorithmic Reverb | Vite `?raw` import in `Lexicon224AudioEngine.js` (has direct path fallback) | **Needs `?raw` removal** or Vite `dist/` |
| `app-tape-echoes.html` | Roland RE-201 Space Echo & Watkins Copicat | Vite `?raw` import in `TapeEchoAudioEngine.js` (has direct path fallback) | **Needs `?raw` removal** or Vite `dist/` |
| `app-1950s-studio.html` | 1950s Studio (Mic, Vari-Mu, Pultec, Tape, Lathe) | 5 Vite `?raw` worklet imports in `Studio1950AudioEngine.js` + Tailwind CDN | **Needs `?raw` removal** or Vite `dist/` |
| `app-3d-acoustics.html` | 3D Physics Acoustic Room Ray Tracer | Bare `import * as THREE from 'three'` + Vite CSS import | **Requires Vite `dist/`** or importmap |

- **Adaptation notes**: Because `student-study-guide` is zero-build, two clean paths exist:
  1. **Federated / Pre-built (lowest maintenance)**: Keep `studio_effects` built by Vite and deployed on its own Cloudflare Workers subdomain (or copy its compiled `dist/` assets into a subfolder) and link/embed labs from `student-study-guide` **Lessons**.
  2. **Selective zero-build port**: Port the 4 vanilla/near-vanilla labs (`emt140-webapp.html`, `app-tape-flanging.html`, `app-vintage-suite.html`, `app-emt140-plate.html`) directly, and remove `?raw` imports from Lexicon 224 / Tape Echoes / 1950s Studio in favour of direct `ctx.audioWorklet.addModule('/path/to/worklet.js')`.

---

### 4. `teacherrobcavill-crypto/Eras-Guides`

- **Architecture**: Single 15.4 KB self-contained static HTML file (`index.html`, GitHub Pages). Zero external dependencies, zero Web Audio, zero Canvas, zero interactive checks.
- **Curriculum coverage**: Component 3 **Era 2 (1970–1995) Pop Music Production** across 5 reading tabs:
  1. Tape, Timecode & Noise Reduction
  2. SSL Consoles, Parametric EQ, Automation & Total Recall
  3. Drum Machines & Analog Synthesis
  4. The Digital Dawn: Sampling & Digital Tape
  5. Modern Multitrack Tape Recording (Hybrid Approach)
- **Adaptation notes**: Do not embed as-is (it uses a `height: 100vh; overflow: hidden` layout and lacks interactivity). Migrate the prose into a standard `student-study-guide` **Lesson** and pair it with `studio_effects` interactive labs (`app-vintage-suite.html` for Dolby A/SMPTE/SSL Gated Reverb and `app-lexicon-224.html`), **Key Terms**, and **Practice Questions**.

---

## `student-study-guide` Wireframe Integration Hooks

Inspected against `slides.html`, `slides2.html`, `slides3.html`, `templates/slides-assessment.html`, `assets/study-auth.js`, `assets/help-understand.js`, and `data/topics.json`:

1. **Standard footer include block** (appended before `</body>` on every **Lesson** and **Assessment**):
   ```html
   <link rel="stylesheet" href="/assets/help-understand.css" />
   <script defer src="/assets/study-auth.js"></script>
   <script defer src="/assets/help-understand.js"></script>
   ```
2. **Student auth & banner (`assets/study-auth.js`)**:
   - Prepends `<div id="ssgAuthBanner" class="ssg-auth-banner">` directly to `document.body` and appends `#ssgLoginModalBg`.
   - **Layout gotcha**: Imported labs/apps using `height: 100vh; overflow: hidden` (e.g., `Eras-Guides` or full-screen `studio_effects` shells) must adjust their root container height (`flex: 1; min-height: 0` or `calc(100vh - 44px)`) so the prepended auth banner does not clip bottom controls.
   - Auto-fills and locks `#studentNameInput` when signed in, and intercepts `401` on `POST /api/v1/slides-quiz` to open the Student Sign In modal.
3. **Clickable Key Terms & Practice Quiz drawer (`assets/help-understand.js`)**:
   - Fetches `/data/glossary.json` and `/data/practice-questions.json` on load.
   - Walks text nodes inside `.slide, section[data-slide], [data-hu-section]` (or falls back to `document.body`), highlighting each **Key Term** at most once per section.
   - Skips `script, style, button, a, input, select, textarea, code, pre, svg, [data-no-glossary="true"], [data-active-assessment="true"], #quizView, #teacherModal`. **Action for labs**: Add `data-no-glossary="true"` to live telemetry readouts, knob labels, or canvas overlays so auto-linking never mutates live DOM text.
   - Exposes `window.HelpUnderstand.rescan(root)` — **required** for dynamically rendered SPAs like `component-4-guide` after route/lesson changes.
4. **Topic Index & Assessment endpoints (`data/topics.json`, `templates/slides-assessment.html`)**:
   - Every **Lesson** / **Assessment** registers in `data/topics.json` (`id`, `lessonKey`, `subject`, `title`, `url`, `summary`, `topics`, `keyTermIds`, `accent`, `artType`).
   - Graded **Assessments** submit to `POST /api/v1/slides-quiz` with `lessonKey` and support teacher review via `GET /api/v1/slides-quiz?pin=...&lesson=...`.

---

## Edexcel A-Level Music Technology (9MT0) Curriculum Coverage & Gaps

| Subject / Curriculum Area | Existing Coverage Across Audited Repos | Gaps for `student-study-guide` |
| :--- | :--- | :--- |
| **Synthesis** (Year 1) | `student-study-guide` (`slides.html`, `slides2.html`, `slides3.html`, `slides-assessment.html`) + `component-4-guide` (`L06`, `SCEN_C`) | Already complete in wireframe; can optionally embed `component-4-guide` `L06` 3D spectrum / 2D filter graph. |
| **Audio Editing** (Comp 4) | `audio-editing` (6 interactive labs + 16 flashcards + cheatsheet) + `component-4-guide` (`L05`) | Needs `data/topics.json` registration, **Key Terms** in `data/glossary.json`, **Practice Questions**, and a graded **Assessment**. |
| **Component 4 Technical Theory & Q6** (9MT0/04) | `component-4-guide` (`L01`–`L12` across Acoustics, Mics, Gain Staging, Digital/MIDI/Numeracy, EQ, Dynamics, FX, Stereo/Mastering, Q6 Masterclass + `SCEN_A`–`SCEN_F`) | Needs slicing/mapping into **Subjects**/**Lessons**, **Key Terms**, **Practice Questions**, and graded **Assessments**. |
| **Studio FX & Production Eras** (Comp 3 / 4) | `studio_effects` (8 simulators spanning 1950s–1990s: 3D Acoustics, 1950s Studio, Plate/Spring, Lexicon 224, Space Echo/Copicat, Tape Flanging/ADT, Gated Reverb, Dolby A, SMPTE) + `Eras-Guides` (Era 2 prose) | Missing structured **Lessons** for **Era 1 (pre-1970s)** and **Era 3 (1995–present)**; no real-recording listening drills (all audio is procedural). |
| **Listening & Analysing** (Comp 3, 9MT0/03) | Partial theory/era overlap only | No real audio-clip listening questions, exam-style comparison drills, or **Assessments** yet. |
