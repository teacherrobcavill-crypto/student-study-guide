# Component 4 Zero-Dependency ESM Engines (`/labs/c4-engines/`)

Extracted from `component-4-guide` so individual **Topics** in `student-study-guide` can embed only the specific 3D scene, 2D exam curve, or Web Audio demonstration they need without any build step or external dependencies.

## Included Modules

- **`engine3d.js`** — exports `Viewport3D` and `SCENES_3D` (`L01`–`L12`: room modes, 3D polar patterns, XLR CMRR, Nyquist aliasing, multi-sampler keyzones, harmonic waterfall, EQ unmasking, drum transient envelope, ray-traced reverb, Mid/Side vectorscope, signal-chain inspector, Glyn Johns vs 10-mic drums).
- **`graphs.js`** — exports `GraphPlotter2D` and `GRAPHS_2D` (`L01`–`L12`: calibrated 9MT0 exam curves and transfer functions).
- **`audio-lab.js`** — exports `playLessonAudioDemo(lessonId, params, onEnded)` and `stopAudioDemo()` (supports `L01`, `L02`, `L03`, `L04`, `L06`, `L07`, `L08`, `L09`, `L11`).

## Topic Embed Contract

Embed any specific 3D scene or 2D exam graph inside a canonical **Lesson** via a lazy `<iframe class="lab-frame">`:

```html
<iframe
  class="lab-frame"
  data-src="/labs/c4-engines/index.html?mode=3d&scene=L01"
  loading="lazy"
  title="3D Room Mode Simulator"
></iframe>
```

Supported query parameters:
- `mode`: `"3d"` (default) or `"graph"`
- `scene` / `graph` / `id`: `"L01"` through `"L12"`

Live readouts inside `/labs/c4-engines/index.html` are guarded with `data-no-glossary="true"`.
