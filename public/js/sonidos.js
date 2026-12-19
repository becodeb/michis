// Audition page: every cat / cross / win proposal from sound-sets.js, playable as in the game,
// and a button per set that saves the choice for this device (read by audio.js on the next load).

import { unlock, preload, audition, setEnabled, haptic } from './audio.js';
import { HAPTIC_SETS } from './haptic-sets.js';
import { CROSS_HAPTIC_GAP_MS } from './crosses.js';
import { STREAK_FILES, hapticFor } from './streak.js';
import { CAT_SETS, X_SETS, WIN_SETS, MUSIC_SETS, DEFAULTS, chosen, saved, choose, clearChoice, filesOf, setOf } from './sound-sets.js';

setEnabled(true);
const LEVEL = 6; // cats in the level the audition steps through
const NS = 'http://www.w3.org/2000/svg';
const KINDS = [
  { kind: 'cat', title: 'Gatos', sub: 'Cada michi suena más agudo y épico que el anterior; tocá Escuchar seis veces y el último es el que gana el nivel.', sets: CAT_SETS, word: 'gatos' },
  { kind: 'x', title: 'Cruces', sub: 'Suena muchas veces por nivel. Deslizá el dedo por la tira de cada una; la última cruz cierra la línea. Con melodía, cada cruz es la próxima nota de una frase suave; sin melodía, todas son la misma nota.', sets: X_SETS, word: 'cruces' },
  { kind: 'win', title: 'Ganar', sub: 'Suena al terminar un nivel.', sets: WIN_SETS, word: 'ganar' },
  { kind: 'music', title: 'Música de fondo', sub: 'Suena despacito si prendés Música de fondo en Ajustes. Tocá Escuchar para probarla y otra vez para pararla.', sets: MUSIC_SETS, word: 'música' },
];
// the vibrations, after the music: three groups of cards with the same look
const HAPTIC_KINDS = [
  { kind: 'hcross', title: 'Cruz', sub: 'Una cruz. Deslizá el dedo por la tira para sentir cómo se siente al arrastrar.', sets: HAPTIC_SETS.cross },
  { kind: 'hcat', title: 'Gato', sub: 'Un michi bien puesto. Con la racha se vuelve un poco más firme y al final suma un golpe más: probalo con Sentir racha.', sets: HAPTIC_SETS.cat },
  { kind: 'hwin', title: 'Ganar', sub: 'Al terminar un nivel.', sets: HAPTIC_SETS.win },
];
const CAN_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids) e.append(c);
  return e;
}
const svg = (html, vb = '0 0 24 24') => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('aria-hidden', 'true'); s.innerHTML = html; return s; };
const triangle = () => svg('<path d="M6 3.5v17l14-8.5z" fill="currentColor"/>');
const xmark = () => svg('<path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" fill="none"/>');
const tick = () => svg('<path d="M4 12.5l5 5L20 6.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>');

let gesture = false;
// the music files (up to 1.7 MB) are fetched only when Escuchar is pressed on their card
const everyFile = [...STREAK_FILES, ...KINDS.filter((k) => k.kind !== 'music').flatMap(({ kind, sets }) => sets.flatMap((s) => filesOf(kind, s)))];
/** First touch anywhere: start audio and fetch every sample in the background. */
function onGesture() {
  if (gesture) return;
  gesture = true;
  unlock();
  preload(everyFile);
}
addEventListener('pointerdown', onGesture, { passive: true });

async function ready(files) { onGesture(); unlock(); await preload(files); }

const cards = []; // {kind, set, root, chip, pick}
let melody = chosen().xMelody; // the melody switch of the page: it applies to every cross card and is saved with "Probar en el juego"
const segBtns = [];

function refresh() {
  const now = chosen(); const own = saved();
  for (const b of segBtns) b.setAttribute('aria-pressed', String((b.dataset.melody === '1') === melody));
  for (const c of cards) {
    const x = c.kind === 'x'; // a cross set is "in the game" only with the same melody setting too
    const live = now[c.kind] === c.set.id && (!x || now.xMelody === melody);
    const picked = own[c.kind] === c.set.id && (!x || (own.xMelody !== false) === melody);
    c.root.classList.toggle('live', live);
    c.chip.hidden = !live;
    c.pick.hidden = live && !picked; // already what the game plays: nothing to try
    c.pick.classList.toggle('on', picked);
    c.pick.setAttribute('aria-pressed', String(picked));
    c.pick.replaceChildren(...(picked ? [tick(), 'Elegido en este celular'] : ['Probar en el juego']));
  }
  const parts = KINDS.map((k) => `${k.word} ${now[k.kind].toUpperCase()}${k.kind === 'x' && !melody ? ' sin melodía' : ''}`);
  const summary = document.getElementById('summary');
  parts.push(`vibración ${now.hcross.toUpperCase()}/${now.hcat.toUpperCase()}/${now.hwin.toUpperCase()}`);
  summary.replaceChildren('Decime las letras que más te gustan, por ejemplo: ', el('b', {}, parts.join(', ')));
}

function playBtn(label, onPress) {
  const b = el('button', { class: 'play', type: 'button' }, el('span', { class: 'tri' }, triangle()), el('span', {}, label));
  b.addEventListener('click', async () => { b.classList.add('busy'); try { await onPress(); } finally { setTimeout(() => b.classList.remove('busy'), 350); } });
  return b;
}

/** A strip of 8 tiles to drag a finger over: `onTile(i)` runs once per tile per drag (after `prepare()`), the last tile included. */
function makeStrip(label, prepare, onTile) {
  const tiles = Array.from({ length: 8 }, () => el('div', { class: 't' }, xmark()));
  const strip = el('div', { class: 'strip', role: 'group', 'aria-label': label }, ...tiles);
  let drag = null; let clearT = 0;
  const idxAt = (e) => {
    const r = strip.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * 8);
    return e.clientY < r.top - 24 || e.clientY > r.bottom + 24 || i < 0 || i > 7 ? -1 : i;
  };
  const paint = (i) => {
    if (i < 0 || drag.seen.has(i)) return;
    drag.seen.add(i);
    tiles[i].classList.add('on');
    onTile(i);
  };
  strip.addEventListener('pointerdown', async (e) => {
    e.preventDefault();
    clearTimeout(clearT);
    tiles.forEach((t) => t.classList.remove('on'));
    await prepare();
    strip.setPointerCapture(e.pointerId);
    drag = { seen: new Set(), count: 0 };
    paint(idxAt(e));
  });
  strip.addEventListener('pointermove', (e) => { if (drag) paint(idxAt(e)); });
  const end = () => { drag = null; clearT = setTimeout(() => tiles.forEach((t) => t.classList.remove('on')), 900); };
  strip.addEventListener('pointerup', end);
  strip.addEventListener('pointercancel', end);
  return strip;
}

function xStrip(set) {
  return makeStrip(`Tira de prueba, ${set.name}`, () => ready([...filesOf('x', set), ...STREAK_FILES]), (i) => {
    audition.x(set, melody);
    if (i === 7) audition.release('r0'); // the last tile closes the line: the small resolving sound
  });
}

/** The same tick as the game: one per CROSS_HAPTIC_GAP_MS at most, so a fast drag is a row of taps and not a buzz. */
function hStrip(set) {
  let last = -Infinity;
  return makeStrip(`Tira de prueba, ${set.name}`, async () => { last = -Infinity; }, () => {
    const now = performance.now();
    if (now - last < CROSS_HAPTIC_GAP_MS) return;
    last = now;
    haptic(set.pattern);
  });
}

// a music audition loops until it is stopped: one card at a time shows "Parar"
let musicOn = null; // the button that is playing
const musicLabel = (b, playing) => { b.querySelector('span:last-child').textContent = playing ? 'Parar' : 'Escuchar'; b.classList.toggle('on', playing); b.setAttribute('aria-pressed', String(playing)); };
function musicBtn(set) {
  const b = playBtn('Escuchar', async () => {
    if (musicOn === b) { audition.musicStop(); musicLabel(b, false); musicOn = null; return; }
    await ready(filesOf('music', set));
    audition.music(set);
    if (musicOn) musicLabel(musicOn, false);
    musicOn = b;
    musicLabel(b, true);
  });
  b.setAttribute('aria-pressed', 'false');
  return b;
}

function card(kind, set) {
  const chip = el('span', { class: 'chip', hidden: true }, 'En el juego');
  const pick = el('button', { class: 'pick', type: 'button', 'aria-pressed': 'false' });
  pick.addEventListener('click', () => { choose(kind, set.id, melody); refresh(); });
  const root = el('article', { class: 'set', 'data-kind': kind, 'data-set': set.id },
    el('div', { class: 'set-head' },
      el('div', { class: 'letter', 'aria-hidden': 'true' }, set.id.toUpperCase()),
      el('div', { class: 'set-name' }, el('b', {}, set.name), el('span', {}, set.note)),
      chip));
  if (kind.startsWith('h')) {
    const first = kind === 'hcross';
    root.append(playBtn('Sentir', async () => { haptic(set.pattern); }));
    if (first) root.append(hStrip(set));
    if (kind === 'hcat') {
      root.append(playBtn('Sentir racha', async () => {
        [0, 0.25, 0.5, 0.75, 1].forEach((p, k) => setTimeout(() => haptic(hapticFor(p, set.pattern)), k * 450));
      }));
    }
  } else if (kind === 'cat') {
    let k = 0; // each press is the next cat of a level of LEVEL cats; the last one is the ace, with the win jingle
    root.append(playBtn('Escuchar', async () => {
      await ready([...filesOf('cat', set), ...STREAK_FILES, ...filesOf('win', setOf('win', chosen().win))]);
      const at = (k++ % LEVEL) + 1;
      audition.cat(set, at, LEVEL);
      if (at === LEVEL) audition.ace(setOf('win', chosen().win));
    }));
  } else if (kind === 'x') {
    root.append(playBtn('Una cruz', async () => { await ready([...filesOf('x', set), ...STREAK_FILES]); audition.x(set, melody); }), xStrip(set));
  } else if (kind === 'music') {
    root.append(musicBtn(set));
  } else {
    root.append(playBtn('Escuchar', async () => { await ready(filesOf('win', set)); audition.win(set); }),
      el('p', { class: 'melody' }, `Notas: ${set.notes.split('-').join(' → ')}`));
  }
  root.append(pick);
  cards.push({ kind, set, root, chip, pick });
  return root;
}

function melodySwitch() {
  const mk = (on, label) => {
    const b = el('button', { type: 'button', 'data-melody': on ? '1' : '0', 'aria-pressed': 'false' }, label);
    b.addEventListener('click', () => { melody = on; refresh(); });
    segBtns.push(b);
    return b;
  };
  return el('div', { class: 'seg-wrap' }, el('div', { class: 'seg', role: 'group', 'aria-label': 'Melodía de las cruces' }, mk(true, 'Con melodía'), mk(false, 'Sin melodía')));
}

const host = document.getElementById('sections');
for (const { kind, title, sub, sets } of KINDS) {
  const list = sets.map((s) => card(kind, s));
  host.append(el('section', { 'aria-label': title }, el('h2', {}, title), el('p', { class: 'sub' }, sub), ...(kind === 'x' ? [melodySwitch(), el('div', { class: 'grid' }, ...list)] : list)));
}
host.append(el('section', { 'aria-label': 'Vibración', id: 'vibracion' },
  el('h2', {}, 'Vibración'),
  el('p', { class: 'sub' }, 'Tocá cada uno para sentirlo (con Vibración prendida en Ajustes y el celu sin modo silencio total). Elegí el que se sienta como un golpecito lindo, no como una notificación.'),
  ...(CAN_VIBRATE ? [] : [el('p', { class: 'novib' }, 'Este navegador no vibra (en iPhone no se puede desde la web).')]),
  ...HAPTIC_KINDS.flatMap(({ kind, title, sub, sets }) => [el('h3', {}, title), el('p', { class: 'sub' }, sub), el('div', { class: 'grid' }, ...sets.map((s) => card(kind, s)))])));
document.getElementById('reset').addEventListener('click', () => { clearChoice(); melody = true; refresh(); });
refresh();
// handy for tests: the defaults are known to the page
window.__sonidos = { DEFAULTS };
