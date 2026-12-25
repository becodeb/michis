// Calm mode, the parts that need no screen: the tips of the first levels, which crosses go away with a cat, when a board is stuck, and the lives.
import { relatedCells, isMistake } from './rules.js';

const EMPTY = 0;
const CAT = 2;
const AUTO = 3;

/** A level starts with this many lives; every cat put off the solution costs one (calm mode only). */
export const LIVES = 3;

/** `missed` is the set (or array) of cells a wrong cat was put in. Anything else counts as none. */
const missedCount = (missed) => (Array.isArray(missed) || missed instanceof Set ? new Set(missed).size : 0);

/** The lives left, never below zero. */
export const livesLeft = (missed) => Math.max(0, LIVES - missedCount(missed));

/** What a screen reader hears for the hearts. */
export const livesLabel = (k) => (k <= 0 ? 'No te quedan vidas' : k === 1 ? 'Te queda 1 vida' : `Te quedan ${k} vidas`);

/** The cells of a saved `missed` that can really be one (whole numbers on the board, off the solution), each once. */
export function validMissed(n, solution, missed) {
  if (!Array.isArray(missed)) return [];
  return [...new Set(missed)].filter((i) => Number.isInteger(i) && i >= 0 && i < n * n && isMistake(n, solution, i));
}

/**
 * Old calm saves may hold cats that are not in the solution (they were never told so). A copy of `marks` without them, and without the
 * automatic crosses only they explained; no life is charged for them.
 */
export function withoutWrongCats(n, reg, solution, marks) {
  const out = Uint8Array.from(marks);
  for (let i = 0; i < out.length; i++) {
    if (out[i] !== CAT || !isMistake(n, solution, i)) continue;
    for (const k of freedBy(n, reg, out, i)) out[k] = EMPTY;
    out[i] = EMPTY;
  }
  return out;
}

/** One short rule at a time, on the level that needs it. Levels without a tip show nothing. */
export const CALM_TIPS = {
  1: 'Tocá una casilla para poner un michi. Va uno en cada color.',
  2: 'En cada fila y en cada columna también va uno solo.',
  3: 'Los michis no se tocan, ni siquiera en diagonal.',
  4: 'Las cruces muestran dónde ya no entra ninguno.',
  5: 'Buscá el color al que le queda un solo lugar.',
  6: 'Si un michi no va ahí, se va solo y perdés una vida.',
  7: '¿No sabés cómo seguir? Tocá Pista las veces que quieras.',
  16: 'A veces es una fila o una columna la que tiene un solo lugar.',
  20: 'Tenés tres vidas: si un michi no va ahí, se va y perdés una.',
  44: 'Si un color solo entra en una fila, los otros colores no van en esa fila.',
  45: 'Con las columnas es igual: la que un color necesita es solo para ese color.',
  46: 'Arrastrá el dedo para marcar con cruces donde no va ninguno.',
  47: '¿No ves cuál es? Tocá Pista y te la muestra.',
  126: 'Dos colores que solo entran en dos filas se quedan con esas filas.',
  127: '¿No ves cuáles son esos dos colores? Tocá Pista y te los muestra.',
};

export const tipFor = (num) => CALM_TIPS[num] || null;

/**
 * The automatic crosses to clear when the cat in cell `i` leaves: the ones it explained and no other cat still on the board explains
 * (a cross two cats rule out stays until both are gone). Cell `i` itself counts as already empty, whatever `marks` says about it.
 */
export function freedBy(n, reg, marks, i) {
  const held = new Set();
  for (let j = 0; j < marks.length; j++) {
    if (j !== i && marks[j] === CAT) relatedCells(n, reg, j).forEach((k) => held.add(k));
  }
  return relatedCells(n, reg, i).filter((k) => marks[k] === AUTO && !held.has(k));
}

/** A colour, a row or a column with no cat and no open cell left: it cannot be finished from here, so a hint is due. */
export function isStuck(n, reg, marks) {
  const lines = new Map(); // 'r3', 'c0', 'g2' -> [has a cat, has an open cell]
  const see = (key, cat, open) => {
    const l = lines.get(key) || [false, false];
    if (cat) l[0] = true;
    if (open) l[1] = true;
    lines.set(key, l);
  };
  for (let i = 0; i < n * n; i++) {
    const cat = marks[i] === CAT;
    const open = marks[i] === EMPTY;
    see(`r${(i / n) | 0}`, cat, open);
    see(`c${i % n}`, cat, open);
    see(`g${reg[i]}`, cat, open);
  }
  for (const [hasCat, hasOpen] of lines.values()) if (!hasCat && !hasOpen) return true;
  return false;
}
