/* ==========================================================================
   BESPOKE 2D INTERACTIVE TECHNICAL GRAPH & EXAM CURVE PLOTTER (9MT0/04)
   Precision Logarithmic EQ Grids, dBFS Dynamics Transfer Curves, Comb Spectra,
   PCM Quantisation Error, Waveshapers & AO3/AO4 Exam Diagnostic Visualisers
   ========================================================================== */

export class GraphPlotter2D {
    constructor(canvas, graphKey, onReadoutUpdate) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.graphKey = graphKey;
        this.spec = GRAPHS_2D[graphKey] || GRAPHS_2D.L01;
        this.onReadoutUpdate = onReadoutUpdate;
        this.hideAxesQuiz = false;

        this.params = {};
        (this.spec.controls || []).forEach(c => {
            this.params[c.key] = c.default;
        });

        this._onResize = () => {
            this.resize();
            this.draw();
        };
        window.addEventListener('resize', this._onResize);
        this.resize();
        this.draw();
    }

    setParam(key, val) {
        this.params[key] = val;
        this.draw();
        if (this.onReadoutUpdate && this.spec.getReadouts) {
            this.onReadoutUpdate(this.spec.getReadouts(this.params));
        }
    }

    applyPreset(presetObj) {
        Object.entries(presetObj.values || {}).forEach(([k, v]) => {
            this.params[k] = v;
        });
        this.draw();
        if (this.onReadoutUpdate && this.spec.getReadouts) {
            this.onReadoutUpdate(this.spec.getReadouts(this.params));
        }
    }

    toggleAxisQuiz() {
        this.hideAxesQuiz = !this.hideAxesQuiz;
        this.draw();
        return this.hideAxesQuiz;
    }

    resize() {
        if (!this.canvas) return;
        const rect = this.canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.w = Math.max(320, rect.width || 720);
        this.h = Math.max(240, rect.height || 330);
        this.canvas.width = Math.round(this.w * dpr);
        this.canvas.height = Math.round(this.h * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    drawFrame(xAxisLabel, yAxisLabel, titleText) {
        const ctx = this.ctx;
        const pad = { l: 58, r: 26, t: 34, b: 44 };
        const pw = this.w - pad.l - pad.r;
        const ph = this.h - pad.t - pad.b;

        ctx.fillStyle = '#101419';
        ctx.fillRect(0, 0, this.w, this.h);

        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(pad.l, pad.t, pw, ph);

        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#e09f3e';
        ctx.textAlign = 'left';
        ctx.fillText(titleText, pad.l, 20);

        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = this.hideAxesQuiz ? '#d95d39' : '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.fillText(this.hideAxesQuiz ? '[ EXAM RECALL: STATE X-AXIS QUANTITY & UNIT ]' : xAxisLabel, pad.l + pw / 2, this.h - 10);

        ctx.save();
        ctx.translate(16, pad.t + ph / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(this.hideAxesQuiz ? '[ STATE Y-AXIS & UNIT ]' : yAxisLabel, 0, 0);
        ctx.restore();

        return { pad, pw, ph };
    }

    drawLogFreqGrid(box, minDb = -24, maxDb = 18, stepDb = 6) {
        const ctx = this.ctx;
        const { pad, pw, ph } = box;
        const freqs = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
        const logMin = Math.log10(20);
        const logSpan = Math.log10(20000) - logMin;

        ctx.font = '10px "JetBrains Mono", monospace';
        freqs.forEach(f => {
            const x = pad.l + ((Math.log10(f) - logMin) / logSpan) * pw;
            ctx.strokeStyle = (f === 100 || f === 1000 || f === 10000) ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.12)';
            ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
            if (!this.hideAxesQuiz) {
                ctx.fillStyle = '#94a3b8';
                ctx.textAlign = 'center';
                ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x, pad.t + ph + 15);
            }
        });

        for (let db = minDb; db <= maxDb; db += stepDb) {
            const y = pad.t + ((maxDb - db) / (maxDb - minDb)) * ph;
            ctx.strokeStyle = db === 0 ? 'rgba(224,159,62,0.45)' : 'rgba(148,163,184,0.14)';
            ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
            if (!this.hideAxesQuiz) {
                ctx.fillStyle = db === 0 ? '#e09f3e' : '#94a3b8';
                ctx.textAlign = 'right';
                ctx.fillText(`${db > 0 ? '+' : ''}${db}`, pad.l - 7, y + 3.5);
            }
        }

        return {
            fx: (f) => pad.l + ((Math.log10(Math.max(20, Math.min(20000, f))) - logMin) / logSpan) * pw,
            dy: (db) => pad.t + ((maxDb - Math.max(minDb, Math.min(maxDb, db))) / (maxDb - minDb)) * ph
        };
    }

    draw() {
        this.spec.render(this, this.ctx, this.params);
    }

    destroy() {
        window.removeEventListener('resize', this._onResize);
    }
}

/* ==========================================================================
   12 INTERACTIVE TECHNICAL GRAPHS (LESSONS 01 – 12)
   ========================================================================== */

export const GRAPHS_2D = {
    /* LESSON 01: PHASE INTERFERENCE SUPERPOSITION WAVEFORM */
    L01: {
        title: 'TWO-WAVE PHASE SUPERPOSITION & CONSTRUCTIVE/DESTRUCTIVE SUMMING',
        controls: [
            { key: 'phaseDeg', label: 'Phase Offset Δφ (°)', min: 0, max: 360, step: 5, default: 60, unit: '°' },
            { key: 'freqHz', label: 'Fundamental Frequency f (Hz)', min: 50, max: 500, step: 10, default: 100, unit: ' Hz' },
            { key: 'amp2', label: 'Reflected/Mic-2 Relative Gain', min: 0.2, max: 1.0, step: 0.05, default: 1.0, unit: '' }
        ],
        presets: [
            { label: '0° In-Phase (+6.0 dB Double Amplitude)', values: { phaseDeg: 0, freqHz: 100, amp2: 1.0 } },
            { label: '90° Quadrature (+3.0 dB)', values: { phaseDeg: 90, freqHz: 100, amp2: 1.0 } },
            { label: '120° Unity Sum (0.0 dB)', values: { phaseDeg: 120, freqHz: 100, amp2: 1.0 } },
            { label: '180° Total Phase Cancellation (-∞ dB Null!)', values: { phaseDeg: 180, freqHz: 100, amp2: 1.0 } }
        ],
        getReadouts(p) {
            const rad = (p.phaseDeg * Math.PI) / 180;
            const sumAmp = Math.sqrt(1 + p.amp2 * p.amp2 + 2 * p.amp2 * Math.cos(rad));
            const dbChange = sumAmp < 0.001 ? '-∞ dB (Complete Null)' : `${(20 * Math.log10(sumAmp)).toFixed(1)} dB`;
            const periodMs = 1000 / p.freqHz;
            const wavelengthM = 343 / p.freqHz;
            return [
                { label: 'Period T = 1/f', value: `${periodMs.toFixed(2)} ms` },
                { label: 'Wavelength λ = c/f', value: `${wavelengthM.toFixed(2)} m` },
                { label: 'Resultant Peak', value: `${sumAmp.toFixed(2)}×` },
                { label: 'Summed Level', value: dbChange }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Time / Cycle Angle (° across 2 Periods)', 'Amplitude (Normalised Voltage)', 'ACOUSTIC & ELECTRICAL PHASE SUPERPOSITION');
            const { pad, pw, ph } = box;
            const midY = pad.t + ph / 2;

            // Zero line & ±1.0, ±2.0 guides
            [-2, -1, 0, 1, 2].forEach(v => {
                const y = midY - (v / 2.2) * (ph / 2);
                ctx.strokeStyle = v === 0 ? 'rgba(224,159,62,0.4)' : 'rgba(148,163,184,0.14)';
                ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
                if (!gp.hideAxesQuiz) {
                    ctx.font = '10px "JetBrains Mono", monospace';
                    ctx.fillStyle = '#94a3b8';
                    ctx.textAlign = 'right';
                    ctx.fillText(v.toFixed(1), pad.l - 7, y + 3.5);
                }
            });

            const radShift = (p.phaseDeg * Math.PI) / 180;
            const drawWave = (fn, stroke, width, dash = null) => {
                ctx.save();
                if (dash) ctx.setLineDash(dash);
                ctx.strokeStyle = stroke;
                ctx.lineWidth = width;
                ctx.beginPath();
                for (let i = 0; i <= 200; i++) {
                    const u = i / 200;
                    const x = pad.l + u * pw;
                    const ang = u * Math.PI * 4;
                    const y = midY - (fn(ang) / 2.2) * (ph / 2);
                    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.stroke();
                ctx.restore();
            };

            drawWave(a => Math.sin(a), '#3da598', 1.6);
            drawWave(a => p.amp2 * Math.sin(a - radShift), '#5c9ead', 1.6, [4, 4]);
            drawWave(a => Math.sin(a) + p.amp2 * Math.sin(a - radShift), '#e09f3e', 2.6);
        }
    },

    /* LESSON 02: TWO-MIC COMB FILTERING & PROXIMITY BOOST SPECTRUM */
    L02: {
        title: 'MULTI-MIC PATH-LENGTH COMB FILTERING & PROXIMITY LF BOOST',
        controls: [
            { key: 'delayMs', label: 'Arrival Time Delay Δt (ms)', min: 0.1, max: 5.0, step: 0.1, default: 1.0, unit: ' ms' },
            { key: 'bleedGain', label: '2nd Mic Spill Level (3:1 Rule Check)', min: 0.05, max: 1.0, step: 0.05, default: 0.85, unit: '' },
            { key: 'proxBoost', label: 'Directional Proximity Effect (<15cm)', min: 0, max: 12, step: 1, default: 4, unit: ' dB' }
        ],
        presets: [
            { label: 'Severe Comb Filtering (Δt=1.0ms, Equal Level)', values: { delayMs: 1.0, bleedGain: 0.95, proxBoost: 0 } },
            { label: '3:1 Distance Rule Obeyed (-9.5dB Spill = Minimal Ripple)', values: { delayMs: 1.5, bleedGain: 0.30, proxBoost: 0 } },
            { label: 'Close Vocal Cardioid Proximity Boost (+9dB <150Hz)', values: { delayMs: 0.1, bleedGain: 0.05, proxBoost: 9 } }
        ],
        getReadouts(p) {
            const firstNull = 1000 / (2 * p.delayMs);
            const spacingHz = 1000 / p.delayMs;
            const pathCm = (p.delayMs * 34.3).toFixed(1);
            return [
                { label: 'Path Difference Δd', value: `${pathCm} cm` },
                { label: 'First Phase Null', value: `${firstNull.toFixed(0)} Hz` },
                { label: 'Null Spacing Δf', value: `Every ${spacingHz.toFixed(0)} Hz` },
                { label: '3:1 Rule Status', value: p.bleedGain <= 0.35 ? 'Compliant (< 2 dB ripple)' : 'Violated! Deep Notches' }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Frequency (Hz — Logarithmic Scale)', 'Amplitude Response (dB)', 'COMB-FILTER SPECTRUM & PROXIMITY EFFECT');
            const map = gp.drawLogFreqGrid(box, -24, 18, 6);
            const dt = p.delayMs * 0.001;

            ctx.strokeStyle = '#e09f3e';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            for (let i = 0; i <= 260; i++) {
                const u = i / 260;
                const f = 20 * Math.pow(1000, u);
                const omega = 2 * Math.PI * f * dt;
                const mag = Math.sqrt(1 + p.bleedGain * p.bleedGain + 2 * p.bleedGain * Math.cos(omega));
                let db = 20 * Math.log10(Math.max(0.04, mag));
                // Proximity boost shelf below 220 Hz
                db += p.proxBoost / (1 + Math.pow(f / 140, 2));
                const x = map.fx(f);
                const y = map.dy(db);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
    },

    /* LESSON 03: MULTI-STAGE GAIN STRUCTURE HEADROOM & NOISE FLOOR */
    L03: {
        title: 'CHAINED GAIN STRUCTURE: NOISE FLOOR (SNR) vs 0 dBFS CLIPPING',
        controls: [
            { key: 'preampDb', label: 'Stage 1: Mic Preamp Trim (dB)', min: -24, max: 12, step: 2, default: 0, unit: ' dB' },
            { key: 'eqInsertDb', label: 'Stage 2: Insert EQ Output (dB)', min: -18, max: 16, step: 2, default: 0, unit: ' dB' },
            { key: 'compMakeUp', label: 'Stage 3: Compressor Make-up (dB)', min: -12, max: 16, step: 2, default: 0, unit: ' dB' },
            { key: 'faderDb', label: 'Stage 4: Channel Fader (dB)', min: -20, max: 10, step: 2, default: 0, unit: ' dB' }
        ],
        presets: [
            { label: 'Optimal Unity Gain Staging (-18 dBFS Nominal, High SNR)', values: { preampDb: 0, eqInsertDb: 0, compMakeUp: 0, faderDb: 0 } },
            { label: 'Starved Preamp Boosted Later (Poor SNR / Hiss Brought Up!)', values: { preampDb: -22, eqInsertDb: 12, compMakeUp: 10, faderDb: 0 } },
            { label: 'Clipped Insert Stage Turned Down on Fader (Still Distorted!)', values: { preampDb: 8, eqInsertDb: 14, compMakeUp: 0, faderDb: -18 } }
        ],
        getReadouts(p) {
            const s1 = -18 + p.preampDb;
            const s2 = s1 + p.eqInsertDb;
            const s3 = s2 + p.compMakeUp;
            const s4 = s3 + p.faderDb;
            const clipped = (s1 + 12 > 0) || (s2 + 12 > 0) || (s3 + 12 > 0) || (s4 + 12 > 0);
            const boostAfterPre = Math.max(0, p.eqInsertDb) + Math.max(0, p.compMakeUp) + Math.max(0, p.faderDb);
            const noiseFloor = -86 + boostAfterPre;
            const snr = s4 - noiseFloor;
            return [
                { label: 'Final RMS / Peak', value: `${s4} / ${Math.min(0, s4 + 12)} dBFS` },
                { label: 'Noise Floor', value: `${noiseFloor} dBFS` },
                { label: 'Effective SNR', value: `${snr.toFixed(0)} dB` },
                { label: 'Signal Integrity', value: clipped ? 'CLIPPED MID-CHAIN!' : (snr < 52 ? 'AUDIBLE HISS!' : 'Clean Headroom') }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Chained Signal Path Stages (Preamp → EQ → Comp → Fader)', 'Level (dBFS — 0 dBFS = Digital Full Scale)', 'GAIN STAGING HEADROOM & NOISE-FLOOR PROPAGATION');
            const { pad, pw, ph } = box;
            const mapY = (db) => pad.t + ((6 - Math.max(-96, Math.min(6, db))) / 102) * ph;

            [0, -18, -40, -60, -86].forEach(db => {
                const y = mapY(db);
                ctx.strokeStyle = db === 0 ? '#d95d39' : (db === -18 ? 'rgba(61,165,152,0.5)' : 'rgba(148,163,184,0.14)');
                ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
                if (!gp.hideAxesQuiz) {
                    ctx.font = '10px "JetBrains Mono", monospace';
                    ctx.fillStyle = db === 0 ? '#d95d39' : '#94a3b8';
                    ctx.textAlign = 'right';
                    ctx.fillText(`${db} dB`, pad.l - 6, y + 3);
                }
            });

            const s1 = -18 + p.preampDb;
            const s2 = s1 + p.eqInsertDb;
            const s3 = s2 + p.compMakeUp;
            const s4 = s3 + p.faderDb;
            const stages = [
                { name: '1. Mic Pre', rms: s1, noise: -86 },
                { name: '2. Insert EQ', rms: s2, noise: -86 + Math.max(0, p.eqInsertDb) },
                { name: '3. Compressor', rms: s3, noise: -86 + Math.max(0, p.eqInsertDb) + Math.max(0, p.compMakeUp) },
                { name: '4. Ch Fader', rms: s4, noise: -86 + Math.max(0, p.eqInsertDb) + Math.max(0, p.compMakeUp) + Math.max(0, p.faderDb) }
            ];

            const colW = pw / stages.length;
            stages.forEach((st, idx) => {
                const cx = pad.l + (idx + 0.5) * colW;
                const peak = st.rms + 12;
                const isClip = peak > 0;
                const yPeak = mapY(Math.min(4, peak));
                const yRms = mapY(st.rms);
                const yNoise = mapY(st.noise);
                const yBot = mapY(-96);

                // Noise bar (bottom)
                ctx.fillStyle = 'rgba(148,163,184,0.32)';
                ctx.fillRect(cx - 24, yNoise, 48, yBot - yNoise);

                // Signal RMS-to-Peak headroom bar
                ctx.fillStyle = isClip ? 'rgba(217,93,57,0.75)' : 'rgba(61,165,152,0.65)';
                ctx.fillRect(cx - 24, yPeak, 48, Math.max(2, yNoise - yPeak));

                // RMS marker line
                ctx.strokeStyle = '#e09f3e';
                ctx.lineWidth = 2.2;
                ctx.beginPath(); ctx.moveTo(cx - 28, yRms); ctx.lineTo(cx + 28, yRms); ctx.stroke();

                ctx.font = '600 10.5px "JetBrains Mono", monospace';
                ctx.fillStyle = isClip ? '#d95d39' : '#e2e8f0';
                ctx.textAlign = 'center';
                ctx.fillText(st.name, cx, pad.t + ph + 16);
                ctx.fillText(isClip ? 'CLIP!' : `Pk ${peak}dB`, cx, yPeak - 6);
            });
        }
    },

    /* LESSON 04: MIDI BINARY 7-BIT CONVERTER & BPM DELAY NUMERACY GRAPH */
    L04: {
        title: '7-BIT MIDI VELOCITY BINARY ENCODER & TEMPO-SYNC DELAY CURVE',
        controls: [
            { key: 'midiVal', label: 'Decimal MIDI Data Byte (0–127)', min: 0, max: 127, step: 1, default: 98, unit: '' },
            { key: 'bpm', label: 'Project Tempo (BPM)', min: 60, max: 180, step: 5, default: 120, unit: ' BPM' }
        ],
        presets: [
            { label: 'Past Paper Example: Decimal 98 = 01100010', values: { midiVal: 98, bpm: 120 } },
            { label: 'Max 7-Bit MIDI Velocity 127 = 01111111', values: { midiVal: 127, bpm: 120 } },
            { label: '150 BPM Exam Tempo (Crotchet = 400 ms)', values: { midiVal: 100, bpm: 150 } },
            { label: 'Centre Value 64 = 01000000', values: { midiVal: 64, bpm: 100 } }
        ],
        getReadouts(p) {
            const bin8 = p.midiVal.toString(2).padStart(8, '0');
            const crotchet = 60000 / p.bpm;
            const quaver = crotchet / 2;
            const dottedQuaver = quaver * 1.5;
            return [
                { label: 'MIDI Data Byte (MSB=0)', value: bin8 },
                { label: '1/4 Crotchet Delay', value: `${crotchet.toFixed(1)} ms` },
                { label: '1/8 Quaver Delay', value: `${quaver.toFixed(1)} ms` },
                { label: 'Dotted 1/8 Delay', value: `${dottedQuaver.toFixed(1)} ms` }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('8-Bit MIDI Data Byte Place-Value Columns (MSB=0 Status Flag)', 'Bit State & Synced Delay Values', 'EXAM NUMERACY: MIDI BINARY TABLE & 60,000/BPM DELAY TIMES');
            const { pad, pw, ph } = box;

            const weights = [128, 64, 32, 16, 8, 4, 2, 1];
            const bin = p.midiVal.toString(2).padStart(8, '0').split('').map(Number);
            const cellW = (pw - 24) / 8;

            weights.forEach((w, i) => {
                const x = pad.l + 12 + i * cellW;
                const y = pad.t + 22;
                const isStatusBit = i === 0;
                const on = bin[i] === 1;

                ctx.fillStyle = isStatusBit ? 'rgba(92,158,173,0.22)' : (on ? 'rgba(224,159,62,0.32)' : 'rgba(30,41,59,0.55)');
                ctx.strokeStyle = on ? '#e09f3e' : '#475569';
                ctx.lineWidth = 1.4;
                ctx.fillRect(x + 3, y, cellW - 6, 84);
                ctx.strokeRect(x + 3, y, cellW - 6, 84);

                ctx.font = '700 11px "JetBrains Mono", monospace';
                ctx.fillStyle = isStatusBit ? '#5c9ead' : '#94a3b8';
                ctx.textAlign = 'center';
                ctx.fillText(isStatusBit ? 'MSB (Data=0)' : `${w}`, x + cellW / 2, y + 20);

                ctx.font = '700 22px "JetBrains Mono", monospace';
                ctx.fillStyle = on ? '#e09f3e' : '#64748b';
                ctx.fillText(`${bin[i]}`, x + cellW / 2, y + 54);

                ctx.font = '10px "JetBrains Mono", monospace';
                ctx.fillStyle = on ? '#f8fafc' : '#475569';
                ctx.fillText(on ? `+${w}` : '0', x + cellW / 2, y + 75);
            });

            // Lower half: Visual Tempo Delay Subdivision Bars at p.bpm
            const crotchet = 60000 / p.bpm;
            const divs = [
                { name: '1/4 Crotchet', ms: crotchet, col: '#e09f3e' },
                { name: 'Dotted 1/8 (×0.75)', ms: crotchet * 0.75, col: '#3da598' },
                { name: '1/8 Quaver (÷2)', ms: crotchet * 0.5, col: '#5c9ead' },
                { name: '1/8 Triplet (×1/3)', ms: crotchet / 3, col: '#94a3b8' },
                { name: '1/16 Semiquaver (÷4)', ms: crotchet * 0.25, col: '#cbd5e1' }
            ];
            const baseY = pad.t + 128;
            const rowH = Math.max(18, (ph - 135) / divs.length);
            divs.forEach((d, idx) => {
                const ry = baseY + idx * rowH;
                const barW = Math.min(pw - 175, (d.ms / 1000) * (pw - 175));
                ctx.font = '10.5px "JetBrains Mono", monospace';
                ctx.fillStyle = '#cbd5e1';
                ctx.textAlign = 'left';
                ctx.fillText(d.name, pad.l + 12, ry + 12);
                ctx.fillStyle = d.col;
                ctx.fillRect(pad.l + 155, ry + 2, barW, rowH - 6);
                ctx.fillStyle = '#f8fafc';
                ctx.fillText(`${d.ms.toFixed(1)} ms`, pad.l + 162 + barW, ry + 12);
            });
        }
    },

    /* LESSON 05: ZERO-CROSSING SPLICE & EQUAL-POWER vs LINEAR CROSSFADE */
    L05: {
        title: 'ZERO-CROSSING EDIT SPLICE & EQUAL-POWER (-3dB) vs LINEAR (-6dB) CROSSFADE',
        controls: [
            { key: 'editPhase', label: 'Splice Cut Phase Angle (° — 0°/180° = Zero Crossing)', min: 0, max: 180, step: 15, default: 90, unit: '°' },
            { key: 'xfadeWidth', label: 'Crossfade Length (% of Window)', min: 0, max: 60, step: 5, default: 30, unit: '%' },
            { key: 'equalPower', label: 'Crossfade Law (0=Linear -6dB Dip, 1=Equal-Power -3dB)', min: 0, max: 1, step: 1, default: 1, unit: '' }
        ],
        presets: [
            { label: 'Bad Cut! Non-Zero Crossing @ 90° Peak, 0% Crossfade (Click!)', values: { editPhase: 90, xfadeWidth: 0, equalPower: 1 } },
            { label: 'Clean Zero-Crossing Splice @ 0°', values: { editPhase: 0, xfadeWidth: 0, equalPower: 1 } },
            { label: 'Equal-Power Crossfade (Constant Loudness for Uncorrelated Takes)', values: { editPhase: 90, xfadeWidth: 40, equalPower: 1 } },
            { label: 'Linear Crossfade (-3 dB Power Dip at Midpoint)', values: { editPhase: 90, xfadeWidth: 40, equalPower: 0 } }
        ],
        getReadouts(p) {
            const stepDiscontinuity = p.xfadeWidth === 0 ? Math.abs(Math.sin((p.editPhase * Math.PI) / 180)) : 0;
            return [
                { label: 'DC/Step Jump', value: stepDiscontinuity > 0.08 ? `${(stepDiscontinuity * 100).toFixed(0)}% (AUDIBLE CLICK!)` : '0% (Click-Free)' },
                { label: 'Crossfade Law', value: p.equalPower ? 'Equal-Power (-3 dB @ Midpoint)' : 'Linear (-6 dB Voltage @ Midpoint)' },
                { label: 'Best Application', value: p.equalPower ? 'Different Comp Takes / Loops' : 'Phase-Identical Edits Only' },
                { label: 'Zero-Crossing', value: (p.editPhase % 180 === 0) ? 'Exact 0 V Crossing' : `Off-Zero (${p.editPhase}°)` }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Timeline Across Region A → Region B Splice Boundary', 'Waveform & Fade Gain Envelope', 'WAVEFORM SPLICE DISCONTINUITY & CROSSFADE CURVE LAWS');
            const { pad, pw, ph } = box;
            const midY = pad.t + ph * 0.52;
            const cutX = pad.l + pw * 0.5;
            const halfFade = (p.xfadeWidth / 100) * (pw * 0.5);

            ctx.strokeStyle = 'rgba(148,163,184,0.28)';
            ctx.beginPath(); ctx.moveTo(pad.l, midY); ctx.lineTo(pad.l + pw, midY); ctx.stroke();
            ctx.strokeStyle = 'rgba(217,93,57,0.45)';
            ctx.beginPath(); ctx.moveTo(cutX, pad.t); ctx.lineTo(cutX, pad.t + ph); ctx.stroke();

            // Composite edited waveform
            ctx.strokeStyle = (p.xfadeWidth === 0 && (p.editPhase % 180 !== 0)) ? '#d95d39' : '#e09f3e';
            ctx.lineWidth = 2.1;
            ctx.beginPath();
            const shift = (p.editPhase * Math.PI) / 180;
            for (let i = 0; i <= 260; i++) {
                const x = pad.l + (i / 260) * pw;
                const u = (x - cutX) / pw;
                const wA = Math.sin(u * Math.PI * 12 + shift) * 0.72;
                const wB = Math.sin(u * Math.PI * 16) * 0.72;

                let gA = x < cutX ? 1 : 0;
                let gB = x >= cutX ? 1 : 0;
                if (halfFade > 1 && x >= cutX - halfFade && x <= cutX + halfFade) {
                    const tFade = (x - (cutX - halfFade)) / (2 * halfFade);
                    if (p.equalPower) {
                        gA = Math.cos(tFade * Math.PI * 0.5);
                        gB = Math.sin(tFade * Math.PI * 0.5);
                    } else {
                        gA = 1 - tFade;
                        gB = tFade;
                    }
                }
                const y = midY - (wA * gA + wB * gB) * (ph * 0.42);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();

            // Overlay fade gain curves if xfadeWidth > 0
            if (halfFade > 1) {
                for (const isOut of [true, false]) {
                    ctx.strokeStyle = isOut ? '#3da598' : '#5c9ead';
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    for (let k = 0; k <= 50; k++) {
                        const tf = k / 50;
                        const x = (cutX - halfFade) + tf * 2 * halfFade;
                        const g = p.equalPower
                            ? (isOut ? Math.cos(tf * Math.PI * 0.5) : Math.sin(tf * Math.PI * 0.5))
                            : (isOut ? 1 - tf : tf);
                        const y = (pad.t + ph - 12) - g * (ph - 28);
                        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                }
            }
        }
    },

    /* LESSON 06: MULTI-POLE SYNTH FILTER RESPONSE & -3 dB CUTOFF CROSS */
    L06: {
        title: 'EXAM FILTER GRAPH: CUTOFF (-3 dB CROSS), RESONANCE Q & ROLL-OFF SLOPE',
        controls: [
            { key: 'filterType', label: 'Filter Mode (0=LPF, 1=HPF, 2=BPF, 3=Notch)', min: 0, max: 3, step: 1, default: 0, unit: '' },
            { key: 'cutoffHz', label: 'Cutoff Frequency fc (Hz)', min: 80, max: 8000, step: 40, default: 1000, unit: ' Hz' },
            { key: 'slopePoles', label: 'Filter Slope (1=6, 2=12, 3=18, 4=24 dB/oct)', min: 1, max: 4, step: 1, default: 4, unit: '' },
            { key: 'resDb', label: 'Resonance Peak at fc (dB)', min: 0, max: 15, step: 1, default: 0, unit: ' dB' }
        ],
        presets: [
            { label: 'Textbook 24dB/oct LPF @ 1kHz (Mark -3dB Cross!)', values: { filterType: 0, cutoffHz: 1000, slopePoles: 4, resDb: 0 } },
            { label: 'Resonant Synth Sweep LPF (+10dB Peak @ 800Hz)', values: { filterType: 0, cutoffHz: 800, slopePoles: 4, resDb: 10 } },
            { label: 'Vocal Rumble HPF 12dB/oct @ 100Hz', values: { filterType: 1, cutoffHz: 100, slopePoles: 2, resDb: 0 } },
            { label: 'Telephone Band-Pass Filter (BPF @ 1.2kHz)', values: { filterType: 2, cutoffHz: 1200, slopePoles: 2, resDb: 3 } }
        ],
        getReadouts(p) {
            const types = ['Low-Pass Filter (LPF)', 'High-Pass Filter (HPF)', 'Band-Pass Filter (BPF)', 'Notch / Band-Stop'];
            const slope = p.slopePoles * 6;
            const octUp = Math.min(20000, p.cutoffHz * 2);
            return [
                { label: 'Filter Topology', value: types[p.filterType] },
                { label: 'Cutoff Definition', value: `${p.cutoffHz} Hz (-3 dB when Q=0.707)` },
                { label: 'Roll-off Slope', value: `${slope} dB/octave` },
                { label: `Gain @ 1 Oct (${octUp}Hz)`, value: p.filterType === 0 ? `-${slope} dB` : (p.filterType === 1 ? '0 dB Passband' : 'Symmetric Skirt') }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Frequency (Hz — Logarithmic 20 Hz to 20 kHz)', 'Gain / Attenuation (dB)', 'SYNTHESISER VCF FREQUENCY RESPONSE & -3 dB CUTOFF MARKER');
            const map = gp.drawLogFreqGrid(box, -30, 18, 6);

            ctx.strokeStyle = '#e09f3e';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            for (let i = 0; i <= 260; i++) {
                const u = i / 260;
                const f = 20 * Math.pow(1000, u);
                const r = f / p.cutoffHz;
                let db = 0;
                if (p.filterType === 0) {
                    db = -10 * Math.log10(1 + Math.pow(r, 2 * p.slopePoles));
                } else if (p.filterType === 1) {
                    db = -10 * Math.log10(1 + Math.pow(1 / r, 2 * p.slopePoles));
                } else if (p.filterType === 2) {
                    const bw = Math.abs(Math.log2(r));
                    db = -bw * p.slopePoles * 6;
                } else {
                    const dist = Math.abs(Math.log2(r));
                    db = dist < 0.35 ? -28 * Math.exp(-Math.pow(dist / 0.12, 2)) : 0;
                }
                const logDist = Math.abs(Math.log2(r));
                if (p.filterType <= 2 && p.resDb > 0) {
                    db += p.resDb * Math.exp(-Math.pow(logDist / 0.28, 2));
                }

                const x = map.fx(f);
                const y = map.dy(db);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();

            // Draw Pearson Exam-Style 'X' Cross at Cutoff Frequency (-3 dB when resonance = 0)
            const cx = map.fx(p.cutoffHz);
            const cy = map.dy(p.resDb > 0 ? p.resDb - 3 : -3);
            ctx.strokeStyle = '#3da598';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(cx - 6, cy - 6); ctx.lineTo(cx + 6, cy + 6);
            ctx.moveTo(cx - 6, cy + 6); ctx.lineTo(cx + 6, cy - 6);
            ctx.stroke();
            ctx.font = '700 10.5px "JetBrains Mono", monospace';
            ctx.fillStyle = '#3da598';
            ctx.textAlign = 'left';
            ctx.fillText(`X fc = ${p.cutoffHz} Hz`, cx + 9, cy - 4);
        }
    },

    /* LESSON 07: 4-STAGE PARAMETRIC EQ & Q = f0 / BW CALCULATOR */
    L07: {
        title: 'PARAMETRIC EQUALISER RESPONSE & Q-FACTOR BANDWIDTH (Q = f0 / BW)',
        controls: [
            { key: 'hpfHz', label: 'Band 1: High-Pass Filter (Hz)', min: 20, max: 350, step: 10, default: 80, unit: ' Hz' },
            { key: 'bellFreq', label: 'Band 2: Parametric Bell f0 (Hz)', min: 120, max: 8000, step: 40, default: 400, unit: ' Hz' },
            { key: 'bellGain', label: 'Band 2: Bell Gain (dB)', min: -18, max: 15, step: 1, default: -8, unit: ' dB' },
            { key: 'bellQ', label: 'Band 2: Bell Q-Factor (Narrow/Wide)', min: 0.5, max: 10.0, step: 0.5, default: 4.0, unit: '' },
            { key: 'shelfGain', label: 'Band 3: 8 kHz High-Shelf Air (dB)', min: -12, max: 12, step: 1, default: 3, unit: ' dB' }
        ],
        presets: [
            { label: 'Corrective Vocal Cleanup (HPF 90Hz, -8dB Boxy Cut @ 400Hz Q=4, +3dB Air)', values: { hpfHz: 90, bellFreq: 400, bellGain: -8, bellQ: 4.0, shelfGain: 3 } },
            { label: 'Surgical Ringing Snare Notch (-16dB @ 680Hz, High Q=10)', values: { hpfHz: 70, bellFreq: 680, bellGain: -16, bellQ: 10.0, shelfGain: 2 } },
            { label: 'Broad Musical Presence Lift (+4dB @ 3.2kHz, Wide Q=0.7)', values: { hpfHz: 80, bellFreq: 3200, bellGain: 4, bellQ: 0.5, shelfGain: 2 } }
        ],
        getReadouts(p) {
            const bwHz = p.bellFreq / p.bellQ;
            return [
                { label: 'Formula Q = f0 / BW', value: `BW = ${(bwHz).toFixed(0)} Hz` },
                { label: 'Bell Character', value: p.bellQ >= 4 ? 'Surgical Corrective Cut' : 'Broad Tonal Shaping' },
                { label: 'HPF Sub-Rumble', value: p.hpfHz > 25 ? `12 dB/oct @ ${p.hpfHz} Hz` : 'Bypassed (20 Hz)' },
                { label: 'Rule of Thumb', value: 'Cut Narrow (High Q), Boost Wide (Low Q)' }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Frequency (Hz — Logarithmic 20 Hz to 20 kHz)', 'Amplitude Gain (dB)', 'MULTI-BAND PARAMETRIC CHANNEL EQUALISER');
            const map = gp.drawLogFreqGrid(box, -20, 16, 4);

            ctx.strokeStyle = '#e09f3e';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            for (let i = 0; i <= 280; i++) {
                const u = i / 280;
                const f = 20 * Math.pow(1000, u);
                // HPF (2-pole 12dB/oct)
                let db = p.hpfHz > 22 ? -10 * Math.log10(1 + Math.pow(p.hpfHz / f, 4)) : 0;
                // Parametric Bell
                const octDist = Math.log2(f / p.bellFreq);
                const octWidth = 1 / Math.max(0.35, p.bellQ * 1.15);
                db += p.bellGain * Math.exp(-Math.pow(octDist / octWidth, 2));
                // High Shelf @ 8kHz
                db += p.shelfGain / (1 + Math.pow(8000 / f, 2.5));

                const x = map.fx(f);
                const y = map.dy(db);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();

            ctx.fillStyle = '#3da598';
            ctx.beginPath();
            ctx.arc(map.fx(p.bellFreq), map.dy(p.bellGain), 5, 0, Math.PI * 2);
            ctx.fill();
        }
    },

    /* LESSON 08: EXAM DYNAMICS INPUT vs OUTPUT TRANSFER CURVE (dBFS) */
    L08: {
        title: 'EXAM DYNAMICS GRAPH: INPUT vs OUTPUT (dBFS) TRANSFER CURVE',
        controls: [
            { key: 'mode', label: 'Processor (0=Compressor, 1=Limiter ∞:1, 2=Noise Gate)', min: 0, max: 2, step: 1, default: 0, unit: '' },
            { key: 'threshold', label: 'Threshold T (dBFS)', min: -50, max: -5, step: 5, default: -20, unit: ' dB' },
            { key: 'ratio', label: 'Ratio R:1 (Compressor)', min: 1, max: 20, step: 1, default: 4, unit: ':1' },
            { key: 'makeup', label: 'Make-up Gain / Gate Range (dB)', min: 0, max: 12, step: 2, default: 0, unit: ' dB' }
        ],
        presets: [
            { label: 'Exam Classic: Compressor T=-20dB, Ratio 4:1 (0dB In → -15dB Out)', values: { mode: 0, threshold: -20, ratio: 4, makeup: 0 } },
            { label: 'With +6 dB Make-up Gain (Shifts Entire Curve Up +6 dB)', values: { mode: 0, threshold: -20, ratio: 4, makeup: 6 } },
            { label: 'Brickwall Limiter T=-10dB, Ratio ∞:1 (Flat Ceiling)', values: { mode: 1, threshold: -10, ratio: 20, makeup: 0 } },
            { label: 'Hard Noise Gate T=-30dB (Attenuates Signals Below Threshold!)', values: { mode: 2, threshold: -30, ratio: 4, makeup: 0 } }
        ],
        getReadouts(p) {
            if (p.mode === 2) {
                return [
                    { label: 'Processor Type', value: 'Noise Gate (Downward Expander)' },
                    { label: 'Above Threshold', value: '1:1 Unity Pass-Through' },
                    { label: 'Below Threshold', value: `Muted / Attenuated (< ${p.threshold} dB)` },
                    { label: '2020 Q6 Trap!', value: 'Never confuse Gate curve with Compressor!' }
                ];
            }
            const effR = p.mode === 1 ? Infinity : p.ratio;
            const outAtZero = p.threshold + (0 - p.threshold) / effR + p.makeup;
            return [
                { label: 'Equation Above T', value: `Out = T + (In - T)/R + Makeup` },
                { label: 'Threshold Knee', value: `(${p.threshold}, ${p.threshold + p.makeup}) dBFS` },
                { label: '0 dBFS Input Gives', value: `${outAtZero.toFixed(1)} dBFS Output` },
                { label: 'Gain Reduction @ 0', value: `${(outAtZero - p.makeup).toFixed(1)} dB` }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Input Level (dBFS)', 'Output Level (dBFS)', 'DYNAMICS PROCESSOR TRANSFER CHARACTERISTIC');
            const { pad, pw, ph } = box;
            const side = Math.min(pw, ph);
            const ox = pad.l + (pw - side) * 0.5;
            const oy = pad.t + (ph - side) * 0.5;

            const mx = (db) => ox + ((db + 60) / 60) * side;
            const my = (db) => oy + ((0 - db) / 60) * side;

            ctx.strokeStyle = '#334155';
            ctx.strokeRect(ox, oy, side, side);

            for (let db = -60; db <= 0; db += 10) {
                const x = mx(db), y = my(db);
                ctx.strokeStyle = 'rgba(148,163,184,0.16)';
                ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + side); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + side, y); ctx.stroke();
                if (!gp.hideAxesQuiz) {
                    ctx.font = '10px "JetBrains Mono", monospace';
                    ctx.fillStyle = '#94a3b8';
                    ctx.textAlign = 'center';
                    ctx.fillText(`${db}`, x, oy + side + 13);
                    ctx.textAlign = 'right';
                    ctx.fillText(`${db}`, ox - 6, y + 3.5);
                }
            }

            // 1:1 Unity Reference Diagonal
            ctx.save();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = 'rgba(148,163,184,0.45)';
            ctx.beginPath(); ctx.moveTo(mx(-60), my(-60)); ctx.lineTo(mx(0), my(0)); ctx.stroke();
            ctx.restore();

            // Transfer Curve
            ctx.strokeStyle = '#e09f3e';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            for (let inp = -60; inp <= 0; inp += 0.5) {
                let out = inp;
                if (p.mode === 0) {
                    out = (inp <= p.threshold ? inp : p.threshold + (inp - p.threshold) / p.ratio) + p.makeup;
                } else if (p.mode === 1) {
                    out = (inp <= p.threshold ? inp : p.threshold) + p.makeup;
                } else {
                    const floorDrop = 45 - p.makeup * 3;
                    out = inp >= p.threshold ? inp : Math.max(-60, inp - floorDrop);
                }
                out = Math.max(-60, Math.min(0, out));
                const x = mx(inp), y = my(out);
                if (inp === -60) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();

            // Threshold dot
            const thOut = Math.min(0, p.threshold + (p.mode < 2 ? p.makeup : 0));
            ctx.fillStyle = '#3da598';
            ctx.beginPath(); ctx.arc(mx(p.threshold), my(thOut), 5, 0, Math.PI * 2); ctx.fill();
        }
    },

    /* LESSON 09: WAVESHAPER DISTORTION CURVE & ODD/EVEN HARMONICS */
    L09: {
        title: 'SATURATION / CLIPPING TRANSFER CURVE & ODD vs EVEN HARMONICS',
        controls: [
            { key: 'distType', label: 'Circuit (0=Tape Soft, 1=Tube Asymmetric, 2=Fuzz Hard Clip, 3=Bitcrush)', min: 0, max: 3, step: 1, default: 1, unit: '' },
            { key: 'drive', label: 'Input Drive Gain', min: 1.0, max: 6.0, step: 0.25, default: 2.8, unit: '×' }
        ],
        presets: [
            { label: 'Analogue Tape Soft Saturation (Warm Odd Harmonics)', values: { distType: 0, drive: 2.4 } },
            { label: 'Asymmetric Triode Valve Overdrive (Rich Even + Odd Harmonics)', values: { distType: 1, drive: 3.0 } },
            { label: 'Transistor Hard-Clipped Fuzz (Square-Wave Odd Harmonics 3f,5f,7f)', values: { distType: 2, drive: 5.0 } },
            { label: 'Digital Bitcrusher Staircase (Quantisation & Aliasing Grit)', values: { distType: 3, drive: 2.0 } }
        ],
        getReadouts(p) {
            const types = ['Symmetric Soft Clip (Tape)', 'Asymmetric Valve Overdrive', 'Symmetric Hard Clip (Fuzz/Digital 0dBFS)', 'Stepped Quantiser (Bitcrusher)'];
            const harm = ['Gentle Odd (3rd, 5th)', 'Strong Even (2nd, 4th = Octave Warmth) + Odd', 'Aggressive Odd Only (Square-like)', 'Inharmonic Quantisation + Aliasing'];
            return [
                { label: 'Transfer Function', value: types[p.distType] },
                { label: 'Generated Harmonics', value: harm[p.distType] },
                { label: 'Dynamic Effect', value: p.drive > 2.5 ? 'Compresses Peaks / Sustains Tail' : 'Subtle Harmonic Warmth' },
                { label: 'DI Guitar Warning', value: 'Requires ~5 kHz Cab LPF to tame HF fizz' }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Left: Waveshaper Transfer (In→Out)   |   Right: Clipped Waveform', 'Normalised Voltage', 'NON-LINEAR DISTORTION TOPOLOGIES & WAVEFORM CLIPPING');
            const { pad, pw, ph } = box;
            const shapeFn = (x) => {
                const d = x * p.drive;
                if (p.distType === 0) return Math.tanh(d);
                if (p.distType === 1) return d >= 0 ? Math.tanh(d * 1.1) : Math.tanh(d * 0.55) * 0.85;
                if (p.distType === 2) return Math.max(-0.85, Math.min(0.85, d));
                return Math.round(Math.max(-1, Math.min(1, d * 0.55)) * 3) / 3;
            };

            // Left panel: Transfer curve (-1 to +1)
            const lw = pw * 0.38;
            ctx.strokeStyle = '#475569';
            ctx.strokeRect(pad.l, pad.t, lw, ph);
            ctx.strokeStyle = '#3da598';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            for (let i = 0; i <= 100; i++) {
                const u = (i / 100) * 2 - 1;
                const x = pad.l + ((u + 1) * 0.5) * lw;
                const y = pad.t + ((1 - shapeFn(u)) * 0.5) * ph;
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();

            // Right panel: Resulting Time-Domain Waveform
            const rx = pad.l + lw + 22;
            const rw = pw - lw - 22;
            const midY = pad.t + ph * 0.5;
            ctx.strokeStyle = '#475569';
            ctx.strokeRect(rx, pad.t, rw, ph);

            // Clean reference sine
            ctx.strokeStyle = 'rgba(148,163,184,0.35)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            for (let i = 0; i <= 140; i++) {
                const u = i / 140;
                const x = rx + u * rw;
                const y = midY - Math.sin(u * Math.PI * 4) * (ph * 0.42);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();

            // Distorted output wave
            ctx.strokeStyle = '#e09f3e';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            for (let i = 0; i <= 180; i++) {
                const u = i / 180;
                const x = rx + u * rw;
                const y = midY - shapeFn(Math.sin(u * Math.PI * 4)) * (ph * 0.42);
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
    },

    /* LESSON 10: STEREO PAN LAW ATTENUATION & MASTERING HEADROOM */
    L10: {
        title: 'STEREO PAN-POT ATTENUATION LAWS (-3 dB vs -6 dB) & MONO SUM',
        controls: [
            { key: 'panPos', label: 'Channel Pan Position (-100L to +100R)', min: -100, max: 100, step: 5, default: 0, unit: '' },
            { key: 'panLawDb', label: 'Console/DAW Centre Pan Law (0, 3, 4.5, 6 dB)', min: 0, max: 6, step: 1.5, default: 3, unit: ' dB' }
        ],
        presets: [
            { label: '-3.0 dB Equal-Power Pan Law (Constant Room Loudness)', values: { panPos: 0, panLawDb: 3.0 } },
            { label: '-4.5 dB SSL Compromise Law (Balanced Stereo & Mono)', values: { panPos: 0, panLawDb: 4.5 } },
            { label: '-6.0 dB Constant-Voltage Law (Constant Electrical Mono Sum)', values: { panPos: 0, panLawDb: 6.0 } },
            { label: '0 dB Law (Centre Sounds +3 dB Louder than Hard L/R!)', values: { panPos: 0, panLawDb: 0.0 } }
        ],
        getReadouts(p) {
            const u = (p.panPos + 100) / 200; // 0 = L, 0.5 = C, 1 = R
            const centreLin = Math.pow(10, -p.panLawDb / 20);
            const gL = Math.pow(1 - u, Math.log(centreLin) / Math.log(0.5) || 0.001);
            const gR = Math.pow(u, Math.log(centreLin) / Math.log(0.5) || 0.001);
            const dbL = gL < 0.001 ? '-∞' : (20 * Math.log10(p.panLawDb === 0 && u <= 0.5 ? 1 : gL)).toFixed(1);
            const dbR = gR < 0.001 ? '-∞' : (20 * Math.log10(p.panLawDb === 0 && u >= 0.5 ? 1 : gR)).toFixed(1);
            return [
                { label: 'Pan Position', value: p.panPos === 0 ? 'Dead Centre (C)' : (p.panPos < 0 ? `${Math.abs(p.panPos)}% Left` : `${p.panPos}% Right`) },
                { label: 'Centre Attenuation', value: `-${p.panLawDb.toFixed(1)} dB` },
                { label: 'Left Bus Feed', value: `${dbL} dB` },
                { label: 'Right Bus Feed', value: `${dbR} dB` }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Pan Position (100% Left → Centre → 100% Right)', 'Channel Gain (dB)', 'CONSOLE & DAW PAN-LAW ATTENUATION CURVES');
            const { pad, pw, ph } = box;
            const mapY = (db) => pad.t + ((3 - Math.max(-24, Math.min(3, db))) / 27) * ph;

            [0, -3, -4.5, -6, -12, -18].forEach(db => {
                const y = mapY(db);
                ctx.strokeStyle = db === -p.panLawDb ? 'rgba(224,159,62,0.5)' : 'rgba(148,163,184,0.14)';
                ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
                if (!gp.hideAxesQuiz) {
                    ctx.font = '10px "JetBrains Mono", monospace';
                    ctx.fillStyle = '#94a3b8';
                    ctx.textAlign = 'right';
                    ctx.fillText(`${db}`, pad.l - 6, y + 3);
                }
            });

            const exp = p.panLawDb === 0 ? 0.08 : Math.abs(Math.log(Math.pow(10, -p.panLawDb / 20)) / Math.log(0.5));
            const plotChan = (isRight, col) => {
                ctx.strokeStyle = col;
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                for (let i = 0; i <= 160; i++) {
                    const u = i / 160;
                    const g = Math.pow(isRight ? u : (1 - u), exp);
                    const db = g < 0.01 ? -24 : 20 * Math.log10(g);
                    const x = pad.l + u * pw;
                    const y = mapY(db);
                    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.stroke();
            };
            plotChan(false, '#3da598');
            plotChan(true, '#e09f3e');

            // Current pan cursor
            const curX = pad.l + ((p.panPos + 100) / 200) * pw;
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(curX, pad.t); ctx.lineTo(curX, pad.t + ph); ctx.stroke();
        }
    },

    /* LESSON 11: QUESTION 6 AO3 vs AO4 MARK BAND CEILING VISUALISER */
    L11: {
        title: 'QUESTION 6 MARKING MATRIX: WHY AO3-ONLY ESSAYS CAP AT 5/20 MARKS',
        controls: [
            { key: 'ao3Quality', label: 'AO3 Technical Identification Depth (0–5)', min: 0, max: 5, step: 1, default: 4, unit: '/5' },
            { key: 'ao4Eval', label: 'AO4 Sonic Impact, Context & Critique (0–15)', min: 0, max: 15, step: 1, default: 13, unit: '/15' }
        ],
        presets: [
            { label: 'Common E-Grade Trap: Pure AO3 Theory Dump (4 AO3 + 0 AO4 = Capped @ 3–4/20!)', values: { ao3Quality: 4, ao4Eval: 0 } },
            { label: 'Level 2 Descriptive Essay (Some Sonic Description, Weak Critique = 9/20)', values: { ao3Quality: 3, ao4Eval: 6 } },
            { label: 'Level 4 A* Exemplar (Precise AO3 Linked to Sonic Impact & Fixes = 18/20)', values: { ao3Quality: 5, ao4Eval: 13 } }
        ],
        getReadouts(p) {
            // Official Pearson rule: AO3 without AO4 caps at 1–4 marks max!
            const total = p.ao4Eval === 0 ? Math.min(4, p.ao3Quality) : (p.ao3Quality + p.ao4Eval);
            const band = total <= 5 ? 'Level 1 (1–5m)' : (total <= 10 ? 'Level 2 (6–10m)' : (total <= 15 ? 'Level 3 (11–15m)' : 'Level 4 (16–20m)'));
            return [
                { label: 'AO3 Credit (Max 5)', value: `${p.ao3Quality} / 5 marks` },
                { label: 'AO4 Credit (Max 15)', value: `${p.ao4Eval} / 15 marks` },
                { label: 'Awarded Score', value: `${total} / 20 (${band})` },
                { label: 'Mark-Scheme Cap', value: p.ao4Eval === 0 ? 'AO3-ONLY CAP TRIGGERED!' : 'Full Level Rubric Unlocked' }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('Assessment Objective Breakdown & Level Bands (Out of 20 Marks)', 'Marks Awarded', 'PEARSON 9MT0/04 QUESTION 6 RUBRIC (5 MARKS AO3 + 15 MARKS AO4)');
            const { pad, pw, ph } = box;

            const bands = [
                { name: 'Level 1 (1–5)', max: 5, col: 'rgba(217,93,57,0.18)' },
                { name: 'Level 2 (6–10)', max: 10, col: 'rgba(224,159,62,0.16)' },
                { name: 'Level 3 (11–15)', max: 15, col: 'rgba(92,158,173,0.16)' },
                { name: 'Level 4 (16–20)', max: 20, col: 'rgba(61,165,152,0.20)' }
            ];

            bands.forEach((b, i) => {
                const x0 = pad.l + (i * 5 / 20) * pw;
                const bw = (5 / 20) * pw;
                ctx.fillStyle = b.col;
                ctx.fillRect(x0, pad.t, bw, ph);
                ctx.strokeStyle = 'rgba(148,163,184,0.25)';
                ctx.strokeRect(x0, pad.t, bw, ph);
                ctx.font = '700 10.5px "JetBrains Mono", monospace';
                ctx.fillStyle = '#cbd5e1';
                ctx.textAlign = 'center';
                ctx.fillText(b.name, x0 + bw / 2, pad.t + 18);
            });

            const total = p.ao4Eval === 0 ? Math.min(4, p.ao3Quality) : (p.ao3Quality + p.ao4Eval);
            const ao3W = (Math.min(p.ao3Quality, total) / 20) * pw;
            const ao4W = (Math.max(0, total - p.ao3Quality) / 20) * pw;

            const barY = pad.t + ph * 0.42;
            ctx.fillStyle = '#5c9ead';
            ctx.fillRect(pad.l, barY, ao3W, 42);
            ctx.fillStyle = '#3da598';
            ctx.fillRect(pad.l + ao3W, barY, ao4W, 42);

            ctx.font = '700 12px "JetBrains Mono", monospace';
            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'left';
            ctx.fillText(`TOTAL SCORE: ${total} / 20 MARKS  [Blue = AO3 Identification (${p.ao3Quality}) | Teal = AO4 Sonic Evaluation (${p.ao4Eval})]`, pad.l + 10, barY + 64);
            if (p.ao4Eval === 0) {
                ctx.fillStyle = '#d95d39';
                ctx.fillText('WARNING: Mark scheme restricts responses with zero AO4 evaluation to Level 1 (< 5 marks)!', pad.l + 10, barY + 84);
            }
        }
    },

    /* LESSON 12: 135-MINUTE COMPONENT 4 EXAM PACING & QUESTION WEIGHTING */
    L12: {
        title: '9MT0/04 EXAM TIME BUDGET (135 MINS / 105 MARKS) & SECTION B STRATEGY',
        controls: [
            { key: 'q6Mins', label: 'Minutes Reserved for Question 6 (20 Marks)', min: 10, max: 45, step: 5, default: 28, unit: ' mins' },
            { key: 'q5Mins', label: 'Minutes Reserved for Question 5 Final Mix (24 Marks)', min: 15, max: 50, step: 5, default: 32, unit: ' mins' }
        ],
        presets: [
            { label: 'Recommended A* Pacing (Q1–Q4: 70m, Q5 Mix: 32m, Q6 Essay: 28m, Check: 5m)', values: { q6Mins: 28, q5Mins: 32 } },
            { label: 'Danger Pattern! Overrunning Section A & Leaving Only 10m for Q6', values: { q6Mins: 10, q5Mins: 45 } }
        ],
        getReadouts(p) {
            const remQ1to4 = 135 - p.q6Mins - p.q5Mins;
            return [
                { label: 'Total Paper Time', value: '2h 15m (135 mins) + 10m Setup' },
                { label: 'Q1–Q4 Budget (61m)', value: `${remQ1to4} mins (~1.15 min/mark)` },
                { label: 'Q5 Mixdown (24m)', value: `${p.q5Mins} mins (Bounce WAV early!)` },
                { label: 'Q6 Essay (20m)', value: p.q6Mins >= 25 ? `${p.q6Mins} mins (5m Plan + 20m Write + 3m Audit)` : `${p.q6Mins} mins (TOO RUSHED FOR LEVEL 4!)` }
            ];
        },
        render(gp, ctx, p) {
            const box = gp.drawFrame('135-Minute Exam Timeline Allocation (Minutes)', 'Exam Sections', 'STRATEGIC TIME & MARK ALLOCATION ACROSS COMPONENT 4 (105 MARKS)');
            const { pad, pw, ph } = box;
            const q14 = Math.max(20, 135 - p.q5Mins - p.q6Mins);
            const segs = [
                { label: `Q1–Q4 Practical & Theory (61 Marks) — ${q14}m`, mins: q14, col: '#5c9ead' },
                { label: `Q5 Mix (24m) — ${p.q5Mins}m`, mins: p.q5Mins, col: '#3da598' },
                { label: `Q6 Essay (20m) — ${p.q6Mins}m`, mins: p.q6Mins, col: p.q6Mins < 20 ? '#d95d39' : '#e09f3e' }
            ];

            let curX = pad.l;
            const barY = pad.t + 36;
            const barH = 58;
            segs.forEach(s => {
                const w = (s.mins / 135) * pw;
                ctx.fillStyle = s.col;
                ctx.fillRect(curX, barY, w - 2, barH);
                ctx.font = '700 10.5px "JetBrains Mono", monospace';
                ctx.fillStyle = '#101419';
                ctx.textAlign = 'center';
                if (w > 95) ctx.fillText(s.label, curX + w / 2, barY + 33);
                curX += w;
            });

            // Q6 internal 4-phase breakdown below
            const phases = [
                `1. Annotate Figure 1/2 (${Math.round(p.q6Mins * 0.18)}m): Circle every mic, EQ band, ratio, routing bus & deliberate trap`,
                `2. Draft 4–5 I-E-J-I Paragraphs (${Math.round(p.q6Mins * 0.68)}m): Identify [AO3] → Sonic Impact [AO4] → Context/Fix [AO4]`,
                `3. Overall Evaluative Conclusion & Terminology Audit (${Math.max(2, p.q6Mins - Math.round(p.q6Mins * 0.86))}m)`
            ];
            ctx.font = '11px "JetBrains Mono", monospace';
            ctx.fillStyle = '#e2e8f0';
            ctx.textAlign = 'left';
            phases.forEach((line, idx) => {
                ctx.fillText(line, pad.l + 8, barY + barH + 30 + idx * 22);
            });
        }
    }
};
