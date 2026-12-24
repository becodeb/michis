// The secrets of the house, the rules of the ones that ask for something in order, and the drawings they leave in the frame on the wall.
import { violations } from '../rules.js';
export { inOrder } from '../puzzles.js';

/** Each secret with its doodle (a 20 x 20 drawing) and where it goes on the paper (100 x 68). The blank paper never tells how many there are. */
export const SECRETS = {
  luz: [14, 14, '<path d="M6 3h8l4 9H2z" fill="#F0C04C"/><path d="M10 12v6M6 18h8" stroke="#7A4B2C" stroke-width="2" stroke-linecap="round"/>'],
  pez: [36, 10, '<path d="M5 10C8 4 15 4 18 10C15 16 8 16 5 10L1 6v8z" fill="#EE9A3A"/><circle cx="14.500" cy="9" r="1.200" fill="#3A2F35"/>'],
  taza: [60, 13, '<path d="M3 5h10v7a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill="#79BCEB"/><path d="M13 7h2a2.500 2.500 0 0 1 0 5h-2" fill="none" stroke="#79BCEB" stroke-width="2"/><path d="M5 18h12" stroke="#7A4B2C" stroke-width="2" stroke-linecap="round"/>'],
  libros: [83, 12, '<path d="M8 15V4l9-2v11" fill="none" stroke="#8F85DA" stroke-width="2"/><circle cx="6" cy="15" r="2.600" fill="#8F85DA"/><circle cx="15" cy="13" r="2.600" fill="#8F85DA"/>'],
  cielo: [24, 28, '<path d="M10 1l2.600 6 6.400.6-4.900 4.300 1.500 6.300L10 15l-5.600 3.200 1.500-6.300L1 7.600 7.400 7z" fill="#F3C246"/>'],
  caja: [48, 28, '<path d="M3 5h14v10H3z" fill="#D9A56B"/><path d="M6 15v3M14 15v3" stroke="#8C5C33" stroke-width="2.400" stroke-linecap="round"/><circle cx="8" cy="9.500" r="1.300" fill="#3A2F35"/><circle cx="12.500" cy="9.500" r="1.300" fill="#3A2F35"/>'],
  raton: [73, 30, '<path d="M4 13C4 8 9 6 14 8C17 9 18 12 18 14H6C4.500 14 4 14 4 13Z" fill="#9A93A6"/><circle cx="12" cy="7" r="2.800" fill="#9A93A6"/><circle cx="15" cy="11" r="1" fill="#3A2F35"/><path d="M4 13C1 12 2 8 1 6" fill="none" stroke="#C98C9A" stroke-width="1.600" stroke-linecap="round"/>'],
  mimos: [9, 38, '<path d="M10 17C4 12.500 2 9.500 2 6.500a4 4 0 0 1 8-1a4 4 0 0 1 8 1c0 3-2 6-8 10.500z" fill="#E8587F"/>'],
  planta: [33, 47, '<path d="M10 19V9" stroke="#57A06C" stroke-width="2" stroke-linecap="round"/><g fill="#FF9DBB"><circle cx="10" cy="3.500" r="2.800"/><circle cx="14" cy="6.500" r="2.800"/><circle cx="12.500" cy="11" r="2.800"/><circle cx="7.500" cy="11" r="2.800"/><circle cx="6" cy="6.500" r="2.800"/></g><circle cx="10" cy="7.500" r="2.400" fill="#F3C246"/>'],
  suenio: [58, 47, '<path d="M4 4h7l-7 8h7M12 11h5l-5 6h5" fill="none" stroke="#5377B4" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>'],
  navidad: [82, 48, '<path d="M10 1l6 8h-3l5 7H2l5-7H4z" fill="#3F7D54"/><path d="M10 16v3" stroke="#7A4B2C" stroke-width="2.600"/><circle cx="8" cy="12" r="1.400" fill="#E8587F"/><circle cx="12" cy="8" r="1.300" fill="#F3C246"/>'],
  brujas: [18, 51, '<ellipse cx="10" cy="11.500" rx="8" ry="6.500" fill="#F28F3B"/><path d="M10 5c0-2 1-3 3-4" fill="none" stroke="#57A06C" stroke-width="2" stroke-linecap="round"/><path d="M5 10l2.500-2 1.500 2zM11 10l1.500-2L15 10zM6 13.500h8c-1 2.500-7 2.500-8 0z" fill="#5A2A12"/>'],
  gato: [70, 48, '<path d="M4 9l1-7 4 3h2l4-3 1 7c1 5-2 8-6 8s-7-3-6-8z" fill="#3A2F35"/><circle cx="7.500" cy="9.500" r="1.200" fill="#F3C246"/><circle cx="12.500" cy="9.500" r="1.200" fill="#F3C246"/>'],
};

/** Four of the doodles are also on the spines of the books, in the order they stand on the shelf. Touched like that in the frame, they are a tune. */
export const SPINES = { bookRed: 'mimos', bookYellow: 'cielo', bookBlue: 'taza', bookWhite: 'pez' };

const bloom = (x, y, k, f) => `<g transform="translate(${x} ${y}) scale(${k})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-5" rx="3.600" ry="4.600" fill="${f}" transform="rotate(${a})"/>`).join('')}<circle r="3" fill="#FFD76A"/></g>`;
const GARLAND = '<path d="M6 30C2 14 14 4 32 6M110 54c4 16-8 26-26 24" fill="none" stroke="#57A06C" stroke-width="3" stroke-linecap="round"/>'
  + bloom(9, 10, 1.05, '#FF9DBB') + bloom(23, 6, 0.8, '#fff') + bloom(6, 25, 0.8, '#B9A6F0') + bloom(107, 74, 1.05, '#FF9DBB') + bloom(93, 78, 0.8, '#fff') + bloom(110, 59, 0.8, '#B9A6F0');

/** Which drawn doodle is at a point of the frame's picture (null: none). */
export function doodleAt(found, x, y) {
  let best = null; let near = 12;
  for (const id of Object.keys(SECRETS)) {
    const d = Math.hypot(x - SECRETS[id][0] - 8.2, y - SECRETS[id][1] - 8.2);
    if (found.includes(id) && d < near) { best = id; near = d; }
  }
  return best;
}

/** The building across the street: four floors of four windows, in four colours. `reg` is the colour of each window; one is always lit. */
export const BUILDING = { n: 4, reg: [0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 1, 1, 2, 2, 3, 3], first: 7 };
/** The windows (a Set) seen as a board: is it solved, and which ones are in each other's way? */
export function windows(lit) {
  const { n, reg } = BUILDING;
  const v = violations(n, reg, reg.map((_, i) => (lit.has(i) ? 2 : 0)));
  return { solved: v.cats.length === n && !v.bad.size, bad: v.bad };
}

/** The frame on the wall, 116 x 84, with the doodles of what has been found so far, and flowers around it for who played their tune. */
export function frameDoc(found, flowers = false) {
  const drawn = Object.keys(SECRETS).map((id, k) => [id, k]).filter(([id]) => found.includes(id));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 116 84"><rect x="1" y="1" width="114" height="82" rx="5" fill="#B97A45"/><rect x="4" y="4" width="108" height="76" rx="3" fill="#8E5730"/><rect x="8" y="8" width="100" height="68" rx="1.500" fill="#FFF8EA"/><g transform="translate(8 8)">${
    drawn.map(([id, k]) => [...SECRETS[id], k]).map(([x, y, d, k]) => `<g transform="translate(${x - 8} ${y - 8}) rotate(${((k * 37) % 17) - 8} 10 10) scale(.82)">${d}</g>`).join('')}</g>${flowers ? GARLAND : ''}</svg>`;
}

/** `n` taps, none more than `gap` ms after the one before (by the time of the event itself: a busy phone may tell late). Returns how many so far; the last one starts over. */
export function insist(n, gap = 1600) {
  let count = 0; let last = -Infinity;
  return (now) => {
    count = now - last <= gap ? count + 1 : 1;
    last = now;
    const k = count;
    if (count === n) { count = 0; last = -Infinity; }
    return k;
  };
}
