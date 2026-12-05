/* ==========================================================================
   WEB AUDIO API LIVE DEMONSTRATION ENGINE FOR COMPONENT 4 (9MT0/04)
   Synthesises safe, calibrated ~2.5-second audio demonstrations on user click
   ========================================================================== */

let audioCtx = null;
let activeStopFn = null;

function ensureCtx() {
    if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    return audioCtx;
}

export function stopAudioDemo() {
    if (activeStopFn) {
        try { activeStopFn(); } catch (_) {}
        activeStopFn = null;
    }
}

export function playLessonAudioDemo(lessonId, params = {}, onEnded = null) {
    stopAudioDemo();
    const ctx = ensureCtx();
    if (!ctx) return false;

    const now = ctx.currentTime;
    const dur = 2.6;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.22, now);
    master.gain.exponentialRampToValueAtTime(0.001, now + dur);
    master.connect(ctx.destination);

    const nodes = [master];
    const finishTimer = setTimeout(() => {
        stopAudioDemo();
        if (onEnded) onEnded();
    }, dur * 1000 + 80);

    activeStopFn = () => {
        clearTimeout(finishTimer);
        nodes.forEach(n => {
            try { if (n.stop) n.stop(); } catch (_) {}
            try { n.disconnect(); } catch (_) {}
        });
    };

    if (lessonId === 'L01') {
        // Two oscillators with phase delay (phaseDeg)
        const freq = params.freqHz || 110;
        const phaseDeg = params.phaseDeg ?? 60;
        const delaySec = ((phaseDeg / 360) / freq);
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const del = ctx.createDelay(0.1);
        const g2 = ctx.createGain();
        o1.type = 'sawtooth'; o2.type = 'sawtooth';
        o1.frequency.value = freq; o2.frequency.value = freq;
        del.delayTime.value = delaySec;
        g2.gain.value = params.amp2 ?? 1.0;
        o1.connect(master);
        o2.connect(del); del.connect(g2); g2.connect(master);
        o1.start(now); o2.start(now);
        o1.stop(now + dur); o2.stop(now + dur);
        nodes.push(o1, o2, del, g2);
    } else if (lessonId === 'L02') {
        // Comb filtering on rich harmonic chord / drum noise burst
        const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) {
            const env = Math.exp(-((i % Math.floor(ctx.sampleRate * 0.65)) / (ctx.sampleRate * 0.14)));
            d[i] = (Math.random() * 2 - 1) * env * 0.7 + Math.sin((i / ctx.sampleRate) * 2 * Math.PI * 165) * env * 0.5;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const del = ctx.createDelay(0.05);
        del.delayTime.value = Math.max(0.0001, (params.delayMs || 1.0) * 0.001);
        const gSpill = ctx.createGain();
        gSpill.gain.value = params.bleedGain ?? 0.85;
        src.connect(master);
        src.connect(del); del.connect(gSpill); gSpill.connect(master);
        src.start(now);
        nodes.push(src, del, gSpill);
    } else if (lessonId === 'L03') {
        // Clean musical tone + 50Hz mains hum (cancelled if balanced=1)
        const sig = ctx.createOscillator();
        sig.type = 'triangle';
        sig.frequency.setValueAtTime(220, now);
        sig.frequency.setValueAtTime(277.18, now + 0.8);
        sig.frequency.setValueAtTime(329.63, now + 1.6);
        sig.connect(master);
        sig.start(now); sig.stop(now + dur);
        nodes.push(sig);
        if (!params.balanced) {
            const hum = ctx.createOscillator();
            const buzz = ctx.createOscillator();
            const hg = ctx.createGain();
            hum.type = 'sine'; hum.frequency.value = 50;
            buzz.type = 'sawtooth'; buzz.frequency.value = 100;
            hg.gain.value = 0.28 * (params.humField ?? 0.7);
            hum.connect(hg); buzz.connect(hg); hg.connect(master);
            hum.start(now); buzz.start(now);
            hum.stop(now + dur); buzz.stop(now + dur);
            nodes.push(hum, buzz, hg);
        }
    } else if (lessonId === 'L04') {
        // Quantisation bit-depth stepped buffer demo
        const bits = params.bitVis || 4;
        const steps = Math.pow(2, bits);
        const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) {
            const t = i / ctx.sampleRate;
            const raw = Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 0.55);
            ch[i] = Math.round(((raw + 1) * 0.5) * (steps - 1)) / (steps - 1) * 2 - 1;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(master);
        src.start(now);
        nodes.push(src);
    } else if (lessonId === 'L06' || lessonId === 'L07') {
        // Subtractive Synth / Parametric Filter Sweep
        const osc = ctx.createOscillator();
        osc.type = params.waveType === 1 ? 'square' : (params.waveType === 2 ? 'triangle' : 'sawtooth');
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.setValueAtTime(146.83, now + 0.9);
        osc.frequency.setValueAtTime(164.81, now + 1.7);
        const flt = ctx.createBiquadFilter();
        flt.type = params.filterType === 1 ? 'highpass' : (params.filterType === 2 ? 'bandpass' : 'lowpass');
        const startF = params.cutoffHz || (params.cutoff ? params.cutoff * 110 : 900);
        flt.frequency.setValueAtTime(Math.max(80, Math.min(8000, startF * 0.45)), now);
        flt.frequency.exponentialRampToValueAtTime(Math.max(120, Math.min(9000, startF * 2.2)), now + 1.3);
        flt.frequency.exponentialRampToValueAtTime(Math.max(80, Math.min(8000, startF * 0.6)), now + dur);
        flt.Q.value = params.resonance || params.bellQ || 3.5;
        osc.connect(flt); flt.connect(master);
        osc.start(now); osc.stop(now + dur);
        nodes.push(osc, flt);
    } else if (lessonId === 'L08') {
        // Percussive hits with DynamicsCompressorNode
        const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) {
            const localT = (i / ctx.sampleRate) % 0.62;
            const punch = Math.sin(2 * Math.PI * (140 * Math.exp(-localT * 18) + 52) * localT) * Math.exp(-localT * 9);
            const body = Math.sin(2 * Math.PI * 110 * localT) * Math.exp(-localT * 3.5) * 0.45;
            ch[i] = punch + body;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = params.threshold ?? -20;
        comp.ratio.value = Math.min(20, params.ratio ?? 4);
        comp.attack.value = (params.attackMs ?? 25) * 0.001;
        comp.release.value = (params.releaseMs ?? 120) * 0.001;
        src.connect(comp); comp.connect(master);
        src.start(now);
        nodes.push(src, comp);
    } else if (lessonId === 'L09' || lessonId === 'L11') {
        // Waveshaper saturation + optional cab LPF
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(164.81, now);
        osc.frequency.setValueAtTime(196.0, now + 0.85);
        osc.frequency.setValueAtTime(220.0, now + 1.65);
        const shaper = ctx.createWaveShaper();
        const curve = new Float32Array(512);
        const drive = params.drive || 3.0;
        for (let i = 0; i < 512; i++) {
            const x = (i * 2) / 512 - 1;
            curve[i] = Math.tanh(x * drive);
        }
        shaper.curve = curve;
        const cab = ctx.createBiquadFilter();
        cab.type = 'lowpass';
        cab.frequency.value = (params.cabSim === 0) ? 16000 : 4200;
        osc.connect(shaper); shaper.connect(cab); cab.connect(master);
        osc.start(now); osc.stop(now + dur);
        nodes.push(osc, shaper, cab);
    } else {
        // Stereo Haas / Chord demonstration (L05, L10, L12)
        const merge = ctx.createChannelMerger(2);
        const oL = ctx.createOscillator();
        const oR = ctx.createOscillator();
        const delR = ctx.createDelay(0.1);
        oL.type = 'triangle'; oR.type = 'triangle';
        oL.frequency.value = 261.63;
        oR.frequency.value = params.wideningMode === 3 ? 262.8 : 261.63;
        delR.delayTime.value = (params.haasMs || 18) * 0.001;
        const invR = ctx.createGain();
        invR.gain.value = params.wideningMode === 2 ? -1 : 1;
        oL.connect(merge, 0, 0);
        oR.connect(delR); delR.connect(invR); invR.connect(merge, 0, 1);
        merge.connect(master);
        oL.start(now); oR.start(now);
        oL.stop(now + dur); oR.stop(now + dur);
        nodes.push(merge, oL, oR, delR, invR);
    }
    return true;
}
