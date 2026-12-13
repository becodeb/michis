// The two ambients, chosen with one switch in Settings ("Ambiente"): Épico (cats climb a kill streak up to the ace, full
// celebration) and Relax (calm sounds, gentle effects, a quiet rain). Data and small pure maths only: audio.js, sound-sets.js,
// board.js, fx.js and the screens apply what is here. The choice is `settings().ambient`.
import { settings } from './storage.js';
import { flags } from './flags.js';

export const AMBIENTS = [
  { id: 'epic', name: 'Épico', note: 'Cada gato más épico que el anterior' },
  { id: 'relax', name: 'Relax', note: 'Sonidos suaves y lluvia de fondo' },
];
/** The cat / cross / win / rain sets each ambient plays unless this device picked its own on /sonidos.html. */
export const AMBIENT_DEFAULTS = {
  epic: { cat: 'g', x: 'q', win: 'a', rain: 'n' },
  relax: { cat: 'g', x: 'i', win: 'c', rain: 'a' },
};
export const ambientId = () => ((flags.ambient || settings().ambient) === 'relax' ? 'relax' : 'epic');
export const calm = () => ambientId() === 'relax';
export const ambientName = (id) => (AMBIENTS.find((a) => a.id === id) || AMBIENTS[0]).name;

/**
 * The rain loop (scripts/build-sounds.sh): one period of exactly `loop` s with `pad` s of its own continuation on both sides, so
 * the game loops [pad, pad + loop] and no decoder padding can reach the seam. It fades in over `fade` s when a level opens.
 * `gain` is on top of the file's own level (14 dB under a cross on the phone model). Which file plays is the chosen RAIN_SETS entry.
 */
export const RAIN = { loop: 30, pad: 0.15, fade: 2, out: 1.2, leave: 0.4, gain: 1 };

/** The rain backgrounds to choose from on /sonidos.html (all built by scripts/build-sounds.sh); `n` plays none and fetches nothing. */
export const RAIN_SETS = [
  { id: 'a', name: 'Lluvia de campo', note: 'Gotas parejas.', file: 'ambient/rain-a.mp3' },
  { id: 'b', name: 'Lluvia liviana', note: 'Gotas más sueltas.', file: 'ambient/rain-b.mp3' },
  { id: 'c', name: 'Lluvia suave', note: 'Más llena.', file: 'ambient/rain-c.mp3' },
  { id: 'n', name: 'Sin fondo', note: 'Solo los sonidos del juego.', file: null },
];

// ---- Relax ----
export const RELAX = {
  catGain: 0.8, // a little softer than the epic meow
  catSend: 0.2, // and a little room
  wander: [-2, 0, 2], // semitones: three neighbouring notes of a pentatonic, the cat never climbs
  conflictSemis: -2, // a cat that breaks a rule: the same calm meow, on the lowest note
  xShift: -3, // the hanging phrase, a minor third lower
  xGain: 0.8, // and softer
  releaseGain: 0.55, // the line-closing dyad (epic: 0.72)
  winGain: 0.85,
  particles: 1 / 3, // a third of the win burst, slower and floatier
  floatTime: 1.4, // its flight takes this many times longer
  floatRise: 0.65, // and rises this much of what it did
  hop: 'soft', // class of the gentle cat hop
  catHaptic: 8,
  singleHaptic: 14,
};

/** The next note of a cat's calm wander: index into RELAX.wander, one step down, none or one up (`rnd` returns [0, 1)). */
export function wanderNext(i, rnd = Math.random) {
  const k = Math.floor(rnd() * 3) - 1;
  return Math.min(RELAX.wander.length - 1, Math.max(0, i + k));
}
export const wanderSemis = (i) => RELAX.wander[i];

/** A vibration pattern in Relax: one short pulse (an array collapses to one pulse), never a pattern that builds. */
export const softHaptic = (p) => (Array.isArray(p) ? RELAX.singleHaptic : Math.min(p, RELAX.singleHaptic));
