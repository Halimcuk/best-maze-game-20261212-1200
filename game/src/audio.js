// Tiny WebAudio synth for Lumen Hedge — no audio files, fully offline.
// Soft stone steps, a glassy shard chime, a gate clunk, a win arpeggio.

let ctx = null;
let muted = false;

function ensureContext() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export function setMuted(value) {
  muted = Boolean(value);
  return muted;
}

export function isMuted() {
  return muted;
}

function tone({ freq, endFreq, type = "sine", seconds = 0.15, gain = 0.08, delay = 0 }) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + seconds);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

export function playStep() {
  tone({ freq: 190, endFreq: 120, type: "triangle", seconds: 0.07, gain: 0.035 });
}

export function playBump() {
  tone({ freq: 90, endFreq: 60, type: "square", seconds: 0.09, gain: 0.03 });
}

export function playShard(count) {
  const base = 660 + count * 110;
  tone({ freq: base, type: "sine", seconds: 0.35, gain: 0.09 });
  tone({ freq: base * 1.5, type: "sine", seconds: 0.4, gain: 0.06, delay: 0.07 });
  tone({ freq: base * 2, type: "sine", seconds: 0.5, gain: 0.04, delay: 0.14 });
}

export function playGateOpen() {
  tone({ freq: 140, endFreq: 70, type: "sawtooth", seconds: 0.45, gain: 0.05 });
  tone({ freq: 523, type: "triangle", seconds: 0.5, gain: 0.07, delay: 0.18 });
  tone({ freq: 784, type: "triangle", seconds: 0.6, gain: 0.07, delay: 0.3 });
}

export function playLocked() {
  tone({ freq: 220, type: "square", seconds: 0.12, gain: 0.04 });
  tone({ freq: 185, type: "square", seconds: 0.16, gain: 0.04, delay: 0.13 });
}

export function playLevelClear() {
  [523, 659, 784, 1046].forEach((freq, i) =>
    tone({ freq, type: "triangle", seconds: 0.45, gain: 0.08, delay: i * 0.13 }));
}

export function playWin() {
  [523, 659, 784, 1046, 784, 1046, 1318].forEach((freq, i) =>
    tone({ freq, type: "triangle", seconds: 0.55, gain: 0.085, delay: i * 0.16 }));
}
