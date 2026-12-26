// ═══════════════════════════════════════════════════════════════════
// MathQuest: Explorer Acoustic Backsound Engine (Continuous 16-Bar OST)
// Synthesizes 30-35s seamless A+B explorer compositions using Karplus-Strong
// acoustic guitar/lute, expressive pan-flute, sustained string/accordion chord pad,
// upright bass, kalimba/horn & organic drums so music flows without silent gaps.
// ═══════════════════════════════════════════════════════════════════

(function (global) {
  'use strict';

  const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return (s / 4294967296) * 2 - 1;
    };
  }

  function writeCircular(buf, totalLen, startSample, val) {
    const idx = ((startSample % totalLen) + totalLen) % totalLen;
    buf[idx] += val;
  }

  // Warm continuous sustained string / concertina chord pad across each bar (prevents silent gaps)
  function addWarmPad(buf, sr, startSec, chordMidi, durSec, gain) {
    const total = buf.length;
    const nSamples = Math.min(total - 1, Math.floor(durSec * sr));
    if (nSamples <= 200) return;
    const startIdx = Math.round(startSec * sr);
    const fadeSamples = Math.max(1, Math.min(Math.floor(sr * 0.16), Math.floor(nSamples * 0.35)));
    const freqs = chordMidi.map(midiHz);
    const invCount = 1 / Math.max(1, freqs.length);

    for (let i = 0; i < nSamples; i++) {
      const t = i / sr;
      let env = 1;
      if (i < fadeSamples) env = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeSamples);
      else if (i > nSamples - fadeSamples) {
        const k = nSamples - i;
        env = 0.5 - 0.5 * Math.cos((Math.PI * k) / fadeSamples);
      }
      let sum = 0;
      for (let c = 0; c < freqs.length; c++) {
        const ph = 2 * Math.PI * freqs[c] * t;
        // Soft warm string + gentle 2nd harmonic warmth
        sum += Math.sin(ph) * 0.8 + Math.sin(ph * 2) * 0.14;
      }
      writeCircular(buf, total, startIdx + i, sum * invCount * gain * env);
    }
  }

  // Plucked acoustic lute / folk guitar via Karplus-Strong waveguide
  function addPluck(buf, sr, startSec, midiNote, durSec, gain, brightness = 0.5, seed = 1) {
    const total = buf.length;
    const freq = midiHz(midiNote);
    const delayLen = Math.max(8, Math.round(sr / freq));
    const nSamples = Math.min(total - 1, Math.floor(durSec * sr));
    if (nSamples <= delayLen) return;

    const ring = new Float32Array(delayLen);
    const rng = makeRng(seed + midiNote * 131);
    let lp = 0;
    for (let i = 0; i < delayLen; i++) {
      lp = lp * 0.42 + rng() * 0.58;
      ring[i] = lp;
    }

    const startIdx = Math.round(startSec * sr);
    const damp = 0.9962 - (1 - brightness) * 0.0025;
    const releaseStart = Math.floor(nSamples * 0.72);
    const releaseLen = Math.max(1, nSamples - releaseStart);
    let prev = 0;

    for (let i = 0; i < nSamples; i++) {
      const idx = i % delayLen;
      const nxt = (idx + 1) % delayLen;
      const sample = (ring[idx] * (0.5 + brightness * 0.12) + ring[nxt] * (0.5 - brightness * 0.12)) * damp;
      ring[idx] = sample;
      prev = prev * 0.22 + sample * 0.78;
      const attack = i < 64 ? i / 64 : 1;
      const rel = i > releaseStart ? 1 - (i - releaseStart) / releaseLen : 1;
      writeCircular(buf, total, startIdx + i, prev * gain * attack * rel);
    }
  }

  // Expressive explorer pan-flute / pennywhistle with breath attack & natural vibrato
  function addFlute(buf, sr, startSec, midiNote, durSec, gain, seed = 7) {
    const total = buf.length;
    const freq = midiHz(midiNote);
    const nSamples = Math.min(total - 1, Math.floor(durSec * sr));
    if (nSamples <= 100) return;

    const startIdx = Math.round(startSec * sr);
    const atkSamples = Math.min(Math.floor(sr * 0.05), Math.floor(nSamples * 0.3));
    const relSamples = Math.min(Math.floor(sr * 0.11), Math.floor(nSamples * 0.4));
    const rng = makeRng(seed + midiNote * 97);
    let phase = 0;
    let breathLp = 0;

    for (let i = 0; i < nSamples; i++) {
      const t = i / sr;
      const vibRamp = Math.min(1, Math.max(0, (t - 0.09) / 0.15));
      const f = freq * (1 + 0.0055 * vibRamp * Math.sin(2 * Math.PI * 5.2 * t));
      phase += (2 * Math.PI * f) / sr;

      let env = 1;
      if (i < atkSamples) env = i / Math.max(1, atkSamples);
      else if (i > nSamples - relSamples) env = (nSamples - i) / Math.max(1, relSamples);
      env = Math.pow(Math.max(0, env), 0.85);

      const core = Math.sin(phase) * 0.8 + Math.sin(phase * 2) * 0.15 + Math.sin(phase * 3) * 0.05;
      breathLp = breathLp * 0.72 + rng() * 0.28;
      const airy = breathLp * (t < 0.08 ? 0.12 : 0.04);
      writeCircular(buf, total, startIdx + i, (core + airy) * gain * env);
    }
  }

  // Warm upright acoustic bass
  function addBass(buf, sr, startSec, midiNote, durSec, gain) {
    const total = buf.length;
    const freq = midiHz(midiNote);
    const nSamples = Math.min(total - 1, Math.floor(durSec * sr));
    if (nSamples <= 64) return;
    const startIdx = Math.round(startSec * sr);
    const atk = Math.min(Math.floor(sr * 0.015), Math.floor(nSamples * 0.2));

    for (let i = 0; i < nSamples; i++) {
      const t = i / sr;
      const envAtk = i < atk ? i / Math.max(1, atk) : 1;
      const envDec = Math.exp(-t * 2.6);
      const envEnd = i > nSamples - 240 ? (nSamples - i) / 240 : 1;
      const w = 2 * Math.PI * freq * t;
      const val = Math.sin(w) * 0.82 + Math.sin(w * 2) * 0.18 * Math.exp(-t * 5);
      writeCircular(buf, total, startIdx + i, val * gain * envAtk * envDec * envEnd);
    }
  }

  // Warm marimba / kalimba mallet
  function addKalimba(buf, sr, startSec, midiNote, durSec, gain) {
    const total = buf.length;
    const freq = midiHz(midiNote);
    const nSamples = Math.min(total - 1, Math.floor(durSec * sr));
    if (nSamples <= 64) return;
    const startIdx = Math.round(startSec * sr);
    const atk = Math.min(Math.floor(sr * 0.01), nSamples);

    for (let i = 0; i < nSamples; i++) {
      const t = i / sr;
      const envAtk = i < atk ? i / Math.max(1, atk) : 1;
      const envEnd = i > nSamples - 220 ? (nSamples - i) / 220 : 1;
      const w = 2 * Math.PI * freq * t;
      const body = Math.sin(w) * Math.exp(-t * 2.4) + 0.24 * Math.sin(w * 4) * Math.exp(-t * 22);
      writeCircular(buf, total, startIdx + i, body * gain * envAtk * envEnd);
    }
  }

  // Heroic French Horn / Brass for Battle / Duel
  function addHorn(buf, sr, startSec, midiNote, durSec, gain) {
    const total = buf.length;
    const freq = midiHz(midiNote);
    const nSamples = Math.min(total - 1, Math.floor(durSec * sr));
    if (nSamples <= 64) return;
    const startIdx = Math.round(startSec * sr);
    const atk = Math.min(Math.floor(sr * 0.032), Math.floor(nSamples * 0.35));
    const rel = Math.min(Math.floor(sr * 0.09), Math.floor(nSamples * 0.4));
    let lp = 0;

    for (let i = 0; i < nSamples; i++) {
      const t = i / sr;
      let env = 1;
      if (i < atk) env = i / Math.max(1, atk);
      else if (i > nSamples - rel) env = (nSamples - i) / Math.max(1, rel);
      const w = 2 * Math.PI * freq * t;
      const raw = Math.sin(w) * 0.65 + Math.sin(w * 2) * 0.32 + Math.sin(w * 3) * 0.18 + Math.sin(w * 4) * 0.08;
      lp = lp * 0.52 + raw * 0.48;
      writeCircular(buf, total, startIdx + i, lp * gain * env * Math.exp(-t * 1.1));
    }
  }

  function addPercussion(buf, sr, startSec, kind, gain, seed = 3) {
    const total = buf.length;
    const startIdx = Math.round(startSec * sr);
    if (kind === 'kick' || kind === 'tom') {
      const dur = kind === 'kick' ? 0.18 : 0.13;
      const f0 = kind === 'kick' ? 122 : 165;
      const f1 = kind === 'kick' ? 46 : 74;
      const n = Math.min(total - 1, Math.floor(dur * sr));
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const f = f1 + (f0 - f1) * Math.exp(-t * 28);
        phase += (2 * Math.PI * f) / sr;
        const env = (i < 90 ? i / 90 : 1) * Math.exp(-t * (kind === 'kick' ? 15 : 22));
        writeCircular(buf, total, startIdx + i, Math.sin(phase) * gain * env);
      }
    } else if (kind === 'rim' || kind === 'shaker') {
      const dur = kind === 'rim' ? 0.042 : 0.052;
      const n = Math.min(total - 1, Math.floor(dur * sr));
      const rng = makeRng(seed + Math.round(startSec * 100));
      let y1 = 0;
      let y2 = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const tap = Math.sin(2 * Math.PI * (kind === 'rim' ? 760 : 1850) * t) * 0.35 + rng() * 0.65;
        y1 = y1 * 0.58 + tap * 0.42;
        y2 = y2 * 0.62 + (tap - y1) * 0.38;
        const env = Math.exp(-t * (kind === 'rim' ? 95 : 72));
        writeCircular(buf, total, startIdx + i, y2 * gain * env);
      }
    }
  }

  // Seamless circular acoustic hall reverb + warm soft-saturation leveling (keeps RMS lush without transient crushing)
  function polishAndNormalize(dry, sr) {
    const len = dry.length;
    const out = new Float32Array(len);
    const d1 = Math.floor(sr * 0.067);
    const d2 = Math.floor(sr * 0.113);
    const d3 = Math.floor(sr * 0.179);

    for (let i = 0; i < len; i++) {
      const i1 = (i - d1 + len) % len;
      const i2 = (i - d2 + len) % len;
      const i3 = (i - d3 + len) % len;
      const wet = dry[i] * 0.85 + (dry[i1] * 0.16 + dry[i2] * 0.11 + dry[i3] * 0.07);
      // Warm analog-style soft limiter keeps sustain/melody present alongside drum transients
      out[i] = Math.tanh(wet * 1.45);
    }

    let peak = 0;
    for (let i = 0; i < len; i++) {
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }
    const targetPeak = 0.82;
    if (peak > 0.001) {
      const norm = targetPeak / peak;
      for (let i = 0; i < len; i++) out[i] *= norm;
    }
    return out;
  }

  // 16-Bar (128 Eighth-Note Steps) Multi-Section Explorer Soundtracks (~30-38s seamless loops)
  const SCORES = {
    // 1. Adventure: Heroic Expedition in D Dorian (Section A: Voyage + Section B: Horizon Lift)
    adventure: {
      bpm: 112,
      leadInst: 'flute',
      padGain: 0.17,
      chords: [
        // Section A (Bars 1-8)
        [50, 57, 62, 65], // Dm
        [48, 55, 60, 64], // C
        [46, 53, 58, 62], // Bb
        [48, 55, 60, 64], // C -> A7
        [50, 57, 62, 65], // Dm
        [53, 60, 65, 69], // F
        [43, 50, 55, 59], // G (Dorian bright lift)
        [45, 52, 57, 61], // A7
        // Section B (Bars 9-16: High Horizon Chorus)
        [46, 53, 58, 62], // Bb
        [48, 55, 60, 64], // C
        [50, 57, 62, 65], // Dm
        [45, 52, 57, 60], // Am
        [46, 53, 58, 62], // Bb
        [53, 60, 65, 69], // F
        [43, 50, 55, 59], // G
        [45, 52, 57, 61]  // A7 turnaround to Dm
      ],
      bar4Alt: [45, 52, 57, 61],
      melody: [
        // Verse A
        [0, 74, 2], [2, 77, 1], [3, 79, 2], [5, 81, 3],
        [8, 79, 2], [10, 76, 2], [12, 72, 3.8],
        [16, 74, 2], [18, 70, 2], [20, 77, 2], [22, 74, 2],
        [24, 76, 3], [27, 74, 1], [28, 73, 3.8],
        [32, 74, 2], [34, 81, 2], [36, 79, 2], [38, 77, 2],
        [40, 81, 2.5], [43, 84, 1.5], [44, 81, 2], [46, 79, 2],
        [48, 83, 2], [50, 81, 2], [52, 79, 2], [54, 74, 2],
        [56, 76, 3.6], [60, 69, 2], [62, 73, 2],
        // Chorus B (Heroic Sail Soar!)
        [64, 77, 2], [66, 81, 2], [68, 82, 2], [70, 81, 2],
        [72, 79, 2], [74, 76, 2], [76, 72, 3.8],
        [80, 74, 2], [82, 77, 1.5], [84, 81, 2.5], [86, 79, 2],
        [88, 76, 3.6], [92, 72, 2], [94, 74, 2],
        [96, 77, 2], [98, 79, 2], [100, 82, 2], [102, 81, 2],
        [104, 84, 3], [107, 81, 1], [108, 77, 3.8],
        [112, 79, 2], [114, 83, 2], [116, 86, 2], [118, 83, 2],
        [120, 81, 3.6], [124, 76, 2], [126, 73, 2]
      ],
      drumStyle: 'expedition'
    },

    // 2. Game (Open World, Snakes & Kasir): Lively Harbor & Plaza in G Mixolydian (16 bars)
    game: {
      bpm: 120,
      leadInst: 'flute',
      padGain: 0.16,
      chords: [
        [43, 50, 55, 59], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 59],
        [43, 50, 55, 59], [41, 48, 53, 57], [50, 57, 60, 66], [43, 50, 55, 59],
        [48, 55, 60, 64], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55],
        [48, 55, 60, 64], [41, 48, 53, 57], [50, 57, 60, 66], [43, 50, 55, 59]
      ],
      melody: [
        [0, 79, 1.8], [2, 83, 1], [3, 86, 2], [5, 84, 1.5], [7, 83, 1],
        [8, 81, 2], [10, 77, 2], [12, 81, 2], [14, 79, 2],
        [16, 76, 2], [18, 79, 1.5], [20, 84, 2], [22, 83, 2],
        [24, 79, 3.2], [28, 74, 2], [30, 79, 2],
        [32, 83, 1.8], [34, 86, 1.5], [36, 89, 2], [38, 86, 2],
        [40, 84, 2], [42, 81, 2], [44, 77, 2], [46, 81, 2],
        [48, 81, 2], [50, 84, 1.5], [52, 83, 1.5], [54, 78, 2],
        [56, 79, 3.8], [60, 74, 1.5], [62, 76, 2],
        // Bridge B
        [64, 84, 2], [66, 83, 1.5], [68, 79, 2.5], [70, 84, 2],
        [72, 81, 2], [74, 77, 2], [76, 81, 2], [78, 79, 2],
        [80, 79, 2], [82, 83, 2], [84, 86, 2], [86, 83, 2],
        [88, 79, 3.5], [92, 76, 2], [94, 79, 2],
        [96, 84, 2], [98, 88, 2], [100, 86, 2], [102, 84, 2],
        [104, 81, 2], [106, 77, 2], [108, 81, 2], [110, 79, 2],
        [112, 78, 2], [114, 81, 2], [116, 86, 2], [118, 81, 2],
        [120, 79, 4], [124, 74, 2], [126, 78, 2]
      ],
      drumStyle: 'folk'
    },

    // 3. Lab & Teacher: Lush Acoustic Observatory & Exploration (continuous pad + flowing arpeggio, 16 bars)
    lab: {
      bpm: 102,
      leadInst: 'kalimba',
      padGain: 0.21,
      chords: [
        [40, 47, 52, 55], [48, 55, 59, 64], [43, 50, 55, 59], [50, 57, 62, 66],
        [40, 47, 52, 55], [45, 52, 57, 60], [48, 55, 60, 64], [50, 57, 62, 66],
        [48, 55, 59, 64], [43, 50, 55, 59], [45, 52, 57, 60], [40, 47, 52, 55],
        [48, 55, 59, 64], [45, 52, 57, 60], [50, 57, 62, 66], [47, 54, 59, 63]
      ],
      melody: [
        [0, 76, 2.5], [2, 79, 2], [4, 78, 2], [6, 74, 2.5],
        [8, 76, 2.8], [11, 79, 2.5], [14, 83, 2.5],
        [16, 79, 2.5], [19, 76, 2.2], [21, 74, 2.8],
        [24, 78, 3.6], [28, 74, 3.6],
        [32, 76, 2.2], [34, 83, 2.2], [36, 81, 2.2], [38, 79, 2.2],
        [40, 76, 2.8], [43, 79, 2.5], [46, 81, 2.5],
        [48, 84, 2.5], [50, 83, 2.2], [52, 79, 2.2], [54, 76, 2.5],
        [56, 78, 4], [60, 74, 3.6],
        // Section B
        [64, 79, 2.5], [66, 83, 2.2], [68, 84, 2.5], [70, 83, 2],
        [72, 79, 2.5], [74, 78, 2.2], [76, 79, 3.8],
        [80, 81, 2.5], [82, 84, 2], [84, 83, 2.5], [86, 81, 2],
        [88, 79, 3.6], [92, 76, 3.6],
        [96, 79, 2.5], [98, 83, 2.2], [100, 84, 2.5], [102, 79, 2],
        [104, 81, 2.5], [106, 83, 2], [108, 84, 3.5],
        [112, 81, 2.5], [114, 78, 2.2], [116, 74, 2.5], [118, 78, 2],
        [120, 75, 4], [124, 78, 3.5]
      ],
      drumStyle: 'calm'
    },

    // 4. Battle (Duel, Escape, Quiz): Driving Pirate/Heroic Chase in E Minor (16 bars)
    battle: {
      bpm: 132,
      leadInst: 'horn',
      padGain: 0.17,
      chords: [
        [40, 47, 52, 55], [48, 55, 60, 64], [50, 57, 62, 66], [47, 54, 59, 62],
        [40, 47, 52, 55], [48, 55, 60, 64], [45, 52, 57, 60], [47, 54, 59, 63],
        [48, 55, 60, 64], [50, 57, 62, 66], [40, 47, 52, 55], [47, 54, 59, 62],
        [48, 55, 60, 64], [45, 52, 57, 60], [47, 54, 59, 63], [40, 47, 52, 55]
      ],
      melody: [
        [0, 76, 2], [2, 79, 1], [3, 83, 2], [5, 81, 1.5], [7, 79, 1],
        [8, 79, 2], [10, 76, 2], [12, 84, 2], [14, 83, 2],
        [16, 81, 2], [18, 83, 1.5], [20, 78, 2.5], [23, 74, 1],
        [24, 78, 3], [28, 79, 2], [30, 81, 2],
        [32, 83, 2], [34, 86, 1.5], [36, 88, 2.5], [39, 86, 1],
        [40, 84, 2], [42, 83, 1.5], [44, 79, 2], [46, 84, 2],
        [48, 81, 2], [50, 79, 1.5], [52, 76, 2], [54, 81, 2],
        [56, 83, 3.2], [60, 78, 2], [62, 75, 2],
        // Chorus B
        [64, 84, 2], [66, 83, 1.5], [68, 81, 2], [70, 79, 2],
        [72, 86, 2], [74, 83, 1.5], [76, 81, 2.5], [78, 78, 2],
        [80, 79, 2], [82, 83, 2], [84, 88, 2.5], [86, 86, 2],
        [88, 83, 3], [92, 79, 2], [94, 78, 2],
        [96, 84, 2], [98, 86, 1.5], [100, 88, 2], [102, 84, 2],
        [104, 81, 2], [106, 84, 2], [108, 83, 2], [110, 81, 2],
        [112, 83, 2.5], [115, 81, 1.5], [116, 78, 2], [118, 75, 2],
        [120, 76, 3.8], [124, 79, 2], [126, 75, 2]
      ],
      drumStyle: 'battle'
    }
  };

  function renderScoreSamples(themeName, sampleRate) {
    const score = SCORES[themeName] || SCORES.adventure;
    const stepSec = 60 / score.bpm / 2;
    const totalSteps = 128;
    const totalSamples = Math.round(totalSteps * stepSec * sampleRate);
    const dry = new Float32Array(totalSamples);

    for (let s = 0; s < totalSteps; s++) {
      const bar = Math.floor(s / 8);
      const beatInBar = s % 8;
      let chord = score.chords[bar] || score.chords[0];
      if (bar === 3 && beatInBar >= 4 && score.bar4Alt) chord = score.bar4Alt;
      const t = s * stepSec;

      // 0. Continuous Warm Expedition Chord Pad (keeps sound alive smoothly across every bar)
      if (beatInBar === 0) {
        addWarmPad(dry, sampleRate, t, chord.slice(0, 3), stepSec * 8.15, score.padGain || 0.16);
      }

      // 1. Upright Acoustic Bass
      if (beatInBar === 0 || (score.drumStyle === 'battle' && (beatInBar === 3 || beatInBar === 6)) || (score.drumStyle !== 'battle' && beatInBar === 4)) {
        const bassGain = score.drumStyle === 'calm' ? 0.25 : 0.29;
        addBass(dry, sampleRate, t, chord[0], stepSec * 3.6, bassGain);
      }

      // 2. Acoustic Guitar / Lute Arpeggio & Strum
      if (score.drumStyle === 'calm') {
        const noteIdx = [0, 1, 2, 3, 2, 1, 3, 2][beatInBar];
        addPluck(dry, sampleRate, t, chord[noteIdx] + 12, stepSec * 4.2, 0.16, 0.42, s + 11);
      } else if (score.drumStyle === 'battle') {
        if (beatInBar === 0 || beatInBar === 2 || beatInBar === 3 || beatInBar === 5 || beatInBar === 6) {
          const strumNotes = beatInBar === 0 ? [1, 2, 3] : [2, 3];
          strumNotes.forEach((ci, k) => {
            addPluck(dry, sampleRate, t + k * 0.012, chord[ci] + 12, stepSec * 2.2, 0.12, 0.62, s * 3 + k);
          });
        }
      } else {
        if (beatInBar === 0 || beatInBar === 2 || beatInBar === 3 || beatInBar === 5 || beatInBar === 6) {
          const pat = [1, 2, 3, 2, 3][beatInBar === 0 ? 0 : (beatInBar === 2 ? 1 : (beatInBar === 3 ? 2 : (beatInBar === 5 ? 3 : 4)))];
          addPluck(dry, sampleRate, t, chord[pat] + 12, stepSec * 2.9, 0.16, 0.48, s * 5 + pat);
          if (beatInBar === 0) {
            addPluck(dry, sampleRate, t + 0.016, chord[2] + 12, stepSec * 3.2, 0.11, 0.42, s + 19);
          }
        }
      }

      // 3. Organic Frame Drum & Wooden Percussion
      if (score.drumStyle === 'expedition') {
        if (beatInBar === 0) addPercussion(dry, sampleRate, t, 'kick', 0.22, s);
        else if (beatInBar === 3 || beatInBar === 6) addPercussion(dry, sampleRate, t, 'tom', 0.13, s);
        if (beatInBar === 2 || beatInBar === 6) addPercussion(dry, sampleRate, t, 'rim', 0.08, s);
        if (beatInBar % 2 === 1) addPercussion(dry, sampleRate, t, 'shaker', 0.055, s);
      } else if (score.drumStyle === 'folk') {
        if (beatInBar === 0 || beatInBar === 4) addPercussion(dry, sampleRate, t, 'kick', 0.19, s);
        if (beatInBar === 2 || beatInBar === 6) addPercussion(dry, sampleRate, t, 'rim', 0.10, s);
        addPercussion(dry, sampleRate, t, 'shaker', beatInBar % 2 === 0 ? 0.06 : 0.035, s);
      } else if (score.drumStyle === 'calm') {
        if (beatInBar === 0 || beatInBar === 4) addPercussion(dry, sampleRate, t, 'tom', beatInBar === 0 ? 0.11 : 0.07, s);
        if (beatInBar === 2 || beatInBar === 6) addPercussion(dry, sampleRate, t, 'shaker', 0.04, s);
      } else if (score.drumStyle === 'battle') {
        if (beatInBar === 0 || beatInBar === 3 || beatInBar === 4) addPercussion(dry, sampleRate, t, 'kick', beatInBar === 0 ? 0.25 : 0.19, s);
        if (beatInBar === 2 || beatInBar === 6) addPercussion(dry, sampleRate, t, 'rim', 0.11, s);
        if (beatInBar % 2 === 1) addPercussion(dry, sampleRate, t, 'shaker', 0.065, s);
      }
    }

    // 4. Hero Lead Melody
    score.melody.forEach(([sIdx, midiNote, stepsDur], idx) => {
      const t = sIdx * stepSec;
      const dur = stepsDur * stepSec * 0.96;
      if (score.leadInst === 'kalimba') {
        addKalimba(dry, sampleRate, t, midiNote, Math.max(dur, 0.45), 0.21);
        // Gentle flute shimmer on Chorus B in Lab
        if (sIdx >= 64) addFlute(dry, sampleRate, t, midiNote, dur, 0.13, idx + 71);
      } else if (score.leadInst === 'horn') {
        addHorn(dry, sampleRate, t, midiNote - 12, dur, 0.23);
        addPluck(dry, sampleRate, t, midiNote, dur * 0.92, 0.13, 0.65, idx + 50);
      } else {
        addFlute(dry, sampleRate, t, midiNote, dur, 0.21, idx + 31);
      }
    });

    return polishAndNormalize(dry, sampleRate);
  }

  global.ExplorerAudioEngine = {
    themes: Object.keys(SCORES),
    buildAudioBuffer(ctx, themeName) {
      const sr = ctx.sampleRate || 44100;
      const pcm = renderScoreSamples(themeName, sr);
      const buffer = ctx.createBuffer(1, pcm.length, sr);
      if (buffer.copyToChannel) buffer.copyToChannel(pcm, 0);
      else buffer.getChannelData(0).set(pcm);
      return buffer;
    }
  };
})(window);
