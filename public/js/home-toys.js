// What home does when it is played with: the letters of the name sound, the sleeping cat likes being stroked, and the cat tells, once,
// about something new to wear. Loaded with home; nothing here runs until somebody touches it.
import { h } from './ui.js';
import { setExpr } from './art.js';
import { sfx, haptic } from './audio.js';
import { reduced, sparkles } from './fx.js';
import { inOrder, strokes } from './puzzles.js';
import { LOOKS } from './looks.js';
import * as store from './storage.js';

const SVGNS = 'http://www.w3.org/2000/svg';
// where Fredoka puts each letter of the name when it is written in one piece, its note (over the G of the jingles) and its key
const LETTERS = [['M', 17.78, -12], ['i', 78.59, -10], ['c', 97.41, -8], ['h', 135.16, -5], ['i', 177.83, -3], ['s', 197.36, 0]];
const WIN_TUNE = [0, 2, 3, 5]; // G B D G, the four notes every win ends on
const BIG_MS = 6000;

/** The name of the game. A touch brings it closer, and its letters are keys, low to high; `onTune` hears about the tune. */
export function wordmark(onTune) {
  const el = h('h1', { class: 'wordmark', 'aria-label': 'Michis' });
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 250 80');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<g font-family="Fredoka, ui-rounded, system-ui, sans-serif" font-size="74" font-weight="700" fill="currentColor">${LETTERS.map(([c, x]) => `<text x="${x}" y="64">${c}</text>`).join('')}</g>`;
  el.append(svg);
  const played = inOrder(WIN_TUNE);
  let timer = 0;
  const rest = () => { clearTimeout(timer); el.classList.remove('big'); };
  el.addEventListener('pointerdown', (e) => {
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 250;
    let k = LETTERS.length - 1;
    while (k > 0 && x < LETTERS[k][1]) k--;
    sfx.note(LETTERS[k][2], 0, 0.55);
    haptic(8);
    svg.querySelectorAll('text')[k].animate(reduced() ? [{ opacity: 0.35 }, { opacity: 1 }] : [{ transform: 'none' }, { transform: 'translateY(-9px)' }, { transform: 'none' }], { duration: reduced() ? 400 : 260, easing: 'ease-out' });
    el.classList.add('big');
    clearTimeout(timer);
    timer = setTimeout(rest, BIG_MS);
    if (played(k).done) { clearTimeout(timer); timer = setTimeout(rest, 700); onTune(); }
  });
  return { el, stop: () => clearTimeout(timer) };
}

const PURR = [16, 60, 16, 60, 16, 60, 16, 60, 16, 60, 16];
const PASSES = 6; // until it purrs

/** The sleeping cat: a tap is `onTap`, as always; a slow hand from side to side is something else, and `onPurr` hears about it. */
export function lap(nap, cat, { onTap, onPurr }) {
  let press = null;
  let timer = 0;
  const say = (text) => { if (nap.querySelector('.news')) return; nap.querySelector('.bubble')?.remove(); nap.append(h('span', { class: 'bubble' }, text)); };
  const settle = () => { setExpr(cat, 'blink'); nap.classList.remove('petted'); nap.querySelector('.bubble:not(.news)')?.remove(); };
  nap.addEventListener('pointerdown', (e) => {
    if (press || e.target.closest('.swap-badge')) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, hand: strokes(), n: 0 };
    press.hand(e.clientX, e.timeStamp);
    try { nap.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
  });
  nap.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) press.far = true;
    const n = press.hand(e.clientX, e.timeStamp);
    if (n === press.n) return;
    press.n = n;
    if (n < 2) return;
    clearTimeout(timer);
    nap.classList.add('petted');
    setExpr(cat, 'happy');
    if (n < 4) return;
    haptic(n < PASSES ? 12 : PURR);
    if (n < PASSES) { say('Prr…'); return; }
    if ((n - PASSES) % 4) return;
    say('Prrrrr…');
    sparkles(e.clientX, e.clientY, 8, 46);
    if (n === PASSES) onPurr();
  });
  const end = (e, tapped) => {
    if (!press || e.pointerId !== press.id) return;
    const { far, n } = press;
    press = null;
    if (tapped && !far) { onTap(); return; }
    if (n > 1 || nap.classList.contains('petted')) { clearTimeout(timer); timer = setTimeout(settle, 1500); }
  };
  nap.addEventListener('pointerup', (e) => end(e, true));
  nap.addEventListener('pointercancel', (e) => end(e, false));
  return () => clearTimeout(timer);
}

const TELL_MS = 4600;

/** The cat tells what was found, one thing at a time and only once, when nothing is on top of home. */
export function teller(nap) {
  let timer = 0;
  const tell = (wait) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!store.looks().news.length) return;
      if (document.hidden || document.querySelector('.sheet-back')) { tell(900); return; }
      const line = h('span', { class: 'bubble news', role: 'status' });
      nap.querySelectorAll('.bubble').forEach((b) => b.remove());
      nap.append(line);
      line.textContent = LOOKS[store.takeNews()].line; // after it is there, so it is read aloud
      timer = setTimeout(() => { line.remove(); tell(500); }, TELL_MS);
    }, wait);
  };
  return { tell, stop: () => clearTimeout(timer) };
}
