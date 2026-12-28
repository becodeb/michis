// The sound proposals as data, shared by the game (audio.js) and the audition page (sonidos.html).
// Files live under public/sounds/ and are produced by scripts/build-sounds.sh from CC0 recordings (see sounds/CREDITS.md).
// A device can pick its own set from /sonidos.html; the choice is kept in localStorage as {cat, x, win, music, hcross, hcat, hwin, xMelody?}
// (`xMelody: false` = crosses without the hanging phrase; absent = with it). A kind that was not picked plays its default (DEFAULTS).

import { HAPTIC_SETS, HAPTIC_DEFAULTS } from './haptic-sets.js';

const n = (set, count) => Array.from({ length: count }, (_, i) => `${set}-${i + 1}`);
const catFiles = (set, count) => ({ takes: n(set, count).map((f) => `cat/${f}.mp3`), home: `cat/${set}-home.mp3` });
const xFiles = (set, count) => ({ takes: n(set, count).map((f) => `x/${f}.mp3`), off: `x/${set}-off.mp3` });

// A cat is placed: the same meow every time, higher with each cat on the board (kill-streak maths in js/streak.js); `takes` are small variations of it.
// `home` is the sleeping cat on the home screen. (Letters a-d were an earlier round, rejected: not reused, so a saved one falls back to the default.)
export const CAT_SETS = [
  { id: 'e', name: 'Miau', note: 'El maullido clásico, bien marcado.', gain: 1, ...catFiles('e', 3) },
  { id: 'f', name: 'Dibujito', note: 'Un “miau” exagerado, de caricatura.', gain: 1, ...catFiles('f', 3) },
  { id: 'g', name: 'Videojuego', note: 'Un “mrau” cortito y saltarín.', gain: 1, ...catFiles('g', 3) },
  { id: 'h', name: 'Mimoso', note: 'Un maullido dulce y más largo.', gain: 1, ...catFiles('h', 3) },
];

// An X is placed (dozens per level): `off` is the removal. The game plays the first take along a short phrase (js/crosses.js), the other takes are spare.
export const X_SETS = [
  { id: 'a', name: 'Madera', note: 'Un toque grave en madera.', gain: 1, ...xFiles('a', 4) },
  { id: 'b', name: 'Lápiz', note: 'Un rasguño suave de lápiz sobre papel.', gain: 1, ...xFiles('b', 4) },
  { id: 'c', name: 'Burbuja', note: 'Una burbujita blanda que se apaga.', gain: 1, ...xFiles('c', 4) },
  { id: 'd', name: 'Thock', note: 'Una tecla grave y seca.', gain: 1, ...xFiles('d', 4) },
  { id: 'e', name: 'Almohadón', note: 'Un golpecito amortiguado de tela.', gain: 1, ...xFiles('e', 4) },
  { id: 'f', name: 'Marimba', note: 'Una marimba grave y redonda.', gain: 1, ...xFiles('f', 4) },
  { id: 'g', name: 'Brocha', note: 'Un pincelazo suave, como la cruz dibujada.', gain: 1, ...xFiles('g', 4) },
  { id: 'h', name: 'Tiza', note: 'Un toquecito seco de tiza en el pizarrón.', gain: 1, ...xFiles('h', 4) },
  { id: 'i', name: 'Gota', note: 'Una gotita de agua que hace plop.', gain: 1, ...xFiles('i', 4) },
  { id: 'j', name: 'Corcho', note: 'Un corchito que sale despacio, sin estallar.', gain: 1, ...xFiles('j', 4) },
  { id: 'k', name: 'Kalimba', note: 'Una kalimba grave y apagadita.', gain: 1, ...xFiles('k', 4) },
  { id: 'l', name: 'Tac', note: 'Un bloque de madera, seco y cortito.', gain: 1, ...xFiles('l', 4) },
  { id: 'm', name: 'Clic suave', note: 'Un clic de pantalla, redondo y bajito.', gain: 1, ...xFiles('m', 4) },
  { id: 'n', name: 'Sello', note: 'Un sello de goma apoyado en la mesa.', gain: 1, ...xFiles('n', 4) },
  { id: 'o', name: 'Cuaderno', note: 'Un golpecito de dedo sobre el cuaderno.', gain: 1, ...xFiles('o', 4) },
  { id: 'p', name: 'Fieltro', note: 'Un mazo de fieltro sobre una tecla grave.', gain: 1, ...xFiles('p', 4) },
  { id: 'q', name: 'Ping-pong', note: 'Una pelotita hueca: tok.', gain: 1, ...xFiles('q', 4) },
  { id: 'r', name: 'Cuerda', note: 'Una cuerda de ukelele tapada con el dedo.', gain: 1, ...xFiles('r', 4) },
];

// The jingle when a level is won: only the notes, no cat on top (the owner asked for that).
// `notes` is what is played (all rise and end on the tonic of a major chord).
export const WIN_SETS = [
  { id: 'f', name: 'Piano', note: 'Notas de piano que suben y un acorde que queda sonando.', notes: 'sol-si-re-sol', file: 'win/f.mp3', gain: 1 },
  { id: 'a', name: 'Marimba', note: 'Cuatro notas que suben, cálidas.', notes: 'sol-si-re-sol', file: 'win/a.mp3', gain: 1 },
  { id: 'b', name: 'Kalimba', note: 'Cinco notas rápidas y brillantes.', notes: 're-sol-si-re-sol', file: 'win/b.mp3', gain: 1 },
  { id: 'c', name: 'Caja de música', note: 'Una escalerita tierna.', notes: 'sol-si-re-sol', file: 'win/c.mp3', gain: 1 },
  { id: 'd', name: 'Tambor de acero', note: 'Redondo y cálido, resuelve en fa.', notes: 'fa-la-do-fa', file: 'win/d.mp3', gain: 1 },
  { id: 'e', name: 'Glockenspiel', note: 'Campanitas que suben.', notes: 'sol-si-re-sol', file: 'win/e.mp3', gain: 1 },
];

// The background music (Settings: "Música de fondo", off by default). Every file is one seamless period of exactly `loop` s with
// 0.15 s of its own continuation on each side (scripts/build-sounds.sh `track`), so the game loops [0.15, 0.15 + loop].
// Quiet on purpose, no groove: the first default (a, a steady lounge band) sounded like a casino to the owner; it is gone, and so is b.
// All CC0 from OpenGameArt (see sounds/CREDITS.md). Choosing one on /sonidos.html does not turn the music on.
export const MUSIC_SETS = [
  { id: 'g', name: 'Hierba gatera', note: 'Piano solo, suave y sin apuro.', file: 'music/g.mp3', loop: 154.668 },
  { id: 'h', name: 'Flor azul', note: 'Piano solo, un poco más alegre.', file: 'music/h.mp3', loop: 108.567 },
  { id: 'i', name: 'Nomeolvides', note: 'Piano solo, la más quieta.', file: 'music/i.mp3', loop: 124.1 },
  { id: 'c', name: 'Apple Cider', note: 'Suave y acogedora, de ritmo lento.', file: 'music/c.mp3', loop: 190 },
  { id: 'd', name: 'Calm Track', note: 'Calma y larga, para no cansarse.', file: 'music/d.mp3', loop: 249.2 },
  { id: 'e', name: 'Menú tierno', note: 'Tierna, estilo videojuego de pueblo.', file: 'music/e.mp3', loop: 51.6 },
  { id: 'f', name: 'Loop simple', note: 'Cortita y simple, de fondo.', file: 'music/f.mp3', loop: 41.28 },
];

/** What the game plays unless this device picked its own set on /sonidos.html. */
export const DEFAULTS = { cat: 'g', x: 'q', win: 'f', music: 'g', hcross: HAPTIC_DEFAULTS.cross, hcat: HAPTIC_DEFAULTS.cat, hwin: HAPTIC_DEFAULTS.win };
export const UI_FILES = ['button.mp3', 'violate.mp3'];
/** How much of a sound's samples `rmsOf` reads: one out of this many. The loudness is only ever used as a ratio between takes, so a stride is enough. */
export const RMS_STRIDE = 8;
/** Root mean square of every `stride`-th sample of `data` (the loudness of a take). */
export function rmsOf(data, stride = RMS_STRIDE) {
  let m = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += stride) { m += data[i] * data[i]; n++; }
  return n ? Math.sqrt(m / n) : 0;
}
export const STORAGE_KEY = 'michis.sounds';
// hcross / hcat / hwin are the vibrations (js/haptic-sets.js), picked the same way as the sounds
const LISTS = { cat: CAT_SETS, x: X_SETS, win: WIN_SETS, music: MUSIC_SETS, hcross: HAPTIC_SETS.cross, hcat: HAPTIC_SETS.cat, hwin: HAPTIC_SETS.win };

/** What this device chose on /sonidos.html (only known ids; missing or unknown ones fall back to the default). */
export function chosen() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { /* no storage or bad json */ }
  const out = {};
  const def = DEFAULTS;
  for (const kind of Object.keys(LISTS)) out[kind] = LISTS[kind].some((s) => s.id === saved[kind]) ? saved[kind] : def[kind];
  out.xMelody = saved.xMelody !== false;
  return out;
}

/** The raw saved choice, without defaults: only the kinds that were picked. */
export function saved() {
  const c = chosen(); const out = {};
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { /* ignore */ }
  for (const kind of Object.keys(LISTS)) if (raw[kind] === c[kind]) out[kind] = c[kind];
  if (raw.xMelody === false) out.xMelody = false;
  return out;
}

/** Saves the choice of a set; for crosses, `melody` (false = without the phrase) is saved along with it. */
export function choose(kind, id, melody = true) {
  if (!LISTS[kind] || !LISTS[kind].some((s) => s.id === id)) return;
  const next = { ...saved(), [kind]: id };
  if (kind === 'x') { if (melody === false) next.xMelody = false; else delete next.xMelody; }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

export function clearChoice() { try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ } }

export const setOf = (kind, id) => LISTS[kind].find((s) => s.id === id) || LISTS[kind].find((s) => s.id === DEFAULTS[kind]);

const ROUND = ['g', 'h', 'i'];
/** The piece that follows `id`, or null when this device picked one (then it loops). */
export const afterMusic = (id) => (saved().music || !ROUND.includes(id) ? null : setOf('music', ROUND[(ROUND.indexOf(id) + 1) % ROUND.length]));

/** Every file a set needs. */
export function filesOf(kind, set) {
  if (kind === 'cat') return [...set.takes, set.home];
  if (kind === 'x') return [...set.takes, set.off];
  return [set.file];
}

/** The sets in use on this device. */
export function activeSets() {
  const c = chosen();
  return { cat: setOf('cat', c.cat), x: setOf('x', c.x), win: setOf('win', c.win), music: setOf('music', c.music), melody: c.xMelody,
    haptic: { cross: setOf('hcross', c.hcross).pattern, cat: setOf('hcat', c.hcat).pattern, win: setOf('hwin', c.hwin).pattern } };
}
