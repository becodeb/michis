// Sound effects: short recorded CC0 samples (see public/sounds/CREDITS.md) played through Web Audio.
// Which cat / cross / win sounds are used comes from js/sound-sets.js (defaults, or what this device picked on /sonidos.html).
// Respects the mute setting. A sample that is not decoded yet is skipped silently.

import { settings } from './storage.js';
import { activeSets, filesOf, UI_FILES } from './sound-sets.js';

// Category gain, relative to the master gain. Samples are already loudness-matched per kind.
const CATEGORY_GAIN = { x: 1, soft: 0.8, ui: 0.7, cat: 1, win: 0.9 };
const active = activeSets();

let ctx = null;
let master = null;
let enabled = true;
const categories = {};
const raw = new Map(); // file -> Promise<ArrayBuffer | null>
const buffers = new Map(); // file -> AudioBuffer
const decoding = new Map(); // file -> Promise<AudioBuffer | null>

export function setEnabled(v) { enabled = !!v; }

/** Starts fetching files (no gesture needed); decoding waits for the AudioContext. */
function fetchFiles(files) {
  for (const f of files) {
    if (raw.has(f)) continue;
    raw.set(f, fetch(new URL(`../sounds/${f}`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  }
}

function decode(f) {
  if (!ctx || !raw.has(f)) return Promise.resolve(null);
  if (buffers.has(f)) return Promise.resolve(buffers.get(f));
  if (!decoding.has(f)) {
    decoding.set(f, raw.get(f).then((ab) => (ab ? ctx.decodeAudioData(ab.slice(0)) : null))
      .then((buf) => { if (buf) buffers.set(f, buf); return buf; }).catch(() => null));
  }
  return decoding.get(f);
}

const gameFiles = [...UI_FILES, ...filesOf('cat', active.cat), ...filesOf('x', active.x), ...filesOf('win', active.win)];
fetchFiles(gameFiles);

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.7;
    // a gentle safety net: the samples are quiet, quick repeats must not pump
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 18; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
    master.connect(comp);
    comp.connect(ctx.destination);
    for (const [cat, g] of Object.entries(CATEGORY_GAIN)) {
      categories[cat] = ctx.createGain();
      categories[cat].gain.value = g;
      categories[cat].connect(master);
    }
    for (const f of raw.keys()) decode(f);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

/** Makes sure these files are fetched and decoded (needs unlock() to have run). Resolves when done. */
export function preload(files) {
  fetchFiles(files);
  return Promise.all(files.map(decode)).then((all) => all.every(Boolean));
}

/** Plays one sample on a new source so plays overlap. `jitter` is the random rate spread (+/-), `when` a delay in seconds. */
function play(file, category, { rate = 1, gain = 1, jitter = 0.03, when = 0 } = {}) {
  const buf = buffers.get(file);
  if (!enabled || !ctx || !buf) return null;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate * (1 - jitter + Math.random() * 2 * jitter);
  const g = ctx.createGain();
  g.gain.value = gain * (0.92 + Math.random() * 0.16);
  src.connect(g);
  g.connect(categories[category]);
  src.onended = () => { src.disconnect(); g.disconnect(); };
  const at = ctx.currentTime + when;
  src.start(at);
  return { g, endsAt: at + buf.duration / src.playbackRate.value };
}

const semitones = (n) => 2 ** (n / 12);
const lastPicks = new Map(); // pool key -> recent files, so a take does not come back right away

/** A random take that is not one of the last picks (the last two when the pool is big enough). */
function pick(key, takes) {
  const recent = lastPicks.get(key) || [];
  const keep = takes.length >= 5 ? 2 : 1;
  const pool = takes.filter((t) => !recent.includes(t));
  const choice = pool[Math.floor(Math.random() * pool.length)] || takes[0];
  lastPicks.set(key, [...recent, choice].slice(-keep));
  return choice;
}

let lastCat = null; // the cat sound that is playing, so the win jingle can make room for it

const catSound = (set) => {
  const p = play(pick(`cat-${set.id}`, set.takes), 'cat', { gain: set.gain, jitter: 0.04 });
  if (p) lastCat = p;
};
const xTick = (set, step) => play(pick(`x-${set.id}`, set.takes), 'x', {
  rate: semitones(Math.min(3, step * set.ladder)), gain: set.gain * Math.max(0.55, 0.94 ** step),
});
const xOff = (set, step = 0) => play(set.off, 'soft', { gain: set.gain * Math.max(0.55, 0.94 ** step), jitter: 0.03 });
function winSound(set, catSet) {
  let start = 0;
  // the last cat's sound is still ringing: let it fade quickly instead of colliding with the first note
  if (lastCat && ctx && lastCat.endsAt > ctx.currentTime) {
    lastCat.g.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    start = 0.1;
  }
  play(set.file, 'win', { gain: set.gain, jitter: 0, when: start });
  // the happy cat comes in over the ring of the last note
  play(catSet.win, 'cat', { gain: 0.9 * catSet.gain, jitter: 0.02, when: start + set.catAt });
}

export const sfx = {
  stitch() { xTick(active.x, 0); },
  tick(step = 0) { xTick(active.x, step); },
  untick(step = 0) { xOff(active.x, step); },
  cat() { catSound(active.cat); },
  remove() { xOff(active.x); },
  boop() { play('violate.mp3', 'soft', { rate: 0.9 }); },
  button() { play('button.mp3', 'ui'); },
  // Jingle with the happy cat over its last note.
  win() { winSound(active.win, active.cat); },
  // Soft short "prrt": the sleeping cat on the home screen.
  meow() { play(active.cat.home, 'cat', { gain: active.cat.gain, jitter: 0.03 }); },
};

/** The same sounds for any set, used by the audition page (/sonidos.html). */
export const audition = {
  cat: catSound,
  x: xTick,
  xOff,
  win: winSound,
};

// Debug/test hook: which samples are decoded (name -> ms) and how many the game asked for.
window.__michisAudio = {
  get loaded() { return Object.fromEntries([...buffers].map(([k, b]) => [k, Math.round(b.duration * 1000)])); },
  get total() { return gameFiles.length; },
  get files() { return [...gameFiles]; },
};

export function haptic(pattern) {
  if (settings().haptics && navigator.vibrate) try { navigator.vibrate(pattern); } catch { /* ignore */ }
}
