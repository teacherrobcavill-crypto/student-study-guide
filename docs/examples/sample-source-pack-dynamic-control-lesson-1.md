---
topicSlug: dynamic-control
topicName: "Dynamic Control"
type: lesson
lessonNumber: 1
lessonKey: dynamic-control:lesson-1
targetUrl: /topics/dynamic-control/lesson-1.html
title: "Compression Parameters & Ballistics"
year: "Year 1"
components: [C1, C3, C4]
aos: [AoS1, AoS2]
query: "compressor threshold ratio attack release knee makeup gain"
sources: [9MT0-Spec.pdf, Dynamic-Control-Notes.pdf]
chunkCount: 3
exportedAt: "2026-12-05T10:00:00Z"
---

# Source Pack: Compression Parameters & Ballistics

- **Topic:** Dynamic Control (`dynamic-control`)
- **Target:** `dynamic-control:lesson-1` → `/topics/dynamic-control/lesson-1.html`
- **Focus Query:** compressor threshold ratio attack release knee makeup gain

## Teacher Notes

Focus on linking each compressor parameter directly to its audible effect on vocals and drums for Component 3 & Component 4 mark-scheme precision.

## Source Index

| Source | Tier | Component | AoS | Chunks |
| --- | --- | --- | --- | --- |
| 9MT0-Spec.pdf | 0 | C3 | AoS1 | 1 |
| Dynamic-Control-Notes.pdf | 1 | C4 | AoS2 | 2 |

## Retrieved Chunks

### Chunk 1 · 9MT0-Spec.pdf (Tier 0 · C3 · AoS1 · score 0.93)
<!-- chunk_id: dc-001 | source: 9MT0-Spec.pdf | tier: 0 | component: C3 | aos: AoS1 -->

Dynamic range compression reduces the level of signals that exceed a user-defined threshold (measured in dB). Ratio expresses the proportion of input-to-output level above threshold: for example, a 4:1 ratio means a signal 8 dB above threshold is reduced to 2 dB above threshold (6 dB of gain reduction). Ratios of 10:1 or higher act as limiting.

### Chunk 2 · Dynamic-Control-Notes.pdf (Tier 1 · C4 · AoS2 · score 0.89)
<!-- chunk_id: dc-002 | source: Dynamic-Control-Notes.pdf | tier: 1 | component: C4 | aos: AoS2 -->

Attack time controls how quickly gain reduction engages once a signal crosses the threshold. A fast attack (< 5 ms) clamps initial drum transients and softens punch; a medium-slow attack (15-30 ms) lets the initial snare transient pass before attenuating the sustain tail. Release time controls how quickly the compressor returns to unity gain after the signal drops below threshold; overly fast release causes audible pumping or distortion, while overly slow release holds down subsequent notes.

### Chunk 3 · Dynamic-Control-Notes.pdf (Tier 1 · C4 · AoS2 · score 0.86)
<!-- chunk_id: dc-003 | source: Dynamic-Control-Notes.pdf | tier: 1 | component: C4 | aos: AoS2 -->

Knee controls the transition into compression around the threshold: a hard knee applies full ratio immediately at threshold (suited to aggressive drum control), while a soft knee gradually increases ratio for transparent vocal leveling. Because compression attenuates peaks, make-up gain restores the overall output level, raising perceived loudness and bringing quieter details forward in the mix.
