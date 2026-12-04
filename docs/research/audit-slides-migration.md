# Audit: `slides`, `slides2`, `slides3`, `slides-assessment`, and D1 Schema for Migration

**Research ticket:** `teacherrobcavill-crypto/student-study-guide#5`  
**Parent map:** `teacherrobcavill-crypto/student-study-guide#1`  
**Source repo inspected (read-only):** `/Volumes/TOSHIBA EXT/Antigravity Work/synthesis`

---

## 1. Executive Summary

- The 4 target pages (`slides.html`, `slides2.html`, `slides3.html`, `slides-assessment.html`) are self-contained static HTML files with inline CSS and vanilla JS, using relative paths to `slides-media/` (19 images) and `downloads/Robs-vital-synth-preset.vital` (1 preset file).
- Only `slides3.html` loads Tailwind CSS via CDN (`https://cdn.tailwindcss.com`); `slides3.html` and `slides-assessment.html` also load `Plus Jakarta Sans` from Google Fonts. `slides.html` and `slides2.html` use Web Audio API (`AudioContext` / `webkitAudioContext`) for interactive synth demos.
- All 4 pages post quiz/assessment submissions to `/api/v1/slides-quiz` (`functions/api/v1/slides-quiz.js`), which auto-creates and auto-migrates a single D1 table `slides_quiz_responses` on `env.DB`.
- **Important schema/payload quirk:** `slides.html` does **not** send a `lesson` field in its `POST` body, relying on the D1 column default `'lesson1'`. `slides2.html`, `slides3.html`, and `slides-assessment.html` send `lesson: 'lesson2'`, `'lesson3'`, and `'year1-eot'` respectively.
- **Important cross-link gap:** `slides.html` and `slides2.html` link to `/year1-lessons` and `/guide1-year1`, which are **out of scope** for v1 of `student-study-guide`. Those links will need to be updated (e.g., to `/` or the unified topic index) when hosted in `student-study-guide`.
- `_redirects` only redirects legacy `/preview/...` paths to `/guide1`, `/guide2`, `/guide3` — none of the 4 slide pages depend on `_redirects`.

---

## 2. Page-by-Page Inventory (CSS, JS, External CDNs, Interactive Audio)

| Page | Source | Lines | Styling / Fonts | JS / Runtime Dependencies | Interactive Audio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `slides.html` | `synthesis/slides.html` | 1–1655 | Inline `<style>` with CSS custom properties (`--bg`, `--surface`, etc.); system fonts | Vanilla JS inline; no external scripts | Web Audio API (`window.AudioContext \|\| window.webkitAudioContext`, line 1067) |
| `slides2.html` | `synthesis/slides2.html` | 1–1636 | Inline `<style>` with CSS custom properties; system fonts | Vanilla JS inline; no external scripts | Web Audio API (`window.AudioContext \|\| window.webkitAudioContext`, line 1002) |
| `slides3.html` | `synthesis/slides3.html` | 1–1592 | Tailwind Play CDN (`https://cdn.tailwindcss.com`, line 7) + Google Fonts `Plus Jakarta Sans` (lines 8–10) + inline `<style>` | Vanilla JS inline; Tailwind Play CDN | None |
| `slides-assessment.html` | `synthesis/slides-assessment.html` | 1–1867 | Google Fonts `Plus Jakarta Sans` (lines 7–9) + inline `<style>` | Vanilla JS inline; `localStorage` fallback (`rjc_year1_eot_submissions_v1`, line 1104) | None |

---

## 3. Static Assets Inventory (`slides-media/` and `downloads/`)

All asset references use relative paths (no leading `/`), so duplicating `slides-media/` and `downloads/` at the root of `student-study-guide` preserves all references unchanged.

### `slides-media/` (19 files total, ~1.34 MB)

| File | Referenced In | Line(s) |
| :--- | :--- | :--- |
| `slides-media/vital_osc.jpg` | `slides.html` | 631 |
| `slides-media/vital_filter.jpg` | `slides.html` | 670 |
| `slides-media/vital_filter_bpf.jpg` | `slides.html` | 674 |
| `slides-media/vital_filter_hpf.jpg` | `slides.html` | 678 |
| `slides-media/vital_env.jpg` | `slides.html` | 734 |
| `slides-media/vital_lfo.jpg` | `slides.html` | 765, 939 |
| `slides-media/vital_full.jpg` | `slides.html` | 931 |
| `slides-media/vital_smp.png` | `slides2.html` | 541 |
| `slides-media/vital_unison.jpg` | `slides2.html` | 582 |
| `slides-media/vital_filter_12db.png` | `slides2.html` | 627 |
| `slides-media/vital_filter_24db.png` | `slides2.html` | 631 |
| `slides-media/vital_voicing_glide.png` | `slides2.html` | 681, 721 |
| `slides-media/vital_mod_expr.jpg` | `slides2.html` | 758 |
| `slides-media/vital-3d-wavetable.jpg` | `slides3.html` | 629 |
| `slides-media/vital-pencil-editor.jpg` | `slides3.html` | 649 |
| `slides-media/logic-channel-strip.jpg` | `slides3.html` | 685 |
| `slides-media/logic-arpeggiator.jpg` | `slides3.html` | 742 |
| `slides-media/vital-macros-strip.png` | `slides3.html` | 794 |
| `slides-media/vital-fx-rack.png` | `slides3.html` | 990 |

Note: `slides-assessment.html` has **zero** `slides-media/` or `downloads/` references.

### `downloads/` (1 file, ~461 KB)

| File | Referenced In | Line(s) |
| :--- | :--- | :--- |
| `downloads/Robs-vital-synth-preset.vital` | `slides3.html` | 508, 606 |

### External Media Links

- `slides.html` lines 930 & 938 link externally to `https://qmcollege-my.sharepoint.com/...` (SharePoint training videos). These work unchanged on any domain, subject to college SharePoint permissions.

### `_redirects`

Source: `synthesis/_redirects` (lines 1–3):
```
/preview/subtractive_synthesis_basics_v3 /guide1 301
/preview/modular_synths_guide2 /guide2 301
/preview/minimoog_guide3 /guide3 301
```
None of these rules apply to `slides`, `slides2`, `slides3`, or `slides-assessment`. No `_redirects` migration is required for the 4 target pages.

---

## 4. Cross-Links Requiring Update in `student-study-guide`

Because Cloudflare Pages serves `foo.html` at `/foo` cleanly, links between `/slides`, `/slides2`, `/slides3`, and `/slides-assessment` work as-is if the filenames remain `slides.html`, `slides2.html`, `slides3.html`, `slides-assessment.html`. However, links to pages **not** migrated in v1 will 404 unless updated:

| File | Line(s) | Current `href` | Link Text / Context | Action Needed in `student-study-guide` |
| :--- | :--- | :--- | :--- | :--- |
| `slides.html` | 946 | `/slides2` | Next: Lesson 2 Slides | Keep (migrated) |
| `slides.html` | 954 | `/year1-lessons` | `← Year 1 Lessons` (footer) | **Update** to `/` (unified study guide home) |
| `slides2.html` | 875 | `/slides` | `← Lesson 1 Slides` | Keep (migrated) |
| `slides2.html` | 876 | `/guide1-year1` | `Open Year 1 Workbook` | **Remove or point to `/` / external** (`guide1-year1` is out of scope for v1) |
| `slides2.html` | 877, 885 | `/year1-lessons` | `All Year 1 Lessons` / `← Year 1 Lessons` | **Update** to `/` (unified study guide home) |
| `slides3.html` | — | (no cross-page `href`s) | — | Consider adding a back-link to `/` |
| `slides-assessment.html` | 743–745 | `/slides`, `/slides2`, `/slides3` | Nav buttons | Keep (migrated); optionally add `/` home link |

---

## 5. D1 Backend & Schema Audit (`functions/api/v1/slides-quiz.js`)

Source: `synthesis/functions/api/v1/slides-quiz.js` (lines 1–161).

### Auth & Constants
- `TEACHER_PIN = '01823'` (hardcoded at line 1; also mirrored in `slides-assessment.html` line 1106 as `LOCAL_PIN = '01823'` for offline fallback).
- Checked on `GET` via `?pin=...` query param; returns `403 { error: 'Valid Teacher PIN required' }` if mismatched (lines 44–47).

### D1 Table: `slides_quiz_responses` (on `env.DB`)
Created and auto-migrated in `ensureTable(db)` (lines 13–39):

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `crypto.randomUUID()` on `POST` (line 145) |
| `lesson` | `TEXT` | `NOT NULL DEFAULT 'lesson1'` | Added via `PRAGMA table_info` + `ALTER TABLE` if missing (lines 30–32) |
| `student_name` | `TEXT` | `NOT NULL` | Trimmed, max 80 chars (line 128) |
| `score` | `INTEGER` | `NOT NULL` | Defaults to `0` if non-finite (line 136) |
| `total` | `INTEGER` | `NOT NULL` | Defaults to `5` if non-finite (line 137) |
| `answers_json` | `TEXT` | `NOT NULL` | JSON-stringified `answers` object (line 154) |
| `preset_name` | `TEXT` | nullable | Trimmed, max 120 chars; added via `ALTER TABLE` if missing (lines 33–35, 139–141) |
| `preset_data` | `TEXT` | nullable | String up to 5,000,000 chars (`.vital` preset JSON/text); added via `ALTER TABLE` if missing (lines 36–38, 142–144) |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 `new Date().toISOString()` (line 146) |

### Endpoints & Queries

1. **`GET /api/v1/slides-quiz?pin=01823&downloadPreset=<id>`** (lines 49–71):
   - Queries `SELECT preset_name, preset_data FROM slides_quiz_responses WHERE id = ?`.
   - Returns `application/octet-stream` with `Content-Disposition: attachment; filename="<safeName>"` (sanitized via `/[^a-zA-Z0-9._-]/g` → `_`).
2. **`GET /api/v1/slides-quiz?pin=01823[&lesson=<key|all>]`** (lines 73–117):
   - If `lessonFilter` is present and `!== 'all'`, filters `WHERE lesson = ?`; otherwise returns all lessons.
   - `ORDER BY created_at DESC LIMIT 200` (note: omits `preset_data` from list response, returning `has_preset` boolean instead).
   - Response shape: `{ responses: [{ id, lesson, studentName, score, total, answers, presetName, hasPreset, createdAt }] }`.
3. **`POST /api/v1/slides-quiz`** (lines 119–161):
   - Inserts a new row; returns `201 { ok: true, id, lesson, createdAt }`.

### Lesson Keys & `answers_json` Structures by Page

| Page | `lesson` Sent on `POST` | `total` | `answers_json` Key & Value Shape | Teacher `GET` Filter |
| :--- | :--- | :--- | :--- | :--- |
| `slides.html` | *(omitted → defaults to `'lesson1'`)* | `5` | `q1`–`q5`: `{ chosen: string, correct: boolean }` (line 1551) | No `lesson` param (loads all!) |
| `slides2.html` | `'lesson2'` (line 1545) | `5` | `q1`–`q5`: `{ chosen: string, expected: string, correct: boolean }` (line 1529) | `lesson2`, `lesson1`, `all` |
| `slides3.html` | `'lesson3'` (line 1477) | `5` | `q1`–`q5`: `{ chosen: string, expected: string, correct: boolean }` (lines 1444–1447) | `lesson3`, `lesson2`, `lesson1`, `all` |
| `slides-assessment.html` | `'year1-eot'` (line 1105, 1572) | `18` (`QUESTIONS.length`) | `q1`–`q18` (e.g. `q.id`): `{ chosen: string, expected: string, correct: boolean, lesson: 1 \| 2 \| 3 }` (lines 1490–1495) | `lesson=year1-eot` |

> **Migration note for `student-study-guide`:** Because `env.DB` is shared with `synthesis.rjcaudio.co.uk`, `student-study-guide` can read/write `slides_quiz_responses` immediately without breaking `synthesis`. Any new student-facing "completed answers" view (#7) must handle both legacy `lesson1` rows (which lack `expected` in `answers_json`) and `year1-eot` rows (which have 18 questions with numeric sub-`lesson: 1 | 2 | 3` and optional `preset_name` / `preset_data`).

---

## 6. Existing Glossary & Term Structures

### `synthesis/GLOSSARY.md` (lines 1–41)
Contains 9 canonical terms for Subtractive Synthesis, each with a prose definition and a `- **Vital UI mapping:**` bullet:
1. `White Noise Generator` → **SMP (Sampler)** module → **White Noise** → switch destination from **EFFECTS** to **Filter 1**
2. `Unison Mode` → **Unison** controls (**Voices** count and **Detune %**)
3. `Filter Slope` → **Filter 1** model/slope selector (`Analog 12dB` vs `Analog 24dB`)
4. `Polyphony` → **Voices** counter (`8`–`16`)
5. `Monophonic (Mono)` → **Voices** `1` with **Legato** disabled
6. `Legato` → **Voices** `1` with **Legato** toggle enabled
7. `Glide (Portamento)` → **Glide** knob + **Legato** / **Always** toggles
8. `Velocity` → **`Velocity`** modulation source in right-hand modulator strip
9. `Key Tracking (Keyboard Follow)` → **`Note`** modulation source (or **Key Track** on **Filter 1**)

### `slides2.html` — `Standard Synthesis Terms -> Vital Controls` Table (lines 858–872)
6-row summary table on Slide 10 (`Summary & Terminology Map`) with columns `Standard Term | What It Does | Where in Vital`:
- `White Noise Generator`
- `Unison Mode`
- `Filter Slope`
- `Mono / Legato / Poly`
- `Glide / Portamento`
- `Velocity & Key Tracking`

> **Note:** Lesson 1 (`slides.html`: Oscillators, Filters LPF/BPF/HPF, ADSR Envelope, LFO) and Lesson 3 (`slides3.html`: Wavetables, Pencil Editor, Logic Arpeggiator, Macros 1–4, Serial FX Delay/Distortion/Reverb) do **not** yet have entries in `GLOSSARY.md`. They will need to be authored into the RAG glossary JSON (#3) and `GLOSSARY.md`.
