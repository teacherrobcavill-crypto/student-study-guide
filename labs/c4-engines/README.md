# Component 4 Interactive ESM Engines (`/labs/c4-engines/`)

Zero-dependency native ES module engines extracted from `component-4-guide` for per-**Topic** embedding across `student-study-guide` **Lessons**:

- `engine3d.js` — exports `Viewport3D` and `SCENES_3D` (`L01`–`L12`)
- `graphs.js` — exports `GraphPlotter2D` and `GRAPHS_2D` (`L01`–`L12`)
- `audio-lab.js` — exports `playLessonAudioDemo(lessonId, params, onEnded)` and `stopAudioDemo()`
- `embed.html` — zero-build iframe runner with `data-no-glossary="true"` on live readouts

## Embedding in a Canonical Lesson

Use a lazy `<iframe class="lab-frame">` pointing to `/labs/c4-engines/embed.html` with `mode` (`3d`, `2d`, or `audio`) and `scene` / `graph` / `lesson` (`L01`–`L12`):

```html
<iframe
  class="lab-frame"
  data-src="/labs/c4-engines/embed.html?mode=3d&scene=L01"
  loading="lazy"
  title="3D Studio Room Modes & Monitor Triangle"
></iframe>
```

## Available Scene, Graph & Audio Keys (`L01`–`L12`)

| Key | Recommended Topic(s) | 3D Scene (`?mode=3d&scene=`) | 2D Exam Graph (`?mode=2d&graph=`) | Web Audio Demo (`?mode=audio&lesson=`) |
| --- | --- | --- | --- | --- |
| `L01` | `acoustics`, `monitoring` | Room Modes, Reflection Rays & Monitor Triangle | Two-Wave Phase Superposition | Two-Oscillator Phase Cancellation (`freqHz`, `phaseDeg`, `amp2`) |
| `L02` | `recording-microphones` | Spherical Polar Mesh & Snare Polarity Geometry | Multi-Mic Comb Filtering & Proximity Boost | Drum/Harmonic Comb Filtering (`delayMs`, `bleedGain`) |
| `L03` | `leads-signals` | Balanced XLR CMRR & Signal Path | Chained Gain Structure (SNR vs 0 dBFS) | Balanced CMRR vs 50 Hz Mains Hum (`balanced`, `humField`) |
| `L04` | `digital-audio`, `numeracy` | PCM Sampling Lattice, Bit Depth & Aliasing | 7-Bit MIDI Velocity & Tempo-Sync Delay Curve | Bit-Depth Quantisation Distortion (`bitVis`) |
| `L05` | `audio-editing`, `sampling` | Multi-Sampler Keyzone × Velocity × Loop | Zero-Crossing Splice & Equal-Power Crossfade | Stereo Haas & Phase-Invert Demo (`wideningMode`, `haasMs`) |
| `L06` | `synthesis` | Subtractive Harmonic Waterfall × VCF × ADSR | Exam Filter Graph (Cutoff, Q & Slope) | Subtractive Synth Filter Sweep (`waveType`, `cutoff`, `resonance`) |
| `L07` | `frequency-control` | Spectral Mix Allocation & Complementary EQ | Parametric EQ Response & Q Bandwidth | Parametric Filter Sweep (`bellQ`, `filterType`) |
| `L08` | `dynamic-control` | Transient Envelope & Sidechain GR Topology | Exam Dynamics Input vs Output Transfer Curve | Percussive Dynamics Compression (`threshold`, `ratio`, `attackMs`, `releaseMs`) |
| `L09` | `studio-effects` | Reverb Impulse Response Field | Saturation/Clipping Curve & Harmonics | Waveshaper Saturation + Cab LPF (`drive`, `cabSim`) |
| `L10` | `monitoring`, `mastering-formats` | Stereo Imaging, Haas Precedence & Mono Dome | Stereo Pan-Pot Attenuation Laws (-3/-6 dB) | Stereo Haas & Polarity Inversion (`wideningMode`, `haasMs`) |
| `L11` | `reverse-engineering` | Q6 Signal-Flow & FX Order Inspector | Q6 Marking Matrix (AO3 vs AO4 Cap) | Saturation + Cab LPF Toggle (`drive`, `cabSim`) |
| `L12` | `reverse-engineering`, `recording-microphones` | Q6 1960s Glyn Johns vs 2020s 10-Mic Drums | 9MT0/04 135-Min Exam Time Budget | Stereo Haas & Polarity Comparison (`wideningMode`, `haasMs`) |
