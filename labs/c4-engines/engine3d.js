/* ==========================================================================
   BESPOKE 3D TECHNICAL MODELLING ENGINE FOR COMPONENT 4 (9MT0/04)
   Zero-dependency HTML5 Canvas Perspective Projection, Depth-Sorted Polygons,
   CAD Wireframes, Spherical Polar Meshes & Real-Time Acoustic/DSP Physics
   ========================================================================== */

const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

export class Viewport3D {
    constructor(canvas, sceneKey, onReadoutUpdate) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.sceneKey = sceneKey;
        this.scene = SCENES_3D[sceneKey] || SCENES_3D.L01;
        this.onReadoutUpdate = onReadoutUpdate;

        this.yaw = this.scene.defaultYaw ?? -0.62;
        this.pitch = this.scene.defaultPitch ?? 0.42;
        this.zoom = this.scene.defaultZoom ?? 1.0;
        this.autoRotate = false;

        this.params = {};
        (this.scene.controls || []).forEach(c => {
            this.params[c.key] = c.default;
        });

        this.dragging = false;
        this.lastX = 0;
        this.lastY = 0;
        this.rafId = null;
        this.startTime = performance.now();
        this.destroyed = false;

        this._bindEvents();
        this.resize();
        this._loop = this._loop.bind(this);
        this.rafId = requestAnimationFrame(this._loop);
    }

    _bindEvents() {
        this._onDown = (e) => {
            this.dragging = true;
            const pt = e.touches ? e.touches[0] : e;
            this.lastX = pt.clientX;
            this.lastY = pt.clientY;
        };
        this._onMove = (e) => {
            if (!this.dragging) return;
            if (e.cancelable) e.preventDefault();
            const pt = e.touches ? e.touches[0] : e;
            const dx = pt.clientX - this.lastX;
            const dy = pt.clientY - this.lastY;
            this.lastX = pt.clientX;
            this.lastY = pt.clientY;
            this.yaw += dx * 0.0085;
            this.pitch = Math.max(-1.25, Math.min(1.35, this.pitch + dy * 0.0075));
        };
        this._onUp = () => {
            this.dragging = false;
        };
        this._onWheel = (e) => {
            e.preventDefault();
            const factor = e.deltaY > 0 ? 0.93 : 1.075;
            this.zoom = Math.max(0.55, Math.min(2.1, this.zoom * factor));
        };
        this._onResize = () => this.resize();

        this.canvas.addEventListener('mousedown', this._onDown);
        window.addEventListener('mousemove', this._onMove);
        window.addEventListener('mouseup', this._onUp);
        this.canvas.addEventListener('touchstart', this._onDown, { passive: false });
        this.canvas.addEventListener('touchmove', this._onMove, { passive: false });
        window.addEventListener('touchend', this._onUp);
        this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
        window.addEventListener('resize', this._onResize);
    }

    resetCamera() {
        this.yaw = this.scene.defaultYaw ?? -0.62;
        this.pitch = this.scene.defaultPitch ?? 0.42;
        this.zoom = this.scene.defaultZoom ?? 1.0;
    }

    setParam(key, val) {
        this.params[key] = val;
        if (this.onReadoutUpdate && this.scene.getReadouts) {
            this.onReadoutUpdate(this.scene.getReadouts(this.params));
        }
    }

    applyPreset(presetObj) {
        Object.entries(presetObj.values || {}).forEach(([k, v]) => {
            this.params[k] = v;
        });
        if (this.onReadoutUpdate && this.scene.getReadouts) {
            this.onReadoutUpdate(this.scene.getReadouts(this.params));
        }
    }

    resize() {
        if (!this.canvas) return;
        const rect = this.canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.w = Math.max(320, rect.width || 720);
        this.h = Math.max(260, rect.height || 390);
        this.canvas.width = Math.round(this.w * dpr);
        this.canvas.height = Math.round(this.h * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    project(x, y, z) {
        const cy = Math.cos(this.yaw);
        const sy = Math.sin(this.yaw);
        const cp = Math.cos(this.pitch);
        const sp = Math.sin(this.pitch);

        const x1 = x * cy - z * sy;
        const z1 = x * sy + z * cy;
        const y2 = y * cp - z1 * sp;
        const z2 = y * sp + z1 * cp;

        const camDist = 9.5;
        const depth = camDist + z2;
        const fov = Math.min(this.w, this.h) * 0.78 * this.zoom;
        const scale = depth > 0.3 ? fov / depth : fov / 0.3;

        return {
            sx: this.w * 0.5 + x1 * scale,
            sy: this.h * 0.52 - y2 * scale,
            depth,
            scale,
            visible: depth > 0.35
        };
    }

    drawLine(p1, p2, stroke = '#4a5568', lineWidth = 1, dash = null) {
        const a = this.project(p1[0], p1[1], p1[2]);
        const b = this.project(p2[0], p2[1], p2[2]);
        if (!a.visible || !b.visible) return;
        const ctx = this.ctx;
        ctx.save();
        if (dash) ctx.setLineDash(dash);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
        ctx.restore();
    }

    drawPolyline(pts, stroke = '#e09f3e', lineWidth = 1.8, close = false) {
        if (!pts || pts.length < 2) return;
        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < pts.length; i++) {
            const p = this.project(pts[i][0], pts[i][1], pts[i][2]);
            if (!p.visible) continue;
            if (!started) {
                ctx.moveTo(p.sx, p.sy);
                started = true;
            } else {
                ctx.lineTo(p.sx, p.sy);
            }
        }
        if (close && started) ctx.closePath();
        ctx.stroke();
        ctx.restore();
    }

    drawPolygon(pts, fill = 'rgba(61,165,152,0.22)', stroke = 'rgba(61,165,152,0.7)', lineWidth = 1) {
        const proj = pts.map(pt => this.project(pt[0], pt[1], pt[2]));
        if (proj.some(p => !p.visible)) return;
        const ctx = this.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(proj[0].sx, proj[0].sy);
        for (let i = 1; i < proj.length; i++) {
            ctx.lineTo(proj[i].sx, proj[i].sy);
        }
        ctx.closePath();
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
        }
        if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lineWidth;
            ctx.stroke();
        }
        ctx.restore();
    }

    drawSortedQuads(quads) {
        const mapped = quads.map(q => {
            const proj = q.pts.map(pt => this.project(pt[0], pt[1], pt[2]));
            const avgDepth = proj.reduce((acc, p) => acc + p.depth, 0) / proj.length;
            return { ...q, proj, avgDepth };
        }).filter(q => q.proj.every(p => p.visible));

        mapped.sort((a, b) => b.avgDepth - a.avgDepth);

        const ctx = this.ctx;
        for (const q of mapped) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(q.proj[0].sx, q.proj[0].sy);
            for (let i = 1; i < q.proj.length; i++) {
                ctx.lineTo(q.proj[i].sx, q.proj[i].sy);
            }
            ctx.closePath();
            if (q.fill) {
                ctx.fillStyle = q.fill;
                ctx.fill();
            }
            if (q.stroke) {
                ctx.strokeStyle = q.stroke;
                ctx.lineWidth = q.lineWidth || 1;
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    drawPoint(pt, radius = 4, fill = '#e09f3e', label = '', labelColor = '#e8e6df') {
        const p = this.project(pt[0], pt[1], pt[2]);
        if (!p.visible) return;
        const ctx = this.ctx;
        ctx.save();
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, radius, 0, TWO_PI);
        ctx.fill();
        if (label) {
            ctx.font = '600 11px "JetBrains Mono", monospace';
            ctx.fillStyle = labelColor;
            ctx.fillText(label, p.sx + radius + 5, p.sy + 4);
        }
        ctx.restore();
    }

    drawLabel(pt, text, color = '#cfd6e0', align = 'center') {
        const p = this.project(pt[0], pt[1], pt[2]);
        if (!p.visible) return;
        const ctx = this.ctx;
        ctx.save();
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.fillText(text, p.sx, p.sy);
        ctx.restore();
    }

    drawFloorGrid(halfX = 3, halfZ = 3, y = -1.5, step = 1, color = 'rgba(148,163,184,0.16)') {
        for (let x = -halfX; x <= halfX + 0.001; x += step) {
            this.drawLine([x, y, -halfZ], [x, y, halfZ], color, 1);
        }
        for (let z = -halfZ; z <= halfZ + 0.001; z += step) {
            this.drawLine([-halfX, y, z], [halfX, y, z], color, 1);
        }
    }

    drawWireBox(cx, cy, cz, wx, wy, wz, stroke = 'rgba(224,159,62,0.65)', fill = null) {
        const hx = wx / 2, hy = wy / 2, hz = wz / 2;
        const c = [
            [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
            [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
            [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
            [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz]
        ];
        if (fill) {
            const faces = [
                [c[0], c[1], c[2], c[3]], [c[4], c[5], c[6], c[7]],
                [c[0], c[1], c[5], c[4]], [c[2], c[3], c[7], c[6]],
                [c[1], c[2], c[6], c[5]], [c[0], c[3], c[7], c[4]]
            ];
            this.drawSortedQuads(faces.map(pts => ({ pts, fill, stroke, lineWidth: 1 })));
        } else {
            const edges = [
                [0, 1], [1, 2], [2, 3], [3, 0],
                [4, 5], [5, 6], [6, 7], [7, 4],
                [0, 4], [1, 5], [2, 6], [3, 7]
            ];
            edges.forEach(([i, j]) => this.drawLine(c[i], c[j], stroke, 1.15));
        }
    }

    _drawHudBadge(title, subtitle) {
        const ctx = this.ctx;
        ctx.save();
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#e09f3e';
        ctx.fillText(title, 14, 22);
        if (subtitle) {
            ctx.font = '400 10.5px "JetBrains Mono", monospace';
            ctx.fillStyle = '#9aa3b0';
            ctx.fillText(subtitle, 14, 38);
        }
        ctx.restore();
    }

    _loop(now) {
        if (this.destroyed) return;
        const t = (now - this.startTime) * 0.001;
        if (this.autoRotate && !this.dragging) {
            this.yaw += 0.0045;
        }

        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.w, this.h);

        // Subtle technical graticule backdrop
        ctx.fillStyle = '#101419';
        ctx.fillRect(0, 0, this.w, this.h);
        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        ctx.lineWidth = 1;
        for (let gx = 40; gx < this.w; gx += 40) {
            ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, this.h); ctx.stroke();
        }
        for (let gy = 40; gy < this.h; gy += 40) {
            ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(this.w, gy); ctx.stroke();
        }

        this.scene.render(this, this.params, t);

        this.rafId = requestAnimationFrame(this._loop);
    }

    destroy() {
        this.destroyed = true;
        if (this.rafId) cancelAnimationFrame(this.rafId);
        this.canvas.removeEventListener('mousedown', this._onDown);
        window.removeEventListener('mousemove', this._onMove);
        window.removeEventListener('mouseup', this._onUp);
        this.canvas.removeEventListener('touchstart', this._onDown);
        this.canvas.removeEventListener('touchmove', this._onMove);
        window.removeEventListener('touchend', this._onUp);
        this.canvas.removeEventListener('wheel', this._onWheel);
        window.removeEventListener('resize', this._onResize);
    }
}

/* ==========================================================================
   12 DOMAIN-ACCURATE 3D SCENES (LESSONS 01 – 12)
   ========================================================================== */

export const SCENES_3D = {
    /* ----------------------------------------------------------------------
       LESSON 01: 3D STUDIO ACOUSTICS, AXIAL MODES & MONITOR SWEET SPOT
       ---------------------------------------------------------------------- */
    L01: {
        title: '3D STUDIO ROOM MODES, REFLECTION RAYS & MONITOR TRIANGLE',
        defaultYaw: -0.58,
        defaultPitch: 0.42,
        defaultZoom: 0.96,
        controls: [
            { key: 'length', label: 'Room Length L (m)', min: 3.5, max: 12.0, step: 0.1, default: 6.8, unit: ' m' },
            { key: 'width', label: 'Room Width W (m)', min: 3.0, max: 9.0, step: 0.1, default: 5.0, unit: ' m' },
            { key: 'absorption', label: 'Acoustic Treatment α', min: 0.08, max: 0.75, step: 0.02, default: 0.28, unit: '' },
            { key: 'modeOrder', label: 'Axial Mode Harmonic n', min: 1, max: 3, step: 1, default: 1, unit: '' }
        ],
        presets: [
            { label: 'Untreated Boxy Bedroom (4×3.5m)', values: { length: 4.0, width: 3.5, absorption: 0.10, modeOrder: 1 } },
            { label: 'Calibrated Control Room (6.8×5m)', values: { length: 6.8, width: 5.0, absorption: 0.36, modeOrder: 1 } },
            { label: 'Large Live Room (11×8m)', values: { length: 11.0, width: 8.0, absorption: 0.22, modeOrder: 2 } },
            { label: 'Dead Vocal Booth (α = 0.70)', values: { length: 3.6, width: 3.0, absorption: 0.70, modeOrder: 1 } }
        ],
        getReadouts(p) {
            const H = 3.0;
            const V = p.length * p.width * H;
            const S = 2 * (p.length * p.width + p.length * H + p.width * H);
            const rt60 = (0.161 * V) / (S * p.absorption);
            const fAxialL = (343 / (2 * p.length)) * p.modeOrder;
            const fAxialW = (343 / (2 * p.width)) * p.modeOrder;
            return [
                { label: 'Volume V', value: `${V.toFixed(1)} m³` },
                { label: 'Sabine RT60', value: `${rt60.toFixed(2)} s` },
                { label: `Length Mode (${p.modeOrder},0,0)`, value: `${fAxialL.toFixed(1)} Hz` },
                { label: `Width Mode (0,${p.modeOrder},0)`, value: `${fAxialW.toFixed(1)} Hz` }
            ];
        },
        render(vp, p, t) {
            const sx = p.width * 0.52;
            const sz = p.length * 0.48;
            const sy = 2.0;

            vp.drawFloorGrid(sx / 2, sz / 2, -sy / 2, 0.5, 'rgba(148,163,184,0.14)');
            vp.drawWireBox(0, 0, 0, sx, sy, sz, 'rgba(203,213,225,0.45)');

            // Acoustic absorber panels on side walls & bass traps in corners
            const panelAlpha = Math.min(0.85, p.absorption * 1.1);
            const panelColor = `rgba(61, 165, 152, ${panelAlpha.toFixed(2)})`;
            for (const side of [-1, 1]) {
                vp.drawPolygon([
                    [side * (sx / 2 - 0.02), -0.45, -0.8],
                    [side * (sx / 2 - 0.02), 0.55, -0.8],
                    [side * (sx / 2 - 0.02), 0.55, 0.4],
                    [side * (sx / 2 - 0.02), -0.45, 0.4]
                ], panelColor, '#3da598', 1);
            }

            // Axial standing wave pressure distribution slices along Room Length (Z)
            const slices = 18;
            const n = p.modeOrder;
            const quads = [];
            for (let i = 0; i < slices; i++) {
                const u = i / (slices - 1);
                const z = -sz / 2 + u * sz;
                const pressure = Math.cos(n * Math.PI * u) * Math.cos(t * 3.4) * (1 - p.absorption * 0.7);
                const mag = Math.abs(pressure);
                const col = pressure >= 0
                    ? `rgba(224, 159, 62, ${(mag * 0.34).toFixed(3)})`
                    : `rgba(92, 158, 173, ${(mag * 0.34).toFixed(3)})`;
                quads.push({
                    pts: [
                        [-sx * 0.46, -sy * 0.48, z],
                        [sx * 0.46, -sy * 0.48, z],
                        [sx * 0.46, -sy * 0.48 + mag * 1.15 + 0.05, z],
                        [-sx * 0.46, -sy * 0.48 + mag * 1.15 + 0.05, z]
                    ],
                    fill: col,
                    stroke: null
                });
            }
            vp.drawSortedQuads(quads);

            // Nearfield Monitor Equilateral Triangle (Left, Right, Engineer Sweet Spot)
            const monZ = -sz * 0.32;
            const monSpan = Math.min(sx * 0.55, 1.5);
            const sweetZ = monZ + monSpan * 0.866; // 60-degree equilateral height
            const monL = [-monSpan / 2, -0.1, monZ];
            const monR = [monSpan / 2, -0.1, monZ];
            const listener = [0, -0.1, sweetZ];

            // Direct sound vectors (60 deg equilateral)
            vp.drawLine(monL, monR, 'rgba(224,159,62,0.55)', 1.2, [4, 4]);
            vp.drawLine(monL, listener, '#e09f3e', 2.0);
            vp.drawLine(monR, listener, '#e09f3e', 2.0);

            // 1st-order sidewall mirror reflection rays (attenuated by α)
            const reflBounceL = [-sx / 2, -0.1, (monZ + sweetZ) * 0.5];
            const reflBounceR = [sx / 2, -0.1, (monZ + sweetZ) * 0.5];
            const reflStroke = `rgba(217, 93, 57, ${(1 - p.absorption).toFixed(2)})`;
            vp.drawLine(monL, reflBounceL, reflStroke, 1.4, [3, 3]);
            vp.drawLine(reflBounceL, listener, reflStroke, 1.4, [3, 3]);
            vp.drawLine(monR, reflBounceR, reflStroke, 1.4, [3, 3]);
            vp.drawLine(reflBounceR, listener, reflStroke, 1.4, [3, 3]);

            vp.drawWireBox(monL[0], monL[1], monL[2], 0.24, 0.34, 0.24, '#e09f3e', 'rgba(224,159,62,0.35)');
            vp.drawWireBox(monR[0], monR[1], monR[2], 0.24, 0.34, 0.24, '#e09f3e', 'rgba(224,159,62,0.35)');
            vp.drawPoint(listener, 6, '#3da598', 'Sweet Spot (60°)', '#e8e6df');
            vp.drawLabel([0, sy * 0.58, 0], `Room: ${p.length.toFixed(1)}m × ${p.width.toFixed(1)}m × 3.0m`, '#cbd5e1');

            vp._drawHudBadge(
                '3D ROOM MODES & NEARFIELD MONITOR TRIANGLE',
                'Amber/Blue slices = Standing wave antinodes | Coral dashed = 1st-order wall reflections'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 02: 3D SPHERICAL POLAR PATTERNS & SNARE TOP/BOTTOM PHASE
       ---------------------------------------------------------------------- */
    L02: {
        title: '3D SPHERICAL MICROPHONE POLAR MESH & SNARE POLARITY GEOMETRY',
        defaultYaw: -0.65,
        defaultPitch: 0.36,
        defaultZoom: 1.05,
        controls: [
            { key: 'patternMix', label: 'Polar Equation B (0=Omni, 0.5=Cardioid, 1=Fig-8)', min: 0.0, max: 1.0, step: 0.05, default: 0.5, unit: '' },
            { key: 'offAxisDeg', label: 'Spill Source Angle θ (°)', min: 0, max: 180, step: 5, default: 135, unit: '°' },
            { key: 'bottomInvert', label: 'Snare Bottom 180° Polarity Ø', min: 0, max: 1, step: 1, default: 1, unit: '' }
        ],
        presets: [
            { label: 'Omnidirectional (B = 0.0)', values: { patternMix: 0.0, offAxisDeg: 180, bottomInvert: 1 } },
            { label: 'Cardioid (B = 0.50, Null 180°)', values: { patternMix: 0.5, offAxisDeg: 180, bottomInvert: 1 } },
            { label: 'Supercardioid (B = 0.63, Null 126°)', values: { patternMix: 0.63, offAxisDeg: 125, bottomInvert: 1 } },
            { label: 'Hypercardioid (B = 0.75, Null 110°)', values: { patternMix: 0.75, offAxisDeg: 110, bottomInvert: 1 } },
            { label: 'Figure-of-8 Ribbon (B = 1.0, Null 90°)', values: { patternMix: 1.0, offAxisDeg: 90, bottomInvert: 1 } }
        ],
        getReadouts(p) {
            const B = p.patternMix;
            const A = 1 - B;
            const theta = p.offAxisDeg * DEG;
            const sens = Math.abs(A + B * Math.cos(theta));
            const attDb = sens < 0.002 ? -60 : 20 * Math.log10(sens);
            let nullAngle = 'None (360° Equal)';
            if (B >= 0.5) {
                const ang = Math.acos(-A / B) / DEG;
                nullAngle = `${ang.toFixed(0)}° off-axis`;
            }
            return [
                { label: 'Equation r(θ)', value: `|${A.toFixed(2)} + ${B.toFixed(2)}·cosθ|` },
                { label: 'Max Rejection Null', value: nullAngle },
                { label: `Gain @ ${p.offAxisDeg}°`, value: `${attDb.toFixed(1)} dB` },
                { label: 'Snare Top+Bot Sum', value: p.bottomInvert ? '+6 dB Coherent (Ø ON)' : 'Destructive Cancel (Ø OFF)' }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3, 3, -1.85, 1.0, 'rgba(148,163,184,0.13)');

            const B = p.patternMix;
            const A = 1 - B;
            const scaleR = 2.15;

            // 3D Spherical Polar Mesh r(theta, phi) around +Y axis (on-axis pointing UP towards 0, +Y, 0)
            const rings = 18;
            const segs = 24;
            for (let i = 0; i <= rings; i++) {
                const theta = (i / rings) * Math.PI;
                const raw = A + B * Math.cos(theta);
                const r = Math.abs(raw) * scaleR;
                const lobeColor = raw >= 0 ? 'rgba(61, 165, 152, 0.55)' : 'rgba(217, 93, 57, 0.62)';
                const ringPts = [];
                for (let j = 0; j <= segs; j++) {
                    const phi = (j / segs) * TWO_PI;
                    const x = r * Math.sin(theta) * Math.cos(phi);
                    const y = r * Math.cos(theta) - 0.35;
                    const z = r * Math.sin(theta) * Math.sin(phi);
                    ringPts.push([x, y, z]);
                }
                vp.drawPolyline(ringPts, lobeColor, 1.15);
            }

            // Longitudinal meridian ribs
            for (let j = 0; j < 12; j++) {
                const phi = (j / 12) * TWO_PI;
                const ribPtsPos = [];
                const ribPtsNeg = [];
                for (let i = 0; i <= 36; i++) {
                    const theta = (i / 36) * Math.PI;
                    const raw = A + B * Math.cos(theta);
                    const r = Math.abs(raw) * scaleR;
                    const pt = [
                        r * Math.sin(theta) * Math.cos(phi),
                        r * Math.cos(theta) - 0.35,
                        r * Math.sin(theta) * Math.sin(phi)
                    ];
                    if (raw >= 0) ribPtsPos.push(pt);
                    else ribPtsNeg.push(pt);
                }
                vp.drawPolyline(ribPtsPos, 'rgba(61,165,152,0.38)', 1);
                vp.drawPolyline(ribPtsNeg, 'rgba(217,93,57,0.45)', 1);
            }

            // Microphone body at capsule origin (0, -0.35, 0)
            vp.drawLine([0, -1.2, 0], [0, -0.35, 0], '#e2e8f0', 5);
            vp.drawPoint([0, -0.35, 0], 5, '#e09f3e', 'Capsule (0° = +Y)', '#e09f3e');
            vp.drawLine([0, -0.35, 0], [0, 2.15, 0], 'rgba(224,159,62,0.75)', 1.5, [4, 4]);
            vp.drawLabel([0, 2.3, 0], '0° ON-AXIS', '#e09f3e');

            // Interactive Spill Source Ray at offAxisDeg
            const ang = p.offAxisDeg * DEG;
            const spillDist = 2.45;
            const sx = spillDist * Math.sin(ang);
            const sy = spillDist * Math.cos(ang) - 0.35;
            vp.drawLine([sx, sy, 0], [0, -0.35, 0], '#f59e0b', 1.8, [3, 3]);
            vp.drawPoint([sx, sy, 0], 5.5, '#f59e0b', `Hi-Hat Spill (${p.offAxisDeg}°)`, '#fde68a');

            // Mini 3D Snare Top/Bottom Polarity Inset on Right (+2.6 X)
            const snX = 2.65;
            const headDisp = Math.sin(t * 4.2) * 0.22;
            vp.drawWireBox(snX, -0.35, 0, 0.95, 0.42, 0.95, 'rgba(203,213,225,0.5)');
            vp.drawPoint([snX, 0.55, 0], 4, '#3da598', 'Top Mic', '#3da598');
            vp.drawPoint([snX, -1.25, 0], 4, p.bottomInvert ? '#3da598' : '#d95d39', p.bottomInvert ? 'Bot Mic (Ø 180°)' : 'Bot Mic (Out of Phase!)', p.bottomInvert ? '#3da598' : '#d95d39');
            vp.drawLine([snX - 0.45, -0.14 + headDisp, 0], [snX + 0.45, -0.14 + headDisp, 0], '#e09f3e', 2.4);

            vp._drawHudBadge(
                '3D POLAR RESPONSE SURFACE & SNARE POLARITY',
                'Teal lobe = In-phase (0° front) | Coral lobe = Inverted rear polarity (180°) | Ø aligns snare top/bottom'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 03: 3D BALANCED XLR DIFFERENTIAL CMRR & CONSOLE ROUTING
       ---------------------------------------------------------------------- */
    L03: {
        title: '3D BALANCED XLR COMMON-MODE REJECTION (CMRR) & SIGNAL PATH',
        defaultYaw: -0.45,
        defaultPitch: 0.34,
        defaultZoom: 1.0,
        controls: [
            { key: 'balanced', label: 'Connection Type (0=Unbalanced TS, 1=Balanced XLR)', min: 0, max: 1, step: 1, default: 1, unit: '' },
            { key: 'humField', label: 'External EM Hum Interference', min: 0.0, max: 1.0, step: 0.05, default: 0.65, unit: '' },
            { key: 'cableLen', label: 'Cable Run Length (m)', min: 2, max: 50, step: 2, default: 18, unit: ' m' }
        ],
        presets: [
            { label: 'Balanced XLR over 20m Stage Run', values: { balanced: 1, humField: 0.75, cableLen: 20 } },
            { label: 'Unbalanced TS Jack near Mains Transformer', values: { balanced: 0, humField: 0.75, cableLen: 20 } },
            { label: 'Short Studio Patch Lead (2m)', values: { balanced: 0, humField: 0.15, cableLen: 2 } }
        ],
        getReadouts(p) {
            const rawNoise = p.humField * (p.cableLen / 15);
            const outNoise = p.balanced ? rawNoise * 0.01 : rawNoise;
            const snrDb = p.balanced ? 94 - outNoise * 8 : Math.max(18, 78 - outNoise * 42);
            return [
                { label: 'Wiring Topology', value: p.balanced ? '3-Pin XLR (Pin1 Gnd, Pin2 +, Pin3 −)' : '2-Conductor TS (Tip +, Sleeve Gnd)' },
                { label: 'Diff Amp Output', value: p.balanced ? '(+S+N) − (−S+N) = 2S (+6 dB), 0 Noise' : 'S + Induced Hum (No Cancellation)' },
                { label: 'Effective SNR', value: `${snrDb.toFixed(1)} dB` },
                { label: 'Max Safe Run', value: p.balanced ? '> 100 m (Low-Z)' : '< 5 m (Hi-Z Capacitance)' }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3.6, 2.2, -1.6, 0.8, 'rgba(148,163,184,0.12)');

            // Source Mic / DI Box at X = -3.0, Differential Preamp at X = +2.6
            vp.drawWireBox(-3.0, 0, 0, 0.85, 1.1, 0.9, '#3da598', 'rgba(61,165,152,0.18)');
            vp.drawLabel([-3.0, 0.82, 0], 'SOURCE / DI', '#3da598');

            vp.drawWireBox(2.65, 0, 0, 1.05, 1.35, 1.0, '#e09f3e', 'rgba(224,159,62,0.18)');
            vp.drawLabel([2.65, 0.95, 0], p.balanced ? 'DIFF PREAMP (+/−)' : 'UNBAL INPUT', '#e09f3e');

            // External EM Mains Hum Transformer at (0, -0.95, 0)
            if (p.humField > 0.02) {
                vp.drawWireBox(-0.2, -1.15, 0, 0.7, 0.45, 0.7, '#d95d39', 'rgba(217,93,57,0.28)');
                vp.drawLabel([-0.2, -1.52, 0], '50 Hz EM HUM FIELD', '#d95d39');
                const ringR = 0.45 + ((t * 0.9) % 1.0) * 1.35 * p.humField;
                const ringPts = [];
                for (let k = 0; k <= 24; k++) {
                    const a = (k / 24) * TWO_PI;
                    ringPts.push([-0.2 + Math.cos(a) * ringR * 0.6, -1.15 + Math.sin(a) * ringR, Math.cos(a) * ringR * 0.5]);
                }
                vp.drawPolyline(ringPts, `rgba(217,93,57,${(0.65 * p.humField).toFixed(2)})`, 1.3);
            }

            // 3D Signal Waves along Cable (-2.5 to +2.0)
            const hotPts = [];
            const coldPts = [];
            const shieldPts = [];
            const steps = 64;
            const noiseScale = p.humField * (p.cableLen / 25) * 0.35;

            for (let i = 0; i <= steps; i++) {
                const u = i / steps;
                const x = -2.5 + u * 4.55;
                const sig = Math.sin(u * Math.PI * 4 - t * 5.0) * 0.38;
                const hum = u > 0.25 ? Math.sin(u * Math.PI * 14 - t * 11) * noiseScale : 0;

                hotPts.push([x, 0.48 + sig + hum, 0.22]);
                if (p.balanced) {
                    coldPts.push([x, -0.38 - sig + hum, -0.22]);
                }
                shieldPts.push([x, -0.82, 0]);
            }

            vp.drawPolyline(hotPts, '#3da598', 2.2);
            vp.drawLabel([-1.2, 1.05, 0.22], 'Pin 2 HOT (+Signal + Hum)', '#3da598');

            if (p.balanced) {
                vp.drawPolyline(coldPts, '#5c9ead', 2.2);
                vp.drawLabel([-1.2, -0.92, -0.22], 'Pin 3 COLD (−Signal + Same Hum)', '#5c9ead');
            }
            vp.drawPolyline(shieldPts, 'rgba(148,163,184,0.55)', 1.3);

            // Resulting Preamp Output Wave (X = 3.25 to 4.35)
            const outPts = [];
            for (let i = 0; i <= 26; i++) {
                const u = i / 26;
                const x = 3.22 + u * 1.15;
                const sig = Math.sin(u * Math.PI * 2.2 - t * 5.0) * (p.balanced ? 0.62 : 0.38);
                const residualHum = p.balanced ? 0 : Math.sin(u * Math.PI * 9 - t * 11) * noiseScale * 1.2;
                outPts.push([x, sig + residualHum, 0]);
            }
            vp.drawPolyline(outPts, p.balanced ? '#e09f3e' : '#d95d39', 2.5);
            vp.drawLabel([3.78, 0.95, 0], p.balanced ? 'CLEAN +6dB SUM' : 'NOISY OUTPUT', p.balanced ? '#e09f3e' : '#d95d39');

            vp._drawHudBadge(
                '3D DIFFERENTIAL BALANCED INTERCONNECTION (CMRR)',
                'Pin 3 Cold is phase-inverted at receiver: (−Signal + Hum) becomes (+Signal − Hum), cancelling interference'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 04: 3D PCM QUANTISATION LATTICE & NYQUIST ALIASING HELIX
       ---------------------------------------------------------------------- */
    L04: {
        title: '3D PCM SAMPLING LATTICE, BIT-DEPTH STEPS & NYQUIST ALIASING',
        defaultYaw: -0.52,
        defaultPitch: 0.38,
        defaultZoom: 1.0,
        controls: [
            { key: 'sigFreq', label: 'Input Signal Frequency (kHz)', min: 2, max: 32, step: 1, default: 8, unit: ' kHz' },
            { key: 'sampleRate', label: 'Sample Rate fs (kHz)', min: 16, max: 48, step: 4, default: 44, unit: ' kHz' },
            { key: 'bitVis', label: 'Visualised Quantisation Bits', min: 2, max: 6, step: 1, default: 4, unit: '-bit' }
        ],
        presets: [
            { label: 'CD Standard Safe (8 kHz @ 44 kHz fs)', values: { sigFreq: 8, sampleRate: 44, bitVis: 5 } },
            { label: 'Nyquist Limit Boundary (22 kHz @ 44 kHz)', values: { sigFreq: 22, sampleRate: 44, bitVis: 5 } },
            { label: 'Foldback Aliasing! (28 kHz @ 40 kHz → 12 kHz Alias)', values: { sigFreq: 28, sampleRate: 40, bitVis: 5 } },
            { label: '2-Bit Severe Quantisation Distortion (4 Steps)', values: { sigFreq: 6, sampleRate: 44, bitVis: 2 } }
        ],
        getReadouts(p) {
            const nyquist = p.sampleRate / 2;
            const isAliasing = p.sigFreq > nyquist;
            const perceived = isAliasing ? Math.abs(p.sampleRate - p.sigFreq) : p.sigFreq;
            const levels = Math.pow(2, p.bitVis);
            const dynRange = p.bitVis * 6;
            return [
                { label: 'Nyquist Limit (fs/2)', value: `${nyquist.toFixed(1)} kHz` },
                { label: 'Reconstructed Pitch', value: isAliasing ? `ALIAS @ ${perceived.toFixed(1)} kHz!` : `${perceived.toFixed(1)} kHz (Accurate)` },
                { label: `Steps (2^${p.bitVis})`, value: `${levels} discrete levels` },
                { label: 'Approx Dynamic Range', value: `~${dynRange} dB (16-bit = 96 dB)` }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3.4, 2.0, -1.55, 0.85, 'rgba(148,163,184,0.13)');

            const nyquist = p.sampleRate / 2;
            const isAliasing = p.sigFreq > nyquist;
            const levels = Math.pow(2, p.bitVis);

            // True Analogue Wave in rear plane (Z = -0.75)
            const anaPts = [];
            const cycles = (p.sigFreq / 10) * 1.6;
            for (let i = 0; i <= 110; i++) {
                const u = i / 110;
                const x = -3.1 + u * 6.2;
                const y = Math.sin(u * TWO_PI * cycles - t * 1.8) * 1.15;
                anaPts.push([x, y, -0.75]);
            }
            vp.drawPolyline(anaPts, 'rgba(148,163,184,0.55)', 1.5);
            vp.drawLabel([-2.2, 1.45, -0.75], `Analogue Input (${p.sigFreq} kHz)`, '#94a3b8');

            // Discrete Sample & Quantised Staircase Pillars in front plane (Z = +0.55)
            const numSamples = Math.max(8, Math.round((p.sampleRate / 48) * 26));
            const stairPts = [];
            for (let s = 0; s <= numSamples; s++) {
                const u = s / numSamples;
                const x = -3.1 + u * 6.2;
                const rawY = Math.sin(u * TWO_PI * cycles - t * 1.8);
                const qNorm = Math.round(((rawY + 1) * 0.5) * (levels - 1)) / (levels - 1);
                const qY = (qNorm * 2 - 1) * 1.15;

                // Sample stem from axis
                vp.drawLine([x, 0, 0.55], [x, qY, 0.55], 'rgba(224,159,62,0.5)', 1.2);
                // Error vector between true analogue Z=-0.75 and quantised Z=+0.55
                vp.drawLine([x, rawY * 1.15, -0.75], [x, qY, 0.55], 'rgba(92,158,173,0.32)', 1, [2, 2]);
                vp.drawPoint([x, qY, 0.55], 3.0, '#e09f3e');

                if (s < numSamples) {
                    const nextX = -3.1 + ((s + 1) / numSamples) * 6.2;
                    stairPts.push([x, qY, 0.55], [nextX, qY, 0.55]);
                }
            }
            vp.drawPolyline(stairPts, '#e09f3e', 2.0);

            // If Aliasing occurs (sigFreq > fs/2), render phantom foldback wave in bright coral!
            if (isAliasing) {
                const aliasFreq = Math.abs(p.sampleRate - p.sigFreq);
                const aliasCycles = (aliasFreq / 10) * 1.6;
                const aliasPts = [];
                for (let i = 0; i <= 90; i++) {
                    const u = i / 90;
                    const x = -3.1 + u * 6.2;
                    const y = -Math.sin(u * TWO_PI * aliasCycles + t * 1.8) * 1.15;
                    aliasPts.push([x, y, 0.55]);
                }
                vp.drawPolyline(aliasPts, '#d95d39', 2.6);
                vp.drawLabel([0, -1.42, 0.55], `FOLDBACK ALIAS GENERATED AT ${aliasFreq} kHz! (Exceeds Nyquist ${nyquist} kHz)`, '#d95d39');
            }

            vp._drawHudBadge(
                '3D ADC SAMPLE-AND-HOLD & QUANTISATION LATTICE',
                'Amber pillars = Quantised PCM samples | Dashed bridges = Quantisation error | Coral = Alias foldback'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 05: 3D MULTI-SAMPLER KEYZONE, VELOCITY LAYER & LOOP MATRIX
       ---------------------------------------------------------------------- */
    L05: {
        title: '3D MULTI-SAMPLER KEYZONE × VELOCITY LAYER × LOOP ARCHITECTURE',
        defaultYaw: -0.60,
        defaultPitch: 0.46,
        defaultZoom: 0.98,
        controls: [
            { key: 'midiNote', label: 'Played MIDI Note (36=C1 to 84=C5)', min: 36, max: 84, step: 1, default: 60, unit: '' },
            { key: 'velocity', label: 'Played MIDI Velocity (1–127)', min: 1, max: 127, step: 1, default: 96, unit: '' },
            { key: 'velLayers', label: 'Velocity Layers Mapped', min: 1, max: 4, step: 1, default: 3, unit: '' }
        ],
        presets: [
            { label: 'Soft Rhodes pp (Note 60, Vel 28)', values: { midiNote: 60, velocity: 28, velLayers: 3 } },
            { label: 'Barking Rhodes ff (Note 64, Vel 118)', values: { midiNote: 64, velocity: 118, velLayers: 4 } },
            { label: 'Single-Sample Stretched (Machine-Gun Risk!)', values: { midiNote: 79, velocity: 110, velLayers: 1 } }
        ],
        getReadouts(p) {
            const zones = [
                { name: 'Low Zone (C1–B1)', min: 36, max: 47, root: 42 },
                { name: 'Mid-Low (C2–B2)', min: 48, max: 59, root: 54 },
                { name: 'Mid-High (C3–B3)', min: 60, max: 71, root: 66 },
                { name: 'High Zone (C4–C5)', min: 72, max: 84, root: 78 }
            ];
            const z = zones.find(zItem => p.midiNote >= zItem.min && p.midiNote <= zItem.max) || zones[2];
            const semiShift = p.midiNote - z.root;
            const speedRatio = Math.pow(2, semiShift / 12);
            const layerIdx = Math.min(p.velLayers, Math.floor(((p.velocity - 1) / 127) * p.velLayers) + 1);
            return [
                { label: 'Active Keyzone', value: `${z.name} (Root ${z.root})` },
                { label: 'Velocity Layer', value: `Layer ${layerIdx} of ${p.velLayers} (Vel ${p.velocity})` },
                { label: 'Pitch Shift', value: `${semiShift >= 0 ? '+' : ''}${semiShift} st` },
                { label: 'Resample Speed', value: `${speedRatio.toFixed(2)}× (${(100 / speedRatio).toFixed(0)}% length)` }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3.2, 2.2, -1.45, 0.8, 'rgba(148,163,184,0.13)');

            // 4 Keyzones along X (-2.8 to +2.8), Velocity Layers stacked along Y (-1.3 to +1.2), Sample Length along Z
            const zoneBounds = [
                { min: 36, max: 47, x0: -2.8, x1: -1.4, label: 'C1–B1' },
                { min: 48, max: 59, x0: -1.4, x1: 0.0, label: 'C2–B2' },
                { min: 60, max: 71, x0: 0.0, x1: 1.4, label: 'C3–B3' },
                { min: 72, max: 84, x0: 1.4, x1: 2.8, label: 'C4–C5' }
            ];

            const activeLayer = Math.min(p.velLayers - 1, Math.floor(((p.velocity - 1) / 127) * p.velLayers));
            const layerH = 2.2 / p.velLayers;

            zoneBounds.forEach((zb) => {
                const cx = (zb.x0 + zb.x1) * 0.5;
                const inZone = p.midiNote >= zb.min && p.midiNote <= zb.max;
                vp.drawLabel([cx, -1.65, 1.25], zb.label, inZone ? '#e09f3e' : '#94a3b8');

                for (let l = 0; l < p.velLayers; l++) {
                    const cy = -1.25 + (l + 0.5) * layerH;
                    const isHit = inZone && l === activeLayer;
                    const stroke = isHit ? '#e09f3e' : 'rgba(148,163,184,0.28)';
                    const fill = isHit ? 'rgba(224,159,62,0.28)' : 'rgba(30,41,59,0.25)';
                    const depthZ = isHit ? 1.85 : 1.35;
                    vp.drawWireBox(cx, cy, 0, 1.28, layerH * 0.86, depthZ, stroke, fill);

                    if (isHit) {
                        // Draw animated loop sustain region inside active 3D sample cell
                        const playheadZ = -0.8 + ((t * 1.1) % 1.6);
                        vp.drawLine([zb.x0 + 0.1, cy, playheadZ], [zb.x1 - 0.1, cy, playheadZ], '#3da598', 2.4);
                    }
                }
            });

            // Axis legends
            vp.drawLabel([0, 1.45, 0], `Triggered: MIDI Note ${p.midiNote} | Velocity ${p.velocity} (01${p.velocity.toString(2).padStart(7, '0').slice(1)})`, '#e09f3e');
            vp._drawHudBadge(
                '3D MULTI-SAMPLER KEYZONE × VELOCITY MATRIX',
                'X-Axis = Pitch Keyzones | Y-Axis = Velocity Timbre Layers | Z-Axis = Sample Playback & Loop Crossfade'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 06: 3D SUBTRACTIVE SYNTHESIS HARMONIC-CUTOFF WATERFALL
       ---------------------------------------------------------------------- */
    L06: {
        title: '3D SUBTRACTIVE SYNTHESIS HARMONIC SPECTRUM × VCF CUTOFF × ADSR',
        defaultYaw: -0.66,
        defaultPitch: 0.45,
        defaultZoom: 0.98,
        controls: [
            { key: 'waveType', label: 'VCO Waveform (0=Saw, 1=Square, 2=Triangle)', min: 0, max: 2, step: 1, default: 0, unit: '' },
            { key: 'cutoff', label: 'VCF Low-Pass Cutoff Harmonic', min: 1.5, max: 16.0, step: 0.5, default: 6.5, unit: '× f0' },
            { key: 'resonance', label: 'VCF Resonance Q', min: 0.7, max: 8.0, step: 0.3, default: 3.2, unit: '' },
            { key: 'poles', label: 'Filter Slope Poles (1=6, 2=12, 4=24 dB/oct)', min: 1, max: 4, step: 1, default: 4, unit: '' }
        ],
        presets: [
            { label: 'Moog 24dB/oct Acid Bass (Saw + High Q)', values: { waveType: 0, cutoff: 4.5, resonance: 6.2, poles: 4 } },
            { label: 'Hollow Clarinet Pad (Square Odd Harmonics)', values: { waveType: 1, cutoff: 7.0, resonance: 1.3, poles: 2 } },
            { label: 'Warm Sub Flute (Triangle + Gentle 12dB)', values: { waveType: 2, cutoff: 3.5, resonance: 1.0, poles: 2 } }
        ],
        getReadouts(p) {
            const names = ['Sawtooth (All Harmonics 1/n)', 'Square (Odd Harmonics Only 1/n)', 'Triangle (Odd Harmonics 1/n²)'];
            const slope = p.poles * 6;
            return [
                { label: 'Oscillator', value: names[p.waveType] || names[0] },
                { label: 'Filter Slope', value: `${slope} dB/octave (${p.poles}-pole)` },
                { label: 'Cutoff fc', value: `${p.cutoff.toFixed(1)} × Fundamental` },
                { label: 'Resonance Peak', value: p.resonance > 5.5 ? `Self-Oscillating (Q=${p.resonance.toFixed(1)})` : `Q = ${p.resonance.toFixed(1)}` }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3.2, 2.2, -1.45, 0.8, 'rgba(148,163,184,0.13)');

            const harmonics = 14;
            const timeSlices = 10;

            for (let ti = 0; ti < timeSlices; ti++) {
                const uTime = ti / (timeSlices - 1); // 0 = Attack peak, 1 = Release tail
                const env = uTime < 0.18 ? (uTime / 0.18) : Math.max(0.15, 1.0 - (uTime - 0.18) * 0.85);
                const dynCutoff = Math.max(1.2, p.cutoff * (0.45 + 0.75 * env));
                const z = -1.9 + uTime * 3.8;

                const slicePts = [];
                for (let h = 1; h <= harmonics; h++) {
                    const x = -3.0 + ((h - 1) / (harmonics - 1)) * 6.0;
                    let rawAmp = 0;
                    if (p.waveType === 0) rawAmp = 1 / h;
                    else if (p.waveType === 1) rawAmp = (h % 2 === 1) ? (1 / h) : 0.02;
                    else rawAmp = (h % 2 === 1) ? (1 / (h * h)) : 0.01;

                    // Filter transfer gain |H(f)|
                    const ratio = h / dynCutoff;
                    let filtGain = 1 / Math.sqrt(1 + Math.pow(ratio, 2 * p.poles));
                    const resDist = Math.abs(h - dynCutoff);
                    if (resDist < 1.3) {
                        filtGain += (p.resonance - 0.7) * 0.18 * Math.exp(-resDist * 2.1);
                    }

                    const y = -1.45 + Math.min(2.65, rawAmp * filtGain * env * 2.55);
                    slicePts.push([x, y, z]);
                    if (ti === 1 && rawAmp > 0.03) {
                        vp.drawLine([x, -1.45, z], [x, y, z], h <= dynCutoff ? '#e09f3e' : '#5c9ead', 2.4);
                    }
                }
                const col = ti === 1 ? '#e09f3e' : `rgba(61, 165, 152, ${(0.72 - uTime * 0.45).toFixed(2)})`;
                vp.drawPolyline(slicePts, col, ti === 1 ? 2.2 : 1.15);
            }

            // Cutoff plane marker
            const cutX = -3.0 + ((Math.min(harmonics, p.cutoff) - 1) / (harmonics - 1)) * 6.0;
            vp.drawLine([cutX, -1.45, -2.0], [cutX, 1.35, -2.0], '#d95d39', 1.8, [4, 3]);
            vp.drawLabel([cutX, 1.5, -2.0], `fc (-3 dB)`, '#d95d39');
            vp.drawLabel([-3.0, -1.7, 2.1], 'f0 (1st)', '#cbd5e1');
            vp.drawLabel([2.8, -1.7, 2.1], '14th Harm', '#cbd5e1');

            vp._drawHudBadge(
                '3D HARMONIC WATERFALL (FREQUENCY × ADSR TIME × AMPLITUDE)',
                'X = Harmonic partials (1f–14f) | Z = Envelope evolution | Coral dashed = VCF Cutoff fc'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 07: 3D SPECTRAL MIX STAGE (PAN × FREQUENCY × DEPTH)
       ---------------------------------------------------------------------- */
    L07: {
        title: '3D SPECTRAL MIX ALLOCATION STAGE & COMPLEMENTARY EQ UNMASKING',
        defaultYaw: -0.50,
        defaultPitch: 0.38,
        defaultZoom: 0.98,
        controls: [
            { key: 'unmaskEq', label: 'Complementary EQ Carving', min: 0.0, max: 1.0, step: 0.05, default: 0.8, unit: '' },
            { key: 'hpfClean', label: 'High-Pass Non-Bass Tracks', min: 0.0, max: 1.0, step: 0.1, default: 1.0, unit: '' },
            { key: 'stereoSpread', label: 'Rhythm Guitar L/R Panning', min: 0.0, max: 1.0, step: 0.05, default: 0.85, unit: '' }
        ],
        presets: [
            { label: 'Cluttered Amateur Mix (Severe Low-Mid Masking!)', values: { unmaskEq: 0.0, hpfClean: 0.0, stereoSpread: 0.15 } },
            { label: 'Pocketed Broadcast Mix (Surgical EQ + LCR Width)', values: { unmaskEq: 0.95, hpfClean: 1.0, stereoSpread: 0.90 } }
        ],
        getReadouts(p) {
            const clash = (1 - p.unmaskEq) * 65 + (1 - p.hpfClean) * 35;
            return [
                { label: 'Kick / Bass Pocket', value: p.unmaskEq > 0.5 ? 'Kick 60 Hz / Bass 115 Hz Split' : '60–120 Hz Muddy Collision!' },
                { label: 'Sub-100 Hz Rumble', value: p.hpfClean > 0.5 ? 'HPF Cleared on Vox/Gtrs' : 'Low-End Build-up Masking Kick' },
                { label: 'Vocal 3 kHz Clarity', value: p.unmaskEq > 0.5 ? 'Unmasked (Gtrs Carved & Panned)' : 'Masked by Centre Guitars' },
                { label: 'Masking Index', value: `${clash.toFixed(0)}% Spectral Overlap` }
            ];
        },
        render(vp, p, t) {
            // 3D Mix Cube: X = Left/Right Pan, Y = Frequency (20Hz bottom to 20kHz top), Z = Dry Front to Wet Rear
            vp.drawWireBox(0, 0, 0, 5.4, 3.2, 3.6, 'rgba(203,213,225,0.38)');
            vp.drawLabel([-2.7, -1.78, 1.85], 'HARD LEFT', '#94a3b8');
            vp.drawLabel([0, -1.78, 1.85], 'CENTRE (MONO)', '#e09f3e');
            vp.drawLabel([2.7, -1.78, 1.85], 'HARD RIGHT', '#94a3b8');
            vp.drawLabel([-2.95, 1.55, -1.8], '20 kHz', '#94a3b8');
            vp.drawLabel([-2.95, -1.5, -1.8], '20 Hz', '#94a3b8');

            const gtrPan = 0.25 + p.stereoSpread * 1.95;
            const gtrLowLift = p.hpfClean * 0.45;
            const kickY = -1.22;
            const bassY = -1.18 + p.unmaskEq * 0.46;

            const elements = [
                { name: 'Kick (60Hz)', x: 0, y: kickY, z: 1.0, wx: 0.85, wy: 0.5, wz: 0.7, col: 'rgba(224,159,62,0.42)', stroke: '#e09f3e' },
                { name: 'Bass', x: 0, y: bassY, z: 0.75, wx: 1.05, wy: 0.55, wz: 0.75, col: p.unmaskEq < 0.35 ? 'rgba(217,93,57,0.52)' : 'rgba(61,165,152,0.38)', stroke: p.unmaskEq < 0.35 ? '#d95d39' : '#3da598' },
                { name: 'Lead Vocal', x: 0, y: 0.38, z: 1.15, wx: 0.9, wy: 0.95 - p.hpfClean * 0.2, wz: 0.65, col: 'rgba(248,250,252,0.32)', stroke: '#f8fafc' },
                { name: 'Gtr L', x: -gtrPan, y: -0.05 + gtrLowLift * 0.5, z: 0.15, wx: 0.85, wy: 1.25 - gtrLowLift, wz: 0.8, col: 'rgba(92,158,173,0.34)', stroke: '#5c9ead' },
                { name: 'Gtr R', x: gtrPan, y: 0.02 + gtrLowLift * 0.5, z: 0.15, wx: 0.85, wy: 1.25 - gtrLowLift, wz: 0.8, col: 'rgba(92,158,173,0.34)', stroke: '#5c9ead' },
                { name: 'OH / Reverb', x: 0, y: 1.15, z: -1.05, wx: 4.4, wy: 0.55, wz: 1.1, col: 'rgba(167,139,250,0.18)', stroke: '#94a3b8' }
            ];

            elements.forEach(el => {
                const pulse = 1 + Math.sin(t * 3 + el.x) * 0.03;
                vp.drawWireBox(el.x, el.y, el.z, el.wx * pulse, el.wy, el.wz, el.stroke, el.col);
                vp.drawLabel([el.x, el.y + el.wy * 0.58, el.z], el.name, el.stroke);
            });

            vp._drawHudBadge(
                '3D MIX BOX (X = STEREO PAN · Y = FREQUENCY · Z = REVERB DEPTH)',
                'Unmasking separates Kick/Bass vertically (Y), HPFs remove sub-mud, LCR panning opens vocal centre'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 08: 3D COMPRESSOR & SIDECHAIN ENVELOPE SCULPTOR
       ---------------------------------------------------------------------- */
    L08: {
        title: '3D TRANSIENT ENVELOPE & SIDECHAIN GAIN-REDUCTION TOPOLOGY',
        defaultYaw: -0.56,
        defaultPitch: 0.40,
        defaultZoom: 1.0,
        controls: [
            { key: 'threshold', label: 'Threshold (dBFS)', min: -36, max: -4, step: 2, default: -20, unit: ' dB' },
            { key: 'ratio', label: 'Compression Ratio (R:1)', min: 1, max: 12, step: 1, default: 4, unit: ':1' },
            { key: 'attackMs', label: 'Attack Time (ms)', min: 1, max: 60, step: 2, default: 25, unit: ' ms' },
            { key: 'releaseMs', label: 'Release Time (ms)', min: 30, max: 400, step: 15, default: 120, unit: ' ms' }
        ],
        presets: [
            { label: 'Punchy Drum Snap (28ms Slow Attack, 4:1)', values: { threshold: -18, ratio: 4, attackMs: 28, releaseMs: 90 } },
            { label: 'Clamped Peak Control (1ms Fast Attack, 8:1)', values: { threshold: -22, ratio: 8, attackMs: 1, releaseMs: 150 } },
            { label: 'Over-Compressed Pumping (-34dB, Fast Release)', values: { threshold: -34, ratio: 10, attackMs: 3, releaseMs: 35 } }
        ],
        getReadouts(p) {
            const peakIn = -3;
            const over = Math.max(0, peakIn - p.threshold);
            const steadyGr = over * (1 - 1 / p.ratio);
            return [
                { label: 'Threshold / Ratio', value: `${p.threshold} dB @ ${p.ratio}:1` },
                { label: 'Max Gain Reduction', value: `-${steadyGr.toFixed(1)} dB` },
                { label: 'Transient Behaviour', value: p.attackMs >= 18 ? 'Punch Preserved (Slow Attack)' : 'Transient Clamped (Fast Attack)' },
                { label: 'Crest Factor Impact', value: p.attackMs >= 18 ? 'Increased Initial Snap' : 'Reduced Peak-to-RMS Crest' }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3.3, 2.0, -1.45, 0.85, 'rgba(148,163,184,0.13)');

            const N = 84;
            const dryPts = [];
            const grPts = [];
            const compPts = [];

            const threshNorm = 1 + p.threshold / 40; // -40dB=0, 0dB=1
            let currentGr = 0;
            const atkCoeff = Math.exp(-1 / Math.max(1.2, p.attackMs * 0.22));
            const relCoeff = Math.exp(-1 / Math.max(2.0, p.releaseMs * 0.08));

            for (let i = 0; i <= N; i++) {
                const u = i / N;
                const x = -3.15 + u * 6.3;
                // Two drum hits along timeline
                const hit1 = u >= 0.12 ? Math.exp(-(u - 0.12) * 8.5) : 0;
                const hit2 = u >= 0.56 ? Math.exp(-(u - 0.56) * 7.2) * 0.88 : 0;
                const envIn = Math.min(1.0, 0.14 + hit1 * 0.85 + hit2 * 0.82);

                const targetGr = envIn > threshNorm ? (envIn - threshNorm) * (1 - 1 / p.ratio) : 0;
                if (targetGr > currentGr) {
                    currentGr = atkCoeff * currentGr + (1 - atkCoeff) * targetGr;
                } else {
                    currentGr = relCoeff * currentGr + (1 - relCoeff) * targetGr;
                }

                const envOut = Math.max(0, envIn - currentGr);
                dryPts.push([x, -1.4 + envIn * 2.45, -1.05]);
                grPts.push([x, 1.25 - currentGr * 2.45, 0.0]);
                compPts.push([x, -1.4 + envOut * 2.45, 1.05]);
            }

            // Threshold reference ribbon
            const thY = -1.4 + threshNorm * 2.45;
            vp.drawLine([-3.15, thY, -1.05], [3.15, thY, -1.05], 'rgba(217,93,57,0.7)', 1.3, [4, 4]);
            vp.drawLine([-3.15, thY, 1.05], [3.15, thY, 1.05], 'rgba(217,93,57,0.7)', 1.3, [4, 4]);

            vp.drawPolyline(dryPts, 'rgba(148,163,184,0.75)', 1.8);
            vp.drawPolyline(grPts, '#d95d39', 2.1);
            vp.drawPolyline(compPts, '#e09f3e', 2.5);

            vp.drawLabel([-2.1, 1.25, -1.05], '1. Uncompressed Input', '#94a3b8');
            vp.drawLabel([0.0, 1.48, 0.0], '2. Gain Reduction Trace (GR)', '#d95d39');
            vp.drawLabel([2.0, 1.15, 1.05], '3. Compressed Output', '#e09f3e');

            vp._drawHudBadge(
                '3D DYNAMIC ENVELOPE SCULPTOR (INPUT · GAIN REDUCTION · OUTPUT)',
                'Notice how slow Attack (>20 ms) lets the leading drum transient pass untouched before GR clamps sustain'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 09: 3D REVERB IMPULSE REFLECTION FIELD (PRE-DELAY, ER, TAIL)
       ---------------------------------------------------------------------- */
    L09: {
        title: '3D REVERB IMPULSE RESPONSE FIELD (DIRECT · PRE-DELAY · ER · TAIL)',
        defaultYaw: -0.58,
        defaultPitch: 0.42,
        defaultZoom: 0.98,
        controls: [
            { key: 'preDelay', label: 'Pre-Delay Time (ms)', min: 0, max: 120, step: 5, default: 35, unit: ' ms' },
            { key: 'decaySec', label: 'Decay Time RT60 (s)', min: 0.4, max: 4.5, step: 0.2, default: 2.2, unit: ' s' },
            { key: 'hfDamp', label: 'High-Frequency Damping', min: 0.1, max: 0.95, step: 0.05, default: 0.45, unit: '' },
            { key: 'gated', label: '1980s Noise Gate on Reverb Tail', min: 0, max: 1, step: 1, default: 0, unit: '' }
        ],
        presets: [
            { label: 'Vocal Plate (45ms Pre-Delay, Smooth Tail)', values: { preDelay: 45, decaySec: 2.4, hfDamp: 0.35, gated: 0 } },
            { label: 'Tight Drum Room (8ms Pre-Delay, 0.7s)', values: { preDelay: 8, decaySec: 0.7, hfDamp: 0.65, gated: 0 } },
            { label: '1980s Phil Collins Gated Snare Reverb!', values: { preDelay: 15, decaySec: 3.2, hfDamp: 0.20, gated: 1 } }
        ],
        getReadouts(p) {
            return [
                { label: 'Dry/Wet Separation', value: p.preDelay >= 30 ? `${p.preDelay} ms (Clear Vocal Transients)` : `${p.preDelay} ms (Fused Haas Zone)` },
                { label: 'RT60 Decay', value: p.gated ? `Truncated @ ~280 ms (Gated Non-Linear!)` : `${p.decaySec.toFixed(1)} s Exponential` },
                { label: 'Air Absorption', value: p.hfDamp > 0.6 ? 'Dark Warm Hall' : 'Bright Reflective Plate' },
                { label: 'Aux Return Rule', value: '100% Wet on Post-Fader Aux Bus' }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3.3, 1.9, -1.45, 0.85, 'rgba(148,163,184,0.13)');

            // Time runs X: -3.0 (0 ms) to +3.1. Z = Stereo spread (-1.5 L to +1.5 R). Y = Reflection amplitude.
            const directX = -2.85;
            vp.drawLine([directX, -1.45, 0], [directX, 1.45, 0], '#f8fafc', 3.2);
            vp.drawPoint([directX, 1.45, 0], 5, '#f8fafc', 'Direct Dry (0 ms)', '#f8fafc');

            const pdOffset = (p.preDelay / 120) * 1.35;
            const erStart = directX + 0.22 + pdOffset;

            // Pre-delay gap bracket
            vp.drawLine([directX, -1.32, 0], [erStart, -1.32, 0], '#e09f3e', 2.0, [3, 3]);
            vp.drawLabel([(directX + erStart) * 0.5, -1.58, 0], `Pre-Delay (${p.preDelay}ms)`, '#e09f3e');

            // Discrete Early Reflections (stereo spikes)
            for (let i = 0; i < 9; i++) {
                const x = erStart + i * 0.13;
                const z = Math.sin(i * 2.3) * 1.1;
                const amp = (0.85 - i * 0.05) * 1.9;
                vp.drawLine([x, -1.45, z], [x, -1.45 + amp, z], '#3da598', 2.0);
                vp.drawPoint([x, -1.45 + amp, z], 3, '#3da598');
            }
            vp.drawLabel([erStart + 0.45, 0.72, 0], 'Early Reflections (Room Size Cue)', '#3da598');

            // Dense Late Reverberant Tail Ribbons across Stereo & Frequency Damping
            const tailStart = erStart + 1.15;
            for (let band = -3; band <= 3; band++) {
                const z = band * 0.42;
                const pts = [];
                for (let k = 0; k <= 34; k++) {
                    const u = k / 34;
                    const x = tailStart + u * (3.1 - tailStart);
                    if (x > 3.1) break;
                    let decay = Math.exp(-u * (4.2 / p.decaySec) * (1 + Math.abs(band) * p.hfDamp * 0.35));
                    if (p.gated && u > 0.38) {
                        decay *= Math.max(0, 1 - (u - 0.38) * 12);
                    }
                    const shimmer = 1 + Math.sin(k * 3.7 + band * 1.9 + t * 2) * 0.12;
                    pts.push([x, -1.45 + decay * 1.55 * shimmer, z]);
                }
                vp.drawPolyline(pts, p.gated ? 'rgba(217,93,57,0.72)' : 'rgba(224,159,62,0.62)', 1.4);
            }

            vp._drawHudBadge(
                '3D REVERB IMPULSE ANATOMY (TIME × STEREO WIDTH × AMPLITUDE)',
                'White = Dry Direct | Teal = Discrete Early Reflections | Amber/Coral = Diffuse Late Reverb Tail'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 10: 3D STEREO SOUNDSTAGE, HAAS ITD & MONO CORRELATION DOME
       ---------------------------------------------------------------------- */
    L10: {
        title: '3D STEREO IMAGING, HAAS PRECEDENCE & MONO COMPATIBILITY DOME',
        defaultYaw: -0.46,
        defaultPitch: 0.44,
        defaultZoom: 1.0,
        controls: [
            { key: 'wideningMode', label: 'Technique (0=ILD Pan, 1=Haas Delay, 2=180° Phase, 3=Double-Track)', min: 0, max: 3, step: 1, default: 1, unit: '' },
            { key: 'haasMs', label: 'Haas Right-Channel Delay (ms)', min: 1, max: 35, step: 1, default: 18, unit: ' ms' },
            { key: 'monoCheck', label: 'Engage Master Mono Check Sum (L+R)', min: 0, max: 1, step: 1, default: 0, unit: '' }
        ],
        presets: [
            { label: 'Standard Pan-Pot ILD (Mono Safe +1.0)', values: { wideningMode: 0, haasMs: 12, monoCheck: 0 } },
            { label: 'Haas Widening 18ms (Check Mono Comb Filter!)', values: { wideningMode: 1, haasMs: 18, monoCheck: 1 } },
            { label: '180° Polarity Widener (Total Mono Dropout!)', values: { wideningMode: 2, haasMs: 10, monoCheck: 1 } },
            { label: 'True Double-Tracking (Wide & 100% Mono Safe!)', values: { wideningMode: 3, haasMs: 15, monoCheck: 0 } }
        ],
        getReadouts(p) {
            const modes = ['Amplitude Pan Pot (ILD)', `Haas Precedence Delay (${p.haasMs} ms ITD)`, '180° Out-of-Phase Widener', 'True Performance Double-Tracking'];
            const corr = [0.85, 0.25, -1.0, 0.65][p.wideningMode];
            const monoResult = [
                'Clean Balanced Sum (-3 dB Pan Law)',
                `Metallic Comb Filtering! (Nulls every ${(1000 / p.haasMs).toFixed(0)} Hz)`,
                'COMPLETE CANCELLATION (-∞ dB Disappears!)',
                'Full, Thick & Phase-Safe Mono Sum'
            ][p.wideningMode];
            return [
                { label: 'Stereo Mechanism', value: modes[p.wideningMode] },
                { label: 'Phase Correlation', value: `${corr >= 0 ? '+' : ''}${corr.toFixed(2)}` },
                { label: 'Mono Compatibility', value: monoResult },
                { label: 'Sub-120 Hz Rule', value: 'Keep Kick & Sub Mono-Centred' }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3.0, 2.2, -1.35, 0.75, 'rgba(148,163,184,0.13)');

            // Semicircular stereo soundstage arc
            const arcPts = [];
            for (let i = 0; i <= 32; i++) {
                const a = (i / 32) * Math.PI;
                arcPts.push([-Math.cos(a) * 2.7, -1.35, -Math.sin(a) * 2.2 + 0.6]);
            }
            vp.drawPolyline(arcPts, 'rgba(224,159,62,0.5)', 1.6);

            // 3D Goniometer / Lissajous Phase Cloud in centre
            const lissPts = [];
            for (let i = 0; i <= 120; i++) {
                const ph = (i / 120) * TWO_PI * 3 + t * 2.6;
                let L = Math.sin(ph);
                let R = L;
                if (p.wideningMode === 0) { L *= 0.85; R *= 0.55; }
                else if (p.wideningMode === 1) { R = Math.sin(ph - p.haasMs * 0.18); }
                else if (p.wideningMode === 2) { R = -L; }
                else { R = Math.sin(ph * 1.01 + 0.9) * 0.92; }

                if (p.monoCheck) {
                    const mono = (L + R) * 0.5;
                    L = mono;
                    R = mono;
                }

                const mid = (L + R) * 0.68;
                const side = (L - R) * 0.95;
                lissPts.push([side * 1.45, -0.15 + mid * 1.15, Math.cos(i * 0.15) * 0.45]);
            }
            const traceCol = (p.wideningMode === 2 && p.monoCheck) ? '#d95d39' : '#3da598';
            vp.drawPolyline(lissPts, traceCol, 2.0);

            // Mid (+Y) and Side (X) vector axes
            vp.drawLine([0, -1.35, 0], [0, 1.35, 0], 'rgba(224,159,62,0.55)', 1.2, [3, 3]);
            vp.drawLine([-2.3, -0.15, 0], [2.3, -0.15, 0], 'rgba(217,93,57,0.45)', 1.2, [3, 3]);
            vp.drawLabel([0, 1.5, 0], 'MID (M = L+R Mono Sum)', '#e09f3e');
            vp.drawLabel([2.25, -0.35, 0], 'SIDE (S = L−R)', '#d95d39');

            if (p.wideningMode === 2 && p.monoCheck) {
                vp.drawLabel([0, 0.0, 0], '180° OUT-OF-PHASE SIGNAL VANISHED IN MONO!', '#d95d39');
            }

            vp._drawHudBadge(
                '3D MID/SIDE VECTORSCOPE & STEREO SOUNDSTAGE',
                'Vertical = Mono-safe Mid energy | Horizontal = Side anti-phase width | Toggle Mono Sum to audit cancellation'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 11: 3D QUESTION 6 SIGNAL-CHAIN & PEDALBOARD DIAGNOSTIC LAB
       ---------------------------------------------------------------------- */
    L11: {
        title: '3D QUESTION 6 SIGNAL-FLOW & FX ORDER DIAGNOSTIC INSPECTOR',
        defaultYaw: -0.48,
        defaultPitch: 0.38,
        defaultZoom: 0.98,
        controls: [
            { key: 'reverbFirst', label: 'Chain Order (0=Dist→Rev Standard, 1=Rev→Dist Flawed!)', min: 0, max: 1, step: 1, default: 0, unit: '' },
            { key: 'cabSim', label: 'Guitar Speaker Cab Sim / LPF (0=Missing Fizz!, 1=Active)', min: 0, max: 1, step: 1, default: 1, unit: '' },
            { key: 'gatePos', label: 'Noise Gate Placement (0=Pre-FX Clean, 1=Post-Reverb Chops Tail!)', min: 0, max: 1, step: 1, default: 0, unit: '' }
        ],
        presets: [
            { label: 'Optimal Studio Guitar Chain (High AO4 Justification)', values: { reverbFirst: 0, cabSim: 1, gatePos: 0 } },
            { label: 'Examiner Trap #1: Reverb BEFORE Heavy Distortion!', values: { reverbFirst: 1, cabSim: 1, gatePos: 0 } },
            { label: 'Examiner Trap #2: DI Overdrive into Desk WITHOUT Cab Sim!', values: { reverbFirst: 0, cabSim: 0, gatePos: 0 } },
            { label: 'Examiner Trap #3: Hard Gate AFTER Reverb!', values: { reverbFirst: 0, cabSim: 1, gatePos: 1 } }
        ],
        getReadouts(p) {
            const issues = [];
            if (p.reverbFirst) issues.push('Reverb compressed/clipped into muddy fuzz');
            if (!p.cabSim) issues.push('Harsh >5kHz harmonic fizz (no speaker roll-off)');
            if (p.gatePos) issues.push('Gate abruptly chops natural reverb decay');
            return [
                { label: 'Signal Chain', value: p.reverbFirst ? 'Hi-Z → Reverb → Distortion → Out' : 'Hi-Z → Gate → Distortion → Reverb → Cab' },
                { label: 'AO3 Identification', value: `${3 - issues.length}/3 Optimal Stages` },
                { label: 'AO4 Sonic Verdict', value: issues.length === 0 ? 'Articulate Lead Tone & Natural Tail' : issues[0] },
                { label: 'Exam Strategy', value: 'Always critique Insert Order in Q6!' }
            ];
        },
        render(vp, p, t) {
            vp.drawFloorGrid(3.5, 1.8, -1.35, 0.85, 'rgba(148,163,184,0.13)');

            const blocks = p.reverbFirst
                ? [
                    { name: '1. Hi-Z Guitar', col: '#94a3b8', ok: true },
                    { name: '2. Hall Reverb', col: '#d95d39', ok: false },
                    { name: '3. Fuzz Clip', col: '#d95d39', ok: false },
                    { name: p.cabSim ? '4. 4x12 Cab LPF' : '4. NO CAB SIM!', col: p.cabSim ? '#3da598' : '#d95d39', ok: !!p.cabSim }
                ]
                : [
                    { name: p.gatePos ? '1. Overdrive' : '1. Noise Gate', col: '#3da598', ok: true },
                    { name: p.gatePos ? '2. Hall Reverb' : '2. Overdrive', col: '#e09f3e', ok: true },
                    { name: p.gatePos ? '3. GATE (CHOPS!)' : '3. Hall Reverb', col: p.gatePos ? '#d95d39' : '#3da598', ok: !p.gatePos },
                    { name: p.cabSim ? '4. 4x12 Cab LPF' : '4. NO CAB SIM!', col: p.cabSim ? '#3da598' : '#d95d39', ok: !!p.cabSim }
                ];

            blocks.forEach((b, idx) => {
                const x = -2.55 + idx * 1.7;
                vp.drawWireBox(x, -0.25, 0, 1.25, 0.72, 0.95, b.col, b.ok ? 'rgba(61,165,152,0.18)' : 'rgba(217,93,57,0.28)');
                vp.drawLabel([x, 0.35, 0], b.name, b.col);
                if (idx < blocks.length - 1) {
                    vp.drawLine([x + 0.65, -0.25, 0], [x + 1.05, -0.25, 0], '#e09f3e', 2.2);
                }
            });

            // Live 3D output waveform preview above chain
            const wavePts = [];
            for (let i = 0; i <= 80; i++) {
                const u = i / 80;
                const x = -3.1 + u * 6.2;
                let y = Math.sin(u * 22 - t * 5) * Math.exp(-u * 1.4);
                if (p.reverbFirst) y = Math.tanh((y + Math.sin(u * 55) * 0.45) * 4.2) * 0.55;
                else y = Math.tanh(y * 2.5) * 0.52;
                if (!p.cabSim) y += Math.sin(u * 130 - t * 14) * 0.16;
                if (p.gatePos && u > 0.52) y = 0;
                wavePts.push([x, 1.05 + y * 0.55, 0]);
            }
            vp.drawPolyline(wavePts, (p.reverbFirst || !p.cabSim || p.gatePos) ? '#d95d39' : '#e09f3e', 2.0);

            vp._drawHudBadge(
                '3D QUESTION 6 SIGNAL-PATH & INSERT-ORDER DIAGNOSTIC',
                'Examiners deliberately hide flawed routing in Figure 1 — inspect chain order, cab filtering & gate position!'
            );
        }
    },

    /* ----------------------------------------------------------------------
       LESSON 12: 3D Q6 COMPARATIVE STUDIO (1960s 3-MIC vs MODERN 10-MIC DRUMS)
       ---------------------------------------------------------------------- */
    L12: {
        title: '3D QUESTION 6 COMPARISON: 1960s 3-MIC GLYN JOHNS vs 2020s 10-MIC DRUMS',
        defaultYaw: -0.62,
        defaultPitch: 0.44,
        defaultZoom: 0.98,
        controls: [
            { key: 'eraSetup', label: 'Figure Mode (0=1960s 3-Mic Glyn Johns, 1=2020s Close-Mic)', min: 0, max: 1, step: 1, default: 0, unit: '' },
            { key: 'ohEquidistant', label: 'Snare-to-Overhead Equidistance (d1 = d2)', min: 0, max: 1, step: 1, default: 1, unit: '' },
            { key: 'roomSpill', label: 'Show Spill / Isolation Vectors', min: 0, max: 1, step: 1, default: 1, unit: '' }
        ],
        presets: [
            { label: 'Figure 2: Late-1960s 3-Mic Cohesive Kit (Equidistant OHs)', values: { eraSetup: 0, ohEquidistant: 1, roomSpill: 1 } },
            { label: '1960s Phase Error! (Unequal Snare-to-OH Path d1 ≠ d2)', values: { eraSetup: 0, ohEquidistant: 0, roomSpill: 1 } },
            { label: 'Figure 1: 2020s 10-Mic Close-Miked Rock Kit (High Separation)', values: { eraSetup: 1, ohEquidistant: 1, roomSpill: 1 } }
        ],
        getReadouts(p) {
            return [
                { label: 'Active Setup', value: p.eraSetup ? '2020s Close-Mic (10 Channels + Gates/EQ)' : '1960s Minimalist 3-Mic (Glyn Johns)' },
                { label: 'Snare Phase Center', value: p.ohEquidistant ? 'd1 = d2 (Dead-Centre Coherent Snare)' : 'd1 ≠ d2 (Comb-Filtered Skewed Snare!)' },
                { label: 'AO4 Advantage', value: p.eraSetup ? 'Individual EQ/Gate/Pan Punch per Drum' : 'Natural Acoustic Blend, Zero Multi-Mic Bleed Wars' },
                { label: 'AO4 Limitation', value: p.eraSetup ? 'Heavy Cymbal Spill, Snare Bot Ø & Comb Risk' : 'Cannot Isolate/Gate/Re-balance Individual Toms' }
            ];
        },
        render(vp, p) {
            vp.drawFloorGrid(3.2, 2.4, -1.45, 0.8, 'rgba(148,163,184,0.13)');

            // 3D Drum Kit Pieces: Kick (0, -0.9, 0.3), Snare (-0.55, -0.7, -0.35), Rack Tom (-0.25, -0.35, 0.15), Floor Tom (0.75, -0.8, -0.2)
            const snare = [-0.55, -0.65, -0.35];
            const kick = [0.0, -0.95, 0.35];
            const rack = [-0.25, -0.35, 0.15];
            const floor = [0.75, -0.8, -0.2];

            vp.drawWireBox(kick[0], kick[1], kick[2], 0.85, 0.85, 0.75, '#e09f3e', 'rgba(224,159,62,0.22)');
            vp.drawWireBox(snare[0], snare[1], snare[2], 0.52, 0.26, 0.52, '#f8fafc', 'rgba(248,250,252,0.25)');
            vp.drawWireBox(rack[0], rack[1], rack[2], 0.42, 0.3, 0.42, '#5c9ead', 'rgba(92,158,173,0.22)');
            vp.drawWireBox(floor[0], floor[1], floor[2], 0.56, 0.55, 0.56, '#5c9ead', 'rgba(92,158,173,0.22)');

            if (p.eraSetup === 0) {
                // 1960s Glyn Johns: Overhead 1 directly above snare, Overhead 2 out past floor tom at EQUAL distance d1=d2 from snare!
                const oh1 = [-0.55, 0.75, -0.35]; // d1 = 1.40 units
                const oh2 = p.ohEquidistant ? [0.82, -0.25, -0.35] : [1.45, 0.15, 0.25];
                const kickMic = [0.0, -0.95, 1.25];

                vp.drawPoint(oh1, 5.5, '#3da598', 'OH 1 (Top LDC)', '#3da598');
                vp.drawPoint(oh2, 5.5, p.ohEquidistant ? '#3da598' : '#d95d39', p.ohEquidistant ? 'OH 2 (Side LDC, d1=d2)' : 'OH 2 (d1≠d2 Phase Skew!)', p.ohEquidistant ? '#3da598' : '#d95d39');
                vp.drawPoint(kickMic, 5.5, '#e09f3e', 'Outer Kick Mic', '#e09f3e');

                if (p.roomSpill) {
                    vp.drawLine(snare, oh1, '#3da598', 1.8, [4, 3]);
                    vp.drawLine(snare, oh2, p.ohEquidistant ? '#3da598' : '#d95d39', 1.8, [4, 3]);
                }
            } else {
                // 2020s 10-Mic Close Setup
                const mics = [
                    { pos: [-0.55, -0.35, -0.35], label: 'Snare Top (57)', col: '#3da598' },
                    { pos: [-0.55, -1.02, -0.35], label: 'Snare Bot (Ø)', col: '#e09f3e' },
                    { pos: [0.0, -0.95, 0.45], label: 'Kick In', col: '#e09f3e' },
                    { pos: [0.0, -0.95, 0.95], label: 'Kick Sub', col: '#3da598' },
                    { pos: [-0.25, -0.05, 0.15], label: 'Rack Close', col: '#5c9ead' },
                    { pos: [0.75, -0.35, -0.2], label: 'Floor Close', col: '#5c9ead' },
                    { pos: [-1.15, 0.95, 0.0], label: 'OH L', col: '#f8fafc' },
                    { pos: [1.15, 0.95, 0.0], label: 'OH R', col: '#f8fafc' }
                ];
                mics.forEach(m => {
                    vp.drawPoint(m.pos, 4.5, m.col, m.label, m.col);
                    if (p.roomSpill) {
                        vp.drawLine(snare, m.pos, 'rgba(217,93,57,0.25)', 1, [2, 3]);
                    }
                });
            }

            vp._drawHudBadge(
                '3D QUESTION 6 COMPARATIVE DRUM CAPTURE (1960s vs 2020s)',
                'Compare natural room cohesion & d1=d2 phase geometry (1960s) vs close-mic punch, gating & bleed management (2020s)'
            );
        }
    }
};
