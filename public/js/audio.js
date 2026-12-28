// Sound effects: short recorded CC0 samples (see public/sounds/CREDITS.md) played through Web Audio.
// Which cat / cross / win sounds are used comes from js/sound-sets.js (the defaults, or what this device picked on /sonidos.html).
// Every cat climbs a kill streak up to the ace.
// Respects the mute setting. A sample that is not decoded yet is skipped silently.

import { settings } from './storage.js';
import { activeSets, afterMusic, filesOf, UI_FILES, rmsOf } from './sound-sets.js';
import { UI_HAPTICS } from './haptic-sets.js';
import { plan, ACE, MEOW_JITTER, STREAK_FILES } from './streak.js';
import { advance, freshState, releaseDyad, RELEASE_GAIN } from './crosses.js';
import { lite } from './perf.js';
import { flags } from './flags.js';

// Category gain, relative to the master gain. Samples are already loudness-matched per kind.
const CATEGORY_GAIN = { x: 1, soft: 0.8, ui: 0.7, cat: 1, win: 0.9 };
let active = activeSets();

let ctx = null;
let master = null;
let reverbIn = null; // the send bus of the room reverb
let enabled = true;
const categories = {};
const raw = new Map(); // file -> Promise<ArrayBuffer | null>
const buffers = new Map(); // file -> AudioBuffer
const peaks = new Map(); // file -> loudness (RMS over the sound)
const decoding = new Map(); // file -> Promise<AudioBuffer | null>

const peakOf = (buf) => rmsOf(buf.getChannelData(0)); // one sample out of every few: it is only a ratio between takes

export function setEnabled(v) {
  enabled = !!v;
  if (!enabled) { musicStop(0.4); previewStop(0.2); } else musicStart();
}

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
      .then((buf) => { if (buf) { buffers.set(f, buf); peaks.set(f, peakOf(buf)); } return buf; }).catch(() => null));
  }
  return decoding.get(f);
}

const filesNow = () => [...UI_FILES, ...STREAK_FILES, ...filesOf('cat', active.cat), ...filesOf('x', active.x), ...filesOf('win', active.win)];
let gameFiles = filesNow();

/** The AudioContext and its bus, created once. Creating one is slow (~100 ms on a phone), so main.js does it while idle; it
 *  starts suspended and makes no sound until unlock() resumes it on a touch. */
function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.7;
  // a gentle safety net: the samples are quiet, quick repeats must not pump
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12; comp.knee.value = 18; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
  // a fast limiter after the compressor: the streak stacks several voices and must never clip
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
  master.connect(comp);
  comp.connect(lim);
  lim.connect(ctx.destination);
  buildReverb(ctx);
  for (const [cat, g] of Object.entries(CATEGORY_GAIN)) {
    categories[cat] = ctx.createGain();
    categories[cat].gain.value = g;
    categories[cat].connect(master);
  }
  return ctx;
}

/**
 * Gets the sounds ready: fetches the game's samples, creates the (suspended) context and decodes them. Nothing of this runs
 * while the first screen loads: main.js calls it when that screen is up and the browser is idle, and unlock() on the first
 * touch, whichever comes first.
 */
export function warmup() {
  fetchFiles(gameFiles);
  if (!ensureContext()) return;
  if (warming) { warmAgain = true; return; } // already going: it looks again for what was asked meanwhile
  warming = drainDecodes().finally(() => { warming = null; });
}
let warming = null;
let warmAgain = false;
/** The files in the order they are needed: a cross, then the cats, then the win, then the interface and the streak, then whatever else was asked. */
const warmOrder = () => [...new Set([...filesOf('x', active.x), ...filesOf('cat', active.cat), ...filesOf('win', active.win), ...UI_FILES, ...STREAK_FILES, ...raw.keys()])];
/** Decodes one file after the other (every decode is a main thread task of its own, so a long one never stacks on another). */
async function drainDecodes() {
  do {
    warmAgain = false;
    for (const f of warmOrder()) {
      if (!raw.has(f) || buffers.has(f)) continue;
      await decode(f);
      await new Promise((res) => setTimeout(res, 0));
    }
  } while (warmAgain);
}
/** Resolves when every sample asked for so far has been fetched (or failed). */
export const soundsSettled = () => Promise.all([...raw.values()]);

let unlocked = false;
/** A touch or key: sounds may play from now on (browsers only let a context start after one). */
export function unlock() {
  if (!ensureContext()) return;
  unlocked = true;
  warmup();
  if (ctx.state === 'suspended') ctx.resume();
  musicStart(); // the toggle was already on at load: it starts on the first touch
}

/**
 * Room reverb for the streak: ~1 s of dark decaying noise, sent to from the voices, returned quietly. Building the noise is
 * ~50k steps, so it waits for an idle moment after the first touch; until it is ready the send is simply skipped.
 */
function buildReverb(c) {
  const later = window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout: 1500 }) : (fn) => setTimeout(fn, 250);
  later(() => {
    if (c !== ctx) return;
    const verb = c.createConvolver();
    verb.buffer = impulse(c);
    const bus = c.createGain();
    const back = c.createGain();
    back.gain.value = 0.6;
    bus.connect(verb);
    verb.connect(back);
    back.connect(master);
    reverbIn = bus;
  });
}

/** About one second of decaying noise, darker as it fades (a one-pole low-pass that closes). Mono: the room does not need two. */
function impulse(c) {
  const len = Math.floor(c.sampleRate * 1.05);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let y = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const a = 0.45 - 0.33 * t; // smoothing: 0.45 at the start, 0.12 at the end
    y += a * ((Math.random() * 2 - 1) - y);
    d[i] = y * (1 - t) ** 3 * Math.min(1, i / (0.004 * c.sampleRate));
  }
  return buf;
}

/** Makes sure these files are fetched and decoded (needs unlock() to have run). Resolves when done. */
export function preload(files) {
  fetchFiles(files);
  return Promise.all(files.map(decode)).then((all) => all.every(Boolean));
}

/**
 * Plays one sample on a new source so plays overlap. `jitter` is the random rate spread (+/-), `gainJitter` the gain spread,
 * `when` a delay in seconds, `send` how much goes to the reverb.
 */
function play(file, category, { rate = 1, gain = 1, jitter = 0.03, gainJitter = 0.08, when = 0, send = 0 } = {}) {
  const buf = buffers.get(file);
  if (!enabled || !ctx || !unlocked || !buf) return null;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate * (1 - jitter + Math.random() * 2 * jitter);
  const g = ctx.createGain();
  g.gain.value = gain * (1 - gainJitter + Math.random() * 2 * gainJitter);
  src.connect(g);
  g.connect(categories[category]);
  let s = null;
  if (send > 0 && reverbIn && !lite()) { s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(reverbIn); }
  src.onended = () => { src.disconnect(); g.disconnect(); if (s) s.disconnect(); };
  const at = ctx.currentTime + when;
  src.start(at);
  const log = window.__michisAudio && window.__michisAudio.plays;
  if (log) { log.push({ file, rate: src.playbackRate.value, gain: g.gain.value, at }); if (log.length > 300) log.shift(); }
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

/** Gain that makes this take as loud (RMS) as the average take of its set, so a streak never gets quieter just because a take is softer. */
function takeNorm(set, file) {
  const all = set.takes.map((t) => peaks.get(t));
  if (!peaks.get(file) || all.some((v) => !v)) return 1;
  const mean = all.reduce((a, v) => a + v, 0) / all.length;
  return Math.min(1.3, Math.max(0.77, mean / peaks.get(file)));
}

const OOPS = [-5, -9];
const OOPS_GAIN = 1;
const OOPS_OCTAVE = 0.5;

let meows = []; // the voices of the last cat (meow + stack) and its meow, so the ace can build on it and make room for the jingle
let lastMeow = null; // {file, semis, gain, set}

/**
 * The k-th cat of n, kill-streak style (see js/streak.js): the meow climbs with every cat and layers join in.
 * Without k/n, or for a cat in conflict, it is a plain meow.
 */
function catSound(set, k, n, conflict = false) {
  const st = plan(k, n, conflict);
  const file = pick(`cat-${set.id}`, set.takes);
  const verb = st.layers ? st.layers.reverb : 0;
  const rate = semitones(st.semis);
  const meow = play(file, 'cat', { rate, gain: set.gain * st.gain * takeNorm(set, file), jitter: MEOW_JITTER, gainJitter: 0, send: verb });
  meows = meow ? [meow] : [];
  lastMeow = meow ? { file, semis: st.semis, gain: set.gain * st.gain * takeNorm(set, file), set } : null;
  const L = st.layers;
  if (!L) return;
  if (st.note !== null) {
    // low notes ring longer and add up louder with the meow: tilt them down a little
    const note = (extra, g) => play('streak/note.mp3', 'cat', { rate: semitones(st.note + extra), gain: g * 2 ** (st.note / 24), jitter: 0, gainJitter: 0, send: verb });
    note(0, L.note);
    if (L.octave) note(12, L.octave);
    if (L.fifth) note(7, L.fifth);
  }
  if (L.boom) play('streak/boom.mp3', 'cat', { gain: L.boom, jitter: 0, gainJitter: 0 });
}
// A cross plays the next note of a short low phrase on the set's first take (js/crosses.js): it hangs, restarts after a
// pause and sinks in fast runs, so dozens of crosses never tire. The cat sounds stay louder.
let crossState = freshState();
// Without the melody (a setting, see sound-sets.js) every cross is the same note with a tiny variation.
const xTick = (set, melody = active.melody) => {
  const a = advance(crossState, performance.now(), melody);
  crossState = a.state;
  play(set.takes[0], 'x', { rate: semitones(a.semis), gain: set.gain * a.gain, jitter: 0.01, gainJitter: 0.01 });
};
/** A line is about to be solved: a soft low dyad (tonic and third or fifth) on top of the cross. */
const xRelease = (key) => { for (const s of releaseDyad(key)) play('streak/note.mp3', 'x', { rate: semitones(s), gain: RELEASE_GAIN, jitter: 0.005, gainJitter: 0.01 }); };
const xOff = (set, step = 0) => play(set.off, 'soft', { gain: set.gain * Math.max(0.55, 0.94 ** step), jitter: 0.03 });
/**
 * The win jingle. With `ace` it is the end of a streak: a chord, a full boom and a stack of the last meow come first,
 * then the jingle ~0.3 s later, with the meows fading under its first note (no meow ever starts or sounds at the end of it).
 */
function winSound(set, ace = false) {
  let start = 0;
  if (ace) {
    start = ACE.jingleDelay;
    aceSound();
  }
  const now = ctx ? ctx.currentTime : 0;
  for (const m of meows) if (m.endsAt > now + start) m.g.gain.setTargetAtTime(0, now + start, 0.05);
  meows = [];
  play(set.file, 'win', { gain: set.gain, jitter: 0, gainJitter: 0.08, when: start });
  duckMusic(start);
}

function aceSound() {
  // the chord is built on the tonic note (the recorded G, which the last cat of a streak plays)
  for (const [i, s] of ACE.chord.entries()) {
    play('streak/note.mp3', 'cat', { rate: semitones(s), gain: ACE.chordGain, jitter: 0, gainJitter: 0, when: i * 0.006, send: ACE.reverb });
  }
  play('streak/boom.mp3', 'cat', { gain: ACE.boom, jitter: 0, gainJitter: 0 });
  if (lastMeow) {
    for (const c of ACE.stack) {
      const v = play(lastMeow.file, 'cat', { rate: semitones(lastMeow.semis + c.semis), gain: lastMeow.gain * c.gain, jitter: MEOW_JITTER, gainJitter: 0, when: c.delay, send: ACE.reverb });
      if (v) meows.push(v);
    }
  }
}

export const sfx = {
  stitch() { xTick(active.x, active.melody); },
  tick() { xTick(active.x, active.melody); },
  release(key = 'r0') { xRelease(key); },
  untick(step = 0) { xOff(active.x, step); },
  // `k` cats are on the board (the ones in conflict not counted), of the `n` it needs; `conflict` for a cat that breaks a rule.
  cat(k, n, conflict = false) { catSound(active.cat, k, n, conflict); },
  remove() { xOff(active.x); },
  boop() { play('violate.mp3', 'soft', { rate: 0.9 }); },
  // A cat in the wrong place: a comic "oh-oh", two low notes going down.
  // Each note carries a softer octave above it: the low one alone has almost nothing over 500 Hz, which a phone speaker drops.
  oops() { OOPS.forEach((s, k) => [[s, 1], [s + 12, OOPS_OCTAVE]].forEach(([st, g]) => play('streak/note.mp3', 'cat', { rate: semitones(st), gain: OOPS_GAIN * g, jitter: 0, gainJitter: 0, when: k * 0.11 }))); },
  // every sound with a tap of its own (UI_HAPTICS): the vibration setting is the only switch, so it also works with Sonido off
  button(tap = UI_HAPTICS.button) { haptic(tap); play('button.mp3', 'ui'); },
  // The ace: the board is solved.
  win() { winSound(active.win, true); },
  // Soft low meow: the sleeping cat on the home screen (and, each with its own pitch, the cats of the house).
  meow(semis = 0) { haptic(UI_HAPTICS.button); play(active.cat.home, 'cat', { rate: semitones(semis), gain: active.cat.gain, jitter: 0.03 }); },
  // One soft piano note, `semis` over its own pitch, in `when` seconds.
  note(semis = 0, when = 0, gain = 0.6) { play('streak/note.mp3', 'cat', { rate: semitones(semis), gain, jitter: 0, gainJitter: 0, when }); },
};

/** The same sounds for any set, used by the audition page (/sonidos.html). */
export const audition = {
  cat: catSound,
  x: (set, melody) => xTick(set, melody),
  release: xRelease,
  xOff,
  win: (set) => winSound(set, false),
  ace: (set) => winSound(set, true),
  /** Starts a looping preview of a music set (the file must be preloaded); one preview at a time, never the game's own music. */
  music: (set) => previewStart(set),
  musicStop: () => previewStop(),
};

// Debug/test hook: which samples are decoded (name -> ms) and how many the game asked for.
window.__michisAudio = {
  plays: [], // what was played, newest last: {file, rate, gain, at}
  get loaded() { return Object.fromEntries([...buffers].map(([k, b]) => [k, Math.round(b.duration * 1000)])); },
  get total() { return gameFiles.length; },
  get files() { return [...gameFiles]; },
  /** Ends the piece that plays, as if it had got to its end. */
  endMusic() { if (music) music.src.stop(); },
  get music() {
    return {
      file: music ? music.file : null, playing: !!music, loops: music ? music.src.loop : null, loopStart: music ? music.src.loopStart : null, loopEnd: music ? music.src.loopEnd : null, gain: music ? music.g.gain.value : null,
      preview: prev ? { file: prev.file, loop: prev.src.loop, loopStart: prev.src.loopStart, loopEnd: prev.src.loopEnd, duration: prev.src.buffer.duration } : null,
    };
  },
};

// ---- the background music (Settings: "Música de fondo", off by default) ----
// One looping AudioBufferSourceNode behind a gain (no per-frame work), fading in over MUSIC.fade s. It plays across screens, is
// faded out while the page is hidden and stops with Sonido or the toggle. With the toggle off its file is never fetched.
// Each file is one period of exactly the set's `loop` s with MUSIC.pad s of its own continuation on both sides (scripts/build-sounds.sh).
const MUSIC = { pad: 0.15, fade: 2, hidden: 0.5, duck: 0.18, duckIn: 0.15, duckHold: 2.6, breath: 1.5 };
let musicOn = settings().music === true;
let piece = active.music; // the set that plays now, or the next one to
let music = null; // {src, g, duck, file}: the game's music
let prev = null; // {src, g, file}: the audition on /sonidos.html

/** One looping source of a music file (already decoded), fading in; the nodes are the caller's to keep. */
function loopNodes(buf, loop) {
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.loopStart = MUSIC.pad;
  src.loopEnd = MUSIC.pad + loop;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1, t + MUSIC.fade);
  const duck = ctx.createGain(); // a light dip under the win jingle, apart from the fade
  src.connect(g);
  g.connect(duck);
  duck.connect(master);
  src.start(t, MUSIC.pad);
  return { src, g, duck };
}
function fadeOut(r, fade) {
  const t = ctx.currentTime;
  r.g.gain.cancelScheduledValues(t);
  r.g.gain.setValueAtTime(r.g.gain.value, t);
  r.g.gain.linearRampToValueAtTime(0, t + fade);
  r.src.stop(t + fade + 0.05);
  r.src.onended = () => { r.src.disconnect(); r.g.disconnect(); if (r.duck) r.duck.disconnect(); };
}

/** The three piano pieces take turns, with a breath between them; a piece picked on /sonidos.html loops alone. */
function musicStart() {
  const set = piece;
  if (!musicOn || music || !set.file || !enabled || !ctx || !unlocked || document.hidden || prev) return;
  const buf = buffers.get(set.file);
  if (!buf) { fetchFiles([set.file]); decode(set.file).then((b) => { if (b) musicStart(); }); return; }
  const r = music = { ...loopNodes(buf, set.loop), file: set.file };
  const next = afterMusic(set.id);
  if (!next) return;
  const end = ctx.currentTime + set.loop;
  r.src.loop = false;
  r.g.gain.setValueAtTime(1, end - MUSIC.fade);
  r.g.gain.linearRampToValueAtTime(0, end);
  r.src.stop(end);
  r.src.onended = () => {
    r.src.disconnect(); r.g.disconnect(); r.duck.disconnect();
    for (const m of [buffers, decoding, raw]) m.delete(set.file); // minutes of sound: only the piece that plays stays decoded
    music = null;
    piece = next;
    setTimeout(musicStart, MUSIC.breath * 1000);
  };
}
function musicStop(fade = 0.5) {
  const r = music;
  if (!r) return;
  music = null;
  fadeOut(r, fade);
}
/** The Settings toggle (and the saved value at load). */
export function setMusic(v) {
  musicOn = !!v;
  if (musicOn) musicStart(); else musicStop(0.5);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { musicStop(MUSIC.hidden); previewStop(MUSIC.hidden); } else musicStart(); });
/** The win jingle starts `when` s from now: the music dips well under it (they may be in different keys) for a couple of seconds. */
function duckMusic(when) {
  if (!music) return;
  const p = music.duck.gain; const t = ctx.currentTime + when;
  p.cancelScheduledValues(ctx.currentTime);
  p.setValueAtTime(p.value, t);
  p.linearRampToValueAtTime(MUSIC.duck, t + MUSIC.duckIn);
  p.setValueAtTime(MUSIC.duck, t + MUSIC.duckHold);
  p.linearRampToValueAtTime(1, t + MUSIC.duckHold + 1);
}

function previewStart(set) {
  previewStop(0.2);
  const buf = set && set.file && buffers.get(set.file);
  if (!buf || !enabled || !ctx || !unlocked) return;
  prev = { ...loopNodes(buf, set.loop), file: set.file };
}
function previewStop(fade = 0.4) {
  const r = prev;
  if (!r) return;
  prev = null;
  fadeOut(r, fade);
}

/** The vibration patterns chosen on this device: {cross, cat, win}. */
export const hapticPatterns = () => active.haptic;

export function haptic(pattern) {
  // Chrome refuses (and logs) a vibration before the first touch: a sheet that opens by itself must not try
  if (flags.haptics && settings().haptics && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(pattern); } catch { /* ignore */ }
}
