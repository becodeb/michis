// Kill-streak maths, pure (no DOM, no audio): each cat of a level sounds and looks a little more epic than the one
// before, until the cat that solves the board (the "ace"). audio.js, board.js and fx.js only apply what is computed here.

export const STREAK_FILES = ['streak/mallet.mp3', 'streak/boom.mp3'];

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const db = (x) => 10 ** (x / 20);

/** Streak position of the k-th cat (1-based) of n: 0 for the first, 1 for the last. */
export const progress = (k, n) => (n > 1 ? clamp01((k - 1) / (n - 1)) : 1);

export const MEOW_LOW = -6;
export const MEOW_HIGH = 4; // was +7: the last cat sounded too shrill on a phone (player feedback); -6..+4 still climbs clearly
/** Meow pitch in semitones: rises linearly, so every cat is higher than the one before. */
export const meowSemis = (p) => lerp(MEOW_LOW, MEOW_HIGH, p);
/** Meow loudness: +0 dB for the first cat, +2 dB for the last. */
export const meowGain = (p) => db(2 * p);
/** The most a meow's pitch may wobble (a ratio, +/-): well below the gap between two cats. */
export const MEOW_JITTER = 0.005;

// The recorded mallet note is a G; the notes a streak climbs are a G major pentatonic (G A B D E) ending on that G.
const PENTA = [0, -3, -5, -8, -10]; // G, E, D, B, A below the tonic, going down the scale
/** Semitones (relative to the recorded G) of the mallet note for the k-th cat of n; null for the first cat (it has none). */
export function noteSemis(k, n) {
  if (k < 2) return null;
  const j = Math.max(0, n - Math.min(k, n)); // steps below the final tonic
  return PENTA[j % 5] - 12 * Math.floor(j / 5);
}

/** What is added on top of the meow at streak position p: gains are linear, 0 means "not there". */
export function layers(p) {
  return {
    note: 1.0 + 1.3 * p,
    octave: p >= 0.45 ? 0.5 + 0.7 * p : 0, // the note doubled an octave up
    fifth: p >= 0.75 ? 0.3 + 0.4 * p : 0, // and a fifth above it
    boom: p >= 0.6 ? 0.5 + 0.8 * p : 0, // soft low thud
    reverb: 0.75 * p, // send to the reverb: dry at the first cat, clearly roomy at the last
  };
}

/**
 * Everything a placed cat plays. `conflict` (a cat that breaks a rule) and a missing k/n are a plain meow, no layers:
 * the first falls to p = 0, a bare sfx.cat() (settings, collection) keeps the neutral pitch.
 */
export function plan(k, n, conflict = false) {
  if (conflict) return { p: 0, semis: MEOW_LOW, gain: 1, note: null, layers: null };
  if (!(k >= 1) || !(n >= 1)) return { p: 0, semis: 0, gain: 1, note: null, layers: null };
  const p = progress(k, n);
  return { p, semis: meowSemis(p), gain: meowGain(p), note: noteSemis(k, n), layers: layers(p) };
}

/** The ace, on top of the last cat's own meow: a chord on the tonic note, a full boom, a stack of its meow. */
export const ACE = {
  chord: [0, 4, 7, 12], // tonic, third, fifth, octave of the last mallet note
  chordGain: 0.5,
  boom: 1.6,
  reverb: 0.95,
  // two quieter copies of the last meow, BELOW it (a fourth and an octave down): the ace sounds fuller, never higher
  stack: [{ semis: -5, gain: 0.55, delay: 0.022 }, { semis: -12, gain: 0.4, delay: 0.04 }],
  jingleDelay: 0.3,
};

// ---- the look ----
/** Paw/heart sparkles: none for the first cat, about 14 for the last. */
export const sparkleCount = (p) => Math.round(14 * p);
/** The board's little punch: scale 1.004 for the first cat to 1.018 for the last. */
export const punchScale = (p) => 1.004 + 0.014 * p;
export const ACE_SPARKLES = 28;
/** The knock of the default cat set (js/haptic-sets.js, set A): a double knock. */
const KNOCK = [28, 40, 34];
const HAPTIC_CAP = 55;
/**
 * Vibration for a cat, derived from the chosen pattern `base` (a number or [on, off, on, ...]) and how far along the streak it is:
 * the first cats play it as is; from p >= 0.4 every pulse is 5 ms firmer (at most 55); from p >= 0.75 one more knock is added,
 * a copy of the last pulse after 30 ms. Taps only. Pure: never touches `base`.
 */
export function hapticFor(p, base = KNOCK) {
  if (p < 0.4) return base;
  const out = (Array.isArray(base) ? base : [base]).map((d, k) => (k % 2 === 0 ? Math.min(HAPTIC_CAP, d + 5) : d));
  if (p >= 0.75) out.push(30, out[out.length - 1]);
  return out;
}
/** Winning: a little rhythm of taps (ta-ta, ta-ta, taa), never one long buzz. */
export const WIN_HAPTIC = [30, 70, 30, 70, 40, 110, 55];
/** A cat that breaks a rule: two firm knocks, clearly different from the double knock of a good cat. */
export const CLASH_HAPTIC = [45, 60, 45];
