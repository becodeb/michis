// The vibration proposals as data, shared by the game (board.js through sound-sets.js) and the audition page (sonidos.html).
// The web only has navigator.vibrate(ms | [on, off, on, ...]): no amplitude, so the only tools are very short pulses and short rhythms.
// Taps, never a notification buzz: every pulse is at most HAPTIC_MAX_PULSE ms and a whole pattern at most HAPTIC_MAX_TOTAL ms.
// A number is one tap; in an array the even positions are pulses and the odd ones silences.

export const HAPTIC_MAX_PULSE = 55;
export const HAPTIC_MAX_TOTAL = 600;

export const HAPTIC_SETS = {
  // one cross (dozens per level; a drag is throttled, see CROSS_HAPTIC_GAP_MS in crosses.js)
  cross: [
    { id: 'a', name: 'Tic mínimo', note: 'El más cortito, casi un roce.', pattern: 10 },
    { id: 'b', name: 'Tic suave', note: 'Un toquecito liviano.', pattern: 14 },
    { id: 'c', name: 'Tic', note: 'Seco y corto, el de siempre.', pattern: 18 },
    { id: 'd', name: 'Tic firme', note: 'Un poco más marcado.', pattern: 24 },
    { id: 'e', name: 'Doble mini', note: 'Dos toquecitos casi pegados.', pattern: [8, 24, 10] },
  ],
  // a good cat: with a streak it gets firmer (hapticFor in streak.js)
  cat: [
    { id: 'a', name: 'Toc-toc', note: 'Dos golpecitos, como tocar una puerta.', pattern: [28, 40, 34] },
    { id: 'b', name: 'Toc', note: 'Un solo golpe, redondo.', pattern: 36 },
    { id: 'c', name: 'Suave-fuerte', note: 'Dos golpes, el segundo más firme.', pattern: [16, 32, 40] },
    { id: 'd', name: 'Golpe firme', note: 'Un golpe único y marcado.', pattern: 45 },
    { id: 'e', name: 'Trino', note: 'Tres toquecitos rápidos.', pattern: [18, 26, 18, 26, 18] },
    { id: 'f', name: 'Tic-toc lento', note: 'Un tic, una pausa y un toc.', pattern: [14, 70, 36] },
  ],
  // winning a level
  win: [
    { id: 'a', name: 'Ritmo', note: 'Ta-ta, ta-ta, taa.', pattern: [30, 70, 30, 70, 40, 110, 55] },
    { id: 'b', name: 'Redoble', note: 'Cuatro toques rápidos y uno final.', pattern: [20, 50, 20, 50, 20, 50, 20, 90, 50] },
    { id: 'c', name: 'Simple', note: 'Dos toques y uno al final.', pattern: [50, 110, 50] },
    { id: 'd', name: 'Crescendo', note: 'Cuatro toques que van creciendo.', pattern: [14, 60, 22, 60, 32, 60, 45] },
  ],
};

/** What the game vibrates unless this device picked its own on /sonidos.html. */
export const HAPTIC_DEFAULTS = { cross: 'c', cat: 'a', win: 'a' };

/** The taps that stand in for the other sounds of the game (not choosable): so playing with the phone silenced still feels like sound. */
export const UI_HAPTICS = {
  button: 12,
  remove: [8, 20, 8],
  undo: 14,
  hint: [12, 40, 18],
  clear: [20, 40, 20, 40, 20],
  sheet: 16,
  toggle: 12,
};

export const pulsesOf = (pattern) => (Array.isArray(pattern) ? pattern : [pattern]).filter((_, k) => k % 2 === 0);
export const totalOf = (pattern) => (Array.isArray(pattern) ? pattern : [pattern]).reduce((a, d) => a + d, 0);
