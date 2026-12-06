# Student Study Guide

Domain language for the A-Level Music Technology synthesis study guide and teacher review app.

## Language

**Student**:
An A-Level Music Technology learner enrolled on the **Roster**, identified by their school email and authenticated with their name and a 4-digit **PIN**.
_Avoid_: User, learner, pupil

**Roster**:
The authoritative list of enrolled **Students**, imported from a teacher-maintained CSV and never committed to source control.
_Avoid_: Student list, user table, class list

**Student Key**:
The normalized form of a **Student**'s name (trimmed, lowercased, single-spaced) used to match typed login names and historical **Quiz Responses**.
_Avoid_: Slug, username, normalized name

**Student Alias**:
A teacher-approved mapping from an alternate historical name (such as a nickname or partial name) on a **Quiz Response** to a canonical **Student**.
_Avoid_: Nickname mapping, name override

**PIN**:
A 4-digit secret assigned to each **Student** for signing in, resettable by a teacher.
_Avoid_: Password, passcode (reserve passcode for **Teacher Passcode**)

**Teacher Passcode**:
The shared secret that grants access to the teacher dashboard, **Roster** imports, and **PIN** resets.
_Avoid_: Teacher PIN, admin password

**Quiz Response**:
A submitted set of answers, score, and optional synth preset for a lesson or assessment, attributed to a **Student**.
_Avoid_: Submission, attempt, test result

**Key Term**:
A synthesis or music technology concept in the clickable glossary, with plain-English explanation, matching aliases, optional **Vital Mapping**, and lesson links.
_Avoid_: Glossary item, keyword, tag

**Vital Mapping**:
An optional pointer on a **Key Term** showing where to find and hear that concept inside the Vital synthesizer interface.
_Avoid_: Synth tip, control hint

**Practice Question**:
An auto-marked question (multiple choice, true/false, multi-select, fill-in-the-blank, click-to-match, or order) pre-authored by the teacher's RAG service and tagged with one or more **Key Terms**.
_Avoid_: Quiz item, test question

**Practice Quiz**:
A client-side, ungraded set of **Practice Questions** assembled on demand from one or more **Key Terms** selected by a **Student**.
_Avoid_: Assessment, graded quiz

**Topic**:
One of the 18 top-level curriculum areas of the A-Level Music Technology (9MT0) course (such as Recording & Microphones, Synthesis, or Acoustics), grouping related **Lessons** and **Assessments**.
_Avoid_: Subject, module, unit

**Lesson**:
An ordered instructional slide deck within a **Topic** (numbered Lesson 1, Lesson 2, ...) that may embed interactive labs and end-of-lesson checks producing a **Quiz Response**.
_Avoid_: Slide deck, chapter, unit

**Assessment**:
A graded end-of-topic or milestone test within a **Topic** whose submitted answers are recorded as a **Quiz Response** for teacher review (distinct from an ungraded **Practice Quiz**).
_Avoid_: Exam, quiz, test

**Topic Index**:
The manifest of all study guide **Lessons** and **Assessments**, organizing **Topics**, sub-topic tags, exam metadata, and linked **Key Terms** for the student hub.
_Avoid_: Lesson list, sitemap, navigation menu

**Global Resources**:
The shared, **Topic**-agnostic files and downloads area (such as synth presets, DAW templates, audio stems, and PDFs) available across all study guide **Topics**.
_Avoid_: Downloads page, Vital presets folder

**Source Pack**:
A curated Markdown bundle exported from the Mac Studio RAG service containing teacher-selected source chunks, document citations, and target **Topic** / **Lesson** metadata used to author a **Lesson** or **Assessment**.
_Avoid_: Context dump, RAG export, prompt file

**Interactive Lab**:
A standalone Web Audio or visual simulator under `/labs/` that can be embedded into a **Lesson** slide to let **Students** hear and manipulate audio engineering or synthesis concepts directly.
_Avoid_: Shared resource, widget, simulator resource

**Lesson Studio**:
The teacher-only web workspace for browsing RAG sources, drafting and visually arranging **Lesson** slides, embedding **Interactive Labs**, managing **Key Terms** and **Practice Questions**, inspecting changes in **Live Preview**, and publishing **Lessons** via **Draft Previews**.
_Avoid_: CMS, admin panel, page builder

**Live Preview**:
The real-time, in-browser student view rendered inside **Lesson Studio** before saving, reflecting unsaved slide edits, **Key Terms**, **Practice Questions**, and a dry-run **End-of-Lesson Check** without submitting **Quiz Responses**.
_Avoid_: Preview modal, sandbox view, instant preview

**Draft Preview**:
The deployed Cloudflare Pages preview build generated when **Lesson Studio** saves a **Lesson** to a draft branch and pull request prior to publishing live.
_Avoid_: Staging site, PR build, preview link


