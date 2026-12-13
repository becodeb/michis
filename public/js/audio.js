// Sound effects: short recorded CC0 samples (see public/sounds/CREDITS.md) played through Web Audio.
// Which cat / cross / win sounds are used comes from js/sound-sets.js (the ambient's defaults, or what this device picked on /sonidos.html).
// Two ambients (js/ambient.js): Épico climbs a kill streak; Relax keeps every sound calm and plays a quiet rain loop in a level.
// Respects the mute setting. A sample that is not decoded yet is skipped silently.

import { settings, subscribe } from './storage.js';
import { activeSets, filesOf, UI_FILES } from './sound-sets.js';
import { plan, ACE, MEOW_JITTER, STREAK_FILES } from './streak.js';
import { advance, freshState, releaseDyad, RELEASE_GAIN } from './crosses.js';
import { lite } from './perf.js';
import { flags } from './flags.js';
import { ambientId, calm, RAIN, RELAX, wanderNext, wanderSemis, softHaptic } from './ambient.js';

// Category gain, relative to the master gain. Samples are already loudness-matched per kind.
const CATEGORY_GAIN = { x: 1, soft: 0.8, ui: 0.7, cat: 1, win: 0.9 };
let active = activeSets();
let ambientNow = ambientId();

let ctx = null;
let master = null;
let reverbIn = null; // the send bus of the room reverb
let enabled = true;
const categories = {};
const raw = new Map(); // file -> Promise<ArrayBuffer | null>
const buffers = new Map(); // file -> AudioBuffer
const peaks = new Map(); // file -> loudness (RMS over the sound)
const decoding = new Map(); // file -> Promise<AudioBuffer | null>

function peakOf(buf) {
  const d = buf.getChannelData(0);
  let m = 0;
  for (let i = 0; i < d.length; i++) m += d[i] * d[i];
  return Math.sqrt(m / d.length);
}

export function setEnabled(v) {
  enabled = !!v;
  if (!enabled) { rainStop(0.2); previewStop(0.2); } else rainStart();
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

// the rain and the music only belong to Relax: Épico never fetches them (nor does Relax with a "Sin ..." set, whose file is null)
const filesNow = () => [...UI_FILES, ...STREAK_FILES, ...filesOf('cat', active.cat), ...filesOf('x', active.x), ...filesOf('win', active.win), ...(ambientNow === 'relax' ? [...filesOf('rain', active.rain), ...filesOf('music', active.music)] : [])];
let gameFiles = filesNow();

/** The ambient changed (Settings): the sets it plays are fetched and decoded, and the rain stops if it is no longer wanted. */
subscribe(() => {
  if (ambientId() === ambientNow) return;
  ambientNow = ambientId();
  active = activeSets();
  gameFiles = filesNow();
  if (ambientNow !== 'relax') rainStop(0.3);
  if (ctx) warmup();
});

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
  if (ensureContext()) for (const f of raw.keys()) decode(f);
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
  rainStart(); // a level that opened before the first touch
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
    const note = (extra, g) => play('streak/mallet.mp3', 'cat', { rate: semitones(st.note + extra), gain: g * 2 ** (st.note / 24), jitter: 0, gainJitter: 0, send: verb });
    note(0, L.note);
    if (L.octave) note(12, L.octave);
    if (L.fifth) note(7, L.fifth);
  }
  if (L.boom) play('streak/boom.mp3', 'cat', { gain: L.boom, jitter: 0, gainJitter: 0 });
}
let wander = 1; // where the calm cat is in RELAX.wander
/**
 * Relax: the same meow, but no kill streak: no layers, no boom, no climbing. Each cat wanders to a neighbouring note of a small
 * pentatonic (js/ambient.js), a little softer and with a little room. A cat that breaks a rule is the same meow on the lowest note.
 */
function calmCatSound(set, conflict = false) {
  wander = wanderNext(wander);
  const file = pick(`cat-${set.id}`, set.takes);
  const meow = play(file, 'cat', { rate: semitones(conflict ? RELAX.conflictSemis : wanderSemis(wander)), gain: set.gain * RELAX.catGain * takeNorm(set, file), jitter: MEOW_JITTER, gainJitter: 0, send: conflict ? 0 : RELAX.catSend });
  meows = meow ? [meow] : [];
  lastMeow = null;
}

// A cross plays the next note of a short low phrase on the set's first take (js/crosses.js): it hangs, restarts after a
// pause and sinks in fast runs, so dozens of crosses never tire. The cat sounds stay louder.
let crossState = freshState();
// Without the melody (a setting, see sound-sets.js) every cross is the same note with a tiny variation.
// In Relax (`soft`) the same phrase sits a minor third lower and softer: it sounds slower, and the fast-run dip stays.
const xTick = (set, melody = active.melody, soft = false) => {
  const a = advance(crossState, performance.now(), melody);
  crossState = a.state;
  play(set.takes[0], 'x', { rate: semitones(a.semis + (soft ? RELAX.xShift : 0)), gain: set.gain * a.gain * (soft ? RELAX.xGain : 1), jitter: 0.01, gainJitter: 0.01 });
};
/** A line is about to be solved: a soft low mallet dyad (tonic and third or fifth) on top of the cross. */
const xRelease = (key, soft = false) => { for (const s of releaseDyad(key)) play('streak/mallet.mp3', 'x', { rate: semitones(s), gain: soft ? RELAX.releaseGain : RELEASE_GAIN, jitter: 0.005, gainJitter: 0.01 }); };
const xOff = (set, step = 0) => play(set.off, 'soft', { gain: set.gain * Math.max(0.55, 0.94 ** step), jitter: 0.03 });
/**
 * The win jingle. With `ace` it is the end of a streak: a chord, a full boom and a stack of the last meow come first,
 * then the jingle ~0.3 s later, with the meows fading under its first note (no meow ever starts or sounds at the end of it).
 */
function winSound(set, ace = false, soft = false) {
  let start = 0;
  if (ace) {
    start = ACE.jingleDelay; // Relax too: the last calm meow is heard, then the jingle
    if (!soft) aceSound();
  }
  const now = ctx ? ctx.currentTime : 0;
  for (const m of meows) if (m.endsAt > now + start) m.g.gain.setTargetAtTime(0, now + start, 0.05);
  meows = [];
  play(set.file, 'win', { gain: set.gain * (soft ? RELAX.winGain : 1), jitter: 0, gainJitter: 0.08, when: start });
}

function aceSound() {
  // the chord is built on the tonic mallet note (the recorded G, which the last cat of a streak plays)
  for (const [i, s] of ACE.chord.entries()) {
    play('streak/mallet.mp3', 'cat', { rate: semitones(s), gain: ACE.chordGain, jitter: 0, gainJitter: 0, when: i * 0.006, send: ACE.reverb });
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
  stitch() { xTick(active.x, active.melody, calm()); },
  tick() { xTick(active.x, active.melody, calm()); },
  release(key = 'r0') { xRelease(key, calm()); },
  untick(step = 0) { xOff(active.x, step); },
  // `k` cats are on the board (the ones in conflict not counted), of the `n` it needs; `conflict` for a cat that breaks a rule.
  cat(k, n, conflict = false) { if (calm()) calmCatSound(active.cat, conflict); else catSound(active.cat, k, n, conflict); },
  remove() { xOff(active.x); },
  boop() { play('violate.mp3', 'soft', { rate: 0.9 }); },
  // A cat in the wrong place: a comic "oh-oh", two low mallet notes going down.
  // Each note carries a softer octave above it: the low one alone has almost nothing over 500 Hz, which a phone speaker drops.
  oops() { OOPS.forEach((s, k) => [[s, 1], [s + 12, OOPS_OCTAVE]].forEach(([st, g]) => play('streak/mallet.mp3', 'cat', { rate: semitones(st), gain: OOPS_GAIN * g, jitter: 0, gainJitter: 0, when: k * 0.11 }))); },
  button() { play('button.mp3', 'ui'); },
  // The ace: the board is solved.
  win() { winSound(active.win, true, calm()); },
  // Soft low meow: the sleeping cat on the home screen.
  meow() { play(active.cat.home, 'cat', { gain: active.cat.gain, jitter: 0.03 }); },
};

// ---- the background (Relax): rain and music ----
// One looping AudioBufferSourceNode behind a gain node: nothing runs per frame. It fades in when a level opens and out on the
// win, on leaving the level and when the page is hidden; only in Relax and only with the sound on.
// Two background layers, rain and music, built the same way and started and stopped together; each plays the file of its active set.
const layers = { rain: null, music: null }; // kind -> {src, g, file}
let bgPrev = null; // {src, g, file}: the audition on /sonidos.html (one preview of any background at a time), never a level's layer
let rainWanted = false; // a level is open
let rainOwner = 0; // which screen asked for it: a level that is left must not stop the background of the one that replaced it
const layerLog = { rain: [], music: [] }; // {what: 'start' | 'stop', at, fade}, for the tests
const KINDS_BG = ['rain', 'music'];

/** One looping source of a background file (already decoded), fading in; the nodes are the caller's to keep. */
function loopNodes(buf, loop) {
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.loopStart = RAIN.pad; // the file has a pad of its own continuation on each side (scripts/build-sounds.sh)
  src.loopEnd = RAIN.pad + loop;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(RAIN.gain, t + RAIN.fade);
  src.connect(g);
  g.connect(master);
  src.start(t, RAIN.pad);
  return { src, g, t };
}

function fadeOut(r, fade) {
  const t = ctx.currentTime;
  r.g.gain.cancelScheduledValues(t);
  r.g.gain.setValueAtTime(r.g.gain.value, t);
  r.g.gain.linearRampToValueAtTime(0, t + fade);
  r.src.stop(t + fade + 0.05);
  r.src.onended = () => { r.src.disconnect(); r.g.disconnect(); };
  return t;
}

function layerStart(kind) {
  const set = active[kind];
  const file = set.file; // null: "Sin fondo" / "Sin música", no fetch and no node
  if (!file || !rainWanted || layers[kind] || !enabled || !ctx || !unlocked || document.hidden || ambientNow !== 'relax') return;
  const buf = buffers.get(file);
  if (!buf) { fetchFiles([file]); decode(file).then((b) => { if (b) layerStart(kind); }); return; }
  previewStop(0.2); // a level starting takes over from an audition
  const { src, g, t } = loopNodes(buf, set.loop);
  layers[kind] = { src, g, file };
  layerLog[kind].push({ what: 'start', at: t, fade: RAIN.fade });
}
const rainStart = () => KINDS_BG.forEach(layerStart);

function layerStop(kind, fade) {
  const r = layers[kind];
  if (!r) return;
  layers[kind] = null;
  layerLog[kind].push({ what: 'stop', at: fadeOut(r, fade), fade });
}
const rainStop = (fade) => KINDS_BG.forEach((k) => layerStop(k, fade));
document.addEventListener('visibilitychange', () => { if (document.hidden) { rainStop(0.5); previewStop(0.5); } else rainStart(); });

/** The audition of a rain or music set on /sonidos.html: a looping preview that replaces any other one. */
function previewStart(set) {
  previewStop(0.2);
  const buf = set && set.file && buffers.get(set.file);
  if (!buf || !enabled || !ctx || !unlocked) return;
  const { src, g } = loopNodes(buf, set.loop);
  bgPrev = { src, g, file: set.file };
}
function previewStop(fade = 0.4) {
  const r = bgPrev;
  if (!r) return;
  bgPrev = null;
  fadeOut(r, fade);
}

export const ambience = {
  /** A level opened: the rain fades in (Relax only). Returns the token to stop it with. */
  start() { rainWanted = true; rainStart(); return ++rainOwner; },
  /** The level was won (fade `RAIN.out`) or left (`RAIN.leave`); a stale token (a newer level started meanwhile) does nothing. */
  stop(fade = RAIN.out, owner = rainOwner) { if (owner !== rainOwner) return; rainWanted = false; rainStop(fade); },
};

/** Settings, right after the switch: Épico plays a meow at the top of the streak, Relax a drop of a cross and the rain fading in then out. */
export async function previewAmbient() {
  unlock();
  if (!ctx) return;
  await preload(gameFiles);
  if (calm()) {
    xTick(active.x, active.melody, true);
    const token = ambience.start();
    setTimeout(() => ambience.stop(RAIN.out, token), RAIN.fade * 1000 + 100);
  } else {
    sfx.cat(6, 6);
  }
}

/** The same sounds for any set, used by the audition page (/sonidos.html). */
export const audition = {
  cat: catSound,
  x: (set, melody) => xTick(set, melody),
  release: xRelease,
  xOff,
  win: (set) => winSound(set, false),
  ace: (set) => winSound(set, true),
  /** Starts a looping preview of a rain set (the file must be preloaded); a set without a file only stops the current one. */
  rain: (set) => previewStart(set),
  rainStop: () => previewStop(),
  /** The same for a melody; only one background preview of either kind plays at a time. */
  music: (set) => previewStart(set),
  musicStop: () => previewStop(),
};

const layerState = (kind) => {
  const r = layers[kind]; const f = active[kind].file;
  return {
    playing: !!r, gain: r ? r.g.gain.value : null, wanted: rainWanted, loop: r ? r.src.loop : null, loopStart: r ? r.src.loopStart : null, loopEnd: r ? r.src.loopEnd : null,
    duration: f && buffers.has(f) ? buffers.get(f).duration : null, file: r ? r.file : null,
    preview: bgPrev ? { file: bgPrev.file, loop: bgPrev.src.loop, loopStart: bgPrev.src.loopStart, loopEnd: bgPrev.src.loopEnd, duration: bgPrev.src.buffer.duration } : null,
    log: layerLog[kind].slice(),
  };
};
// Debug/test hook: which samples are decoded (name -> ms) and how many the game asked for.
window.__michisAudio = {
  plays: [], // what was played, newest last: {file, rate, gain, at}
  get loaded() { return Object.fromEntries([...buffers].map(([k, b]) => [k, Math.round(b.duration * 1000)])); },
  get total() { return gameFiles.length; },
  get files() { return [...gameFiles]; },
  get ambient() { return ambientNow; },
  get rain() { return layerState('rain'); },
  get music() { return layerState('music'); },
};

export function haptic(pattern) {
  if (flags.haptics && settings().haptics && navigator.vibrate) try { navigator.vibrate(calm() ? softHaptic(pattern) : pattern); } catch { /* ignore */ }
}
