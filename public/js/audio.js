// Sound effects: short recorded CC0 samples (see public/sounds/CREDITS.md) played through Web Audio.
// Respects the mute setting. A sample that is not decoded yet is skipped silently.

import { settings } from './storage.js';

const FILES = ['x', 'x-off', 'violate', 'button', 'cat1', 'cat2', 'cat3', 'win'];
// Category gain, relative to the master gain. Samples are already loudness-matched.
const CATEGORY_GAIN = { x: 1, soft: 0.8, ui: 0.7, cat: 1, win: 0.9 };

let ctx = null;
let master = null;
let enabled = true;
const categories = {};
const raw = new Map(); // name -> Promise<ArrayBuffer | null>
const buffers = new Map(); // name -> AudioBuffer

export function setEnabled(v) { enabled = !!v; }

// Fetch the bytes right away (no gesture needed); decoding waits for the AudioContext.
for (const name of FILES) {
  const url = new URL(`../sounds/${name}.mp3`, import.meta.url);
  raw.set(name, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
}

function decodeAll() {
  if (!ctx) return;
  for (const [name, bytes] of raw) {
    if (buffers.has(name)) continue;
    bytes.then((ab) => {
      if (!ab || buffers.has(name)) return null;
      return ctx.decodeAudioData(ab.slice(0));
    }).then((buf) => { if (buf) buffers.set(name, buf); }).catch(() => {});
  }
}

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.7;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
    for (const [cat, g] of Object.entries(CATEGORY_GAIN)) {
      categories[cat] = ctx.createGain();
      categories[cat].gain.value = g;
      categories[cat].connect(master);
    }
    decodeAll();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

/** Plays one sample: random rate (+/-4%) and gain (+/-10%), a new source per call so plays overlap. */
function play(name, category, { rate = 1, gain = 1 } = {}) {
  const buf = buffers.get(name);
  if (!enabled || !ctx || !buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
  const g = ctx.createGain();
  g.gain.value = gain * (0.9 + Math.random() * 0.2);
  src.connect(g);
  g.connect(categories[category]);
  src.onended = () => { src.disconnect(); g.disconnect(); };
  src.start();
}

const semitones = (n) => 2 ** (n / 12);
// Pentatonic ladder for drag-painting: each successive X sits a little higher.
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16];
let lastCat = -1;

export const sfx = {
  stitch() { play('x', 'x'); },
  tick(step = 0) { play('x', 'x', { rate: semitones(LADDER[Math.min(step, LADDER.length - 1)]) }); },
  cat() {
    // Never the same take twice in a row.
    let i;
    do { i = Math.floor(Math.random() * 3); } while (i === lastCat);
    lastCat = i;
    play(`cat${i + 1}`, 'cat');
  },
  remove() { play('x-off', 'soft'); },
  boop() { play('violate', 'soft', { rate: 0.85 }); },
  button() { play('button', 'ui'); },
  win() { play('win', 'win'); },
  meow() { sfx.cat(); },
};

// Debug/test hook: which samples are decoded and how long they are.
window.__michisAudio = {
  get loaded() { return Object.fromEntries([...buffers].map(([k, b]) => [k, Math.round(b.duration * 1000)])); },
  get total() { return FILES.length; },
};

export function haptic(pattern) {
  if (settings().haptics && navigator.vibrate) try { navigator.vibrate(pattern); } catch { /* ignore */ }
}
