// The sound proposals as data, shared by the game (audio.js) and the audition page (sonidos.html).
// Files live under public/sounds/ and are produced by scripts/build-sounds.sh from CC0 recordings (see sounds/CREDITS.md).
// A device can pick its own set from /sonidos.html; the choice is kept in localStorage as {cat, x, win}.

const n = (set, count) => Array.from({ length: count }, (_, i) => `${set}-${i + 1}`);
const catFiles = (set, count) => ({ takes: n(set, count).map((f) => `cat/${f}.mp3`), home: `cat/${set}-home.mp3` });
const xFiles = (set, count) => ({ takes: n(set, count).map((f) => `x/${f}.mp3`), off: `x/${set}-off.mp3` });

// A cat is placed: the same meow every time, higher with each cat on the board (`MEOW_TONES`); `takes` are small variations of it.
// `home` is the sleeping cat on the home screen. (Letters a-d were an earlier round, rejected: not reused, so a saved one falls back to the default.)
export const CAT_SETS = [
  { id: 'e', name: 'Miau', note: 'El maullido clásico, bien marcado.', gain: 1, ...catFiles('e', 3) },
  { id: 'f', name: 'Dibujito', note: 'Un “miau” exagerado, de caricatura.', gain: 1, ...catFiles('f', 3) },
  { id: 'g', name: 'Videojuego', note: 'Un “mrau” cortito y saltarín.', gain: 1, ...catFiles('g', 3) },
  { id: 'h', name: 'Mimoso', note: 'Un maullido dulce y más largo.', gain: 1, ...catFiles('h', 3) },
];
// Semitones for the first to the last cat of a level: a major pentatonic, so any two notes sound good together.
export const MEOW_TONES = [-5, -3, 0, 2, 4];

// An X is placed (dozens per level): `takes` go round robin; `off` is the removal; `ladder` is the semitones a drag climbs per tick (0 = none, capped at +3).
export const X_SETS = [
  { id: 'a', name: 'Madera', note: 'Un toque grave en madera.', gain: 1, ladder: 0, ...xFiles('a', 4) },
  { id: 'b', name: 'Lápiz', note: 'Un rasguño suave de lápiz sobre papel.', gain: 1, ladder: 0, ...xFiles('b', 4) },
  { id: 'c', name: 'Burbuja', note: 'Una burbujita blanda que se apaga.', gain: 1, ladder: 0, ...xFiles('c', 4) },
  { id: 'd', name: 'Thock', note: 'Una tecla grave y seca.', gain: 1, ladder: 0, ...xFiles('d', 4) },
  { id: 'e', name: 'Almohadón', note: 'Un golpecito amortiguado de tela.', gain: 1, ladder: 0, ...xFiles('e', 4) },
  { id: 'f', name: 'Marimba', note: 'Una marimba grave, con notas distintas.', gain: 1, ladder: 0.5, ...xFiles('f', 4) },
];

// The jingle when a level is won: only the notes, no cat on top (the owner asked for that).
// `notes` is what is played (all rise and end on the tonic of a major chord).
export const WIN_SETS = [
  { id: 'a', name: 'Marimba', note: 'Cuatro notas que suben, cálidas.', notes: 'sol-si-re-sol', file: 'win/a.mp3', gain: 1 },
  { id: 'b', name: 'Kalimba', note: 'Cinco notas rápidas y brillantes.', notes: 're-sol-si-re-sol', file: 'win/b.mp3', gain: 1 },
  { id: 'c', name: 'Caja de música', note: 'Una escalerita tierna.', notes: 'sol-si-re-sol', file: 'win/c.mp3', gain: 1 },
  { id: 'd', name: 'Tambor de acero', note: 'Redondo y cálido, resuelve en fa.', notes: 'fa-la-do-fa', file: 'win/d.mp3', gain: 1 },
  { id: 'e', name: 'Glockenspiel', note: 'Campanitas que suben.', notes: 'sol-si-re-sol', file: 'win/e.mp3', gain: 1 },
];

export const DEFAULTS = { cat: 'e', x: 'a', win: 'a' };
export const UI_FILES = ['button.mp3', 'violate.mp3'];
export const STORAGE_KEY = 'michis.sounds';
const LISTS = { cat: CAT_SETS, x: X_SETS, win: WIN_SETS };

/** What this device chose on /sonidos.html (only known ids; missing or unknown ones fall back to the default). */
export function chosen() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { /* no storage or bad json */ }
  const out = {};
  for (const kind of Object.keys(LISTS)) out[kind] = LISTS[kind].some((s) => s.id === saved[kind]) ? saved[kind] : DEFAULTS[kind];
  return out;
}

/** The raw saved choice, without defaults: only the kinds that were picked. */
export function saved() {
  const c = chosen(); const out = {};
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { /* ignore */ }
  for (const kind of Object.keys(LISTS)) if (raw[kind] === c[kind]) out[kind] = c[kind];
  return out;
}

export function choose(kind, id) {
  if (!LISTS[kind] || !LISTS[kind].some((s) => s.id === id)) return;
  const next = { ...saved(), [kind]: id };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

export function clearChoice() { try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ } }

export const setOf = (kind, id) => LISTS[kind].find((s) => s.id === id) || LISTS[kind].find((s) => s.id === DEFAULTS[kind]);

/** Every file a set needs. */
export function filesOf(kind, set) {
  if (kind === 'cat') return [...set.takes, set.home];
  if (kind === 'x') return [...set.takes, set.off];
  return [set.file];
}

/** The sets in use on this device. */
export function activeSets() {
  const c = chosen();
  return { cat: setOf('cat', c.cat), x: setOf('x', c.x), win: setOf('win', c.win) };
}
