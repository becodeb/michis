// Cross maths, pure (no DOM, no audio). A level takes dozens of crosses, so unlike the cats they never climb: a short low
// phrase that hangs (tension), a small resolving sound when a line is about to be solved (release), and a level that
// sinks in fast runs (no fatigue). audio.js and board.js only apply what is computed here.

// ---- the phrase: semitones over the cross's own pitch, never more than +5 (the owner found high crosses tiring) ----
const PHRASE = [0, 2, 4, 2, 5, 4, 2, 4]; // unfinished notes (2nd, 5th): after the last one it goes round again from the 2nd
export const PHRASE_MAX = Math.max(...PHRASE);
export const RESTART_MS = 1500; // this long without a cross and the phrase starts again from its lowest note
export const FAST_MS = 180; // crosses closer than this are a "run" (a drag)
export const MIN_GAIN_DB = -8; // the quietest a cross gets in a long run

/** Position in the phrase after a cross placed `gap` ms after the previous one (null/undefined: first cross). */
export function nextIndex(index, gap) {
  if (index == null || gap == null || gap >= RESTART_MS) return 0;
  return index + 1 < PHRASE.length ? index + 1 : 1;
}
export const phraseSemis = (index) => PHRASE[index];

/** How long the current fast run is after a cross `gap` ms after the previous one: grows while fast, shrinks, then clears. */
export function nextRun(run, gap) {
  if (gap == null || gap >= 400) return 0;
  if (gap < FAST_MS) return run + 1;
  return Math.floor(run / 2);
}
/** Linear gain for a cross in a run of `run` fast crosses: 1 after a pause, about -8 dB after seven in a row. */
export const runGain = (run) => 10 ** (Math.max(MIN_GAIN_DB, -1.15 * run) / 20);

export const freshState = () => ({ index: null, run: 0, at: null });

export const PLAIN_JITTER = 0.25; // without the melody every cross is the same note, +/- this many semitones at random

/**
 * The next cross at time `now` (ms): {semis, gain, state}. Pure: pass the returned state back in.
 * Without `melody` the pitch is the same note with a tiny random variation (`rnd` returns [0, 1)); the quieter runs stay.
 */
export function advance(state, now, melody = true, rnd = Math.random) {
  const gap = state.at == null ? null : now - state.at;
  const index = nextIndex(state.index, gap);
  const run = nextRun(state.run, gap);
  const semis = melody ? phraseSemis(index) : (rnd() * 2 - 1) * PLAIN_JITTER;
  return { semis, gain: runGain(run), state: { index, run, at: now } };
}

// ---- lines ----
const CROSSED = (v) => v === 1 || v === 3; // a stitch (by hand or automatic)

/** The cells of a line key: 'r<row>', 'c<col>' or 'g<region>'. */
export function lineCells(n, reg, key) {
  const id = +key.slice(1);
  const out = [];
  for (let i = 0; i < n * n; i++) {
    const hit = key[0] === 'r' ? ((i / n) | 0) === id : key[0] === 'c' ? i % n === id : reg[i] === id;
    if (hit) out.push(i);
  }
  return out;
}
const linesOf = (n, reg, i) => [`r${(i / n) | 0}`, `c${i % n}`, `g${reg[i]}`];

/** A line is complete when every cell but one is crossed: the last one is the cat's (or already has it). */
export function isComplete(n, reg, marks, key) {
  const cells = lineCells(n, reg, key);
  return cells.length > 1 && cells.filter((c) => CROSSED(marks[c])).length === cells.length - 1;
}

/** The lines the cross at cell `i` has just completed (it must be crossed itself). */
export function completedBy(n, reg, marks, i) {
  if (!CROSSED(marks[i])) return [];
  return linesOf(n, reg, i).filter((k) => isComplete(n, reg, marks, k));
}

/** Every complete line of the board (used when a saved board is loaded, so it does not release again). */
export function allComplete(n, reg, marks) {
  const keys = [];
  for (let k = 0; k < n; k++) keys.push(`r${k}`, `c${k}`, `g${k}`);
  return keys.filter((k) => isComplete(n, reg, marks, k));
}

export const RELEASE_GAP_MS = 400;
/** At most one release every 400 ms. */
export const releaseAllowed = (last, now) => last == null || now - last >= RELEASE_GAP_MS;

/** The dyad (semitones from the recorded mallet G) of a release: tonic and third for rows, tonic and fifth otherwise. */
export const releaseDyad = (key) => (key[0] === 'r' ? [-12, -8] : [-12, -5]);
export const RELEASE_GAIN = 0.72; // per note: both together are about 3 dB over a cross
// Vibration is short taps, never a notification buzz: every pulse is at most HAPTIC_MAX_PULSE ms. Under ~10 ms many phones
// (Samsung's motor included) feel nothing, so a cross is by default a crisp 18 ms tick (the choices live in haptic-sets.js).
export { HAPTIC_MAX_PULSE } from './haptic-sets.js';
export const CROSS_HAPTIC = 18;
/** A fast drag lays a cross every few ms: at most one tick per this many ms, so it reads as a row of taps, not a buzz. */
export const CROSS_HAPTIC_GAP_MS = 55;
/** A line released: a light tap and a firmer one, like a click settling. */
export const RELEASE_HAPTIC = [16, 28, 24];
