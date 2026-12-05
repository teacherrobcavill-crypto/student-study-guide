---
topicSlug: dynamic-control
lessonKey: dynamic-control:lesson-1
type: lesson
title: "Lesson 1 · Compression Threshold, Ratio & Ballistics"
year: "Year 1"
components: [C1, C3, C4]
aos: [AoS1]
tags: [Compression, Threshold, Ratio, Attack, Release]
exportedAt: "2026-12-05T09:00:00Z"
query: "compressor threshold ratio attack release makeup gain 9MT0"
sources: ["9mt0-spec-2017.pdf", "y1-dynamics-notes.pdf"]
---

# Source Pack: Lesson 1 · Compression Threshold, Ratio & Ballistics

- **Topic:** `dynamic-control`
- **Target Key:** `dynamic-control:lesson-1` (lesson)
- **Exam Metadata:** Year 1 · C1, C3, C4 · AoS1
- **RAG Query:** compressor threshold ratio attack release makeup gain 9MT0
- **Selected Sources:** 9mt0-spec-2017.pdf, y1-dynamics-notes.pdf

## Cited Source Chunks

### Chunk 1 · Edexcel 9MT0 Specification · p. 31 · Dynamic Processing · score 0.94
> Citation: `9mt0-spec-2017.pdf` (`chunk-0511`), p. 31

A compressor reduces the dynamic range of an audio signal by attenuating peaks that exceed the set Threshold (measured in dBFS) according to the Ratio (for example, 4:1 means an input 4 dB above threshold is reduced to 1 dB above threshold). Makeup gain is then applied to raise the overall average level.

### Chunk 2 · Year 1 Dynamics Notes · p. 4 · Attack & Release · score 0.91
> Citation: `y1-dynamics-notes.pdf` (`chunk-0088`), p. 4

Attack time controls how quickly gain reduction engages after the signal crosses the threshold. A fast attack (< 5 ms) clamps down on initial drum transients, while a slower attack (15–30 ms) lets the stick transient through for punch before compressing the sustain tail. Release time sets how quickly the compressor returns to 0 dB gain reduction once the signal drops back below threshold.
