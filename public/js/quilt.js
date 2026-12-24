// The quilt look of the board: the same tiles in the same places and colours, made of stitched fabric. One still picture behind the
// cells (its own layer, so a mark never repaints it), a print per colour, and crosses of thread. Only used when the look is on.
import { FABRICS } from './palette.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2a1838';
const DARK = 0.1; // how strong a print is: tone on tone, the colour still says which region it is
const LIGHT = 0.14;

/** One print per colour of FABRICS, in the same order: [side of its tile, markup]. `d` is the dark thread, `l` the light one. */
const PRINTS = [
  (d, l) => [12, `<g fill="${d}"><circle cx="3" cy="3" r="1.700"/><circle cx="9" cy="9" r="1.700"/></g>`],
  (d) => [10, `<path d="M0 0H5V5H0ZM5 5H10V10H5Z" fill="${d}" opacity=".75"/>`],
  (d) => [9, `<path d="M4.500 0V9" stroke="${d}" stroke-width="3.400"/>`],
  (d, l) => [14, `<g fill="${l}"><circle cx="4" cy="2.500" r="1.600"/><circle cx="6" cy="4.500" r="1.600"/><circle cx="4" cy="6.500" r="1.600"/><circle cx="2" cy="4.500" r="1.600"/></g><circle cx="11" cy="11.500" r="1.500" fill="${d}"/>`],
  (d, l) => [10, `<path d="M0 10L10 0M-2 2L2-2M8 12L12 8" stroke="${l}" stroke-width="2.200"/>`],
  (d) => [12, `<path d="M-1 9L3 5 6 8 9 5 13 9" fill="none" stroke="${d}" stroke-width="2"/>`],
  (d, l) => [12, `<path d="M6 1L11 6 6 11 1 6Z" fill="none" stroke="${l}" stroke-width="1.700"/>`],
  (d, l) => [11, `<path d="M0 3H11M3 0V11" stroke="${l}" stroke-width="1.800"/><path d="M0 8H11M8 0V11" stroke="${d}" stroke-width="1.200"/>`],
  (d) => [10, `<path d="M2 3l3-2v4zM7 8l3-2v4z" fill="${d}"/>`],
  (d) => [13, `<path d="M3 6C3 3 6 2 8 2C8 5 6 7 3 6ZM8 12c0-2 2-3 4-3c0 2-2 3-4 3z" fill="${d}"/>`],
];
/** The two threads of a print; small tiles get a fainter one, they have less room for a cross. */
export const threads = (n) => { const k = n > 8 ? 0.6 : 1; return { dark: DARK * k, light: LIGHT * k }; };
export const INK_HEX = INK;

const f = (v) => +v.toFixed(2);
let made = 0;

/**
 * The picture for a board of `n` x `n` regions `reg`, with cells of `cell` px and `gap` px between them. `colours` are the regions'
 * (as chosen by palette.js); what is painted is `var(--c<k>)`, so both themes keep the very colour of the plain tiles.
 */
export function quiltMarkup(n, reg, colours, cell, gap) {
  const id = `q${made += 1}`;
  const { dark, light } = threads(n);
  const P = cell + gap;
  const W = P * n - gap;
  const at = (k) => k * P - gap / 2; // the line between two tiles
  const small = n > 8;
  const rects = Array.from({ length: n }, () => '');
  let groove = ''; let seam = ''; let quilt = '';
  const o = Math.max(1.9, cell * 0.075); // from the seam to its stitches
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n); const c = i % n;
    rects[reg[i]] += `M${f(at(c))} ${f(at(r))}h${f(P)}v${f(P)}h${f(-P)}z`;
    if (c < n - 1) {
      const x = at(c + 1); const line = `M${f(x)} ${f(at(r))}v${f(P)}`;
      if (reg[i] === reg[i + 1]) quilt += line;
      else { groove += line; for (const s of [-o, o]) seam += `M${f(x + s)} ${f(at(r) + o)}V${f(at(r + 1) - o)}`; }
    }
    if (r < n - 1) {
      const y = at(r + 1); const line = `M${f(at(c))} ${f(y)}h${f(P)}`;
      if (reg[i] === reg[i + n]) quilt += line;
      else { groove += line; for (const s of [-o, o]) seam += `M${f(at(c) + o)} ${f(y + s)}H${f(at(c + 1) - o)}`; }
    }
  }
  const scale = f(Math.max(0.8, Math.min(1.15, cell / 44)));
  const defs = colours.map((hex, k) => {
    const [side, inner] = PRINTS[FABRICS.indexOf(hex)](`rgba(42,24,56,${dark})`, `rgba(255,255,255,${light})`);
    return `<pattern id="${id}p${k}" width="${side}" height="${side}" patternUnits="userSpaceOnUse" patternTransform="scale(${scale})">${inner}</pattern>`;
  }).join('');
  const puff = small ? '' : `<radialGradient id="${id}u"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity=".1"/></radialGradient>`;
  const cushions = small ? '' : `<g fill="url(#${id}u)">${reg.map((_, i) => `<rect x="${f((i % n) * P)}" y="${f(Math.floor(i / n) * P)}" width="${cell}" height="${cell}"/>`).join('')}</g>`;
  const B = 8; // the binding: the padding of the card round the board
  return `<svg xmlns="${NS}" class="fabric" aria-hidden="true" width="${f(W + B * 2)}" height="${f(W + B * 2)}" viewBox="${-B} ${-B} ${f(W + B * 2)} ${f(W + B * 2)}"><defs>${defs}${puff}
<pattern id="${id}b" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#3e4f86"/><rect width="4" height="9" fill="#495c98"/></pattern><clipPath id="${id}c"><rect x="-1" y="-1" width="${f(W + 2)}" height="${f(W + 2)}" rx="${f(cell * 0.14 + 1)}"/></clipPath></defs>
<rect x="${-B}" y="${-B}" width="${f(W + B * 2)}" height="${f(W + B * 2)}" rx="16" fill="url(#${id}b)"/><rect x="-4.500" y="-4.500" width="${f(W + 9)}" height="${f(W + 9)}" rx="12" fill="none" stroke="#f4e9ce" stroke-width="1.500" stroke-dasharray="6 4.500" stroke-linecap="round"/>
<g clip-path="url(#${id}c)">${rects.map((d, k) => `<path d="${d}" style="fill:color-mix(in srgb, var(--c${k}) var(--tile-keep), var(--tile-bg))"/><path d="${d}" fill="url(#${id}p${k})"/>`).join('')}${cushions}
<g fill="none"><path d="${quilt}" stroke="${INK}" stroke-opacity=".42" stroke-width="${small ? 1.2 : 1.4}" stroke-dasharray="3 2.400"/><path d="${groove}" stroke="${INK}" stroke-opacity=".82" stroke-width="${f(Math.max(2, gap))}" stroke-linecap="square"/><path d="${seam}" stroke="#fff8e6" stroke-opacity=".85" stroke-width="${small ? 1 : 1.2}" stroke-dasharray="3.400 2.600"/></g></g></svg>`;
}

/** Puts the fabric under a board that is already built. Returns what the board calls every time its cells change size. */
export function dressBoard(board, n, reg, colours) {
  board.classList.add('quilted');
  board.parentNode.classList.add('bound');
  let last = '';
  return (cell, gap) => {
    const now = `${cell}:${gap}`;
    if (now === last) return;
    last = now;
    board.querySelector(':scope > .fabric')?.remove();
    board.insertAdjacentHTML('beforeend', quiltMarkup(n, [...reg], colours, cell, gap));
  };
}
